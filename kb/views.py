import mimetypes
import re
import random
from pathlib import Path

from django.db.models import Q
from django.core.exceptions import ValidationError
from django.http import FileResponse, Http404, HttpResponse, JsonResponse, StreamingHttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_POST
from django.urls import reverse

from .access import catalog_sections, filled_article_filter, navigation_tree, visible_articles
from .access import editable_section_ids
from .catalog import SERVICES, SERVICE_NAMES
from .models import GROUP_EDITORS, Article, ArticleInlineImage, Attachment, ContentBlock, CourseStep, CourseQuestion, CourseAttempt
from .rich_text import rich_plain_text
from .search import search_articles, search_sections
from .video_library import VIDEO_TYPES, video_path


SITE_NAME = "База знаний 1С"


def base_context(request, *, sections=None, articles=None, service_slug="1c", catalog="main"):
    if service_slug == "1c" and catalog != "discipline":
        sections, articles, catalog = None, None, "discipline"
    sections = catalog_sections(request.user) if sections is None else sections
    sections = [section for section in sections if section.service_slug == service_slug and section.catalog == catalog]
    current_service = SERVICE_NAMES.get(service_slug, SERVICE_NAMES["1c"])
    home_url = reverse("kb:disciplines") if catalog == "discipline" else (
        reverse("kb:home") if service_slug == "1c" else
        reverse("kb:service_catalog" if sections else "kb:service", args=[service_slug])
    )
    return {
        "site_name": SITE_NAME if service_slug == "1c" else f"База знаний · {current_service}",
        "services": SERVICES,
        "service_slug": service_slug,
        "current_service": current_service,
        "catalog": catalog,
        "catalog_name": "Дисциплины" if catalog == "discipline" else "Разделы 1С" if service_slug == "1c" else "Разделы",
        "home_url": home_url,
        "nav_tree": navigation_tree(request.user, sections, articles),
        "current_article": None,
        "current_section": None,
        "can_edit": request.user.is_superuser,
    }


def home(request):
    return catalog_home(request, "1c", "discipline")


def service_home(request, slug):
    if slug not in SERVICE_NAMES or slug == "1c":
        raise Http404
    return service_help(request, slug)


def service_catalog(request, slug):
    if slug not in SERVICE_NAMES or slug == "1c":
        raise Http404
    return catalog_home(request, slug, "main")


def service_help(request, slug):
    if slug not in SERVICE_NAMES:
        raise Http404
    guide = visible_articles(request.user).filter(
        help_for_service=slug,
    ).filter(filled_article_filter()).first()
    if guide is not None:
        return redirect("kb:article", slug=guide.slug)
    if any(section.service_slug == slug and section.catalog == "main" for section in catalog_sections(request.user)):
        return catalog_home(request, slug, "main")
    context = base_context(request, sections=[], service_slug=slug)
    return render(request, "kb/service_help.html", context)


def discipline_home(request):
    return catalog_home(request, "1c", "discipline")


def catalog_home(request, service_slug, catalog):
    sections = [section for section in catalog_sections(request.user) if section.service_slug == service_slug and section.catalog == catalog]
    articles = visible_articles(request.user, sections)
    context = base_context(request, sections=sections, service_slug=service_slug, catalog=catalog)
    filled_articles = articles.filter(Q(blocks__isnull=False) | Q(attachments__isnull=False)).distinct()
    context.update(
        sections=[section for section in sections if section.parent_id is None],
        recent_articles=list(filled_articles.only("id", "title", "slug", "section_id", "updated_at", "section__title").order_by("-updated_at")[:6]),
        article_count=articles.filter(filled_article_filter()).distinct().count(),
    )
    return render(request, "kb/home.html", context)


