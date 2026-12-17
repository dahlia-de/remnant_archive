/* 공통 기록 전송 코어 (Amplitude) — 랜딩·허브·게임·데모 종료 네 화면이 함께 쓴다.
   이 파일에는 '어떻게 보내는가'만 있다. '무엇을 보내는가'(이벤트)는 각 화면 쪽에 있다.
     랜딩        landing/analytics.js
     허브        index (1).html 안쪽 스크립트
     게임        shinip/js/analytics.js (+ 각 화면 파일에서 부르는 자리)
     데모 종료    shinip_demo_complete.html 안쪽 스크립트

   불러오는 방법 (화면 이름을 data-surface 로 적는다)
     <script src="shinip/js/track.js?v=38" data-surface="hub"></script>
   랜딩처럼 다른 파일이 끼워 넣을 때는 window.RTRACK_SURFACE 를 먼저 정해 둔다.

   규칙
   - 게임과 분석을 섞지 않는다. 이 파일의 모든 실패는 조용히 무시하고 화면은 그대로 돌아간다.
   - SDK를 못 받거나(차단·오프라인) 저장소를 못 써도 플레이와 페이지 이동을 막지 않는다.
   - 사람을 알아볼 수 있는 값(이름·아바타·메모·조회 문자열·코드 답안·주소 전체)은 어떤 속성에도 넣지 않는다.
   - Windows 앱(app://)과 파일 직접 열기(file://)에서는 아예 꺼진다 — 웹에서만 기록한다.
   - 개발·스테이징에서는 테스트용 키가 있을 때만 보낸다. 없으면 '모의(mock)'로만 쌓고 전송하지 않는다
     (운영 프로젝트로 테스트 데이터를 보내지 않기 위해서다). */
