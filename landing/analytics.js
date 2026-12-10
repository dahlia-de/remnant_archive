/* 랜딩 페이지 기록 전송 (Amplitude) — 홍보 페이지 쪽
   게임 쪽은 shinip/js/analytics.js. 같은 Project API Key를 쓰고, 같은 방식으로 불러온다.
   랜딩(/)과 게임(/play/)은 같은 주소(도메인)에 올라가므로, 방문자 구분과 세션은 SDK가 알아서 이어 준다.

   보내는 이벤트 2개
     landing_view     랜딩 화면이 처음 보일 때 (페이지를 열 때마다 한 번)
     demo_cta_click   [브라우저로 플레이]를 눌러 게임으로 넘어갈 때 (+ cta_location)
   두 이벤트 모두 주소에 붙어 온 utm_source · utm_medium · utm_campaign · utm_content 를 함께 넣는다.

   규칙
   - 전송이 실패하거나 SDK를 못 받아도 페이지와 버튼은 그대로 동작한다. 이동을 막지 않는다.
   - 버튼이 잠겨 있을 때(게임 수정 중 '준비 중', 휴대폰에서 'PC에서 플레이하세요')는 이동이 없으므로 보내지 않는다.
   - 사람을 알아볼 수 있는 값은 어떤 속성에도 넣지 않는다. */
(function () {
  var API_KEY = '23a8ee45f609a453810e946cb19712e6';
  var SDK_URL = 'https://cdn.amplitude.com/libs/analytics-browser-2.17.0-min.js.gz';
  var BUILD_VERSION = 'demov3';     // desktop/package.json 의 demoLabel 과 같게 유지한다 (tests/logic.test.js 가 검사)

  var phase = 'loading';           // loading → ready / off
  var pending = [];

  /* 주소에 붙어 온 유입 정보. 없으면 넣지 않는다 */
  var utm = (function () {
    var out = {};
    try {
      var q = new URLSearchParams(location.search);
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content'].forEach(function (k) {
        var v = q.get(k);
        if (v) out[k] = v;
      });
    } catch (e) { /* 아주 오래된 환경 */ }
    return out;
  })();

  function props(extra) {
    var out = { build_version: BUILD_VERSION };
    Object.keys(utm).forEach(function (k) { out[k] = utm[k]; });
    if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    return out;
  }

  function track(name, p) {
    try { window.amplitude.track(name, p); } catch (e) { /* 전송 실패는 무시 */ }
  }

  function send(name, p) {
    if (phase === 'off') return;
    if (phase === 'ready') { track(name, p); return; }
    if (pending.length < 20) pending.push([name, p]);
  }

  /* SDK 내려받기 → 초기화 */
  var el = document.createElement('script');
  el.async = true;
  el.src = SDK_URL;
  el.onload = function () {
    try {
      window.amplitude.init(API_KEY, undefined, {
        autocapture: {
          attribution: true,
          sessions: true,
          pageViews: false,          // landing_view 를 직접 보낸다
          formInteractions: false,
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

  /* ---------- landing_view ---------- */
  send('landing_view', props());

  /* ---------- demo_cta_click ----------
     버튼이 살아 있을 때만 보낸다. 페이지를 떠나는 중에도 전송이 끊기지 않도록 beacon 방식으로 바꿔 보내고,
     기다리지 않고 바로 이동하게 둔다 (이동을 막지 않는다) */
  Array.prototype.slice.call(document.querySelectorAll('[data-link="play"]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;   // 잠긴 버튼 = 이동 없음
      if (phase === 'ready') {
        try { window.amplitude.setTransport('beacon'); } catch (e) { /* 지원하지 않으면 기본 방식 */ }
      }
      send('demo_cta_click', props({ cta_location: btn.getAttribute('data-cta') || 'unknown' }));
      try { window.amplitude.flush(); } catch (e) { /* 아직 준비 전이면 그대로 둔다 */ }
    });
  });
})();
