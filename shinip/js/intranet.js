/* 02 사내 인트라넷 (prd.md 3단계) — 시안: 사내 인트라넷.jpg / 사내 메신저(창).png·jpg / 사원정보.jpg / 래미.jpg
   진행: 래미 첫 등장·안내 → 메신저 전임자 메시지 → 래미에게 보안코드 질문 → 쪽지 → 보안코드 → 브리핑 → [제한 시스템 접속] (= 1차 수색 시작) */
window.R01 = window.R01 || {};
(function (R) {
  const { h, button, dialogue } = R.ui;
  const L = R.logic;
  const I = R.INTRANET, RA = R.RAMI, CN = R.CLUE_NOTE, M = R.MESSENGER, O = R.OPENING;
  const commit = (fn) => R.app.commit(fn);
  /* 플레이 기록 전송 (js/analytics.js). 없거나 실패해도 게임은 그대로 돌아간다 */
  const track = (fn) => { try { if (R.analytics) fn(R.analytics, R.app.state); } catch (e) { /* 무시 */ } };
  const fill = (t, s) => t.replace(/\{name\}/g, s.player_name);

  /* 화면에만 있는 상태 (저장하지 않음) */
  const ui = { tab: 'home', panel: null, room: null, roomTab: 'all', search: '', profileTab: 'profile', talking: false, notice: null, ramiScroll: 0 };

  /* 고정 SVG 아이콘 (플레이어 입력 없음) */
  const SVG = {
    rami: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="7" width="34" height="26" rx="12" fill="#eef1f6" stroke="#0b0b0b" stroke-width="2"/><rect x="9" y="13" width="22" height="14" rx="5" fill="#0a1636"/><ellipse cx="15" cy="20" rx="3.4" ry="2.6" fill="#2f4bff"/><ellipse cx="25" cy="20" rx="3.4" ry="2.6" fill="#2f4bff"/></svg>',
    mail: '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="9" width="30" height="22" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 10l15 12 15-12M5 30l11-10M35 30L24 20" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    user: '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="20" cy="16" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9 31c3-6 7-8 11-8s8 2 11 8" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    logo: '<svg viewBox="0 0 40 44" aria-hidden="true"><rect x="2" y="0" width="5" height="5" fill="currentColor"/><rect x="2" y="9" width="5" height="25" fill="currentColor"/><path d="M11 9l24 25H11z" fill="none" stroke="currentColor" stroke-width="4"/><rect x="2" y="38" width="5" height="5" fill="currentColor"/><path d="M11 38h18l4 5H11z" fill="currentColor"/></svg>'
  };
  /* 대화방 목록 오른쪽 아래 휴지통 버튼 (D112) */
  SVG.trash = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6.6h16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><path d="M9.6 6.6V5c0-.7.6-1.3 1.3-1.3h2.2c.7 0 1.3.6 1.3 1.3v1.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M6.4 6.6l.9 12c.05.8.7 1.4 1.5 1.4h6.4c.8 0 1.45-.6 1.5-1.4l.9-12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10.2 10.2v6.6M13.8 10.2v6.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
  /* 래미가 대화방을 끌 때 보이는 커서 (연출용, 플레이어 조작과 무관) */
  SVG.drag = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 2.4l12.6 8.4-5.7.6 3.2 6.7-2.6 1.2-3.2-6.7-4.3 3.8z" fill="#fff" stroke="#05052a" stroke-width="1.4" stroke-linejoin="round"/></svg>';
  // 메신저 보내기 버튼의 종이비행기 (입력칸은 사용할 수 없어 장식으로만 둔다)
  SVG.send = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11.2 20.6 3.6c.5-.2 1 .3.8.8L13.8 22c-.2.5-.9.5-1.1 0l-2.6-6.9L3 12.4c-.5-.2-.5-1 0-1.2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M10.1 15.1 20.9 3.9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
  /* 전임자(RA-H) 메시지 본문 — 메신저함과 휴지통이 같은 본문을 쓴다 (본문은 지워지지 않는다) */
  function predecessorLines() {
    const p = M.predecessor;
    return p.lines.map((t) => (t === '' ? h('p', { class: 'msgr-gap', 'aria-hidden': 'true' })
      : typeof t === 'string' ? h('p', null, t)              // 문자열에는 옛 .bold() 메서드가 있어 t.bold로 가리면 안 된다
        : h('p', t.bold ? { class: 'msgr-strong' } : null, t.text)));
  }

  const icon = (name, cls) => { const el = h('span', { class: 'ico ' + (cls || '') }); el.innerHTML = SVG[name]; return el; };
  /* 같은 아이콘을 다른 화면에서도 쓴다 (My Archive 의 [래미 AI], D117) */
  R.inIcon = icon;

  /* ---------- 래미 말하기 (대화창 + 기록, R-18) ---------- */
  function ramiSay(lines, onDone) {
    ui.talking = true;
    dialogue(lines.map((t) => [RA.name, t]), () => { ui.talking = false; if (onDone) onDone(); else R.app.render(); }, {
      portrait: R.ASSETS.ramiBasic,             // 인트라넷의 래미는 기본 표정
      onLine: (i) => { R.app.state.rami_log.push(lines[i]); R.store.saveCase(R.app.state); },
      onAdvance: () => R.sound.play(11)         // 11 래미 대화창 넘기기 (D86)
    });
  }

  /* 진입 시 자동으로 나오는 래미 대사 (새로고침해도 끝나지 않은 장면은 다시 나온다) */
  function autoScenes(s) {
    if (ui.talking) return;
    if (!s.intranet_intro_done) {
      /* 인트라넷 첫 안내 (D100 1절): 회사 소개 → 메신저 열기 → 전임자 메시지 치움 → 래미 AI 안내.
         오버레이로 화면을 짚어 가며 진행한다. tutorial.js 를 못 불러왔으면 예전 대사창으로 돌아간다 */
      ui.talking = true;
      if (R.tut && R.TUTORIAL) { setTimeout(() => runIntranetTutorial(), 60); return; }
      setTimeout(() => ramiSay([fill(RA.firstAppear, s), ...RA.intro, RA.findMe], () => { commit((st) => L.finishIntro(st)); R.sound.play(6); }), 50);   // 6: RA-H 메시지 알림
    } else if (s.security_code_correct && !s.briefing_done) {
      ui.talking = true;
      setTimeout(() => ramiSay(RA.briefing.map((t) => fill(t, s)), () => commit((st) => L.finishBriefing(st))), 50);
    }
  }

  /* ---------- 래미가 전임자 대화방을 휴지통으로 끌어다 버리는 연출 (D112) ----------
     커서가 대화방 위로 온다 → 항목이 들려 커서를 따라간다 → 휴지통으로 끌려간다(버튼이 커진다)
     → 들어가는 순간 작아지며 사라지고 버튼이 흔들린다 → 알림 점이 붙고 목록이 위로 올라온다.
     연출 동안 메신저는 눌리지 않는다(.msgr.locked). 끝나면 predecessor_msg_trashed 를 저장해 다시 나오지 않는다.
     걸리는 시간은 아래 END 와 같고, 안내 단계의 peek(data/tutorial.js) 은 이보다 길어야 한다 */
  const DRAG = { grab: 420, lift: 240, move: 900, drop: 220, settle: 420 };
  function dragToTrash() {
    const finish = () => {
      const box = document.querySelector('.msgr');
      if (box) box.classList.remove('locked');
      commit((st) => { st.predecessor_msg_trashed = true; });
    };
    const row = document.querySelector('.msgr-room.pinned');
    const fab = document.querySelector('.msgr-trash-fab');
    const box = document.querySelector('.msgr');
    const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!row || !fab || !box || still) { R.sound.play(6); finish(); return; }   // 연출을 못 그리면 바로 치운다

    box.classList.add('locked');                               // 연출 동안 조작을 막는다
    const r0 = row.getBoundingClientRect(), rf = fab.getBoundingClientRect();
    const layer = h('div', { class: 'msgr-drag-layer' });
    const ghost = row.cloneNode(true);
    ghost.className = 'msgr-ghost';
    ghost.style.cssText = 'left:' + r0.left + 'px;top:' + r0.top + 'px;width:' + r0.width + 'px;height:' + r0.height + 'px';
    const cur = h('span', { class: 'msgr-drag-cursor' });
    cur.innerHTML = SVG.drag;
    const cx = r0.left + 54, cy = r0.top + r0.height / 2;      // 커서가 항목을 잡는 자리
    cur.style.cssText = 'left:' + cx + 'px;top:' + cy + 'px;transform:translate(26px,-48px);opacity:0';
    layer.append(ghost, cur);
    document.body.appendChild(layer);

    const dx = (rf.left + rf.width / 2) - (r0.left + r0.width / 2);
    const dy = (rf.top + rf.height / 2) - (r0.top + r0.height / 2);
    const at = (ms, fn) => setTimeout(fn, ms);
    let t = 0;
    /* 1) 커서가 대화방 위로 온다 */
    at(t += 40, () => { cur.style.opacity = '1'; cur.style.transform = 'translate(0,0)'; });
    /* 2) 항목이 들려 올라간다 (원래 자리는 흐려진다) */
    at(t += DRAG.grab, () => { row.classList.add('dragging'); ghost.classList.add('lift'); });
    /* 3) 휴지통 쪽으로 천천히 끌려간다 — 가까워지면 버튼이 커진다 */
    at(t += DRAG.lift, () => {
      ghost.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px) scale(.42)';
      cur.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
      at(DRAG.move * 0.55, () => fab.classList.add('near'));
    });
    /* 4) 휴지통에 들어가며 사라지고, 버튼이 짧게 흔들린다 */
    at(t += DRAG.move, () => {
      ghost.classList.add('gone');                             // 작아지며 휴지통 안으로 사라진다
      ghost.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px) scale(.12)';
      cur.style.opacity = '0';
      fab.classList.remove('near');
      fab.classList.add('shake');
      R.sound.play(6);
    });
    /* 5) 알림 점이 붙고, 목록에서 빠지며 나머지가 위로 올라온다 */
    at(t += DRAG.drop, () => {
      if (!fab.querySelector('.dot')) fab.appendChild(h('span', { class: 'dot', 'aria-hidden': 'true' }));
      if (layer.parentNode) layer.parentNode.removeChild(layer);
      row.classList.remove('dragging');
      row.classList.add('leaving');                            // 자리가 접히고 아래 항목이 올라온다
    });
    at(t += DRAG.settle, finish);
  }
  /* 1절 안내 실행. 끝나면 intranet_intro_done 을 켜고 다시는 뜨지 않는다 (5절) */
  function runIntranetTutorial() {
    const steps = R.tut.steps('intranet', {
      /* 대사를 넘기는 순간 전임자 메시지를 휴지통으로 옮기고, 휴지통에 새 항목 표시를 붙인다.
         본문은 그대로 남아 휴지통에서 다시 읽을 수 있다 */
      trash: () => { ui.roomTab = 'all'; dragToTrash(); },      // 끌어다 버리는 연출 (D112)
      closePanel: () => { ui.panel = null; R.app.render(); }
    });
    R.tut.run(steps, {
      onEnd: () => {
        ui.talking = false;
        commit((st) => { L.finishIntro(st); st.tut_intranet_done = true; });
        track((A, st) => A.tutorial(st, 'intranet'));
      }
    });
  }

  /* 창을 열 때마다 메신저는 [전체] 목록에서 시작한다 (휴지통을 보다 닫아도 다음에 전체부터) */
  function openPanel(name) { ui.panel = name; ui.ramiScroll = 0; if (name === 'messenger') ui.roomTab = 'all'; R.app.render(); }
  function closePanel() { ui.panel = null; R.app.render(); }

  /* ---------- 상단 메뉴 ---------- */
  function top(s) {
    const unread = s.intranet_intro_done && !s.predecessor_msg_read && !s.predecessor_msg_trashed;
    const iconBtn = (name, label, panel, dot) => h('button', { type: 'button', class: 'in-icon ' + name + (ui.panel === panel ? ' on' : ''),
      'aria-label': label, title: label, onClick: () => openPanel(panel) }, icon(name), dot ? h('span', { class: 'dot', 'aria-hidden': 'true' }) : null);
    return h('header', { class: 'in-top' },
      h('div', { class: 'in-logo' }, icon('logo'), h('span', null, 'REMNANT', h('br'), 'ARCHIVE')),
      h('nav', { class: 'in-nav', 'aria-label': '인트라넷 메뉴' }, I.tabs.map(([k, label]) => h('button', {
        type: 'button', class: 'in-tab' + (ui.tab === k ? ' on' : ''), 'aria-current': ui.tab === k ? 'page' : null,
        onClick: () => { if (ui.tab !== k) R.sound.play(5); ui.tab = k; R.app.render(); } }, label))),
      h('div', { class: 'in-icons' },
        iconBtn('rami', '래미 AI', 'rami', s.intranet_intro_done && s.predecessor_msg_read && !s.clue_note_open),
        iconBtn('mail', '사내 메신저', 'messenger', unread),
        /* 휴지통은 메신저함의 [휴지통] 탭에서만 연다 — 상단 아이콘은 두지 않는다 (D111) */
        iconBtn('user', '사원 정보', 'profile')),
      h('span', { class: 'in-date mono' }, I.date));
  }

  /* ---------- 홈 ---------- */
  function startButton(s) {
    return s.briefing_done ? button(RA.startSearch, () => { R.sound.play(12); commit((st) => L.go(st, '03')); }, { primary: true }) : null;
  }
  function home(s) {
    const hero = I.hero;
    const count = s.clue_order.length;
    return h('div', null,
      h('section', { class: 'in-hero', style: 'background-image:url(' + R.ASSETS.intranetHero + ')' },
        h('div', { class: 'in-hero-text' },
          h('h1', null, hero.title),
          h('p', { class: 'in-hero-sub' }, h('em', null, hero.subAccent), hero.sub),
          h('p', { class: 'in-hero-desc' }, hero.desc),
          h('div', { class: 'row' },
            button(hero.more, () => {}, { small: true })))),   // 회사 소개 화면은 아직 없음 (누르면 반응 없음)
      h('section', { class: 'in-cards' },
        h('article', { class: 'in-card light' },
          h('div', { class: 'in-card-head' }, h('h2', null, '사내 공지사항'),
            h('button', { type: 'button', class: 'link', onClick: () => openNotice(null) }, '더보기 >')),
          h('ul', { class: 'in-list' }, I.notices.map((n, i) => n.home ? h('li', null,
            h('button', { type: 'button', class: 'in-list-btn', onClick: () => openNotice(i) },
              h('span', { class: 'mono' }, n.date), h('span', null, n.title))) : null))),
        h('article', { class: 'in-card light' },
          h('div', { class: 'in-card-head' }, h('h2', null, '근무 일정'),
            h('button', { type: 'button', class: 'link', onClick: () => { ui.tab = 'schedule'; R.app.render(); } }, '더보기 >')),
          h('div', { class: 'in-sched' },
            h('div', { class: 'in-sched-date' }, h('strong', null, '04. 12'), h('span', null, '(Thu)')),
            h('div', { class: 'in-sched-time' },
              h('strong', { class: 'js-clock mono' }, L.workClock(s)), h('span', { class: 'mono' }, I.workHours),
              button('상세 일정 보기', () => { ui.tab = 'schedule'; R.app.render(); }, { small: true })))),
        h('button', { type: 'button', class: 'in-card dark in-card-btn', 'aria-label': 'My Archive 열기', onClick: () => openPanel('archive') },
          h('div', { class: 'in-card-head' }, h('h2', null, 'My Archive'), h('span', { class: 'muted' }, '총 ' + count + '건')),
          h('div', { class: 'in-mini-tabs' }, h('span', { class: 'on' }, '전체'), h('span', null, '문서'), h('span', null, 'CCTV')),
          count ? h('ul', { class: 'in-list' }, s.clue_order.slice(-3).map((k) => h('li', null, L.clue(k).name)))
            : h('p', { class: 'muted' }, I.archiveEmpty))));
  }

  function openNotice(i) { ui.tab = 'notice'; ui.notice = i; R.app.render(); }

  /* 근무 일정: 지금 시각까지 지난 일정은 흐리게, 가장 최근 일정은 ‘지금’으로 강조 */
  const toMin = (t) => { const [hh, mm] = t.slice(0, 5).split(':').map(Number); return hh * 60 + mm; };
  function scheduleTab(s) {
    const now = toMin(L.workClock(s));
    let cur = -1;
    I.schedule.forEach(([t], i) => { if (toMin(t) <= now) cur = i; });
    return h('section', { class: 'in-page' },
      h('div', { class: 'in-page-head' }, h('h2', null, '근무 일정'), h('span', { class: 'mono muted' }, '4XXX.04.12 (Thu)')),
      h('div', { class: 'in-now' }, h('span', null, '현재 시각'), h('strong', { class: 'js-clock mono' }, L.workClock(s)),
        h('span', { class: 'muted' }, '근무 시간 ' + I.workHours)),
      h('ol', { class: 'in-timeline' }, I.schedule.map(([t, what, who], i) => h('li', { class: i < cur ? 'past' : i === cur ? 'now' : '' },
        h('span', { class: 'mono t' }, t), h('span', { class: 'what' }, what), h('span', { class: 'who' }, who),
        i === cur ? h('span', { class: 'now-tag mono' }, 'NOW') : null))),
      h('h3', null, '이번 주 일정'),
      h('ul', { class: 'in-rows' }, I.week.map(([d, txt]) => h('li', null, h('span', { class: 'mono' }, d), h('span', null, txt)))));
  }

  /* 공지사항: 목록에서 누르면 본문이 펼쳐진다 */
  function noticeTab() {
    return h('section', { class: 'in-page' },
      h('div', { class: 'in-page-head' }, h('h2', null, '공지사항'), h('span', { class: 'muted' }, '총 ' + I.notices.length + '건')),
      h('ul', { class: 'in-notices' }, I.notices.map((n, i) => {
        const open = ui.notice === i;
        return h('li', { class: open ? 'open' : '' },
          h('button', { type: 'button', class: 'in-notice-row', 'aria-expanded': String(open),
            onClick: () => { ui.notice = open ? null : i; R.app.render(); } },
          h('span', { class: 'mono' }, n.date), h('span', { class: 'title' }, n.title), h('span', { class: 'who' }, n.dept)),
          open ? h('div', { class: 'in-notice-body' }, n.body.map((t) => h('p', null, t))) : null);
      })));
  }

  function tabBody(s) {
    if (ui.tab === 'home') return home(s);
    if (ui.tab === 'schedule') return scheduleTab(s);
    if (ui.tab === 'notice') return noticeTab();
    return h('section', { class: 'in-page' }, h('h2', null, '업무 기록'),
      h('p', null, s.player_name + ' · ' + O.dept + ' · ', h('span', { class: 'mono accent' }, O.employeeNo)));
  }

  /* ---------- 사내 메신저 (사내 메신저.png 시안) ---------- */
  function messenger(s) {
    const p = M.predecessor;
    // 공용 채팅방 5개를 위에, 전임자(RA-H) 방을 그 아래에 둔다 (D38)
    // 래미가 휴지통으로 옮긴 뒤에는 메신저함에 없다 (본문은 사라지지 않고 휴지통에서 다시 읽는다)
    const raRoom = { id: p.id, name: p.name, personal: true, trashed: s.predecessor_msg_trashed };
    const rooms = M.groups.map((g) => ({ id: g.id, name: g.name }))
      .concat(s.predecessor_msg_trashed ? [] : [raRoom]);        // 치운 뒤에는 [전체]에 없고 [휴지통]에 있다
    const inTrash = s.predecessor_msg_trashed ? [raRoom] : [];
    const visible = () => (ui.roomTab === 'trash' ? inTrash : ui.roomTab === 'group' ? rooms.filter((r) => !r.personal) : rooms)
      .filter((r) => !ui.search || r.name.includes(ui.search.trim()));
    /* 검색: 화면 전체를 다시 그리지 않고 목록만 바꾼다 (한글 조합 중 글자가 쪼개지지 않게) */
    const search = h('input', { class: 'msgr-search', placeholder: '대화방 검색', 'aria-label': '대화방 검색', value: ui.search });
    search.addEventListener('input', () => { ui.search = search.value; fillRooms(); });
    const pick = (r) => {
      if (ui.room !== r.id) R.sound.play(7);
      ui.room = r.id;
      if (r.id === p.id) commit((st) => L.readPredecessor(st)); else R.app.render();
    };
    /* 표시용 보조 정보 (기존 데이터에서만 뽑는다) */
    const lastMsg = (g) => { const th = g.threads[g.threads.length - 1]; return th.msgs[th.msgs.length - 1]; };
    const preview = (r) => {
      if (r.personal) return p.lines[0];
      const [who, t] = lastMsg(M.groups.find((g) => g.id === r.id));
      return R.staffName(who) + ': ' + t;
    };
    const ava = (label, cls) => h('span', { class: 'msgr-ava ' + (cls || ''), 'aria-hidden': 'true' }, label);
    const whoCls = (who) => ({ A: 'a', B: 'b', C: 'c', '관리자': 'admin' })[who] || '';
    const whoAva = (who) => ava(who === '관리자' ? '관' : (R.STAFF[who] ? R.STAFF[who].initial : who), whoCls(who));
    const whoName = (who) => R.staffName(who);                                 // 발신자는 이름으로 (D44)

    const roomBtn = (r) => h('button', {
      type: 'button', class: 'msgr-room' + (r.personal ? ' pinned' : '') + (r.trashed ? ' trashed' : '') + (ui.room === r.id ? ' on' : ''),
      onClick: () => pick(r) },
    r.personal ? ava('RA', 'ra') : ava(r.name[0], 'room'),
    h('span', { class: 'msgr-room-text' },
      h('span', { class: 'msgr-room-top' }, h('span', { class: 'msgr-room-name' }, r.name),
        h('span', { class: 'msgr-label mono' }, r.trashed ? R.TRASH.note : r.personal ? p.label : '그룹')),
      h('span', { class: 'msgr-preview' }, preview(r))),
    r.personal && !s.predecessor_msg_read ? h('span', { class: 'dot', 'aria-label': '읽지 않음' }) : null);
    const roomsBox = h('div', { class: 'msgr-rooms' });
    function fillRooms() {
      roomsBox.textContent = '';
      const v = visible();
      const none = ui.roomTab === 'trash' && !ui.search ? R.TRASH.empty : '검색 결과가 없습니다.';
      roomsBox.append(...(v.length ? v.map(roomBtn) : [h('p', { class: 'muted msgr-none' }, none)]));
    }
    fillRooms();

    /* 메시지: 같은 사람이 이어서 말하면 한 묶음(아바타·이름 한 번, 말풍선 여러 개), 묶음의 마지막 말풍선 옆에 시각 */
    const clock = (base, add) => {
      const [hh, mm] = base.split(':').map(Number); const t = hh * 60 + mm + add;
      const H = Math.floor(t / 60) % 24, M2 = t % 60;
      return (H < 12 ? '오전 ' : '오후 ') + ((H % 12) || 12) + ':' + String(M2).padStart(2, '0');
    };
    const msgRows = (msgs, base, startGroup) => {
      const groups = [];
      msgs.forEach(([who, t]) => { const last = groups[groups.length - 1]; if (last && last.who === who) last.lines.push(t); else groups.push({ who, lines: [t] }); });
      return groups.map((g, gi) => h('div', { class: 'msgr-group' },
        whoAva(g.who),
        h('div', { class: 'msgr-group-body' },
          h('span', { class: 'msgr-who ' + whoCls(g.who) }, whoName(g.who)),
          g.lines.map((t, li) => h('div', { class: 'msgr-line' }, h('p', { class: 'msgr-bubble' }, t),
            li === g.lines.length - 1 && base ? h('span', { class: 'msgr-time' }, clock(base, (startGroup || 0) + gi)) : null)))));
    };
    const calIco = () => { const e = h('span', { class: 'msgr-cal', 'aria-hidden': 'true' }); e.innerHTML = '<svg viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2 6h12M5 1.5v3M11 1.5v3" stroke="currentColor" stroke-width="1.4"/></svg>'; return e; };

    let view;
    let headSub = '';
    if (!ui.room) view = h('div', { class: 'msgr-empty muted' }, '대화방을 선택하세요');
    else if (ui.room === p.id) {
      headSub = s.predecessor_msg_trashed ? R.TRASH.label + ' · ' + R.TRASH.note : '개인 · ' + p.label;
      view = h('div', { class: 'msgr-thread' },
        h('div', { class: 'msgr-msg pinned' }, ava('RA', 'ra'),
          h('div', { class: 'msgr-msg-body' },
            h('span', { class: 'msgr-who' }, p.name, h('span', { class: 'msgr-label mono' }, p.label)),
            predecessorLines())));
    } else {
      const g = M.groups.find((x) => x.id === ui.room);
      headSub = '그룹 · 메시지 ' + g.threads.reduce((n, th) => n + th.msgs.length, 0) + '건';
      const times = R.MESSENGER_TIMES[g.id] || [];
      view = h('div', { class: 'msgr-thread' }, h('div', { class: 'msgr-date' }, h('span', null, calIco(), R.MESSENGER_DATE)), g.threads.map((th, ti) => {
        if (!th.title) return h('div', { class: 'msgr-block' }, msgRows(th.msgs, times[ti]));
        // 공지: 첫 메시지(관리자)를 카드로, 이어지는 대화는 그 아래 일반 흐름으로
        const [who, t] = th.msgs[0];
        return h('div', { class: 'msgr-block notice' },
          h('div', { class: 'msgr-notice' },
            h('div', { class: 'msgr-notice-head' }, h('span', { class: 'msgr-badge mono' }, 'NOTICE'), h('p', { class: 'msgr-title' }, th.title)),
            h('div', { class: 'msgr-msg' }, whoAva(who),
              h('div', { class: 'msgr-msg-body' }, h('span', { class: 'msgr-who ' + whoCls(who) }, whoName(who)), h('p', null, t)),
              times[ti] ? h('span', { class: 'msgr-time' }, clock(times[ti], 0)) : null)),
          msgRows(th.msgs.slice(1), times[ti], 1));
      }));
    }
    const roomName = ui.room ? (rooms.concat(inTrash).find((r) => r.id === ui.room) || {}).name || '' : '';

    /* 휴지통 (D112): 탭이 아니라 목록 오른쪽 아래에 떠 있는 버튼으로 연다.
       버튼을 한 번 누르면 알림 점이 사라지고(trash_opened), [돌아가기]로 [전체] 목록으로 되돌아간다 */
    const openTrash = () => {
      if (ui.roomTab === 'trash') return;
      R.sound.play(7);
      ui.roomTab = 'trash'; ui.room = null;
      if (s.trash_opened) R.app.render(); else commit((st) => { st.trash_opened = true; });
    };
    const leaveTrash = () => { R.sound.play(5); ui.roomTab = 'all'; ui.room = null; R.app.render(); };
    const trashFab = h('button', {
      type: 'button', class: 'msgr-trash-fab' + (ui.roomTab === 'trash' ? ' on' : ''),
      'aria-label': R.TRASH.open, title: R.TRASH.open, onClick: openTrash },
    icon('trash'),
    s.predecessor_msg_trashed && !s.trash_opened ? h('span', { class: 'dot', 'aria-label': '새 항목' }) : null);

    /* 휴지통을 보는 동안에는 탭 줄 대신 [휴지통] 표시와 [돌아가기]를 둔다 */
    const head = ui.roomTab === 'trash'
      ? h('div', { class: 'msgr-trashbar' },
        h('span', { class: 'msgr-trash-title' }, icon('trash'), R.TRASH.label),
        h('button', { type: 'button', class: 'msgr-back', onClick: leaveTrash }, R.TRASH.back))
      : h('div', { class: 'msgr-tabs' }, [['all', '전체'], ['group', '그룹']].map(([k, l]) =>
        h('button', { type: 'button', class: ui.roomTab === k ? 'on' : '',
          onClick: () => { ui.roomTab = k; R.app.render(); } }, l)));

    return h('div', { class: 'msgr', role: 'dialog', 'aria-label': '사내 메신저' },
      h('div', { class: 'msgr-side' },
        h('div', { class: 'msgr-head' }, icon('mail'), h('strong', null, '사내 메신저'),
          h('button', { type: 'button', class: 'msgr-x', 'aria-label': '닫기', onClick: closePanel }, '×')),
        search,
        head,
        h('div', { class: 'msgr-rooms-wrap' }, roomsBox, trashFab)),
      h('div', { class: 'msgr-main' },
        h('div', { class: 'msgr-main-head' }, h('strong', null, roomName), headSub ? h('span', null, headSub) : null),
        view,
        /* 휴지통에서 연 대화방에는 입력칸을 두지 않는다 — 자리를 비우는 게 아니라 영역째 없앤다 (D112) */
        ui.roomTab === 'trash' ? null
          : h('div', { class: 'msgr-input' }, h('input', { disabled: true, 'aria-label': '메시지 입력 (사용할 수 없음)' }), h('span', { class: 'msgr-send', 'aria-hidden': 'true' }, icon('send')))));
  }

  /* ---------- 사원 정보 (사원정보.jpg 시안) ---------- */
  function profile(s) {
    return h('div', { class: 'prof', role: 'dialog', 'aria-label': '사원 정보' },
      h('div', { class: 'prof-head' }, icon('logo'), h('strong', null, '사원 정보'),
        h('button', { type: 'button', class: 'msgr-x', 'aria-label': '닫기', onClick: closePanel }, '×')),
      ui.profileTab === 'profile'
        ? h('div', { class: 'prof-body' }, R.pages.avatar(s.player_avatar, 140),
          h('div', null, h('p', { class: 'prof-name' }, s.player_name), h('p', null, O.dept), h('p', null, O.deptEn),
            h('p', { class: 'small' }, '사원 번호 ', h('span', { class: 'mono accent' }, O.employeeNo))))
        : h('ul', { class: 'in-rows prof-body' }, h('li', null, h('span', { class: 'mono' }, '4XXX.04.12'), h('span', null, '입사 · ' + O.dept + ' 배정'))),
      h('div', { class: 'prof-tabs' },
        h('button', { type: 'button', class: ui.profileTab === 'profile' ? 'on' : '', onClick: () => { ui.profileTab = 'profile'; R.app.render(); } }, '내 프로필'),
        h('button', { type: 'button', class: ui.profileTab === 'history' ? 'on' : '', onClick: () => { ui.profileTab = 'history'; R.app.render(); } }, '근무 내역')));
  }

  /* ---------- 래미 AI 창 + 주워 온 쪽지 (D102) ----------
     쪽지는 대조표 그림 한 장이다. 전임자 코드(K7·M3·N6·D9)를 왼쪽부터 대조하면 네 단어가 나오고,
     그 문장이 보안코드가 된다. 띄어쓰기·대소문자는 따지지 않는다 (판정은 logic.js submitCode) */
  function clueNote(s) {
    const code = h('input', { class: 'input mono note-in', maxlength: '28', placeholder: CN.inputLabel, 'aria-label': CN.inputLabel });
    const submit = () => {
      let ok = false;
      const can = !s.security_code_correct;
      commit((st) => { ok = L.submitCode(st, code.value); });
      R.sound.play(ok ? 9 : 10);
      /* 답안 자체는 보내지 않는다 — 몇 번째 시도였는지와 맞았는지만 (A.codeAttempt) */
      if (can) track((A, st) => A.codeAttempt(st, ok));
      if (!ok) ramiSay([RA.codeWrong]);
    };
    code.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    /* 래미 창이 좁아 표 글씨가 작다 — 눌러서 크게 본다 (닫기는 ×·바깥쪽·Esc) */
    const zoom = () => {
      if (document.querySelector('.note-zoom')) return;
      const close = () => { box.remove(); document.removeEventListener('keydown', esc); };
      const esc = (e) => { if (e.key === 'Escape') close(); };
      const box = h('div', { class: 'note-zoom', role: 'dialog', 'aria-label': CN.found, onClick: (e) => { if (e.target === box) close(); } },
        h('div', { class: 'note-zoom-in' },
          h('button', { type: 'button', class: 'note-zoom-x', 'aria-label': '닫기', onClick: close }, '×'),
          h('img', { src: R.ASSETS[CN.img], alt: CN.alt })));
      document.body.appendChild(box);
      document.addEventListener('keydown', esc);
      box.querySelector('.note-zoom-x').focus();
    };
    const sheet = h('img', { class: 'note-img', src: R.ASSETS[CN.img], alt: CN.alt, title: '눌러서 크게 보기', onClick: zoom });
    return h('section', { class: 'note' },
      h('p', { class: 'note-found mono' }, CN.found),
      sheet,
      h('p', { class: 'note-zoom-tip' }, '쪽지를 누르면 크게 볼 수 있어요.'),
      h('p', { class: 'note-hint' }, CN.note),
      s.security_code_correct ? h('p', { class: 'mono accent' }, CN.codeLabel + ' ' + CN.code + ' ✓')
        : [h('div', { class: 'row' }, code, button('입력', submit, { primary: true })),
          h('p', { class: 'note-lang' }, CN.langHint)]);      // 한글·영어 모두 받는다는 안내 (D111)
  }

  /* 래미 AI 창 (래미_대화창_1.png 시안): 위로 내민 래미 + 이름 줄([대화기록]·닫기) + 대화 영역 + 질문 칩 + 입력 줄 */
  function ramiPanel(s) {
    const chips = RA.questions.filter((q) => !q.needs || s[q.needs]).map((q) => h('button', { type: 'button', class: 'rami-chip', onClick: () => {
      ramiSay(q.a.map((t) => fill(t, s)), () => {
        if (q.opens === 'clueNote') {
          let opened = false;
          commit((st) => { opened = L.openClueNote(st); });
          R.sound.play(8);        // 8: 쪽지 펼침
          if (opened) track((A, st) => A.clueNote(st));
        }
        else R.app.render();
      });
    } }, q.chip || q.q));
    const chat = ui.ramiLog
      ? h('div', { class: 'rami-chat' }, h('p', { class: 'rami-chat-label mono' }, '대화 기록'),
        s.rami_log.length ? s.rami_log.map((t) => h('p', { class: 'rami-bubble' }, t)) : h('p', { class: 'muted' }, '아직 대화가 없습니다.'))
      : h('div', { class: 'rami-chat' },
        h('p', { class: 'rami-bubble' }, RA.greeting),                       // 첫 등장 뒤 인사 (D37)
        s.clue_note_open ? clueNote(s) : null);
    /* 답을 입력할 때마다 화면을 다시 그려도 래미 창 스크롤 위치를 그대로 둔다 (창을 새로 열면 맨 위) */
    if (!ui.ramiLog) {
      chat.addEventListener('scroll', () => { ui.ramiScroll = chat.scrollTop; });
      queueMicrotask(() => { chat.scrollTop = ui.ramiScroll; });
    }
    // 브리핑 뒤 [제한 시스템 접속]은 질문 칩 옆에 보안 경고 색으로 둔다
    const access = s.briefing_done ? h('button', { type: 'button', class: 'rami-chip rami-access', onClick: () => { R.sound.play(12); commit((st) => L.go(st, '03')); } },
      h('span', { class: 'rami-access-ico', 'aria-hidden': 'true' }, '!'), RA.startSearch) : null;
    return h('aside', { class: 'rami-card', role: 'dialog', 'aria-label': '래미 AI' },
      h('div', { class: 'rami-peek', style: 'background-image:url(' + R.ASSETS.ramiChat + ')', 'aria-hidden': 'true' }),
      h('div', { class: 'rami-box' },
        h('div', { class: 'rami-top' },
          h('strong', { class: 'rami-name' }, '래미'), h('span', { class: 'rami-role' }, 'AI비서'),
          h('button', { type: 'button', class: 'rami-logbtn' + (ui.ramiLog ? ' on' : ''), 'aria-pressed': String(!!ui.ramiLog),
            onClick: () => { ui.ramiLog = !ui.ramiLog; R.app.render(); } }, '대화기록'),
          h('button', { type: 'button', class: 'rami-x', 'aria-label': '닫기', onClick: closePanel }, '×')),
        chat,
        h('div', { class: 'rami-chips' }, chips, access),
        h('div', { class: 'rami-input' },
          h('input', { disabled: true, placeholder: '래미에게 물어보기', 'aria-label': '래미에게 물어보기 (위 질문을 눌러 물어볼 수 있습니다)' }),
          h('span', { class: 'rami-send', 'aria-hidden': 'true' }, '▶'))));
  }

  /* ---------- 페이지 ---------- */
  R.pages['02'] = function (s) {
    R.sound.stop('web2', 1);          // 인트라넷 화면으로 넘어오면 웹툰 2부 음악을 1초 페이드아웃 (D110)
    R.sound.stop('web1', 1);          // 1부 음악이 남아 있는 경우(이름 입력을 건너뛴 복원 등)도 여기서 정리
    autoScenes(s);
    let over = null;
    if (ui.panel === 'messenger') over = messenger(s);
    else if (ui.panel === 'profile') over = profile(s);
    else if (ui.panel === 'rami') over = ramiPanel(s);
    else if (ui.panel === 'archive') over = R.pages.archivePanel(s, closePanel);
    const side = ui.panel === 'rami' || ui.panel === 'archive';
    // 브리핑이 끝나면 화면 위쪽에 고정된 안내 줄로 [제한 시스템 접속]을 크게 보여 준다
    const cta = s.briefing_done ? h('div', { class: 'in-cta' },
      h('span', { class: 'in-cta-text' }, h('span', { class: 'mono accent' }, 'ACCESS GRANTED'), '사내 기록 열람 권한이 열렸습니다.'),
      startButton(s)) : null;
    return h('div', { class: 'intra' },
      top(s), cta,
      h('main', { class: 'in-main' }, tabBody(s)),
      over ? h('div', { class: 'in-over' + (side ? ' side' : ''), onClick: (e) => { if (e.target === e.currentTarget) closePanel(); } }, over) : null);
  };

  /* 근무 일정 시각: 화면을 다시 그리지 않고 글자만 갱신 */
  setInterval(() => {
    if (!R.app || !R.app.state) return;
    const t = L.workClock(R.app.state);
    document.querySelectorAll('.js-clock').forEach((el) => { el.textContent = t; });
  }, 15000);
  // 안내 중에는 Esc 로 패널을 닫지 않는다 (오버레이가 입력을 막는 동안 화면이 어긋나지 않게)
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.panel && R.app.state.page === '02' && !(R.tut && R.tut.running())) closePanel(); });
})(window.R01);
