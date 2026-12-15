document.addEventListener('DOMContentLoaded', () => {
  const language = document.getElementById('site-language');
  const theme = document.getElementById('site-theme');
  const note = document.getElementById('locale-preview-note');
  const storedLanguage = localStorage.getItem('kb-language') || 'ru';
  const storedTheme = localStorage.getItem('kb-theme') || 'light';
  const today = new Date();
  if (!(today.getMonth() === 11 || (today.getMonth() === 0 && today.getDate() <= 15))) {
    document.querySelectorAll('.holiday-mark, .santa-hat').forEach(mark => { mark.hidden = true; });
  }
  const labels = {
    ru: {directory:'Корпоративный справочник', note:''},
    en: {directory:'Corporate knowledge base', note:'Language switch preview: article translation will be connected later. The selected language is saved on this device.'},
    zh: {directory:'企业知识库', note:'语言切换预览：文章翻译功能稍后接入。所选语言已保存在此设备上。'}
  };
  function applyLanguage(value) {
    const lang = labels[value] ? value : 'ru';
    language.value = lang;
    localStorage.setItem('kb-language', lang);
    document.querySelectorAll('[data-i18n="directory"]').forEach(item => {item.textContent = labels[lang].directory;});
    note.textContent = labels[lang].note;
    note.hidden = lang === 'ru';
  }
  function applyTheme(value) {
    const dark = value === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    theme.setAttribute('aria-label', dark ? 'Включить светлую тему' : 'Включить тёмную тему');
    theme.title = theme.getAttribute('aria-label');
    theme.textContent = dark ? '☀' : '◐';
    localStorage.setItem('kb-theme', dark ? 'dark' : 'light');
  }
  language.addEventListener('change', () => applyLanguage(language.value));
  theme.addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
  applyLanguage(storedLanguage);
  applyTheme(storedTheme);
});
