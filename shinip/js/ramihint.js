/* 래미 AI 힌트 (D113, 패널 교체 D118) — My Archive 안의 [래미 AI] 버튼에서 연다.
   기준: `래미/래미-AI-힌트-로직-개편.md`(흐름), `래미/래미-AI-힌트-대사표.md`(대사). 대사 원문은 data/ramihints.js.

   적용 범위: My Archive 를 열 수 있는 화면이면 언제나 (D115). 02 사내 인트라넷은 상단 바가 없어 나오지 않는다.
   화면: 시안 `인트라넷 UI/패널UI-01·02·03.png` 를 HTML·CSS 로 다시 만든 패널 한 장 (css/ramihint.css).
         패널은 그대로 두고 안쪽만 메인 ↔ 답변으로 갈아 끼운다. 덮개로 화면을 가리지 않고 입력도 막지 않는다
         — 힌트를 보는 동안 플레이어가 My Archive 카드를 직접 고를 수 있어야 하기 때문이다.
   메인 패널: 엔딩을 하나도 보지 않았으면 버튼 4개(패널UI-01), 하나라도 봤으면 [다른 결말 확인 방법]을 더해 5개(패널UI-02).
         판단은 저장 칸 endings_seen 이라 새로고침해도 유지된다.
   카드 고르기: 힌트가 열려 있는 동안 카드 클릭은 '힌트 대상 선택'이 된다. 자료 창을 열지 않고
         조합 칸·열람 상태도 바뀌지 않는다 (로직 개편 1절). */
