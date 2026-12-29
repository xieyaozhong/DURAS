(() => {
  'use strict';

  const cover = document.querySelector('.cover');
  const frames = cover.querySelectorAll('.scenes img');
  const captions = cover.querySelectorAll('.scene-copy');
  const controls = cover.querySelector('.controls');
  const counter = controls.querySelector('.counter span');
  let index = 0;

  function advance(step) {
    frames[index].classList.remove('current');
    captions[index].hidden = true;
    index = (index + step + frames.length) % frames.length;
    frames[index].classList.add('current');
    captions[index].hidden = false;
    counter.textContent = String(index + 1).padStart(2, '0');
    controls.style.setProperty('--offset', index * 100 + '%');
  }

  controls.hidden = false;
  controls.querySelector('.prev').onclick = () => advance(-1);
  controls.querySelector('.next').onclick = () => advance(1);
  controls.onkeydown = event => {
    if (event.key === 'ArrowLeft') advance(-1);
    if (event.key === 'ArrowRight') advance(1);
  };
  let start;
  cover.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, {passive: true});
  cover.addEventListener('touchend', event => {
    if (!start || event.target.closest('nav')) return;
    const dx = event.changedTouches[0].clientX - start.clientX;
    const dy = event.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(55, 2 * Math.abs(dy))) advance(dx < 0 ? 1 : -1);
    start = null;
  });

  const locale = document.querySelector('.locale');
  const langControl = locale.querySelector('summary');
  const strings = document.querySelectorAll('[data-cn]');
  strings.forEach(node => { node.dataset.tw = node.textContent; });

  const localLinks = document.querySelectorAll('[data-alternate]');
  localLinks.forEach(link => { link.dataset.default = link.getAttribute('href'); });
  function setLanguage(lang) {
    const cn = lang === 'zh-Hans';
    document.documentElement.lang = lang;
    localLinks.forEach(link => { link.href = cn ? link.dataset.alternate : link.dataset.default; });
    strings.forEach(node => { node.textContent = cn ? node.dataset.cn : node.dataset.tw; });
    locale.querySelectorAll('button').forEach(button => button.setAttribute('aria-pressed', button.lang === lang));
    langControl.setAttribute('aria-label', cn ? '切换语言，当前为简体中文' : '切換語言，目前為繁體中文');
    document.querySelector('.story').href = cn ? 'our-story/zh-cn.html' : 'our-story/';
    document.querySelector('.menu').title = cn ? '台湾 11 月生豆展场豆单' : '台灣 11 月生豆展場豆單';
    controls.querySelector('.prev').ariaLabel = cn ? '上一张' : '上一張';
    controls.querySelector('.next').ariaLabel = cn ? '下一张' : '下一張';
  }
  locale.hidden = false;
  setLanguage(document.documentElement.lang);
  locale.querySelectorAll('button').forEach(button => {
    button.onclick = () => {
      setLanguage(button.lang);
      locale.open = false;
      langControl.focus();
    };
  });
  document.addEventListener('click', e => {
    if (!locale.contains(e.target)) locale.open = false;
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && locale.open) {
      locale.open = false;
      langControl.focus();
    }
  });
})();
