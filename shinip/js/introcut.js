/* 인트로 컷신 재생기 (data/introcuts.js 의 설정을 그린다).
   허브(index (1).html)와 게임(shinip/) 양쪽에서 쓰므로 R01에 기대지 않는 독립 모듈이다.

   쓰는 법:
     IntroCut.play({ cuts: INTRO_CUTS.part1, base: 'shinip/assets/img/intro/',
                     onDone: fn, onSkip: fn, endButton: true });

   조작: 클릭·스페이스·→ = 다음 컷 / ESC·[건너뛰기] = 통째로 건너뛰기
   기기의 '동작 줄이기'가 켜져 있으면 확대·이동·글리치·흔들림을 끄고 단순 페이드만 쓴다. */
window.IntroCut = (function () {
  'use strict';

  var C = window.INTRO_CUTS;

  /* 연출 줄이기 — 허브 설정(remnant.global.settings.reduced)이 먼저, 없으면 기기(OS) 설정을 따른다.
     켜져 있으면 확대·이동·글리치·흔들림을 모두 끄고 단순 페이드만 쓴다 */
  var REDUCE = (function () {
    try {
      var g = JSON.parse(localStorage.getItem('remnant.global') || '{}');
      if (g.settings && typeof g.settings.reduced === 'boolean') return g.settings.reduced;
    } catch (e) { /* 저장 칸을 못 읽으면 기기 설정으로 */ }
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  })();
  var webp = null;

  function canWebp() {                                  // 한 번만 확인하고 기억한다
    if (webp === null) {
      try { webp = document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0; }
      catch (e) { webp = false; }
    }
    return webp;
  }
  function srcOf(base, file) { return base + file + (canWebp() ? '.webp' : '.jpg'); }

  function el(tag, cls, parent) {
    var d = document.createElement(tag);
    if (cls) d.className = cls;
    if (parent) parent.appendChild(d);
    return d;
  }

  /* 쓸 그림을 모두 받아 둔다. 실패해도 멈추지 않는다 (그 컷만 비어 보인다) */
  function preload(list) {
    return Promise.all(list.map(function (src) {
      return new Promise(function (ok) {
        var i = new Image();
        i.onload = i.onerror = function () { ok(); };
        i.src = src;
      });
    }));
  }

  /* 컷 하나 = 흐린 배경(ic-fill) + 컷 전체가 보이는 본 그림(ic-frame > img).
     본 그림은 '잘라 보여주기'다. 그림 파일은 건드리지 않는다. */
  function buildShot(shot, base) {
    var f = C.files[shot.file];
    var h = shot.y1 - shot.y0 + 1;
    var src = srcOf(base, shot.file);

    var wrap = el('div', 'ic-shot');
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', shot.alt);         // 그림 속 자막을 낭독기에 전달

    var fill = el('div', 'ic-fill', wrap);             // 남는 여백을 채우는 확대·흐림 배경
    fill.style.backgroundImage = 'url("' + src + '")';
    fill.style.backgroundPosition = '50% ' + ((shot.y0 + h / 2) / f.h * 100).toFixed(2) + '%';

    var stage = el('div', 'ic-stage', wrap);
    var frame = el('div', 'ic-frame', stage);
    frame.style.setProperty('--arn', (f.w / h).toFixed(5));   // 가로세로비 (contain 계산용)
    frame.style.aspectRatio = f.w + ' / ' + h;

    var img = el('img', 'ic-img', frame);
    img.src = src;
    img.alt = '';
    img.draggable = false;
    img.style.height = (f.h / h * 100).toFixed(4) + '%';      // 파일 전체 높이를 컷 높이 기준으로
    img.style.top = (-shot.y0 / h * 100).toFixed(4) + '%';    // 컷 시작 위치만큼 끌어올린다

    if (shot.fx && !REDUCE) frame.classList.add('fx-' + shot.fx);
    return wrap;
  }

  function play(opts) {
    opts = opts || {};
    var ids = opts.cuts || C.part1;
    var base = opts.base || C.base;
    var shots = C.shots.filter(function (s) { return ids.indexOf(s.id) >= 0; });
    if (!shots.length) { if (opts.onDone) opts.onDone(); return; }

    var root = el('div', 'ic-root' + (REDUCE ? ' ic-reduce' : ''));
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '인트로 영상');
    document.body.appendChild(root);
    document.documentElement.classList.add('ic-lock');

    var load = el('p', 'ic-load', root);
    load.textContent = C.ui.loading;

    var cur = -1, timer = 0, done = false, nodes = [], goBtn = null, goReady = false;

    function setVH() { root.style.setProperty('--ic-h', root.clientHeight + 'px'); }
    setVH();
    window.addEventListener('resize', setVH);

    function clear() { if (timer) { clearTimeout(timer); timer = 0; } }

    function finish(skipped) {
      if (done) return;
      done = true;
      clear();
      window.removeEventListener('resize', setVH);
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('ic-lock');
      root.classList.add('ic-out');                    // 0.45초 뒤 사라진다
      setTimeout(function () { if (root.parentNode) root.parentNode.removeChild(root); }, 460);
      var fn = (skipped && opts.onSkip) || opts.onDone;
      if (fn) fn();
    }

    function armHold(shot) {
      clear();
      if (shot.hold > 0) { timer = setTimeout(next, shot.hold); return; }
      timer = setTimeout(function () {                 // 마지막 컷: 1초 뒤 [출근하기]
        goReady = true;
        if (goBtn) goBtn.classList.add('on');
      }, 1000);
    }

    function show(i) {
      var prev = cur, shot = shots[i], node = nodes[i];
      cur = i;
      dots.forEach(function (d, k) { d.classList.toggle('on', k <= i); });

      var mode = REDUCE ? 'cross' : (shot.trans || 'cross');
      var frame = node.querySelector('.ic-frame');

      function enter(ms) {
        root.style.setProperty('--ic-t', ms + 'ms');
        if (frame && frame.className.indexOf('fx-') >= 0) {   // 효과를 처음부터 다시
          var c = frame.className; frame.className = ''; void frame.offsetWidth; frame.className = c;
        }
        node.classList.add('is-on');
        armHold(shot);
      }

      if (mode === 'glitch') {
        root.classList.add('ic-glitching');
        setTimeout(function () { root.classList.remove('ic-glitching'); }, 420);
        if (prev >= 0) { root.style.setProperty('--ic-t', '0ms'); nodes[prev].classList.remove('is-on'); }
        enter(0);
        return;
      }
      if (mode === 'black' && prev >= 0) {              // 암전을 거쳐 넘어간다
        root.style.setProperty('--ic-t', '340ms');
        nodes[prev].classList.remove('is-on');
        clear();
        timer = setTimeout(function () { enter(560); }, 360);
        return;
      }
      if (prev >= 0) { root.style.setProperty('--ic-t', '800ms'); nodes[prev].classList.remove('is-on'); }
      enter(prev < 0 ? 1200 : 800);                     // 첫 컷은 검은 화면에서 천천히
    }

    function next() {
      if (done) return;
      if (cur >= shots.length - 1) { if (goReady) finish(false); return; }
      show(cur + 1);
    }

    function onKey(e) {
      if (done) return;
      if (e.key === 'Escape') { e.preventDefault(); finish(true); return; }
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault(); next();
      }
    }

    /* ---- 조작 UI ---- */
    var skip = el('button', 'ic-skip', root);
    skip.type = 'button';
    skip.textContent = C.ui.skip;
    skip.addEventListener('click', function (e) { e.stopPropagation(); finish(true); });

    var bar = el('div', 'ic-dots', root);
    bar.setAttribute('aria-hidden', 'true');
    var dots = shots.map(function () { return el('i', 'ic-dot', bar); });

    if (opts.endButton) {
      goBtn = el('button', 'ic-go', root);
      goBtn.type = 'button';
      goBtn.textContent = C.ui.go;
      goBtn.addEventListener('click', function (e) { e.stopPropagation(); finish(false); });
    }

    root.addEventListener('click', function () { next(); });
    document.addEventListener('keydown', onKey, true);

    preload(shots.map(function (s) { return srcOf(base, s.file); })).then(function () {
      if (done) return;
      if (load.parentNode) load.parentNode.removeChild(load);
      nodes = shots.map(function (s) { var n = buildShot(s, base); root.insertBefore(n, skip); return n; });
      show(0);
    });

    return { skip: function () { finish(true); } };
  }

  return { play: play, reduced: REDUCE };
})();