window.R01 = window.R01 || {};
(function (R) {
  'use strict';
  const H = (R.hint = {});
  const h = R.ui.h;
  const L = R.logic;
  const D = () => R.RAMI_HINTS;
  /* 플레이 기록 전송 (js/analytics.js). 없거나 실패해도 힌트는 그대로 동작한다 */
  const track = (fn) => { try { if (R.analytics) fn(R.analytics, R.app.state); } catch (e) { /* 무시 */ } };
  /* 힌트 분류값(hint_key)은 아래 다섯 가지 고정값만 쓴다. 대사 원문은 보내지 않는다 */
  const HINT_KEYS = { combine: 'combine', missed: 'missed', next: 'next', ending: 'ending' };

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
        out.push({ place: pl.id, placeName: pl.name, spot: spot.name, clue: key || null });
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

  /* 진행 질문이 가리키는 대상 (플레이 기록의 target_id 전용 — 대사 선택에는 쓰이지 않는다).
     분명하지 않으면 null 을 돌려주고 억지로 연결하지 않는다 */
  function missedTarget(s) {
    if (s.final_deduction_started) return openCombos(s).indexOf('C13') >= 0 ? 'C13' : null;
    const st = L.searchStage(s);
    if (st === 1) {
      if (partLeft(s, '03A').length) return '03A';
      if (!L.has(s, '03B')) return '03B';
      if (partLeft(s, '03C').length) return '03C';
    }
    if (st === 2) {
      if (L.placeOpen(s, 'lab') && !L.has(s, '05D') && !L.has(s, '05C')) return '05C';
      const req = unread(s, 'required');
      if (req.length) return req[0].clue;
    }
    if (st === 3 && !L.has(s, '06A')) return '06A';
    const req = unread(s, 'required');
    if (req.length) return req[0].clue;
    const opt = unread(s, 'optional');
    if (opt.length) return opt[0].clue;
    return null;
  }
  function askTarget(s, kind) {
    const c13 = s.c13_step_open && !s.c13_step_done && openCombos(s).indexOf('C13') >= 0;
    if (kind === 'missed') return missedTarget(s);
    if (kind === 'combine' || kind === 'next') return c13 ? 'C13' : null;
    return null;                       // [다른 결말 확인 방법]은 특정 자료를 가리키지 않는다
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


  /* ---------- 버튼 아이콘 (시안의 퍼즐·문서·체크·두루마리·열쇠) ---------- */
  const SVG = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" '
    + 'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICON = {
    combine: SVG('<path d="M12.1 3.5a1.85 1.85 0 0 1 1.85 1.85c0 .4-.12.76-.33 1.07h3.55a1.3 1.3 0 0 1 1.3 1.3v3.45'
      + 'c.31-.2.67-.33 1.07-.33a1.85 1.85 0 1 1 0 3.7c-.4 0-.76-.12-1.07-.33v3.55a1.3 1.3 0 0 1-1.3 1.3H6.1'
      + 'a1.3 1.3 0 0 1-1.3-1.3V7.72a1.3 1.3 0 0 1 1.3-1.3h4.48a1.84 1.84 0 0 1-.33-1.07A1.85 1.85 0 0 1 12.1 3.5z"/>'),
    missed: SVG('<path d="M14 3.3H6.9a1.5 1.5 0 0 0-1.5 1.5v14.4a1.5 1.5 0 0 0 1.5 1.5h10.2a1.5 1.5 0 0 0 1.5-1.5V7.8z"/>'
      + '<path d="M14 3.3v4.5h4.6"/><path d="M8.3 12h7.3M8.3 15h7.3M8.3 18h4.6"/>'),
    next: SVG('<path d="M19.4 11.7V18a1.6 1.6 0 0 1-1.6 1.6H6.2A1.6 1.6 0 0 1 4.6 18V6.4a1.6 1.6 0 0 1 1.6-1.6h8.5"/>'
      + '<path d="M8.6 11.4l3.3 3.3 8-8.5"/>'),
    ending: SVG('<path d="M6.6 6.4a2 2 0 0 1 4 0v11.3a2 2 0 0 0 2 2h4.2a2 2 0 0 0 2-2V6.4a2 2 0 0 0-2-2H8.6"/>'
      + '<path d="M6.6 6.4v2.1h4"/><path d="M12.7 9h4M12.7 12h4"/><path d="M20.6 13.3c-1.9.6-3.3 2-3.9 3.9"/>'),
    clue: SVG('<circle cx="14.7" cy="9.3" r="4.4"/><path d="M11.6 12.4L4.6 19.4"/>'
      + '<path d="M7.1 16.9l1.9 1.9M9 15l1.9 1.9"/>')
  };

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

  /* 패널 위에서 말풍선 꼬리까지 — 머리줄 높이에 맞춘 기본값 */
  const TAIL = 58;

  H.open = function (s, opts) {
    opts = opts || {};
    H.close();
    track((A, st) => A.hintOpen(st));
    const U = D().ui;

    /* 패널 한 장 (시안 패널UI-01~03). 안쪽 내용만 갈아 끼우고 패널 자체는 그대로 둔다 */
    const root = h('div', { class: 'rh-root' });
    const panel = h('div', { class: 'rh-panel', role: 'dialog', 'aria-label': U.open, 'aria-live': 'polite' });
    const tail = h('span', { class: 'rh-tail', 'aria-hidden': 'true' });
    const headLeft = h('div', { class: 'rh-headleft' });
    const x = h('button', { type: 'button', class: 'rh-x', 'aria-label': U.close, onClick: () => H.close() }, 'X');
    const view = h('div', { class: 'rh-view' });
    panel.append(tail, h('div', { class: 'rh-head' }, headLeft, x), h('hr', { class: 'rh-rule' }), view);
    const cardAsks = h('div', { class: 'rh-card-asks' });
    root.append(panel, cardAsks);
    document.body.appendChild(root);

    live = { root, onClose: opts.onClose, card: null };

    /* 래미 그림 — 두 화면 모두 눈웃음 래미를 쓴다 (D118 ⑤).
       메인 패널(head)은 머리 위주로 자르고, 답변 화면(full)은 전신을 보여 준다 */
    function face(kind) {
      const el = h('i', { class: 'rh-face ' + kind, 'aria-hidden': 'true' });
      el.style.backgroundImage = 'url(' + (R.ASSETS.ramiSmile || '') + ')';
      return el;
    }
    /* 머리줄 두 가지: 메인은 [래미 | AI비서], 답변은 [‹ 도움말] */
    function headMain() {
      headLeft.textContent = '';
      headLeft.append(h('span', { class: 'rh-brand' }, U.brand),
        h('span', { class: 'rh-bar', 'aria-hidden': 'true' }), h('span', { class: 'rh-role' }, U.role));
    }
    function headBack() {
      headLeft.textContent = '';
      headLeft.append(h('button', { type: 'button', class: 'rh-back', onClick: () => askList() },
        h('i', { 'aria-hidden': 'true' }, '\u2039'), U.back));
    }

    /* ---------- 메인 패널 (패널UI-01 = 버튼 4개 / 패널UI-02 = 버튼 5개) ---------- */
    function askList() {
      live.card = null;
      cardAsks.textContent = '';
      cardAsks.classList.remove('on');
      headMain();
      view.textContent = '';
      const A = D().ask;
      const rows = [['combine', A.combine], ['missed', A.missed], ['next', A.next]];
      /* 엔딩을 하나도 보지 않았으면 [다른 결말 확인 방법]을 숨긴다 — 그때만 버튼이 4개다 (저장 칸 endings_seen) */
      if (seenEndings().length) rows.push(['ending', A.ending]);
      rows.push(['clue', A.clue]);
      const menu = h('div', { class: 'rh-menu' });
      rows.forEach(([k, label]) => {
        const ico = h('span', { class: 'rh-ico', 'aria-hidden': 'true' });
        ico.innerHTML = ICON[k];
        menu.append(h('button', { type: 'button', class: 'rh-item', onClick: () => pickAsk(k) }, ico, h('span', null, label)));
      });
      view.append(h('div', { class: 'rh-hero' }, face('head'), h('p', { class: 'rh-greet' }, U.greeting)), menu);
      place();
    }

    function pickAsk(kind) {
      const st = R.app.state;
      if (kind === 'clue') {
        /* 기존 흐름 그대로 — 카드를 고르면 H.pickCard 가 카드 옆 질문 두 개를 띄운다 */
        const any = st.clue_order.length || R.NORMAL_CONNECTIONS.some((id) => st['connection_' + id]);
        answerView(any ? U.pickClue : U.noClue, null);
        return;
      }
      const a = kind === 'missed' ? answerMissed(st) : kind === 'combine' ? answerCombine(st)
        : kind === 'next' ? answerNext(st) : answerEnding(st);
      show(a, 'ask:' + kind, HINT_KEYS[kind] || kind, askTarget(st, kind));
    }

    /* ---------- 답변 화면 (패널UI-03) ---------- */
    /* 글이 길면 상자 안에서만 굴러간다. more 가 없으면 [알았어] 하나만 가운데에 둔다 */
    function answerView(line, more) {
      headBack();
      view.textContent = '';
      const box = h('div', { class: 'rh-box', tabindex: '0' }, h('p', { class: 'rh-text' }, line || ''));
      const acts = h('div', { class: 'rh-acts' + (more ? '' : ' one') });
      if (more) {
        acts.append(h('button', { type: 'button', class: 'rh-act',
          onClick: () => answerView(more, null) }, U.more));       // 같은 상자 안의 글만 다음 단계로 바뀐다
      }
      acts.append(h('button', { type: 'button', class: 'rh-act', onClick: () => H.close() }, U.ok));
      view.append(h('div', { class: 'rh-reply' }, face('full'), box), acts);
      place();
    }

    /* 답변 한 건을 보여 준다. more 가 있을 때만 [좀 더 알려줘]
       유효한 답변을 실제로 집계하는 이 자리에서만 기록한다 (패널 열기·한도 안내는 제외) */
    function show(a, key, hintKey, targetId) {
      const more = a.more !== undefined ? a.more : (a.t && a.t.more ? fill(a.t.more, a.v) : null);
      answerView(fill(a.t && a.t.first, a.v), more);
      if (key) countHint(key);
      if (key && hintKey) track((A, st) => A.hintDelivered(st, hintKey, targetId || null));
    }

    /* 카드를 골랐을 때: 카드 옆에 질문 두 개 (로직 개편 2절) */
    H.pickCard = function (card, el) {
      if (!live) return;
      live.card = { card, el };
      answerView(card.name, null);                 // 고른 기록의 이름 (대사가 아니라 카드 이름)
      cardAsks.textContent = '';
      cardAsks.classList.add('on');
      const id = card.combo ? 'combo:' + card.combo : card.key;
      const ask = (label, fn, hintKey) => cardAsks.append(h('button', { type: 'button', class: 'rh-card-btn', onClick: () => {
        if (overLimit(R.app.state, id)) { show({ t: { first: U.limitOver } }); return; }   // 한도 안내는 집계하지 않는다
        show(fn(R.app.state, card), id, hintKey, id);
      } }, label));
      ask(D().cardAsk.compare, answerCompare, 'card_compare');
      ask(D().cardAsk.look, answerLook, 'card_look');
      place();
    };

    /* 자리 잡기 — 패널은 My Archive 왼쪽에 두고 꼬리가 [래미 AI] 버튼을 가리킨다.
       카드 질문은 카드 왼쪽(패널과 겹치거나 잘리면 오른쪽)에 */
    function place() {
      const side = document.querySelector('.side-panel');
      const aim = document.querySelector('.rami-hint-btn');
      const W = window.innerWidth, Hh = window.innerHeight;
      const pw = panel.offsetWidth || 420, ph = panel.offsetHeight || 380;
      const left = side ? side.getBoundingClientRect().left - pw - 22 : W - pw - 540;
      panel.style.left = Math.round(Math.max(12, left)) + 'px';
      const btn = aim ? aim.getBoundingClientRect() : null;
      const mid = btn ? btn.top + btn.height / 2 : 72 + TAIL;
      const top = Math.max(12, Math.min(Math.max(12, Hh - ph - 12), mid - TAIL));
      panel.style.top = Math.round(top) + 'px';
      /* 패널이 화면 안으로 밀렸어도 꼬리는 버튼을 계속 가리킨다 */
      tail.style.top = Math.round(Math.max(18, Math.min(ph - 42, mid - top - 12))) + 'px';

      if (!live.card || !live.card.el || !live.card.el.isConnected) { cardAsks.classList.remove('on'); return; }
      const r = live.card.el.getBoundingClientRect();
      const cw = cardAsks.offsetWidth || 200, ch = cardAsks.offsetHeight || 84;
      const pr = panel.getBoundingClientRect();
      let cx = r.left - cw - 12;
      const hide = cx < 8 || (cx < pr.right + 8 && r.bottom > pr.top && r.top < pr.bottom);  // 패널에 가리는 자리
      cardAsks.classList.toggle('right', hide);
      if (hide) cx = Math.min(W - cw - 8, r.right + 12);
      cardAsks.style.left = Math.round(cx) + 'px';
      cardAsks.style.top = Math.round(Math.max(8, Math.min(Hh - ch - 8, r.top))) + 'px';
    }
    live.place = place;

    /* Esc 는 [알았어]·X 와 같다 — 패널을 닫고 My Archive 로 돌아간다 */
    live.onKey = function (e) { if (e.key === 'Escape') { e.stopPropagation(); H.close(); } };
    document.addEventListener('keydown', live.onKey, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);

    askList();
    setTimeout(place, 0);
    return live;
  };
})(window.R01);
