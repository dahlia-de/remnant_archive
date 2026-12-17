/* 랜딩 페이지 기록 전송 (Amplitude) — 홍보 페이지 쪽
   보내는 방법(SDK·유입·환경·활성 시간)은 게임 쪽과 같은 코어 파일 하나를 쓴다: shinip/js/track.js.
   랜딩(/)과 게임(/play/)은 같은 주소(도메인)에 올라가므로 방문자 구분(익명 ID)과 세션은 SDK가 그대로 이어 준다.

   보내는 이벤트 5개
     landing_view         랜딩 화면이 처음 보일 때 (버튼 상태를 판정한 뒤, 페이지를 열 때마다 한 번)
     demo_cta_impression  [브라우저로 플레이]가 절반 이상 1초 보였을 때 (위치별 문서당 한 번)
     demo_cta_click       살아 있는 [브라우저로 플레이]를 눌러 게임으로 넘어갈 때 (+ cta_location)
     pc_notice_viewed     'PC에서 플레이하세요' 안내가 처음 실제로 보일 때
     news_click           [후속 소식 확인하기](공식 X)로 넘어가기 직전
   유입(utm_source·utm_medium·utm_campaign·utm_content)과 environment·traffic_type 등 공통 속성은 코어가 붙인다.

   규칙
   - 전송이 실패하거나 SDK를 못 받아도 페이지와 버튼은 그대로 동작한다. 이동을 막지 않는다.
   - 버튼이 잠겨 있을 때(게임 수정 중 '준비 중', 휴대폰에서 'PC에서 플레이하세요')는 이동이 없으므로 클릭을 보내지 않는다.
   - 사람을 알아볼 수 있는 값은 어떤 속성에도 넣지 않는다. 외부 X 링크에도 식별자를 붙이지 않는다. */
(function () {
  'use strict';

  /* ---------- 코어(track.js) 불러오기 ----------
     저장소에서 열면 landing/index.html → ../shinip/js/track.js
     배포 사이트에서는 / → play/shinip/js/track.js (release/build_release.py 가 만드는 구조) */
  var CORE = /\/landing\//.test(location.pathname) ? '../shinip/js/track.js?v=38' : 'play/shinip/js/track.js?v=38';

  var queue = [];
  function track(name, props) {
    if (window.RTRACK) { try { window.RTRACK.track(name, props); } catch (e) { /* 무시 */ } return; }
    if (queue.length < 30) queue.push([name, props]);
  }
  function flushQueue() {
    queue.splice(0).forEach(function (x) { track(x[0], x[1]); });
  }

  var plays = Array.prototype.slice.call(document.querySelectorAll('[data-link="play"]'));

  /* 플레이 가능 상태: 살아 있음 / 휴대폰·좁은 화면 잠금 / 준비 중 */
  function availability() {
    var el = plays[0];
    if (!el) return 'unavailable';
    if (el.getAttribute('aria-disabled') !== 'true') return 'available';
    return el.hasAttribute('data-label') ? 'pc_only_locked' : 'coming_soon';
  }
  function ctaOf(el) { return el.getAttribute('data-cta') || 'unknown'; }

  var viewSent = false;
  function queueView() {
    if (viewSent) return;
    viewSent = true;
    track('landing_view', { play_availability: availability() });
  }

  function start() {
    queueView();

    /* ---------- demo_cta_impression — 절반 이상 1초, 위치별 문서당 한 번 ---------- */
    var shown = {};
    if (window.IntersectionObserver) {
      var timers = new WeakMap();
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          var loc = ctaOf(e.target);
          if (shown[loc]) { io.unobserve(e.target); return; }
          if (e.isIntersecting && e.intersectionRatio >= 0.5) {
            if (timers.get(e.target)) return;
            timers.set(e.target, setTimeout(function () {
              timers.set(e.target, 0);
              if (shown[loc]) return;
              shown[loc] = true;
              track('demo_cta_impression', { cta_location: loc, play_availability: availability() });
            }, 1000));
          } else {
            clearTimeout(timers.get(e.target));
            timers.set(e.target, 0);
          }
        });
      }, { threshold: [0.5] });
      plays.forEach(function (el) { io.observe(el); });
    }

    /* ---------- pc_notice_viewed — PC 전용 안내가 처음 실제로 보일 때 ---------- */
    var noteSent = false;
    function noteReason() {
      var coarse = window.matchMedia && window.matchMedia('(pointer: coarse) and (max-width: 1024px)').matches;
      return coarse ? 'touch_device' : 'narrow_viewport';
    }
    var notes = Array.prototype.slice.call(document.querySelectorAll('[data-pc-note]'));
    if (notes.length && window.IntersectionObserver) {
      var nio = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (noteSent || !e.isIntersecting) return;          // hidden 이면 넓이가 없어 보이지 않는다
          noteSent = true;
          nio.disconnect();
          track('pc_notice_viewed', { reason: noteReason() });
        });
      }, { threshold: [0.5] });
      notes.forEach(function (el) { nio.observe(el); });
    }
  }

  /* ---------- demo_cta_click ----------
     잠긴 버튼에서는 보내지 않는다. 페이지를 떠나는 중에도 전송이 끊기지 않도록 beacon 으로 바꿔 보내고,
     기다리지 않고 바로 이동하게 둔다 (이동을 막지 않는다) */
  plays.forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;   // 잠긴 버튼 = 이동 없음
      track('demo_cta_click', { cta_location: ctaOf(btn) });
      try {
        window.RTRACK.setEntry('cta');     // 허브가 '랜딩에서 들어옴'으로 읽는다 (같은 탭에서만)
        window.RTRACK.flush();
      } catch (e) { /* 아직 코어를 못 받았으면 그대로 둔다 */ }
    });
  });

  /* ---------- 코어를 내려받고 시작한다 ----------
     버튼 상태 판정(잠금·'준비 중')은 index.html 안쪽 스크립트에서 이 파일보다 먼저 끝나 있다 */
  window.RTRACK_SURFACE = 'landing';
  if (window.RTRACK) {
    queueView();
    start();
  } else {
    queueView();                                        // 코어를 기다리는 동안에도 화면 기록은 쌓아 둔다
    var core = document.createElement('script');
    core.async = true;
    core.src = CORE;
    core.onload = function () { flushQueue(); start(); };
    core.onerror = function () { queue.length = 0; };    // 코어를 못 받으면 조용히 끈다
    document.head.appendChild(core);
  }

  /* ---------- news_click (공식 X) ---------- */
  Array.prototype.slice.call(document.querySelectorAll('[data-link="x"]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      track('news_click', { origin: 'landing' });
      try { window.RTRACK.flush(); } catch (e) { /* 무시 */ }
    });
  });
})();
