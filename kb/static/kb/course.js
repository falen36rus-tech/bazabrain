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
    if (index === panels.length - 1) root.dispatchEvent(new Event('course:quiz-open'));
    if (index > 0) root.scrollIntoView({behavior: 'smooth', block: 'start'});
  }
  previous.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => show(current + 1));
  buttons.forEach((button, i) => button.addEventListener('click', () => show(i)));
  show(0);
  const form = root.querySelector('[data-quiz]');
  if (!form) return;
  const questions = [...form.querySelectorAll('[data-quiz-question]')];
  const quizPrevious = form.querySelector('[data-quiz-prev]');
  const quizNext = form.querySelector('[data-quiz-next]');
  const quizSubmit = form.querySelector('[data-quiz-submit]');
  const quizError = form.querySelector('[data-quiz-error]');
  const quizCounter = form.querySelector('[data-quiz-counter]');
  const timer = form.querySelector('[data-quiz-timer]');
  const expired = root.querySelector('[data-quiz-expired]');
  const restart = root.querySelector('[data-quiz-restart]');
  const csrf = form.querySelector('[name=csrfmiddlewaretoken]').value;
  let questionIndex = 0;
  let deadline = null;
  let tickInterval = null;
  let started = false;
  const intro = root.querySelector('[data-quiz-intro]');
  root.querySelector('[data-quiz-begin]')?.addEventListener('click', () => startQuiz());
  function showQuestion(index) {
    questionIndex = index;
    questions.forEach((question, i) => { question.hidden = i !== index; });
    quizPrevious.hidden = index === 0;
    quizNext.hidden = index === questions.length - 1;
    quizSubmit.hidden = index !== questions.length - 1;
    quizCounter.textContent = `Вопрос ${index + 1} из ${questions.length}`;
    quizError.hidden = true;
  }
  function answered(index) {
    return !!questions[index].querySelector('input:checked');
  }
  function showExpired() {
    clearInterval(tickInterval);
    form.hidden = true;
    expired.hidden = false;
  }
  function tick() {
    if (deadline === null) return;
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    timer.textContent = `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`;
    if (!remaining) showExpired();
  }
  async function startQuiz(reset = false) {
    try {
      const payload = new URLSearchParams();
      if (reset) payload.set('restart', '1');
      const response = await fetch(form.dataset.startUrl, {
        method: 'POST', credentials: 'same-origin',
        headers: {'X-CSRFToken': csrf, 'Content-Type': 'application/x-www-form-urlencoded'},
        body: payload,
      });
      if (!response.ok) throw new Error('start failed');
      const data = await response.json();
      started = true;
      if (intro) intro.hidden = true;
      if (data.remaining === 0) return showExpired();
      form.hidden = false;
      expired.hidden = true;
      if (data.remaining !== null) {
        deadline = Date.now() + data.remaining * 1000;
        clearInterval(tickInterval);
        tick();
        tickInterval = setInterval(tick, 1000);
      }
      if (reset) {
        form.reset();
        showQuestion(0);
      }
    } catch (error) {
      form.hidden = true;
      expired.hidden = false;
      expired.querySelector('p').textContent = 'Не удалось начать тест. Проверьте соединение и попробуйте снова.';
    }
  }
  root.addEventListener('course:quiz-open', () => { if (!started && !intro) startQuiz(); });
  restart.addEventListener('click', () => startQuiz(true));
  quizPrevious.addEventListener('click', () => showQuestion(questionIndex - 1));
  quizNext.addEventListener('click', () => {
    if (!answered(questionIndex)) { quizError.hidden = false; return; }
    showQuestion(questionIndex + 1);
  });
  form.addEventListener('submit', event => {
    const unanswered = questions.findIndex((_, index) => !answered(index));
    if (unanswered !== -1) {
      event.preventDefault();
      showQuestion(unanswered);
      quizError.hidden = false;
    }
  });
  showQuestion(0);
  if (new URLSearchParams(location.search).get('quiz') === 'expired') show(panels.length - 1);
});