def section_detail(request, slug):
    sections = catalog_sections(request.user)
    section = next((item for item in sections if item.slug == slug), None)
    if section is None:
        raise Http404
    service_sections = [item for item in sections if item.service_slug == section.service_slug and item.catalog == section.catalog]
    articles = list(visible_articles(request.user, service_sections).filter(section_id=section.pk))
    context = base_context(request, sections=service_sections, service_slug=section.service_slug, catalog=section.catalog)
    course = next((item for item in articles if item.is_course and (item.course_steps.exists() or item.course_questions.exists())), None)
    context.update(
        section=section,
        current_section=section,
        child_sections=[item for item in service_sections if item.parent_id == section.pk],
        articles=[item for item in articles if item != course],
        course=course,
        can_edit=section.pk in editable_section_ids(request.user),
    )
    return render(request, "kb/section.html", context)


def article_detail(request, slug):
    article = get_object_or_404(visible_articles(request.user), slug=slug)
    if article.is_course:
        return redirect("kb:course", slug=article.slug)
    blocks = list(article.blocks.all())
    galleries = {}
    for block in blocks:
        if block.image and block.gallery_id:
            galleries.setdefault(block.gallery_id, []).append(block)
    display_blocks = []
    displayed_galleries = set()
    for block in blocks:
        if block.image and block.gallery_id:
            if block.gallery_id in displayed_galleries:
                continue
            displayed_galleries.add(block.gallery_id)
            display_blocks.append({"block": block, "images": galleries[block.gallery_id]})
        else:
            display_blocks.append({"block": block, "images": [block] if block.image else []})
    service_slug = article.help_for_service if article.section_id is None else article.section.service_slug
    catalog = "main" if article.section_id is None else article.section.catalog
    context = base_context(request, service_slug=service_slug, catalog=catalog)
    context.update(
        article=article,
        display_blocks=display_blocks,
        attachments=list(article.attachments.all()),
        current_article=article,
        current_section=article.section if article.section_id and not article.help_for_service else None,
        can_edit=(
            article.section_id in editable_section_ids(request.user) if article.section_id else
            request.user.is_superuser or request.user.groups.filter(name=GROUP_EDITORS).exists()
        ),
    )
    return render(request, "kb/article.html", context)


def course_detail(request, slug):
    article = get_object_or_404(visible_articles(request.user), slug=slug, is_course=True)
    steps = list(article.course_steps.all())
    if not steps and not article.course_questions.exists() and not request.user.is_staff:
        raise Http404
    questions = list(article.course_questions.prefetch_related("options"))
    if article.course_shuffle_questions:
        random.shuffle(questions)
    quiz_questions = []
    for question in questions:
        options = list(question.options.all())
        if article.course_shuffle_answers:
            random.shuffle(options)
        quiz_questions.append((question, options))
    context = base_context(request, service_slug="1c", catalog="discipline")
    context.update(
        article=article,
        steps=steps,
        current_article=article,
        current_section=article.section,
        can_edit=article.section_id in editable_section_ids(request.user),
        quiz_questions=quiz_questions,
        quiz_error=request.GET.get("quiz") == "expired",
        recent_attempts=CourseAttempt.objects.filter(article=article, user=request.user).order_by("-created_at")[:5] if request.user.is_authenticated else [],
    )
    return render(request, "kb/course.html", context)


def quiz_session_key(article):
    return f"kb_quiz_started_{article.pk}"


@require_POST
def course_quiz_start(request, slug):
    article = get_object_or_404(visible_articles(request.user), slug=slug, is_course=True)
    if not article.course_questions.exists():
        raise Http404
    key = quiz_session_key(article)
    if request.POST.get("restart") == "1" or key not in request.session:
        request.session[key] = timezone.now().timestamp()
    elapsed = timezone.now().timestamp() - request.session[key]
    remaining = max(0, round(article.course_time_limit * 60 - elapsed)) if article.course_time_limit else None
    return JsonResponse({"remaining": remaining})


