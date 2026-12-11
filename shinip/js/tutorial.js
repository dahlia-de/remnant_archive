/* 래미 튜토리얼 오버레이 (D100) (data/tutorial.js 의 단계를 그린다).

   화면을 #000 40%로 덮되, 강조 대상 '둘레'만 덮는다(위·오른쪽·아래·왼쪽 띠 4장).
   대상 자체는 아무것도 덮지 않으므로 글자·아이콘이 원래 색 그대로 보이고,
   클릭 단계에서는 그 버튼의 원래 기능이 그대로 돈다. 복제도 z-index 조작도 하지 않는다.

   단계 하나의 모양 (data/tutorial.js 참고)
     target : () => Element|null  강조할 요소. 화면이 다시 그려져도 매번 새로 찾는다
     text   : 래미 대사
     mode   : 'click'(강조된 대상을 눌러야 진행) | 'confirm'(대사창 [확인]으로 진행)
     face   : 'point'(대상을 가리키는 래미 — 방향은 자리를 보고 고른다) | 그 밖에는 아래 FACE 의 고정 표정
     before/after : 단계 시작·끝에 할 일
     peek   : ms. 끝낸 뒤 강조를 잠시 걷어 화면 변화를 보여 준다 (입력은 계속 막는다) */
window.R01 = window.R01 || {};
(function (R) {
  'use strict';
  const T = (R.tut = {});
  let live = null;                                   // 지금 돌고 있는 안내

  function el(tag, cls, parent) {
    const d = document.createElement(tag);
    if (cls) d.className = cls;
    if (parent) parent.appendChild(d);
    return d;
  }
  const px = (n) => Math.round(n) + 'px';

  /* 안내 중 래미 표정. 'point' 만 대상 자리를 보고 네 방향 그림 중에서 고르고, 나머지는 여기 고정이다.
     새 표정을 쓰려면 여기 한 줄 더하고 data/tutorial.js 단계의 face 에 그 이름을 적는다 */
  const FACE = { basic: 'ramiBasic', joy: 'ramiJoy' };
  const fixedFace = (st) => (st && st.face === 'point' ? null : (FACE[st && st.face] || 'ramiBasic'));

  T.running = () => !!live;

  T.stop = function () {
    if (!live) return;
    live.dead = true;
    cancelAnimationFrame(live.raf);
    document.removeEventListener('click', live.onClick, true);
    document.removeEventListener('keydown', live.onKey, true);
    document.removeEventListener('focusin', live.onFocus, true);
    if (live.root.parentNode) live.root.parentNode.removeChild(live.root);
    live = null;
  };

  /* data/tutorial.js 의 단계 묶음을 엔진이 쓰는 모양으로 바꾼다.
     hooks: 단계의 act 이름 → 그때 할 일 (예: { trash: () => ... }) */
  T.steps = function (name, hooks) {
    const def = (R.TUTORIAL && R.TUTORIAL[name]) || [];
    const say = (R.RAMI && R.RAMI.tutorial) || {};
    const find = (R.TUTORIAL && R.TUTORIAL.find) || {};
    let carried = '';
    return def.map((d) => {
      const text = d.keepText ? carried : (say[d.say] || '');
      if (!d.keepText) carried = text;
      return {
        text: text,
        target: d.target ? find[d.target] : null,
        mode: d.mode,
        face: d.face,
        peek: d.peek,
        before: d.pre && hooks && hooks[d.pre] ? hooks[d.pre] : null,
        after: d.act && hooks && hooks[d.act] ? hooks[d.act] : null
      };
    });
  };

  /* steps: 단계 배열, opts.onEnd: 다 끝났을 때 */
  T.run = function (steps, opts) {
    opts = opts || {};
    T.stop();
    const root = el('div', 'tut-root');
    const bands = ['t', 'r', 'b', 'l'].map((k) => el('div', 'tut-dim tut-dim-' + k, root));
    const block = el('div', 'tut-block', root);      // 설명 단계에서 대상까지 눌리지 않게
    const ring = el('div', 'tut-ring', root);
    const arrow = el('div', 'tut-arrow', root);
    const box = el('div', 'tut-box', root);
    const face = el('i', 'tut-face', box);
    const bubble = el('div', 'tut-bubble', box);
    const text = el('p', 'tut-text', bubble);
    const ok = el('button', 'tut-ok', bubble);
    ok.type = 'button';
    ok.textContent = (R.TUTORIAL && R.TUTORIAL.ui && R.TUTORIAL.ui.ok) || '확인';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);

    /* 래미 그림 바꾸기 (같은 그림이면 그대로 둔다 — 매 프레임 다시 넣지 않게) */
    let faceNow = '';
    function setFace(name) {
      if (name === faceNow) return;
      faceNow = name;
      face.style.backgroundImage = 'url(' + (R.ASSETS[name] || R.ASSETS.ramiBasic || '') + ')';
    }

    const self = { root, raf: 0, dead: false, i: -1 };
    live = self;
    let lastKey = '';

    /* ---- 위치 맞추기 (화면 크기·스크롤·다시 그리기에 모두 따라간다) ---- */
    function place() {
      const st = steps[self.i];
      if (!st) return;
      const t = st.target ? st.target() : null;
      const W = window.innerWidth, H = window.innerHeight;
      if (!t || !t.getClientRects().length) {        // 대상이 아직 없으면 대사창만 가운데
        const key = 'none|' + W + 'x' + H;
        if (key === lastKey) return;
        lastKey = key;
        root.classList.add('no-target');
        setFace(fixedFace(st) || 'ramiBasic');       // 가리킬 곳이 없으면 고정 표정(없으면 기본 래미)
        box.classList.remove('flip');
        bands[0].style.cssText = 'left:0;top:0;width:100%;height:100%';
        bands.slice(1).forEach((b) => { b.style.cssText = 'display:none'; });
        block.style.cssText = 'display:none';
        return;
      }
      root.classList.remove('no-target');
      const r = t.getBoundingClientRect(), pad = 6;
      const x0 = Math.max(0, r.left - pad), y0 = Math.max(0, r.top - pad);
      const x1 = Math.min(W, r.right + pad), y1 = Math.min(H, r.bottom + pad);
      const key = [x0, y0, x1, y1, W, H, self.i].map(Math.round).join(',');
      if (key === lastKey) return;
      lastKey = key;

      bands[0].style.cssText = 'left:0;top:0;width:100%;height:' + px(y0);
      bands[2].style.cssText = 'left:0;top:' + px(y1) + ';width:100%;height:' + px(Math.max(0, H - y1));
      bands[3].style.cssText = 'left:0;top:' + px(y0) + ';width:' + px(x0) + ';height:' + px(y1 - y0);
      bands[1].style.cssText = 'left:' + px(x1) + ';top:' + px(y0) + ';width:' + px(Math.max(0, W - x1)) + ';height:' + px(y1 - y0);
      bands.forEach((b) => { b.style.display = 'block'; });

      ring.style.cssText = 'left:' + px(x0) + ';top:' + px(y0) + ';width:' + px(x1 - x0) + ';height:' + px(y1 - y0);
      const st2 = steps[self.i];
      block.style.cssText = st2.mode === 'click'
        ? 'display:none'
        : 'left:' + px(x0) + ';top:' + px(y0) + ';width:' + px(x1 - x0) + ';height:' + px(y1 - y0);

      /* 래미와 대사창은 대상을 가리지 않는 쪽에 — 아래 공간이 넓으면 아래, 아니면 위 */
      const below = H - y1, above = y0;
      const down = below >= above;
      const bw = box.offsetWidth || 400, bh = box.offsetHeight || 150;
      let bx = r.left + r.width / 2 - bw / 2;
      bx = Math.max(12, Math.min(W - bw - 12, bx));
      const by = down ? Math.min(H - bh - 12, y1 + 26) : Math.max(12, y0 - bh - 26);

      /* 래미가 서는 쪽과 가리키는 방향 — 그림 네 장 중 실제 자리에 맞는 것을 고른다.
         대상이 대사창 가운데보다 왼쪽이면 래미를 대사창 오른쪽 끝에 세운다 (가리키는 손이 대상 쪽을 향하게).
         down = 대사창이 대상보다 아래 → 대상은 위에 있다 → 위를 가리키는 그림 */
      const tcx = r.left + r.width / 2;
      const flip = tcx < bx + bw / 2;
      box.classList.toggle('flip', flip);
      const fw = face.offsetWidth || 90;
      const fcx = flip ? bx + bw - fw / 2 : bx + fw / 2;          // 래미 그림의 가운데
      const fix = fixedFace(st2);
      if (fix) setFace(fix);
      else setFace('ramiPoint' + (down ? 'U' : 'D') + (tcx >= fcx ? 'R' : 'L'));
      box.style.cssText = 'left:' + px(bx) + ';top:' + px(by);

      /* 화살표는 대상의 가장자리를 가리킨다 (대사창이 있는 쪽 모서리) */
      const ax = Math.max(x0 + 8, Math.min(x1 - 8, bx + bw / 2));
      arrow.className = 'tut-arrow ' + (down ? 'up' : 'down');
      arrow.style.cssText = 'left:' + px(ax - 13) + ';top:' + px(down ? y1 + 2 : y0 - 28);
    }

    function tick() {
      if (self.dead) return;
      place();
      self.raf = requestAnimationFrame(tick);
    }

    /* ---- 단계 진행 ---- */
    function show(k) {
      const st = steps[k];
      self.i = k;
      lastKey = '';
      if (!st) { T.stop(); if (opts.onEnd) opts.onEnd(); return; }
      if (st.before) st.before();
      text.textContent = st.text;
      if (fixedFace(st) || !st.target) setFace(fixedFace(st) || 'ramiBasic');   // 가리키는 그림은 place() 가 방향까지 골라 넣는다
      ok.hidden = st.mode === 'click';
      root.classList.toggle('mode-click', st.mode === 'click');
      place();
      if (st.mode !== 'click') setTimeout(() => { if (!self.dead) ok.focus(); }, 0);
    }

    function next() {
      const st = steps[self.i];
      if (st && st.after) st.after();
      if (st && st.peek) {                           // 강조만 잠시 걷는다 (입력은 계속 막힘)
        root.classList.add('tut-peek');
        setTimeout(() => {
          if (self.dead) return;
          root.classList.remove('tut-peek');
          show(self.i + 1);
        }, st.peek);
        return;
      }
      show(self.i + 1);
    }

    ok.addEventListener('click', (e) => { e.stopPropagation(); R.sound && R.sound.play(11); next(); });

    /* 강조된 대상 말고는 아무것도 눌리지 않게 (띠가 대부분 막지만 빈틈을 한 번 더 막는다) */
    self.onClick = function (e) {
      if (self.dead) return;
      if (root.contains(e.target)) return;
      const st = steps[self.i];
      const t = st && st.target && st.target();
      if (st && st.mode === 'click' && t && t.contains(e.target)) {
        setTimeout(() => { if (!self.dead) next(); }, st.wait || 280);   // 원래 기능이 먼저 돌게 둔다
        return;
      }
      e.preventDefault(); e.stopPropagation();
    };
    /* 키보드도 막는다. 오버레이 안([확인])에서 누르는 것만 통과 */
    self.onKey = function (e) {
      if (self.dead || root.contains(e.target)) return;
      e.preventDefault(); e.stopPropagation();
    };
    self.onFocus = function (e) {                     // 포커스가 뒤 화면으로 새지 않게
      if (self.dead || root.contains(e.target)) return;
      const st = steps[self.i];
      if (st && st.mode === 'click') return;
      ok.focus();
    };
    document.addEventListener('click', self.onClick, true);
    document.addEventListener('keydown', self.onKey, true);
    document.addEventListener('focusin', self.onFocus, true);

    show(0);
    tick();
    return self;
  };
})(window.R01);
