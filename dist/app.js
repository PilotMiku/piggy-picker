(() => {
  'use strict';

  const FIXED_RESULT = '漫水桥';
  const regularNames = [FIXED_RESULT, '免税区', '莫生气', '美食庆'];
  const surnames = [...'陈林李王张刘赵周许徐何沈顾陆叶宋夏江苏唐'];
  const givenNames = ['知夏', '沐阳', '予安', '星野', '一诺', '思雨', '可欣', '子墨', '清禾', '语桐', '乐言', '以宁', '嘉宁', '明轩', '书瑶', '初晴', '望舒', '云舟', '安然', '小满'];
  const picker = document.querySelector('.picker');
  const displayName = document.getElementById('display-name');
  const drawLabel = document.getElementById('draw-label');
  const button = document.getElementById('draw-button');
  const buttonLabel = document.getElementById('button-label');
  const buttonIcon = document.getElementById('button-icon');
  const hint = document.getElementById('keyboard-hint');
  const announcement = document.getElementById('announcement');
  const list = document.getElementById('candidate-list');
  const fill = document.getElementById('progress-fill');
  const confetti = document.getElementById('confetti');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let state = 'idle';
  let candidates = [];
  let animationFrame = 0;
  let unlockTimer = 0;
  let confettiTimer = 0;
  let startTime = 0;
  let lastFlash = 0;
  let lastIndex = -1;
  let duration = 3000;

  function randomItem(items) {
    return items[Math.floor(Math.random() * items.length)];
  }

  function generateCandidates() {
    const names = new Set(regularNames);
    while (names.size < 12) {
      names.add(randomItem(surnames) + randomItem(givenNames));
    }
    candidates = [...names];
    const fragment = document.createDocumentFragment();
    candidates.forEach((name) => {
      const item = document.createElement('li');
      item.textContent = name;
      fragment.appendChild(item);
    });
    list.replaceChildren(fragment);
    document.getElementById('candidate-count').textContent = `${candidates.length} 位可爱选手已就位`;
  }

  function highlight(index, isWinner = false) {
    [...list.children].forEach((item, itemIndex) => {
      item.classList.toggle('active', itemIndex === index && !isWinner);
      item.classList.toggle('winner', itemIndex === index && isWinner);
    });
  }

  function flashName() {
    // The rolling names are decoration; finishDraw owns the final result.
    let index = Math.floor(Math.random() * candidates.length);
    if (index === lastIndex) index = (index + 1) % candidates.length;
    lastIndex = index;
    displayName.textContent = candidates[index];
    highlight(index);
  }

  function celebrate() {
    clearTimeout(confettiTimer);
    confetti.replaceChildren();
    if (reducedMotion.matches) return;
    const colors = ['#ffd88a', '#ffe9bd', '#ff8fb0', '#f6b26b', '#d9b8ff', '#ffb3c7', '#9be3c0', '#f9e6c8'];
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < 44; index += 1) {
      const piece = document.createElement('i');
      piece.className = 'confetti-piece';
      piece.style.backgroundColor = colors[index % colors.length];
      piece.style.setProperty('--x', `${(Math.random() - 0.5) * 780}px`);
      piece.style.setProperty('--y', `${(Math.random() - 0.62) * 460}px`);
      piece.style.setProperty('--r', `${Math.random() * 900 - 450}deg`);
      piece.style.animationDelay = `${Math.random() * 0.16}s`;
      fragment.appendChild(piece);
    }
    confetti.appendChild(fragment);
    confettiTimer = window.setTimeout(() => confetti.replaceChildren(), 2000);
  }

  function finishDraw() {
    if (state !== 'running') return;
    state = 'result';
    window.cancelAnimationFrame(animationFrame);
    window.clearTimeout(unlockTimer);
    picker.dataset.state = state;
    displayName.textContent = FIXED_RESULT;
    highlight(candidates.indexOf(FIXED_RESULT), true);
    fill.style.width = '100%';
    drawLabel.textContent = '今日猪猪，非你莫属！';
    buttonLabel.textContent = '再抽一只';
    buttonIcon.textContent = '↻';
    button.disabled = false;
    button.setAttribute('aria-label', '再抽一次');
    hint.replaceChildren();
    const key = document.createElement('kbd');
    key.textContent = '空格';
    hint.append(key, ' 再玩一次 · 可爱值得反复确认');
    announcement.textContent = `今日天选猪猪是：${FIXED_RESULT}！可以点击再抽一次。`;
    celebrate();
  }

  function animate(now) {
    if (state !== 'running') return;
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    fill.style.width = `${progress * 100}%`;
    if (progress >= 1) {
      finishDraw();
      return;
    }
    // Slow down near the end; avoid all flashing when reduced motion is enabled.
    if (!reducedMotion.matches && now - lastFlash > 65 + progress ** 3 * 170) {
      flashName();
      lastFlash = now;
    }
    animationFrame = window.requestAnimationFrame(animate);
  }

  function startDraw() {
    if (state === 'running') return;
    state = 'running';
    picker.dataset.state = state;
    generateCandidates();
    clearTimeout(confettiTimer);
    confetti.replaceChildren();
    fill.style.width = '0%';
    drawLabel.textContent = '猪猪雷达正在努力搜索中…';
    buttonLabel.textContent = '就现在，停！';
    buttonIcon.textContent = '■';
    button.setAttribute('aria-label', '停止抽取并揭晓结果');
    hint.textContent = '约 3 秒自动揭晓 · 也可点击按钮或按空格停止';
    announcement.textContent = '正在抽取今日猪猪，稍后自动揭晓，也可以停止抽取。';
    button.disabled = true;
    unlockTimer = window.setTimeout(() => {
      if (state === 'running') button.disabled = false;
    }, 300);
    duration = reducedMotion.matches ? 800 : 3000;
    startTime = performance.now();
    lastFlash = startTime;
    lastIndex = -1;
    if (reducedMotion.matches) displayName.textContent = '寻找猪猪中';
    else flashName();
    animationFrame = window.requestAnimationFrame(animate);
  }

  function activate() {
    if (button.disabled) return;
    if (state === 'running') finishDraw();
    else startDraw();
  }

  button.addEventListener('click', activate);
  document.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    const target = event.target;
    if (target instanceof Element && (target.closest('a, input, textarea, select, [contenteditable="true"]') || (target.closest('button') && target !== button))) return;
    // Handle the focused button here too, preventing its native space-click twice.
    event.preventDefault();
    activate();
  });
  // A background tab still reveals the completed result when the visitor returns.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state === 'running' && performance.now() - startTime >= duration) finishDraw();
  });

  generateCandidates();
})();