@require_POST
def course_quiz_submit(request, slug):
    article = get_object_or_404(visible_articles(request.user), slug=slug, is_course=True)
    questions = list(article.course_questions.prefetch_related("options"))
    if not questions:
        raise Http404
    key = quiz_session_key(article)
    started = request.session.get(key)
    if started is None:
        return redirect(f"{article.get_absolute_url()}?quiz=expired")
    if article.course_time_limit and timezone.now().timestamp() - started > article.course_time_limit * 60:
        return redirect(f"{article.get_absolute_url()}?quiz=expired")
    details = []
    correct_count = 0
    for question in questions:
        options = list(question.options.all())
        selected_raw = request.POST.getlist(f"q_{question.pk}")
        try:
            selected = {int(value) for value in selected_raw}
        except ValueError:
            return HttpResponse("Некорректный ответ.", status=400)
        valid = {option.pk for option in options}
        if not selected or not selected <= valid or (question.kind != CourseQuestion.MULTIPLE and len(selected) != 1):
            return HttpResponse("Ответьте на все вопросы.", status=400)
        right = {option.pk for option in options if option.is_correct}
        is_correct = selected == right
        correct_count += is_correct
        details.append({
            "question": question.text,
            "selected": [option.text for option in options if option.pk in selected],
            "correct": [option.text for option in options if option.pk in right],
            "explanation": question.explanation,
            "is_correct": is_correct,
        })
    del request.session[key]
    if not request.user.is_authenticated:
        return redirect("kb:course_quiz_guest_complete", slug=article.slug)
    score = round(correct_count * 100 / len(questions))
    attempt = CourseAttempt.objects.create(
        article=article, user=request.user, score=score, correct_count=correct_count,
        total_count=len(questions), passed=score >= article.course_pass_percent, answers=details,
    )
    return redirect("kb:course_quiz_result", pk=attempt.pk)


def course_quiz_guest_complete(request, slug):
    article = get_object_or_404(visible_articles(request.user), slug=slug, is_course=True)
    context = base_context(request, service_slug="1c", catalog="discipline")
    context.update(article=article, guest_complete=True)
    return render(request, "kb/course_result.html", context)


def course_quiz_result(request, pk):
    if not request.user.is_authenticated:
        raise Http404
    attempt = get_object_or_404(CourseAttempt.objects.select_related("article", "article__section"), pk=pk, user=request.user)
    if not visible_articles(request.user).filter(pk=attempt.article_id).exists():
        raise Http404
    context = base_context(request, service_slug="1c", catalog="discipline")
    context.update(article=attempt.article, attempt=attempt)
    return render(request, "kb/course_result.html", context)


def private_course_question_image(request, pk):
    question = get_object_or_404(CourseQuestion.objects.select_related("article"), pk=pk)
    if not visible_articles(request.user).filter(pk=question.article_id, is_course=True).exists() or not question.image:
        raise Http404
    return FileResponse(question.image.open("rb"), content_type=mimetypes.guess_type(question.image.name)[0] or "application/octet-stream")


def search(request):
    query = request.GET.get("q", "")[:160].strip()
    service_slug = request.GET.get("service", "1c")
    if service_slug not in SERVICE_NAMES:
        service_slug = "1c"
    context = base_context(request, service_slug=service_slug)
    section_results = search_sections(request.user, query)
    search_results = search_articles(request.user, query)
    context.update(q=query, section_results=section_results, search_results=search_results, result_count=len(section_results) + len(search_results))
    return render(request, "kb/search.html", context)


def suggest(request):
    query = request.GET.get("q", "")[:160]
    sections = search_sections(request.user, query, limit=3) if len(query.strip()) >= 2 else []
    articles = search_articles(request.user, query, limit=7 - len(sections)) if len(query.strip()) >= 2 else []
    return JsonResponse(
        {
            "results": [
                {
                    "title": section.title,
                    "section": "Раздел",
                    "summary": (rich_plain_text(section.description) if section.description_is_rich else section.description)[:160],
                    "url": reverse("kb:section", args=[section.slug]),
                }
                for section in sections
            ] + [
                {
                    "title": article.title,
                    "section": article.section.title,
                    "summary": (rich_plain_text(article.summary) if article.summary_is_rich else article.summary)[:160],
                    "url": reverse("kb:article", args=[article.slug]),
                }
                for article in articles
            ]
        }
    )


