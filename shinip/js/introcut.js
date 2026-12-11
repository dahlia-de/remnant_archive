/* 인트로 컷신 재생기 — data/introcuts.js 의 설정을 그대로 화면에 그린다.
   허브(index (1).html)와 게임(shinip/) 양쪽에서 쓰므로 R01에 기대지 않는 독립 모듈이다.

   쓰는 법:
     IntroCut.play({ cuts: INTRO_CUTS.part1, base: 'shinip/assets/img/intro/',
                     onDone: fn, onSkip: fn, endButton: true });

   조작: 클릭·스페이스·→ = 다음 컷 / ← = 앞 컷 / ESC·[건너뛰기] = 통째로 건너뛰기
   주소 끝에 ?introdev=1 을 붙이면 왼쪽 아래에 컷 이름·시간이 뜬다 (연출 다듬기용).
   기기의 '동작 줄이기'가 켜져 있으면 카메라·글리치·흔들림을 끄고 단순 페이드만 쓴다.

   ※ 연출 숫자는 전부 data/introcuts.js 에 있다. 이 파일은 그 숫자를 읽어 쓰는 틀이다. */
window.IntroCut = (function () {
  'use strict';

  var C = window.INTRO_CUTS;

  /* 연출 줄이기 — 허브 설정(remnant.global.settings.reduced)이 먼저, 없으면 기기(OS) 설정을 따른다 */
  var REDUCE = (function () {
    try {
      var g = JSON.parse(localStorage.getItem('remnant.global') || '{}');
      if (g.settings && typeof g.settings.reduced === 'boolean') return g.settings.reduced;
    } catch (e) { /* 저장 칸을 못 읽으면 기기 설정으로 */ }
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  })();

  /* 자막 방식 — 'text'(기본) = 박스 없는 글자 자막 / 'box' = 예전 대사 PNG(c01~c08) */
  var TEXT_CAP = C.capStyle !== 'box';

  var DEV = (function () {
    try { return location.search.indexOf('introdev=1') >= 0; } catch (e) { return false; }
  })();

  var EASE = {
    slow: 'cubic-bezier(.16,.68,.26,1)',
    linear: 'linear',
    in: 'cubic-bezier(.42,0,.72,.52)',
    snap: 'cubic-bezier(.12,.86,.2,1)'
  };

  var webp = null;
  function canWebp() {                                  // 한 번만 확인하고 기억한다
    if (webp === null) {
      try { webp = document.createElement('canvas').toDataURL('image/webp').indexOf('data:image/webp') === 0; }
      catch (e) { webp = false; }
    }
    return webp;
  }
  function artSrc(base, name) { return base + name + (canWebp() ? '.webp' : '.jpg'); }
  function capSrc(base, n) {
    return base + 'c' + (n < 10 ? '0' : '') + n + (canWebp() ? '.webp' : '.png');
  }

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

  /* 컷 하나를 만든다.
       .ic-shot  ─ 켜고 끄는 껍데기. 흔들림(shake)은 여기에 건다
         .ic-bg   흐린 배경 (fit:contain 일 때 남는 자리를 메운다)
         .ic-cam  카메라. 여기에만 확대·이동 애니메이션이 걸린다
           img.ic-art      그림
           .ic-rgb         색 어긋남(글리치)용 같은 그림 복사본 2장
         .ic-layer         컷 전용 효과 (빛먼지·네온·적색경보…)
         .ic-cap           자막 (카메라와 따로 움직인다)                              */
  function buildShot(shot, base) {
    var src = artSrc(base, shot.img);
    var fit = shot.fit || 'cover';

    var wrap = el('div', 'ic-shot ic-fit-' + fit);
    wrap.setAttribute('role', 'img');
    wrap.setAttribute('aria-label', shot.alt || '');

    if (fit === 'contain') {                    // 남는 자리를 같은 그림으로 메운다
      var bg = el('div', 'ic-bg', wrap);
      bg.style.backgroundImage = 'url("' + src + '")';
    }

    var cam = el('div', 'ic-cam', wrap);
    var c = shot.cam || {};
    var a = c.from || {}, b = c.to || {};
    if (!REDUCE) {
      cam.style.setProperty('--s0', a.s == null ? 1 : a.s);
      cam.style.setProperty('--x0', (a.x || 0) + '%');
      cam.style.setProperty('--y0', (a.y || 0) + '%');
      cam.style.setProperty('--s1', b.s == null ? 1 : b.s);
      cam.style.setProperty('--x1', (b.x || 0) + '%');
      cam.style.setProperty('--y1', (b.y || 0) + '%');
      cam.style.setProperty('--camdur', (c.dur || (shot.hold > 0 ? shot.hold + 1200 : 12000)) + 'ms');
      cam.style.setProperty('--camease', EASE[c.ease] || EASE.slow);
      cam.classList.add('ic-cam-on');
    }

    var img = el('img', 'ic-art', cam);
    img.src = src; img.alt = ''; img.draggable = false;

    var fx = (!REDUCE && shot.fx) || [];
    function has(name) { return fx.indexOf(name) >= 0; }

    if (has('rgb')) {                            // 같은 그림을 빨강·청록으로 겹쳐 어긋나게
      ['r', 'b'].forEach(function (ch) {
        var g = el('img', 'ic-rgb ic-rgb-' + ch, cam);
        g.src = src; g.alt = ''; g.draggable = false;
      });
      wrap.classList.add('has-rgb');
    }

    fx.forEach(function (name) {
      if (name === 'rgb') return;                // 위에서 따로 처리
      if (name === 'shake') { wrap.classList.add('fx-shake'); return; }
      if (name === 'focus') { cam.classList.add('fx-focus'); return; }
      el('div', 'ic-layer fx-' + name, wrap);
    });

    if (shot.cap && TEXT_CAP) {                  // 자막(글자형) — 박스 없이 그림 위에 바로 얹는다
      var q = shot.cap;
      var pos = q.pos || 'bottom';
      var mode = q['in'] || 'fade';
      if (mode !== 'type' && mode !== 'rise') mode = 'fade';
      var at = (q.at == null ? 1600 : q.at) + 'ms';

      var shade = el('div', 'ic-shade ic-shade-' + pos, wrap);   // 글자 뒤만 살짝 어둡게
      shade.style.setProperty('--capat', at);

      var sub = el('p', 'ic-sub ic-sub-' + pos + ' ic-in-' + mode, wrap);
      sub.style.setProperty('--capy', ((q.y == null ? 0.11 : q.y) * 100).toFixed(2) + '%');
      sub.style.setProperty('--capat', at);
      var t = el('span', 'ic-sub-t', sub);
      var line = q.text || shot.alt || '';
      if (mode === 'type') {                     // 한 글자씩 찍힌다 + 깜빡이는 커서
        Array.prototype.forEach.call(line, function (ch, k) {
          var s = el('span', 'ic-ch', t);
          s.textContent = ch;
          s.style.setProperty('--i', k);
        });
        el('span', 'ic-caret', t);
      } else {
        t.textContent = line;
      }
    } else if (shot.cap) {                       // 자막(박스 그림형) — capStyle:'box' 일 때만
      var p = shot.cap;
      var box = el('div', 'ic-cap ic-cap-' + (p.in || 'fade'), wrap);
      var scale = C.capScale == null ? 1 : C.capScale;      // 자막 박스 전체 크기 배율
      box.style.setProperty('--capw', ((p.w || 0.7) * scale).toFixed(4));
      box.style.setProperty('--capy', ((p.y == null ? 0.13 : p.y) * 100).toFixed(2) + '%');
      box.style.setProperty('--capat', (p.at == null ? 1000 : p.at) + 'ms');
      var ci = el('img', '', box);
      ci.src = capSrc(base, p.n); ci.alt = ''; ci.draggable = false;
    }

    return wrap;
  }

  function play(opts) {
    opts = opts || {};
    var ids = opts.cuts || C.part1;
    var base = opts.base || C.base;
    var shots = C.shots.filter(function (s) { return ids.indexOf(s.id) >= 0; });
    if (!shots.length) { if (opts.onDone) opts.onDone(); return; }

    var look = C.look || {};
    var root = el('div', 'ic-root' + (REDUCE ? ' ic-reduce' : ''));
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', '인트로 영상');
    root.style.setProperty('--lk-grain', REDUCE ? 0 : (look.grain || 0));
    root.style.setProperty('--lk-scan', look.scan || 0);
    root.style.setProperty('--lk-vig', look.vignette || 0);
    root.style.setProperty('--lk-scope', ((look.scope || 0) * 100).toFixed(2) + '%');
    root.style.setProperty('--lk-chroma', REDUCE ? 0 : (look.chroma || 0));
    document.body.appendChild(root);
    document.documentElement.classList.add('ic-lock');

    var load = el('p', 'ic-load', root);
    load.textContent = C.ui.loading;

    var cur = -1, timer = 0, done = false, nodes = [], goBtn = null, goReady = false;
    var t0 = 0, devBox = null, devTimer = 0;

    function clear() { if (timer) { clearTimeout(timer); timer = 0; } }

    function finish(skipped) {
      if (done) return;
      done = true;
      clear();
      if (devTimer) { clearInterval(devTimer); devTimer = 0; }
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

    /* 마지막 컷에서 다음으로 넘어가도 되는가
       멈추는 컷(hold:0 — 2부 끝 로고)에서만 [출근하기]가 나타난 뒤부터 넘어간다.
       그 밖에는 언제든 바로 넘어간다 — 1부 마지막 컷(「나는 그 회사에 입사했다.」)에서
       클릭·스페이스·→ 를 누르면 기다리지 않고 곧장 다음 화면으로 간다. */
    function canLeave() {
      var last = shots[shots.length - 1];
      return (goBtn && !(last.hold > 0)) ? goReady : true;
    }

    /* 애니메이션을 처음부터 다시 돌린다 (앞뒤로 오갈 때도 같은 연출이 나오게) */
    function restart(node) {
      var list = node.querySelectorAll('.ic-cam, .ic-layer, .ic-cap, .ic-rgb, .ic-shade, .ic-sub-t, .ic-ch, .ic-caret');
      node.classList.remove('fx-shake');
      for (var i = 0; i < list.length; i++) {
        var e = list[i], c = e.className;
        e.className = ''; void e.offsetWidth; e.className = c;
      }
      void node.offsetWidth;
      if (node.dataset.shake === '1') node.classList.add('fx-shake');
    }

    function show(i) {
      var prev = cur, shot = shots[i], node = nodes[i];
      cur = i;
      t0 = Date.now();
      dots.forEach(function (d, k) { d.classList.toggle('on', k <= i); });

      var mode = REDUCE ? 'cross' : (shot.trans || 'cross');
      var ms = shot.ms || (mode === 'black' ? 900 : mode === 'cross' ? 800 : 480);

      function enter(fadeMs) {
        root.style.setProperty('--ic-t', fadeMs + 'ms');
        restart(node);
        node.classList.add('is-on');
        armHold(shot);
      }
      function hidePrev() {
        if (prev >= 0) nodes[prev].classList.remove('is-on');
      }

      if (mode === 'glitch') {
        burst('ic-burst-glitch', ms);
        root.style.setProperty('--ic-t', '0ms');
        hidePrev();
        enter(0);
        return;
      }
      if (mode === 'flash') {
        burst('ic-burst-flash', ms);
        root.style.setProperty('--ic-t', Math.round(ms * 0.5) + 'ms');
        hidePrev();
        enter(Math.round(ms * 0.6));
        return;
      }
      if (mode === 'whip') {
        burst('ic-burst-whip', ms);
        if (prev >= 0) {
          nodes[prev].classList.add('is-whip-out');
          var old = nodes[prev];
          setTimeout(function () { old.classList.remove('is-whip-out'); }, ms + 40);
        }
        root.style.setProperty('--ic-t', Math.round(ms * 0.6) + 'ms');
        hidePrev();
        node.classList.add('is-whip-in');
        setTimeout(function () { node.classList.remove('is-whip-in'); }, ms + 40);
        enter(Math.round(ms * 0.6));
        return;
      }
      if (mode === 'black' && prev >= 0) {              // 암전을 거쳐 넘어간다
        root.style.setProperty('--ic-t', Math.round(ms * 0.45) + 'ms');
        hidePrev();
        clear();
        timer = setTimeout(function () { enter(ms); }, Math.round(ms * 0.5));
        return;
      }
      root.style.setProperty('--ic-t', ms + 'ms');
      hidePrev();
      enter(prev < 0 ? Math.max(ms, 1200) : ms);        // 첫 컷은 검은 화면에서 천천히
    }

    /* 전환 순간에 화면 전체를 덮는 짧은 효과 */
    function burst(cls, ms) {
      if (REDUCE) return;
      root.classList.add(cls);
      setTimeout(function () { root.classList.remove(cls); }, ms + 60);
    }

    function next() {
      if (done) return;
      if (cur >= shots.length - 1) { if (canLeave()) finish(false); return; }
      show(cur + 1);
    }
    function back() {
      if (done || cur <= 0) return;
      goReady = false;
      if (goBtn) goBtn.classList.remove('on');
      show(cur - 1);
    }

    function onKey(e) {
      if (done) return;
      if (e.key === 'Escape') { e.preventDefault(); finish(true); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); back(); return; }
      if (e.key === ' ' || e.key === 'Spacebar' || e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault(); next();
      }
    }

    /* ---- 화면 질감 (모든 컷 위에 깔린다) ---- */
    var look1 = el('div', 'ic-look', root);
    el('div', 'ic-vig', look1);
    el('div', 'ic-scan', look1);
    el('div', 'ic-grain', look1);
    el('div', 'ic-scope', look1);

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

    if (DEV) {                                  // 연출 다듬기용 표시 (평소에는 안 나온다)
      devBox = el('p', 'ic-dev', root);
      devTimer = setInterval(function () {
        if (done || cur < 0) return;
        var s = shots[cur];
        devBox.textContent = (cur + 1) + '/' + shots.length + '  ' + s.id + ' (' + s.img + ')'
          + '  hold ' + s.hold + 'ms  경과 ' + (Date.now() - t0) + 'ms  [←/→]';
      }, 100);
    }

    root.addEventListener('click', function () { next(); });
    document.addEventListener('keydown', onKey, true);

    var files = [];
    shots.forEach(function (s) {
      files.push(artSrc(base, s.img));
      if (s.cap && !TEXT_CAP) files.push(capSrc(base, s.cap.n));
    });

    preload(files).then(function () {
      if (done) return;
      if (load.parentNode) load.parentNode.removeChild(load);
      nodes = shots.map(function (s) {
        var n = buildShot(s, base);
        if (!REDUCE && s.fx && s.fx.indexOf('shake') >= 0) n.dataset.shake = '1';
        root.insertBefore(n, look1);
        return n;
      });
      show(0);
    });

    return { skip: function () { finish(true); } };
  }

  return { play: play, reduced: REDUCE };
})();
