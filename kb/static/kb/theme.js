(() => {
  const html = document.documentElement;
  const read = key => { try { return localStorage.getItem('kb-' + key); } catch { return null; } };
  const save = (key, value) => { try { localStorage.setItem('kb-' + key, value); } catch {} };
  let mode = ['on','off'].includes(read('season')) ? read('season') : 'auto';
  let snow = read('snow') !== 'off';
  let midnight;
  html.dataset.theme = read('theme') === 'dark' ? 'dark' : 'light';
  function refresh() {
    const now = new Date();
    const m = now.getMonth();
    const winter = mode === 'on' || (mode === 'auto' && (m === 11 || (m === 0 && now.getDate() <= 14)));
    html.dataset.winter = String(winter);
    html.dataset.snow = String(snow && winter);
    html.toggleAttribute('data-paused', document.hidden);
    const greeting = document.getElementById('greeting');
    if (greeting) greeting.textContent = 'С Новым ' + (now.getFullYear() + Number(m > 0)) + ' годом!';
    document.dispatchEvent(new Event('designchange'));
    clearTimeout(midnight);
    midnight = setTimeout(refresh, new Date(now.getFullYear(), m, now.getDate()+1) - now + 50);
  }
  refresh();
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('DOMContentLoaded', () => {
    const language = document.getElementById('site-language');
    if (!language) return;
    const note = document.getElementById('locale-preview-note');
    const panel = document.querySelector('.appearance');
    const theme = document.getElementById('site-theme');
    const season = document.getElementById('season');
    const flakes = document.getElementById('snow');
    theme.value = html.dataset.theme;
    season.value = mode;
    flakes.checked = snow;
    panel.addEventListener('change', () => {
      html.dataset.theme = theme.value;
      mode = season.value;
      snow = flakes.checked;
      save('theme', theme.value);
      save('season', mode);
      save('snow', snow ? 'on' : 'off');
      refresh();
    });
    document.addEventListener('click', event => { if (!panel.contains(event.target)) panel.open = false; });
    panel.addEventListener('keydown', event => {
      if (event.key === 'Escape') { panel.open = false; panel.querySelector('summary').focus(); }
    });
    const labels = {
      ru: {directory:'Корпоративный справочник', note:''},
      en: {directory:'Corporate knowledge base', note:'Language switch preview: article translation will be connected later. The selected language is saved on this device.'},
      zh: {directory:'企业知识库', note:'语言切换预览：文章翻译功能稍后接入。所选语言已保存在此设备上。'}
    };
    function applyLanguage(value) {
      const lang = labels[value] ? value : 'ru';
      language.value = lang;
      save('language', lang);
      document.querySelectorAll('[data-i18n="directory"]').forEach(item => {item.textContent = labels[lang].directory;});
      note.textContent = labels[lang].note;
      note.hidden = lang === 'ru';
    }

    language.addEventListener('change', () => applyLanguage(language.value));
    applyLanguage(read('language') || 'ru');
    refresh();
  });
})();
