/* 플레이 기록 전송 (Amplitude) — 게임 쪽
   랜딩 페이지 쪽은 landing/analytics.js. 같은 Project API Key를 쓰고, 같은 방식으로 불러온다.

   보내는 이벤트 4개. 공통 속성은 playthrough_id · case_id · build_version
     game_start                새 판에서 첫 조작이 가능해진 순간 (+ start_mode)
     first_clue_acquired       첫 필수 자료가 My Archive에 들어간 직후 (+ clue_id)
     first_clue_combo_success  일반 조합(NEW 카드)을 처음 성공한 직후 (+ combo_id)
     demo_ending_reached       그 판에서 엔딩 화면이 처음 나온 순간 (+ ending_id · investigation_grade)

   규칙
   - 판 구분은 playthrough_id. 진행 칸(state)에 함께 저장되므로 새로고침·이어하기에도 그대로다.
   - 네 이벤트는 한 판에 한 번씩만 보낸다. 보냈는지는 state.analytics_sent 에 적어 함께 저장한다.
   - 플레이어가 입력한 이름, 고른 아바타처럼 사람을 알아볼 수 있는 값은 어떤 속성에도 넣지 않는다.
   - SDK를 못 받거나 전송이 막혀도(오프라인, Windows 앱의 외부 요청 차단) 게임 진행에는 영향이 없다.
     이 파일의 모든 실패는 조용히 무시하고 게임은 그대로 돌아간다. */
window.R01 = window.R01 || {};
(function (R) {
  const A = (R.analytics = {});

  const API_KEY = '23a8ee45f609a453810e946cb19712e6';
  const SDK_URL = 'https://cdn.amplitude.com/libs/analytics-browser-2.17.0-min.js.gz';
  const CASE_ID = 'present-01';
  const BUILD_VERSION = 'demov3';     // desktop/package.json 의 demoLabel 과 같게 유지한다 (tests/logic.test.js 가 검사)
  const MAX_PENDING = 20;            // SDK를 기다리는 사이 쌓아 두는 이벤트 수

  let phase = 'idle';                // idle → loading → ready / off
  const pending = [];

  /* 판 번호. store.js 의 세이브 번호와 같은 방식 (crypto 없이도 만들 수 있다) */
  function newId() {
    return 'pt' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function track(name, props) {
    try { window.amplitude.track(name, props); } catch (e) { /* 전송 실패는 무시 */ }
  }

  /* SDK 내려받기 → 초기화. 못 받으면 꺼 둔다 */
  function load() {
    if (phase !== 'idle') return;
    if (typeof document === 'undefined' || !document.head) { phase = 'off'; return; }
    phase = 'loading';
    const el = document.createElement('script');
    el.async = true;
    el.src = SDK_URL;
    el.onload = function () {
      try {
        window.amplitude.init(API_KEY, undefined, {
          autocapture: {
            attribution: true,       // 랜딩에서 받은 유입 정보를 이어서 본다
            sessions: true,
            pageViews: false,
            formInteractions: false, // 이름 입력칸을 건드리지 않는다
            fileDownloads: false,
            elementInteractions: false
          }
        });
        phase = 'ready';
        pending.splice(0).forEach(function (q) { track(q[0], q[1]); });
      } catch (e) {
        phase = 'off';
        pending.length = 0;
      }
    };
    el.onerror = function () { phase = 'off'; pending.length = 0; };
    document.head.appendChild(el);
  }

  function send(name, props) {
    if (phase === 'off') return;
    if (phase === 'ready') { track(name, props); return; }
    if (pending.length < MAX_PENDING) pending.push([name, props]);
  }

  /* ---------- 상태에서 읽어 오는 값 ---------- */
  /* 필수 자료 = 선택 자료(optional)와 시스템이 만들어 주는 자료(06-G)를 뺀 것 */
  function requiredKeys() {
    return (R.CLUES || []).filter(function (c) { return !c.optional && c.source !== 'system'; })
      .map(function (c) { return c.key; });
  }
  function clueId(key) {
    const hit = (R.CLUES || []).find(function (c) { return c.key === key; });
    return hit ? hit.id : key;
  }
  function firstClueKey(s) {
    const req = requiredKeys();
    return (s.clue_order || []).find(function (k) { return req.includes(k); }) || null;
  }
  function firstComboId(s) {
    return (R.NORMAL_CONNECTIONS || []).find(function (id) { return s['connection_' + id]; }) || null;
  }
  function base(s) {
    return { playthrough_id: s.playthrough_id || null, case_id: CASE_ID, build_version: BUILD_VERSION };
  }

  /* ---------- 밖에서 부르는 함수 ---------- */
  /* 판 번호를 붙인다. 이 기능이 생기기 전에 시작된 세이브라면, 이미 지난 지점은 '보낸 것'으로 적어
     뒤늦게 올라가지 않게 한다 (그 판의 남은 지점은 정상으로 기록된다).
     상태를 고쳤으면 true — 부르는 쪽에서 저장한다 */
  A.ensureId = function (s) {
    if (!s || s.playthrough_id) return false;
    s.playthrough_id = newId();
    const sent = (s.analytics_sent = s.analytics_sent || {});
    const resumed = (s.clue_order || []).length > 0 || s.page !== '01' || !!s.ending_evaluation;
    if (resumed) {
      sent.game_start = true;
      if (firstClueKey(s)) sent.first_clue = true;
      if (firstComboId(s)) sent.first_combo = true;
      if (s.ending_evaluation) sent.ending = true;
    }
    return true;
  };

  /* 새 판의 첫 조작이 가능해진 순간 */
  A.gameStart = function (s, mode) {
    if (!s) return false;
    const sent = (s.analytics_sent = s.analytics_sent || {});
    if (sent.game_start) return false;
    sent.game_start = true;
    send('game_start', Object.assign(base(s), { start_mode: mode || 'new' }));
    return true;
  };

  /* 진행이 바뀔 때마다 불러, 아직 안 보낸 지점이 지나갔으면 보낸다 */
  A.milestones = function (s) {
    if (!s) return false;
    const sent = (s.analytics_sent = s.analytics_sent || {});
    let changed = false;

    if (!sent.first_clue) {
      const key = firstClueKey(s);
      if (key) {
        sent.first_clue = true;
        changed = true;
        send('first_clue_acquired', Object.assign(base(s), { clue_id: clueId(key) }));
      }
    }
    if (!sent.first_combo) {
      const id = firstComboId(s);
      if (id) {
        sent.first_combo = true;
        changed = true;
        send('first_clue_combo_success', Object.assign(base(s), { combo_id: id }));
      }
    }
    if (!sent.ending && s.ending_evaluation && s.ending_id) {
      sent.ending = true;
      changed = true;
      send('demo_ending_reached', Object.assign(base(s), {
        ending_id: s.ending_id, investigation_grade: s.investigation_grade || null
      }));
    }
    return changed;
  };

  load();
})(window.R01);
