#!/usr/bin/env bash
# Run from cron on the Ubuntu host after the first production release.
set -Eeuo pipefail
umask 077

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ "$(git branch --show-current)" != "production" ]]; then
    echo "Expected the production branch." >&2
    exit 1
fi
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
    echo "Tracked files were changed on this server; refusing to overwrite them." >&2
    exit 1
fi
if [[ ! -f .env ]]; then
    echo "Create .env from .env.example before deploying." >&2
    exit 1
fi

lock_file="$(git rev-parse --git-path kb-update.lock)"
exec 9>"$lock_file"
flock -n 9 || exit 0

wait_for_web() {
    for _ in {1..30}; do
        if docker compose exec -T web python -c \
            'import urllib.request; urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8000/accounts/login/", headers={"X-Forwarded-Proto": "https"}), timeout=3).close()' \
            >/dev/null 2>&1; then
            return 0
        fi
        sleep 2
    done
    return 1
}

deployed_file="$(git rev-parse --git-path kb-deployed-sha)"
# Recover an existing release before contacting GitHub. Cron must restore a
# stopped web container even when there is no new release or GitHub is down.
if [[ -f "$deployed_file" && -z "$(docker compose ps --status running -q web)" ]]; then
    if [[ -z "$(docker compose ps --status running -q db)" ]]; then
        echo "The database container is stopped; repair it before starting the site." >&2
        exit 1
    fi
    docker compose up -d web
    if ! wait_for_web; then
        echo "The site did not become ready after restart. Review docker compose logs web." >&2
        exit 1
    fi
    echo "Recovered the stopped web container."
fi

git fetch --no-tags origin production
target="$(git rev-parse FETCH_HEAD)"
current="$(git rev-parse HEAD)"
last_deployed="$(cat "$deployed_file" 2>/dev/null || true)"
if [[ "$last_deployed" == "$target" ]]; then
    exit 0
fi
if ! git merge-base --is-ancestor "$current" "$target"; then
    echo "Release history diverged; manual review required." >&2
    exit 1
fi

backup_dir="${KB_BACKUP_DIR:-$(pwd)/../bazabrain-backups}"
mkdir -p "$backup_dir"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"

# Back up the live database and uploads before changing the running version.
db_container="$(docker compose ps --all -q db)"
db_running="$(docker compose ps --status running -q db)"
if [[ -n "$db_container" && -z "$db_running" ]]; then
    echo "The existing database container is stopped; repair it before deploying." >&2
    exit 1
fi
if [[ -n "$db_running" ]]; then
    database_backup="$backup_dir/${stamp}-${current:0:12}.sql"
    uploads_backup="$backup_dir/${stamp}-${current:0:12}-uploads.tar.gz"
    docker compose exec -T db sh -c \
        'PGPASSWORD="$POSTGRES_PASSWORD" pg_dump -h 127.0.0.1 -U "$POSTGRES_USER" "$POSTGRES_DB"' \
        >"${database_backup}.tmp"
    mv "${database_backup}.tmp" "$database_backup"
    docker compose exec -T web tar -C /app -czf - private_media \
        >"${uploads_backup}.tmp"
    mv "${uploads_backup}.tmp" "$uploads_backup"
fi

if [[ "$current" != "$target" ]]; then
    git merge --ff-only "$target"
fi
docker compose up -d --build

if ! wait_for_web; then
    echo "The new site did not become ready. Review docker compose logs web." >&2
    exit 1
fi

# Gives imported pages a recoverable baseline; subsequent runs skip existing revisions.
docker compose exec -T web python manage.py createinitialrevisions
printf '%s\n' "$target" >"${deployed_file}.tmp"
mv "${deployed_file}.tmp" "$deployed_file"
echo "Deployed ${target:0:12}."