(function () {
  'use strict';
  if (window.RTRACK) return;

  /* ---------- 설정 ---------- */
  /* 웹 공개용 Project API Key (운영). Secret·관리자 토큰은 이 파일에 넣지 않는다 */
  var API_KEY_PROD = '23a8ee45f609a453810e946cb19712e6';
  /* 개발·스테이징 전용 Project API Key. 비어 있으면 개발·스테이징에서는 전송하지 않는다(모의 기록만).
     운영 키를 여기에 복사하지 말 것 — 테스트 데이터가 운영 지표에 섞인다 */
  var API_KEY_TEST = '';
  var SDK_URL = 'https://cdn.amplitude.com/libs/analytics-browser-2.17.0-min.js.gz';

  var CASE_ID = 'present-01';
  var BUILD_VERSION = 'demov3';     // desktop/package.json 의 demoLabel 과 같게 유지한다 (tests/logic.test.js 가 검사)
  var MAX_PENDING = 60;             // SDK를 기다리는 사이 쌓아 두는 이벤트 수
  var MAX_LOG = 400;                // 모의 기록 보관 수 (QA용, 전송하지 않는다)
  var VALUE_MAX = 64;               // UTM 값 길이 제한

  /* 저장 칸 (모두 새 이름 — 게임 저장 칸 remnant.present-01 · remnant.global 은 건드리지 않는다) */
  var ATTR_KEY = 'remnant.track.attr';       // localStorage: 최초·최근 태그 유입
  var VISIT_KEY = 'remnant.track.visit';     // sessionStorage: 이번 방문의 유입 맥락
  var ENTRY_KEY = 'remnant.track.entry';     // sessionStorage: 허브로 들어온 경로
  var TRAFFIC_KEY = 'remnant.track.traffic'; // localStorage: developer / partner / player
  var ENV_KEY = 'remnant.track.env';         // localStorage: development / staging / production (수동 지정)

  var UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'];
  var ATTR_FIELDS = ['source', 'medium', 'campaign', 'content'];
  var TRAFFIC_VALUES = ['developer', 'partner', 'player'];
  var ENV_VALUES = ['development', 'staging', 'production'];

  /* ---------- 작은 도구 ---------- */
  function q(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
  function getLocal(k) { return q(function () { return localStorage.getItem(k); }, null); }
  function setLocal(k, v) { return q(function () { localStorage.setItem(k, v); return true; }, false); }
  function getSession(k) { return q(function () { return sessionStorage.getItem(k); }, null); }
  function setSession(k, v) { return q(function () { sessionStorage.setItem(k, v); return true; }, false); }
  function delSession(k) { return q(function () { sessionStorage.removeItem(k); return true; }, false); }
  function readJson(raw) { return q(function () { return JSON.parse(raw || 'null'); }, null); }

  var storageOk = setLocal('remnant.track.probe', '1');
  if (storageOk) q(function () { localStorage.removeItem('remnant.track.probe'); });

  /* 화면 이름 */
  function findSurface() {
    if (window.RTRACK_SURFACE) return String(window.RTRACK_SURFACE);
    var el = document.currentScript;
    if (el && el.getAttribute('data-surface')) return el.getAttribute('data-surface');
    var all = document.querySelectorAll('script[data-surface]');
    if (all.length) return all[all.length - 1].getAttribute('data-surface');
    return 'unknown';
  }
  var surface = findSurface();

  /* ---------- 환경 판정 ---------- */
  var proto = q(function () { return location.protocol; }, '') || '';
  var host = q(function () { return location.hostname; }, '') || '';
  /* Windows 앱(app://)·파일 직접 열기(file://)는 웹 배포가 아니다 → 전송도 모의 기록도 하지 않는다 */
  var isWeb = proto === 'http:' || proto === 'https:';

  function findEnvironment() {
    var manual = getLocal(ENV_KEY);
    if (manual && ENV_VALUES.indexOf(manual) >= 0) return manual;
    if (!isWeb) return 'development';
    if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '0.0.0.0' ||
      /^(10|127)\./.test(host) || /^192\.168\./.test(host) || /\.local$/.test(host) || host === '') return 'development';
    if (/(^|[.-])(staging|stage|preview|test|dev)([.-]|$)/.test(host)) return 'staging';
    return 'production';
  }
  var environment = findEnvironment();

  /* 트래픽 구분: 로컬 설정(localStorage)에 적힌 값만 쓴다. ?traffic=developer 로 한 번 적어 두면 유지된다.
     이름·이메일 같은 사람 정보는 쓰지 않는다 — 셋 중 하나의 고정 분류값뿐이다 */
  function findTraffic() {
    var fromUrl = q(function () { return new URLSearchParams(location.search).get('traffic'); }, null);
    if (fromUrl && TRAFFIC_VALUES.indexOf(fromUrl) >= 0) { setLocal(TRAFFIC_KEY, fromUrl); return fromUrl; }
    var saved = getLocal(TRAFFIC_KEY);
    if (saved && TRAFFIC_VALUES.indexOf(saved) >= 0) return saved;
    return environment === 'production' ? 'player' : 'developer';
  }
  var trafficType = findTraffic();

  /* 보낼까 · 모의로만 쌓을까 · 아예 끌까 */
  var apiKey = environment === 'production' ? API_KEY_PROD : API_KEY_TEST;
  var mode = !isWeb ? 'off' : (apiKey ? 'send' : 'mock');

  /* ---------- 유입(UTM) ---------- */
  /* 값 다듬기: 소문자 · 영숫자와 _ - 만 남긴다 (itch.io → itch_io). 게시물 번호 목록은 어디에도 적지 않는다 */
  function normValue(v) {
    if (v == null) return '';
    var t = String(v).trim().toLowerCase().slice(0, VALUE_MAX * 2);
    t = t.replace(/[^a-z0-9_-]+/g, '_').replace(/_{2,}/g, '_').replace(/^_+|_+$/g, '');
    return t.slice(0, VALUE_MAX);
  }
  function readUrlUtm() {
    var out = {};
    q(function () {
      var p = new URLSearchParams(location.search);
      UTM_KEYS.forEach(function (k) {
        var v = normValue(p.get(k));
        if (v) out[k] = v;
      });
    });
    return out;
  }
  function sameUtm(a, b) {
    a = a || {}; b = b || {};
    return UTM_KEYS.every(function (k) { return (a[k] || '') === (b[k] || ''); });
  }
  function hasAny(u) { return UTM_KEYS.some(function (k) { return !!(u && u[k]); }); }

  var visit = null;          // { utm, tagged, started_at }
  var newInflow = false;     // 이번 문서 열기가 '새 유입'인가

  function resolveVisit() {
    var url = readUrlUtm();
    var stored = readJson(getSession(VISIT_KEY));
    if (hasAny(url)) {
      if (stored && sameUtm(stored.utm, url)) return stored;   // 처리한 주소를 새로고침한 것 — 새 유입이 아니다
      newInflow = true;
      var v = { utm: url, tagged: true, started_at: Date.now() };
      setSession(VISIT_KEY, JSON.stringify(v));
      return v;
    }
    if (stored) return stored;                                  // 같은 방문의 내부 이동·새로고침·이어하기
    newInflow = true;                                           // 태그 없는 새 방문
    var u = { utm: {}, tagged: false, started_at: Date.now() };
    setSession(VISIT_KEY, JSON.stringify(u));
    return u;
  }
  visit = resolveVisit();

  /* 이번 방문의 유입을 이벤트 속성으로. 태그가 하나도 없으면 utm_source 만 untagged, 나머지 세 개는 넣지 않는다 */
  function visitProps() {
    var out = {};
    if (visit.tagged) {
      UTM_KEYS.forEach(function (k) { if (visit.utm[k]) out[k] = visit.utm[k]; });
      return out;
    }
    out.utm_source = 'untagged';
    return out;
  }

  /* 최초·최근 태그 유입 (사용자 속성). 새 외부 유입일 때 한 번만 갱신한다 */
  var attr = readJson(getLocal(ATTR_KEY)) || {};
  function applyAttribution() {
    if (!newInflow) return;
    var firstNew = null, lastSet = null, lastUnset = null;
    if (visit.tagged) {
      if (!attr.first) {
        firstNew = {};
        ATTR_FIELDS.forEach(function (f) { if (visit.utm['utm_' + f]) firstNew[f] = visit.utm['utm_' + f]; });
        attr.first = firstNew;
      }
      lastSet = {}; lastUnset = [];
      ATTR_FIELDS.forEach(function (f) {
        var v = visit.utm['utm_' + f];
        if (v) lastSet[f] = v; else lastUnset.push(f);        // 빠진 값은 비워 이전 캠페인이 섞이지 않게
      });
      attr.last = lastSet;
    } else if (!attr.first) {
      firstNew = { source: 'untagged' };                       // 첫 방문부터 태그가 없으면 여기서 확정한다
      attr.first = firstNew;
    }
    setLocal(ATTR_KEY, JSON.stringify(attr));
    if (!firstNew && !lastSet) return;
    var ops = { set: {}, setOnce: {}, unset: [] };
    if (firstNew) ATTR_FIELDS.forEach(function (f) { if (firstNew[f]) ops.setOnce['first_' + f] = firstNew[f]; });
    if (lastSet) {
      Object.keys(lastSet).forEach(function (f) { ops.set['last_' + f] = lastSet[f]; });
      (lastUnset || []).forEach(function (f) { ops.unset.push('last_' + f); });
    }
    identify(ops);
  }

  /* ---------- 활성 시간 (탭이 보이고 초점이 있을 때만) ---------- */
  var nowFn = function () { return Date.now(); };
  var activeMs = 0;            // 이 문서에서 쌓인 활성 시간
  var activeSince = null;      // 쌓는 중이면 시작 시각, 멈춰 있으면 null
  function isActive() {
    var visible = q(function () { return document.visibilityState !== 'hidden'; }, true);
    var focused = q(function () { return typeof document.hasFocus === 'function' ? document.hasFocus() : true; }, true);
    return visible && focused;
  }
  function pumpActive() {
    var on = isActive();
    if (on && activeSince === null) { activeSince = nowFn(); return; }      // 중복된 신호로 같은 시간을 더하지 않는다
    if (!on && activeSince !== null) { activeMs += nowFn() - activeSince; activeSince = null; }
  }
  function activeMsNow() { return activeMs + (activeSince === null ? 0 : nowFn() - activeSince); }
  function activeSecNow() { return Math.floor(activeMsNow() / 1000); }

  var pauseHooks = [];
  function onPause(fn) { pauseHooks.push(fn); }
  function firePause(reason) { pauseHooks.forEach(function (fn) { q(function () { fn(reason); }); }); }

  q(function () {
    document.addEventListener('visibilitychange', function () {
      pumpActive();
      if (!isActive()) firePause('hidden');
    });
    window.addEventListener('blur', function () { pumpActive(); if (!isActive()) firePause('hidden'); });
    window.addEventListener('focus', function () { pumpActive(); });
    window.addEventListener('pagehide', function () { pumpActive(); firePause('hidden'); });
  });
  pumpActive();

  /* ---------- 전송 ---------- */
  var phase = mode === 'off' ? 'off' : 'idle';     // idle → loading → ready / off
  var pending = [];
  var identifyOps = [];
  var log = [];

  function record(name, props) {
    if (log.length >= MAX_LOG) log.shift();
    log.push({ event: name, props: props, at: Date.now() });
  }

  function rawTrack(name, props) {
    q(function () { window.amplitude.track(name, props); });
  }
  function runIdentify() {
    if (!identifyOps.length) return;
    q(function () {
      var I = window.amplitude.Identify;
      if (!I) { identifyOps.length = 0; return; }
      var ops = identifyOps.splice(0);
      var id = new I();
      ops.forEach(function (o) {
        q(function () {
          Object.keys(o.setOnce || {}).forEach(function (k) { id.setOnce(k, o.setOnce[k]); });
          Object.keys(o.set || {}).forEach(function (k) { id.set(k, o.set[k]); });
          Object.keys(o.postInsert || {}).forEach(function (k) { id.postInsert(k, o.postInsert[k]); });
          (o.unset || []).forEach(function (k) { id.unset(k); });
        });
      });
      window.amplitude.identify(id);
    });
  }

  /* 사용자 속성 한 묶음. mock 모드에서도 QA가 볼 수 있게 기록만 남긴다 */
  function identify(ops) {
    if (mode === 'off') return;
    var has = Object.keys(ops.set || {}).length || Object.keys(ops.setOnce || {}).length ||
      Object.keys(ops.postInsert || {}).length || (ops.unset || []).length;
    if (!has) return;
    if (mode === 'mock') { record('[identify]', ops); return; }
    identifyOps.push(ops);
    if (phase === 'ready') runIdentify();
  }

  function load() {
    if (phase !== 'idle') return;
    if (typeof document === 'undefined' || !document.head) { phase = 'off'; return; }
    phase = 'loading';
    var el = document.createElement('script');
    el.async = true;
    el.src = SDK_URL;
    el.onload = function () {
      try {
        window.amplitude.init(apiKey, undefined, {
          autocapture: {
            attribution: false,      // 유입은 이 파일이 직접 다룬다 (자동 유입 속성이 수동 UTM을 덮어쓰지 않게)
            sessions: true,
            pageViews: false,        // 화면별 이벤트를 직접 보낸다
            formInteractions: false, // 이름 입력칸·조회칸을 건드리지 않는다
            fileDownloads: false,
            elementInteractions: false
          }
        });
        phase = 'ready';
        runIdentify();
        pending.splice(0).forEach(function (x) { rawTrack(x[0], x[1]); });
      } catch (e) {
        phase = 'off';
        pending.length = 0;
        identifyOps.length = 0;
      }
    };
    el.onerror = function () { phase = 'off'; pending.length = 0; identifyOps.length = 0; };
    document.head.appendChild(el);
  }

  /* 공통 속성. 값이 없는 속성은 넣지 않는다 */
  function common() {
    var out = {
      environment: environment,
      traffic_type: trafficType,
      case_id: CASE_ID,
      build_version: BUILD_VERSION,
      surface: surface
    };
    var v = visitProps();
    Object.keys(v).forEach(function (k) { out[k] = v[k]; });
    return out;
  }
  function clean(props) {
    var out = {};
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === undefined || v === null || v === '') return;
      out[k] = v;
    });
    return out;
  }

  function track(name, props) {
    if (mode === 'off') return false;
    var all = clean(Object.assign(common(), props || {}));
    record(name, all);
    if (mode === 'mock') return true;                  // 테스트 키가 없으면 전송하지 않는다
    if (phase === 'off') return false;
    if (phase === 'ready') { rawTrack(name, all); return true; }
    if (pending.length < MAX_PENDING) pending.push([name, all]);
    return true;
  }

  function userProps(set, setOnce, inserts) {
    identify({ set: clean(set), setOnce: clean(setOnce), postInsert: clean(inserts), unset: [] });
  }

  /* 화면을 떠나는 중에도 전송이 끊기지 않도록 (이동을 막지 않는다) */
  function flushBeacon() {
    if (mode !== 'send' || phase !== 'ready') return;
    q(function () { window.amplitude.setTransport('beacon'); });
    q(function () { window.amplitude.flush(); });
  }

  /* 로더·초기화 오류 (자유 형식 글·주소는 보내지 않고 고정 분류값만) */
  var failSent = {};
  function loadFailed(code) {
    var c = ['script_error', 'resource_error', 'promise_rejection', 'storage_unavailable', 'timeout'].indexOf(code) >= 0 ? code : 'script_error';
    if (failSent[c]) return;                       // 같은 종류는 문서당 한 번
    failSent[c] = true;
    track('game_load_failed', { surface: surface, error_code: c });
  }
  /* 초기화에 꼭 필요한 파일(스크립트·스타일)을 못 받았을 때만 resource_error 로 본다.
     그림·소리·영상 하나가 빠진 것은 화면이 스스로 대체하므로 오류로 단정하지 않는다 */
  var NEEDED = { SCRIPT: 1, LINK: 1 };
  q(function () {
    window.addEventListener('error', function (e) {
      var t = e && e.target;
      if (t && t !== window && t.tagName) {
        if (NEEDED[t.tagName]) loadFailed('resource_error');
        return;
      }
      loadFailed('script_error');
    }, true);
    window.addEventListener('unhandledrejection', function () { loadFailed('promise_rejection'); });
  });
  if (!storageOk) loadFailed('storage_unavailable');

  /* ---------- 밖으로 내보내는 것 ---------- */
  var T = (window.RTRACK = {
    surface: surface,
    environment: environment,
    trafficType: trafficType,
    caseId: CASE_ID,
    buildVersion: BUILD_VERSION,
    mode: mode,                 // send / mock / off
    isWeb: isWeb,
    newInflow: function () { return newInflow; },
    visit: function () { return { tagged: visit.tagged, utm: Object.assign({}, visit.utm) }; },
    utmProps: visitProps,
    attribution: function () { return JSON.parse(JSON.stringify(attr || {})); },
    track: track,
    user: userProps,
    flush: flushBeacon,
    loadFailed: loadFailed,
    activeSec: activeSecNow,
    activeMs: activeMsNow,
    isActive: isActive,
    onPause: onPause,
    log: log,
    /* 허브로 들어온 경로를 한 번만 전달한다 (랜딩 CTA · 엔딩 복귀) */
    setEntry: function (v) { setSession(ENTRY_KEY, String(v)); },
    takeEntry: function () { var v = getSession(ENTRY_KEY); if (v) delSession(ENTRY_KEY); return v || null; },
    /* 이 탭에서 처음인가 (새로고침과 처음 들어옴을 가른다) */
    onceInTab: function (key) {
      var k = 'remnant.track.tab.' + key;
      if (getSession(k)) return false;
      setSession(k, '1');
      return true;
    },
    /* 모의 시계 — 테스트에서만 쓴다. 바꾸면 활성 누적도 0부터 다시 센다 */
    __setClock: function (fn) {
      nowFn = fn || function () { return Date.now(); };
      activeMs = 0;
      activeSince = isActive() ? nowFn() : null;
    },
    __pump: pumpActive
  });

  applyAttribution();
  if (mode === 'send') load();
  if (mode === 'mock' && window.console && /[?&]track_debug=1/.test(q(function () { return location.search; }, '') || '')) {
    q(function () { console.info('[track] mock 모드 — 전송하지 않습니다. RTRACK.log 를 확인하세요.'); });
  }
  return T;
})();
