/* 래미 AI 힌트 (D113) — My Archive 안의 [래미 AI] 버튼에서 연다.
   기준: `래미/래미-AI-힌트-로직-개편.md`(흐름), `래미/래미-AI-힌트-대사표.md`(대사). 대사 원문은 data/ramihints.js.

   적용 범위: 제한구역에 들어간 뒤(restricted_entered)에만 버튼이 보인다. 02 사내 인트라넷·03·05 수색에서는 없다.
   화면: 튜토리얼과 같은 래미 그림 + 대사창(css/tutorial.css 의 모양을 그대로 쓴다). 덮개로 화면을 가리지 않고
         입력도 막지 않는다 — 힌트를 보는 동안 플레이어가 My Archive 카드를 직접 고를 수 있어야 하기 때문이다.
   카드 고르기: 힌트가 열려 있는 동안 카드 클릭은 '힌트 대상 선택'이 된다. 자료 창을 열지 않고
         조합 칸·열람 상태도 바뀌지 않는다 (로직 개편 1절). */
window.R01 = window.R01 || {};
(function (R) {
  'use strict';
  const H = (R.hint = {});
  const h = R.ui.h;
  const L = R.logic;
  const D = () => R.RAMI_HINTS;

  let live = null;          // 지금 열려 있는 힌트 창
  H.active = () => !!live;

  /* ---------- 자료 상태를 읽는 작은 도구들 ---------- */
  const REQUIRED = ['03A', '03B', '03C', '04A', '05A', '05C', '05D', '06A'];
  const placeName = (id) => (R.PLACES.find((p) => p.id === id) || {}).name || '';

  /* 지금 열람할 수 있는데 아직 읽지 않은 오브젝트들 (장소 이름과 함께) */
  function unread(s, kind) {
    const out = [];
    R.PLACES.forEach((pl) => {
      if (!L.placeOpen(s, pl.id)) return;
      (R.HOTSPOTS[pl.id] || []).forEach((spot) => {
        const it = spot.item;
        if (!it || L.itemRead(s, it) || !L.itemAvailable(s, it)) return;
        const key = it.clue;
        const req = key && REQUIRED.includes(key);
        if (kind === 'required' && !req) return;
        if (kind === 'optional' && req) return;
        out.push({ place: pl.id, placeName: pl.name, spot: spot.name });
      });
    });
    return out;
  }
  const partLeft = (s, key) => (R.CLUE_PARTS[key] || []).filter(([p]) => !L.partSeen(s, key, p));
  function partSpot(s, key) {                       // 아직 안 본 하위 부분의 오브젝트 이름
    const left = partLeft(s, key).map(([p]) => p);
    let found = '';
    Object.keys(R.HOTSPOTS).forEach((pl) => (R.HOTSPOTS[pl] || []).forEach((sp) => {
      if (!found && sp.item && sp.item.clue === key && left.includes(sp.item.part)) found = sp.name;
    }));
    return found;
  }
  /* 지금 시도할 수 있는 미완료 조합 (두 자료를 모두 확보했고 아직 시도하지 않은 것) */
  function openCombos(s, key) {
    return Object.keys(R.CONNECTIONS).filter((id) => {
      const cn = R.CONNECTIONS[id];
      if (s['connection_' + id]) return false;
      if (key && cn.pair.indexOf(key) < 0) return false;
      if (cn.c13) return !!s.c13_step_open && !s.c13_step_done && cn.pair.every((k) => L.has(s, k));
      return cn.pair.every((k) => L.has(s, k)) && !s.tried_pairs.includes(L.pairKey(cn.pair[0], cn.pair[1]));
    });
  }
  const inChoice = (s) => s.page === '07' && s.identity_revealed && !s.c13_step_open;
  const seenEndings = () => { try { return Object.keys(R.store.endingsSeen() || {}); } catch (e) { return []; } };

  /* {장소}·{조사 지점} 을 지금 화면의 이름으로 바꾼다.
     대사표는 조사(은/을/이)를 한 가지로 적어 두었으므로, 바꿔 넣은 이름의 받침을 보고 조사를 맞춘다
     (예: '{조사 지점}을' + '문서 검색 컴퓨터' → '문서 검색 컴퓨터를'). 대사 자체는 고치지 않는다 */
  const JOSA = { '은': '는', '는': '는', '을': '를', '를': '를', '이': '가', '가': '가' };
  function josa(word, mark) {
    const c = (word || '').charCodeAt((word || '').length - 1);
    const hasFinal = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 !== 0 : true;   // 한글이 아니면 원래 조사를 둔다
    if (hasFinal) return { '는': '은', '를': '을', '가': '이' }[JOSA[mark]] || mark;
    return JOSA[mark] || mark;
  }
  function fill(text, v) {
    const put = (word) => (m, mark) => word + (mark ? josa(word, mark) : '');
    return (text || '')
      .replace(/\{장소\}([은는을를이가])?/g, put((v && v.place) || ''))
      .replace(/\{조사 지점\}([은는을를이가])?/g, put((v && v.spot) || ''));
  }

  /* ---------- 진행 질문의 답 고르기 (대사표 1·3·4·6절) ---------- */
  function answerMissed(s) {
    const T = D().missed;
    if (s.final_deduction_started) {
      const c13 = openCombos(s).indexOf('C13') >= 0;
      return { t: T.final, more: c13 ? D().compare.C13.first : null };
    }
    const st = L.searchStage(s);
    if (st === 1) {
      if (partLeft(s, '03A').length) return { t: T.s1_03A, v: { spot: partSpot(s, '03A') } };
      if (!L.has(s, '03B')) return { t: T.s1_03B };
      if (partLeft(s, '03C').length) return { t: T.s1_03C };
    }
    if (st === 2) {
      if (L.placeOpen(s, 'lab') && !L.has(s, '05D') && !L.has(s, '05C')) return { t: T.s2_lab };
      const req = unread(s, 'required');
      if (req.length) return { t: T.s2_place, v: { place: req[0].placeName, spot: req[0].spot } };
    }
    if (st === 3 && !L.has(s, '06A')) return { t: T.s3_06A };
    const req = unread(s, 'required');
    if (req.length) return { t: T.s2_place, v: { place: req[0].placeName, spot: req[0].spot } };
    const opt = unread(s, 'optional');
    if (opt.length) return { t: T.optional, v: { place: opt[0].placeName, spot: opt[0].spot } };
    return { t: T.none };
  }

  function answerCombine(s) {
    const T = D().combine;
    if (s.c13_step_open && !s.c13_step_done) return { t: T.c13 };
    if (inChoice(s) || s.ending_evaluation) return { t: T.choice };
    const bundleLeft = partLeft(s, '03A').length || partLeft(s, '03C').length;
    if (s.clue_order.length < 2 || bundleLeft) return { t: T.short };
    return { t: T.normal };
  }

  function answerNext(s) {
    const T = D().next;
    if (inChoice(s) || s.ending_evaluation) return { t: T.choice };
    if (s.c13_step_open && !s.c13_step_done) {
      const can = openCombos(s).indexOf('C13') >= 0;
      return can ? { t: T.c13, more: D().compare.C13.more } : { t: T.c13_short };
    }
    const st = L.searchStage(s);
    if (st === 1) {
      if (!s.interview_unlocked) { const m = answerMissed(s); return { t: T.s1_before, more: fill(m.t.more || m.t.first, m.v) }; }
      return { t: T.s1_ready };
    }
    if (s.page === '04' && !s.interview_completed) return { t: T.interview };
    if (st === 2) {
      if (!s.restricted_unlocked) { const m = answerMissed(s); return { t: T.s2_before, more: fill(m.t.more || m.t.first, m.v) }; }
      return { t: T.s2_ready };
    }
    if (st === 3) return s.human04_base_read ? { t: T.s3_ready } : { t: T.s3_before };
    return { t: T.s3_ready };
  }

  function answerEnding(s) {
    const T = D().ending, seen = seenEndings();
    if (seen.length >= 3) return { t: T.all_seen };
    if (inChoice(s)) {
      if (s.ending_id === 3 && seen.indexOf('2') < 0) return { t: T.keep_memory };
      if (s.ending_id === 2 && s.disconnect_eligible && seen.indexOf('3') < 0) return { t: T.disconnect };
      return { t: T.no_path };
    }
    if (s.c13_step_open && !s.c13_step_done) return { t: T.in_final, more: D().compare.C13.more };
    const st = L.searchStage(s);
    if (st === 3) {
      if (!L.has(s, '06A')) return { t: T.read_06A };
      if (seen.indexOf('1') < 0 && (!s.connection_C06 || !s.connection_C07)) return { t: T.start_now };
      if (openCombos(s).length) return { t: T.back_s3 };
      return { t: T.s3_ready };
    }
    const u = unread(s);
    if (u.length) return { t: T.restart, v: { place: u[0].placeName, spot: u[0].spot } };
    return { t: T.same_path };
  }

  /* ---------- 카드 질문의 답 고르기 (대사표 2·5절) ---------- */
  function answerCompare(s, card) {
    if (card.combo) return { t: D().comboCard };                 // 조합 결과(NEW) 카드
    const ids = openCombos(s, card.key);
    if (ids.length) return { t: D().compare[ids[0]] };
    if (!openCombos(s).length && s.clue_order.length >= 2) return { t: D().compareNone.done };
    const u = unread(s);
    if (u.length) return { t: D().compareNone.short, v: { place: u[0].placeName, spot: u[0].spot } };
    return { t: D().compareNone.done };
  }
  function answerLook(s, card) {
    if (card.combo) return { t: D().comboCard };
    const parts = R.CLUE_PARTS[card.key];
    if (parts) {                                                  // 03-A·03-C 는 열어 본 하위 자료 기준
      const seen = parts.filter(([p]) => L.partSeen(s, card.key, p));
      if (!seen.length) return { t: D().lookUnknown };
      return { t: D().look[card.key + ':' + seen[seen.length - 1][0]] || D().lookUnknown };
    }
    return { t: D().look[card.key] || D().lookUnknown };
  }

  /* ---------- 힌트 사용 횟수 (화면에 보이지 않게 기록, 데모는 무제한) ---------- */
  function countHint(key) {
    const st = R.app.state;                      // 화면을 다시 그리지 않고 조용히 센다 (화면에 보이지 않는 기록)
    st.hint_used = st.hint_used || {};
    st.hint_used[key] = (st.hint_used[key] || 0) + 1;
    R.store.saveCase(st);
  }
  const overLimit = (s, key) => { const n = D().limit; return n > 0 && ((s.hint_used || {})[key] || 0) >= n; };

  /* ---------- 창 ---------- */
  H.close = function () {
    if (!live) return;
    document.removeEventListener('keydown', live.onKey, true);
    window.removeEventListener('resize', live.place);
    window.removeEventListener('scroll', live.place, true);
    if (live.root.parentNode) live.root.parentNode.removeChild(live.root);
    const back = live.onClose;
    live = null;
    if (back) back();
  };

  /* archiveBody: My Archive 본문 요소 (카드를 다시 그릴 때 쓴다) */
  H.open = function (s, opts) {
    opts = opts || {};
    H.close();
    const U = D().ui;
    const root = h('div', { class: 'rh-root' });
    const box = h('div', { class: 'rh-box' });
    const face = h('i', { class: 'rh-face' });
    const text = h('p', { class: 'rh-text' });
    const asks = h('div', { class: 'rh-asks' });
    const x = h('button', { type: 'button', class: 'rh-x', 'aria-label': U.close, onClick: () => H.close() }, '×');
    box.append(face, h('div', { class: 'rh-bubble' }, text, asks), x);
    const cardAsks = h('div', { class: 'rh-card-asks' });
    root.append(box, cardAsks);
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', U.open);
    root.setAttribute('aria-live', 'polite');
    document.body.appendChild(root);
    face.style.backgroundImage = 'url(' + (R.ASSETS.ramiBasic || '') + ')';

    live = { root, onClose: opts.onClose, card: null };

    const btn = (label, onClick, cls) => h('button', { type: 'button', class: 'rh-btn ' + (cls || ''), onClick }, label);

    /* 진행 질문 목록으로 돌아간다 */
    function askList(line) {
      live.card = null;
      cardAsks.textContent = '';
      cardAsks.classList.remove('on');
      text.textContent = line || '';
      asks.textContent = '';
      const A = D().ask;
      const rows = [['combine', A.combine], ['missed', A.missed], ['next', A.next]];
      if (seenEndings().length) rows.push(['ending', A.ending]);     // 1회차에서는 숨긴다
      rows.push(['clue', A.clue]);
      rows.forEach(([k, label]) => asks.append(btn(label, () => pickAsk(k))));
      place();
    }

    function pickAsk(kind) {
      const st = R.app.state;
      if (kind === 'clue') {
        const any = st.clue_order.length || R.NORMAL_CONNECTIONS.some((id) => st['connection_' + id]);
        text.textContent = any ? D().ui.pickClue : D().ui.noClue;
        asks.textContent = '';
        asks.append(btn(D().ui.ok, () => askList('')));
        place();
        return;
      }
      const a = kind === 'missed' ? answerMissed(st) : kind === 'combine' ? answerCombine(st) : kind === 'next' ? answerNext(st) : answerEnding(st);
      show(a, 'ask:' + kind);
    }

    /* 답변 한 건을 보여 준다. more 가 있을 때만 [좀 더 알려줘.] */
    function show(a, key) {
      const more = a.more !== undefined ? a.more : (a.t && a.t.more ? fill(a.t.more, a.v) : null);
      text.textContent = fill(a.t && a.t.first, a.v);
      asks.textContent = '';
      if (more) {
        asks.append(btn(D().ui.more, () => {
          text.textContent = more;
          asks.textContent = '';
          asks.append(btn(D().ui.ok, () => H.close()));
          place();
        }));
      }
      asks.append(btn(D().ui.ok, () => H.close()));
      if (key) countHint(key);
      place();
    }

    /* 카드를 골랐을 때: 카드 옆에 질문 두 개 */
    H.pickCard = function (card, el) {
      if (!live) return;
      live.card = { card, el };
      text.textContent = card.name;
      asks.textContent = '';
      asks.append(btn(D().ui.ok, () => askList('')));
      cardAsks.textContent = '';
      cardAsks.classList.add('on');
      const id = card.combo ? 'combo:' + card.combo : card.key;
      const ask = (label, fn) => cardAsks.append(btn(label, () => {
        if (overLimit(R.app.state, id)) { show({ t: { first: D().ui.limitOver } }); return; }
        show(fn(R.app.state, card), id);
      }, 'rh-card-btn'));
      ask(D().cardAsk.compare, answerCompare);
      ask(D().cardAsk.look, answerLook);
      place();
    };

    /* 자리 잡기 — 대사창은 My Archive 왼쪽에, 카드 질문은 카드 왼쪽(잘리면 오른쪽)에 */
    function place() {
      const panel = document.querySelector('.side-panel');
      const W = window.innerWidth, Hh = window.innerHeight;
      const bw = box.offsetWidth || 380, bh = box.offsetHeight || 190;
      const left = panel ? Math.max(12, panel.getBoundingClientRect().left - bw - 18) : Math.max(12, W - bw - 540);
      box.style.left = Math.round(left) + 'px';
      box.style.top = Math.round(Math.max(12, Hh - bh - 28)) + 'px';

      if (!live.card || !live.card.el || !live.card.el.isConnected) { cardAsks.classList.remove('on'); return; }
      const r = live.card.el.getBoundingClientRect();
      const cw = cardAsks.offsetWidth || 210;
      let cx = r.left - cw - 12;
      cardAsks.classList.toggle('right', cx < 8);
      if (cx < 8) cx = Math.min(W - cw - 8, r.right + 12);
      cardAsks.style.left = Math.round(cx) + 'px';
      cardAsks.style.top = Math.round(Math.max(8, Math.min(Hh - (cardAsks.offsetHeight || 84) - 8, r.top))) + 'px';
    }
    live.place = place;

    live.onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); H.close(); } };
    document.addEventListener('keydown', live.onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);

    askList(opts.line || '');
    setTimeout(place, 0);
    return live;
  };
})(window.R01);
