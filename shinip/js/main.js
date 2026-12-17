/* 시작·복원·저장 연결
   허브에서 들어오는 방법 (R-84·R-85):
     shinip/index.html?mode=new       → 진행 칸만 비우고 새로 시작 (status: in_progress)
     shinip/index.html?mode=continue  → 저장된 진행 복원
     (주소에 mode가 없으면 저장이 있으면 복원, 없으면 새로 시작)
   ?dev=1 을 붙이면 개발용 패널이 나온다 (연결 성공 상태를 바로 켜서 엔딩 판정을 확인하는 용도).
   dev 는 그 판에서만 쓰고 주소에서 지운다 — 한 번 붙은 뒤 새로고침할 때마다 계속 따라다니지 않게. */
window.R01 = window.R01 || {};
(function (R) {
  /* 허브 주소. 저장소에서는 인트로 파일 이름이 `index (1).html`이다. 배포할 때 '../index.html'로 바꾼다. */
  const HUB_URL = '../index (1).html';
  /* 데모 종료 페이지 (D79). 엔딩을 마치고 엔딩 수집에서 나갈 때마다 거쳐 간다. 허브 [보존 기록]에서는 거치지 않는다 */
  const DEMO_URL = '../shinip_demo_complete.html';

  const L = R.logic;
  const S = R.store;
  const { h, button } = R.ui;
  const params = new URLSearchParams(location.search);
  const DEV = params.get('dev') === '1';

  /* 허브 [보존 기록] (?view=records): 진행 칸·status를 건드리지 않고 엔딩 수집만 보여 준다 (R-83) */
  const RECORDS_ONLY = params.get('view') === 'records';
  /* 이번에 새 판을 시작했는지 (플레이 기록의 game_start 판단용, js/analytics.js) */
  let freshStart = false;
  /* 플레이 기록용으로만 쓰는 이번 진입 정보 (게임 진행에는 쓰이지 않는다) */
  const entry = { startMode: null, resumeType: null, fallback: false, retry: null, priorEnding: null };
  function bootRecords() {
    const root = document.getElementById('app');
    root.append(
      h('header', { class: 'top' }, h('div', null,
        h('p', { class: 'eyebrow mono' }, 'REMNANT ARCHIVE'), h('p', { class: 'page-label' }, '보존 기록'))),
      R.pages.collection());
  }

  /* 연출 줄이기: 허브에서 정한 설정(remnant.global.settings.reduced) 또는 기기 설정을 따른다 */
  function applyReduced() {
    const saved = S.loadGlobal().settings.reduced;
    const sys = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.body.classList.toggle('reduced', typeof saved === 'boolean' ? saved : sys);
  }

  function boot() {
    const mode = params.get('mode');
    // 허브 [이어서 출근하기]에서 중간 세이브 파일을 고르면 ?mode=load&save=<id> (D43)
    let state = mode === 'load' ? S.loadSave(params.get('save')) : mode === 'new' ? null : S.loadCase();
    if (mode === 'load' && !state) { state = S.loadCase(); entry.fallback = true; }
    if (state && mode !== 'replay-choice' && mode !== 'restart-search') {
      entry.resumeType = mode === 'load' ? (entry.fallback ? 'auto' : 'save') : mode === 'continue' ? 'continue' : 'auto';
    }
    if (mode === 'replay-choice' || mode === 'restart-search') {
      const priorEnding = state ? state.ending_id : null;
      const replay = S.replay(mode, state);
      if (replay) {
        state = replay;
        freshStart = mode === 'restart-search';
        entry.resumeType = null;
        entry.priorEnding = priorEnding;
        if (mode === 'restart-search') entry.startMode = 'restart_search';
        else entry.retry = replay.page;              // 같은 판으로 06·07 복귀
      }
    }
    if (!state) {
      S.clearCase();                 // R-84: 진행 칸만 비운다. remnant.global은 그대로
      freshStart = true;
      entry.startMode = 'new';
      entry.resumeType = null;
      state = L.recompute(L.newState());
      S.setStatus('in_progress');    // R-81: 시작할 때 in_progress
      S.saveCase(state);
    }
    const resumePostlude = state.ending_id === 3
      ? ['participant-review', 'correction', 'correction-thought', 'crossroads', 'crossroads-final'].includes(state.ending_postlude)
      : (state.ending_id === 1 || state.ending_id === 2) && ['case02-film', 'case02-title'].includes(state.ending_postlude);
    if (state.ending_evaluation && !resumePostlude) state.page = 'collection'; // R-82
    // 새로고침했을 때 ?mode=new 가 다시 적용되지 않도록 주소에서 지운다 (?dev=1 도 남기지 않는다)
    if (mode || params.has('dev')) {
      params.delete('mode'); params.delete('save'); params.delete('dev');
      const q = params.toString();
      try { history.replaceState(null, '', location.pathname + (q ? '?' + q : '')); } catch (e) { /* file:// 등 */ }
    }
    return state;
  }

  const app = (R.app = {
    state: null,
    commit(fn) {
      const was = app.state ? app.state.page : null;
      fn(app.state);
      if (R.analytics) {
        R.analytics.milestones(app.state);   // 지나간 지점을 기록 (보냈다는 표시도 아래 저장에 함께 담긴다)
        if (app.state.page !== was) trackStage(app.state, was);
      }
      S.saveCase(app.state);         // 모든 변경을 바로 저장 (R-80)
      app.render();
    },
    render() {
      const s = app.state;
      const root = document.getElementById('app');
      root.textContent = '';
      // 01 오프닝·02 인트라넷은 화면 전체를 쓴다 (자체 머리줄)
      const full = s.page === '01' || s.page === '02' || s.page === 'ending';  // 엔딩 연출도 화면 전체
      root.classList.toggle('full', full);
      if (full) { root.append(R.pages[s.page](s)); if (DEV) root.append(devPanel(s)); return; }
      const canArchive = !['ending', 'collection'].includes(s.page);
      root.append(
        h('header', { class: 'top' },
          h('div', null,
            h('p', { class: 'eyebrow mono' }, 'PRESENT · CASE 01'),
            h('p', { class: 'page-label' }, R.pages.LABELS[s.page] || s.page)),
          h('div', { class: 'row' },
            s.id_card_issued ? h('span', { class: 'me' }, R.pages.avatar(s.player_avatar, 28),
              h('span', null, s.player_name), h('span', { class: 'mono accent' }, R.OPENING.employeeNo)) : null,
            canArchive ? h('button', { type: 'button', class: 'btn small memo-top', title: '추리 메모장 (M)', onClick: () => R.pages.memo() },   // D97
              '추리 메모장', R.pages.memoDot(s)) : null,
            canArchive ? h('button', { type: 'button', class: 'btn small archive-btn', onClick: () => R.pages.archive(s) },
              'My Archive', h('span', { class: 'archive-count mono' }, String(s.clue_order.length))) : null)),
        stepBar(s) || '',            // 단계 표시줄이 없는 화면(엔딩 수집 등)에 "null" 글자가 찍히지 않게
        R.pages[s.page](s));
      if (DEV) root.append(devPanel(s));
    },
    goHub() { location.href = encodeURI(HUB_URL); },
    goDemo() {
      const state = app.state;
      const query = new URLSearchParams();
      if (state.ending_evaluation) {
        query.set('restart', '1');
        const seen = S.endingsSeen();
        if (seen[2] && seen[3] && !seen[1]) query.set('remaining-ending', '1');
      }
      const replayPage = L.choiceReplayPage(state);
      if (replayPage) query.set('choice', replayPage === '06' ? 'search' : '1');
      const href = encodeURI(DEMO_URL) + (query.size ? '?' + query : '');
      /* 엔딩 3 배경음은 데모 종료 안내로 넘어가며 끝낸다 — 짧게 줄인 뒤 이동 (D110) */
      if (R.sound && R.sound.playing('end3bgm')) {
        R.sound.stop('end3bgm', 0.3);
        setTimeout(() => { location.href = href; }, 320);
        return;
      }
      location.href = href;
    }
  });

  /* 화면이 실제로 바뀐 순간에만 단계 진입을 기록한다 (플레이 기록 전용, js/analytics.js) */
  function trackStage(state, previous) {
    if (!R.analytics) return;
    R.analytics.checkpoint(state, 'stage');
    R.analytics.stage(state, state.page, null, previous);
  }

  /* ---------- 상단 진행 단계 표시줄 (수색 1부터). 이미 진행한 단계는 눌러서 돌아갈 수 있다 ---------- */
  function stepBar(s) {
    if (!L.STEPS.some(([p]) => p === s.page)) return null;
    return h('nav', { class: 'steps', 'aria-label': '진행 단계' }, L.STEPS.map(([p, label], i) => {
      const cur = p === s.page;
      const reached = L.stepReached(s, p);
      const can = L.canJump(s, p);
      return h('button', { type: 'button', class: 'step-tab' + (cur ? ' on' : '') + (reached ? ' reached' : '') + (can ? ' can' : ''),
        disabled: !can, 'aria-current': cur ? 'step' : null, title: can ? label + '(으)로 돌아가기' : null,
        onClick: () => {
          const from = s.page;
          let moved = false;
          app.commit((st) => { moved = L.jump(st, p); });
          if (moved && R.analytics) R.analytics.jump(app.state, from, p);
        } },
      h('span', { class: 'step-no mono' }, String(i + 1).padStart(2, '0')), h('span', null, label));
    }));
  }

  /* ---------- 개발용 패널 (?dev=1) ---------- */
  function devPanel(s) {
    const allClues = () => app.commit((st) => {
      R.CLUES.filter((c) => c.search && c.search <= L.searchStage(st)).forEach((c) => L.openClue(st, c.key));
    });
    const toggle = (id) => app.commit((st) => { st['connection_' + id] = !st['connection_' + id]; L.recompute(st); });
    return h('aside', { class: 'dev' },
      h('p', { class: 'mono' }, 'DEV · ' + s.page),
      button('이 단계 자료 모두 열람', allClues, { small: true }),
      h('div', { class: 'dev-conns' }, R.NORMAL_CONNECTIONS.map((id) =>
        button(id + (s['connection_' + id] ? ' ✓' : ''), () => toggle(id), { small: true, primary: s['connection_' + id], disabled: s.board_locked }))),
      button('진행 칸 지우기', () => { S.clearCase(); S.setStatus('none'); location.reload(); }, { small: true }));
  }

  /* M 키: 추리 메모장 열기 (D97). 글을 쓰는 중이거나 오프닝·엔딩·엔딩 수집 화면에서는 동작하지 않는다. 닫기는 Esc */
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyM' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;   // 한글 입력 상태(ㅡ)에서도 같은 키
    const a = document.activeElement;
    if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable)) return;
    const s = app.state;
    if (!s || ['01', 'ending', 'collection'].includes(s.page) || document.querySelector('.memo-over')) return;
    e.preventDefault();
    R.pages.memo();
  });

  applyReduced();
  if (R.sound) R.sound.preload(Object.keys(R.SFX || {}).filter((id) => !['1', '2', '32'].includes(id) && R.SFX[id].bus !== 'bgm'));   // 게임에서 쓰는 효과음 미리 받기 (D83, 허브 배경음 제외 D91)
  if (RECORDS_ONLY) bootRecords();
  else {
    app.state = boot();
    app.render();
    /* 첫 화면이 그려져 조작할 수 있게 된 다음에 기록한다 (판 번호 → 새 판 시작·복원 → 이미 지나간 지점) */
    if (R.analytics) {
      const s = app.state;
      const A = R.analytics;
      let touched = A.ensureId(s, freshStart);
      A.begin(s);
      /* 새로고침은 '복원'으로 세지 않는다 — 허브에서 고른 이어하기·중간 세이브와 이 탭의 첫 진입만 복원이다 */
      const firstInTab = window.RTRACK ? window.RTRACK.onceInTab('game') : true;
      if (entry.resumeType === 'auto' && !firstInTab) entry.resumeType = null;
      if (freshStart && A.gameStart(s, entry.startMode || 'new')) touched = true;
      if (entry.retry) A.retryStarted(s, entry.retry, entry.priorEnding);
      else if (entry.resumeType) A.resume(s, entry.resumeType, entry.fallback);
      if (A.milestones(s)) touched = true;
      /* 이 문서에서 실제로 보고 있는 화면 (새로고침·복원 구분) */
      A.stage(s, s.page, freshStart ? 'forward' : entry.retry ? 'retry' : entry.resumeType ? 'restore' : 'reload', null);
      if (touched) S.saveCase(s);
    }
  }
})(window.R01);