def private_file(request, pk):
    block = get_object_or_404(ContentBlock.objects.select_related("article"), pk=pk)
    if not visible_articles(request.user).filter(pk=block.article_id).exists() or not block.image:
        raise Http404
    guessed_type = mimetypes.guess_type(block.image.name)[0]
    if guessed_type not in {"image/jpeg", "image/png", "image/webp", "image/gif"}:
        raise Http404
    try:
        response = FileResponse(block.image.open("rb"), content_type=guessed_type)
    except FileNotFoundError as exc:
        raise Http404 from exc
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def private_article_image(request, pk):
    image = get_object_or_404(ArticleInlineImage.objects.select_related("article"), pk=pk)
    if not visible_articles(request.user).filter(pk=image.article_id).exists():
        raise Http404
    guessed_type = mimetypes.guess_type(image.image.name)[0]
    if guessed_type not in {"image/jpeg", "image/png", "image/webp", "image/gif"}:
        raise Http404
    try:
        response = FileResponse(image.image.open("rb"), content_type=guessed_type)
    except FileNotFoundError as exc:
        raise Http404 from exc
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def private_attachment(request, pk):
    attachment = get_object_or_404(Attachment.objects.select_related("article"), pk=pk)
    if not visible_articles(request.user).filter(pk=attachment.article_id).exists():
        raise Http404
    filename = attachment.original_filename or Path(attachment.file.name).name
    try:
        response = FileResponse(attachment.file.open("rb"), as_attachment=True, filename=filename, content_type="application/octet-stream")
    except FileNotFoundError as exc:
        raise Http404 from exc
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response


def private_video(request, pk):
    article = get_object_or_404(visible_articles(request.user), pk=pk)
    if article.network_video_path:
        try:
            path = video_path(article.network_video_path)
            video = path.open("rb")
            size = path.stat().st_size
        except (ValidationError, FileNotFoundError, OSError) as exc:
            raise Http404 from exc
        content_type = VIDEO_TYPES[path.suffix.lower()]
    elif article.featured_video_file:
        content_type = VIDEO_TYPES.get(Path(article.featured_video_file.name).suffix.lower())
        if not content_type:
            raise Http404
        try:
            video = article.featured_video_file.open("rb")
            size = article.featured_video_file.size
        except (FileNotFoundError, OSError) as exc:
            raise Http404 from exc
    else:
        raise Http404
    return stream_video(request, video, size, content_type)


def private_course_video(request, pk):
    step = get_object_or_404(CourseStep.objects.select_related("article"), pk=pk)
    if not visible_articles(request.user).filter(pk=step.article_id, is_course=True).exists():
        raise Http404
    try:
        path = video_path(step.video_path)
        video = path.open("rb")
        size = path.stat().st_size
    except (ValidationError, FileNotFoundError, OSError) as exc:
        raise Http404 from exc
    return stream_video(request, video, size, VIDEO_TYPES[path.suffix.lower()])


def stream_video(request, video, size, content_type):
    range_header = request.headers.get("Range", "")
    if not range_header:
        response = FileResponse(video, content_type=content_type)
        response["Accept-Ranges"] = "bytes"
    else:
        match = re.fullmatch(r"bytes=(\d*)-(\d*)", range_header)
        if not match or not any(match.groups()):
            video.close()
            response = HttpResponse(status=416)
            response["Content-Range"] = f"bytes */{size}"
            return response
        start_text, end_text = match.groups()
        if start_text:
            start = int(start_text)
            end = min(int(end_text), size - 1) if end_text else size - 1
        else:
            suffix = int(end_text)
            start = max(0, size - suffix)
            end = size - 1
        if start >= size or start > end or (not start_text and suffix == 0):
            video.close()
            response = HttpResponse(status=416)
            response["Content-Range"] = f"bytes */{size}"
            return response

        def chunks():
            try:
                video.seek(start)
                remaining = end - start + 1
                while remaining:
                    data = video.read(min(65536, remaining))
                    if not data:
                        break
                    remaining -= len(data)
                    yield data
            finally:
                video.close()

        response = StreamingHttpResponse(chunks(), status=206, content_type=content_type)
        response["Content-Range"] = f"bytes {start}-{end}/{size}"
        response["Content-Length"] = str(end - start + 1)
        response["Accept-Ranges"] = "bytes"
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    return response
