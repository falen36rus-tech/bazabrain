document.addEventListener('DOMContentLoaded', () => {
  const root = document.querySelector('[data-course]');
  if (!root) return;
  const panels = [...root.querySelectorAll('[data-course-panel]')];
  const buttons = [...root.querySelectorAll('[data-course-step]')];
  const previous = root.querySelector('[data-course-prev]');
  const next = root.querySelector('[data-course-next]');
  const counter = root.querySelector('[data-course-counter]');
  const progress = root.querySelector('[data-course-progress]');
  let current = 0;
  function show(index) {
    if (index < 0 || index >= panels.length) return;
    panels[current].querySelectorAll('video').forEach(video => video.pause());
    current = index;
    panels.forEach((panel, i) => { panel.hidden = i !== index; });
    buttons.forEach((button, i) => {
      button.classList.toggle('is-current', i === index);
      if (i === index) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    });
    previous.disabled = index === 0;
    next.hidden = index === panels.length - 1;
    next.textContent = index === panels.length - 2 ? 'К проверке знаний →' : 'Следующее видео →';
    counter.textContent = 'Этап ' + (index + 1) + ' из ' + panels.length;
    progress.style.width = ((index + 1) / panels.length * 100) + '%';
    if (index > 0) root.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
  show(0);
});
