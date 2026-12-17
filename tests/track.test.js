/* 기록 전송(Amplitude) 검사 — 브라우저 없이, 모의 SDK로.
   사용: node tests/track.test.js (저장소 루트에서)

   검사하는 것
     1) 환경 분리 — 운영에서만 전송, 개발·스테이징은 테스트 키가 없으면 전송하지 않음, EXE(app://)는 완전히 꺼짐
     2) 유입(UTM) — 정규화, 최초·최근·현재 구분, 태그 없는 방문 untagged, 새로고침은 새 유입 아님 (명세서 A1~A3 · B1~B2)
     3) 활성 시간 — 탭 숨김·초점 상실 동안 멈춤 (활성 40초 → 백그라운드 120초 → 활성 20초 = 60초)
     4) 게임 이벤트 44종 중 게임 쪽 이벤트의 이름·속성·중복 방지 (새로고침·이어하기·재도전 포함)
   실제 전송은 하지 않는다 (모의 SDK). */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const GAME = path.join(ROOT, 'shinip');

let pass = 0, fail = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };
const eq = (a, b, msg) => ok(a === b, msg + ' — 받은 값: ' + JSON.stringify(a) + ' / 기대: ' + JSON.stringify(b));

/* ---------- 아주 작은 브라우저 흉내 ---------- */
function makeStore(seed) {
  const m = Object.assign({}, seed || {});
  return {
    _m: m,
    getItem: (k) => (k in m ? m[k] : null),
    setItem: (k, v) => { m[k] = String(v); },
    removeItem: (k) => { delete m[k]; }
  };
}

function makeEnv(opts) {
  opts = opts || {};
  const listeners = {};
  const sent = [];          // 모의 SDK가 받은 것
  const doc = {
    visibilityState: 'visible',
    hasFocus: () => doc._focus !== false,
    _focus: true,
    currentScript: { getAttribute: (k) => (k === 'data-surface' ? (opts.surface || 'game') : null) },
    querySelectorAll: () => [],
    addEventListener: (n, fn) => { (listeners[n] = listeners[n] || []).push(fn); },
    createElement: () => ({ set onload(f) { this._l = f; }, get onload() { return this._l; }, set onerror(f) { this._e = f; }, get onerror() { return this._e; } }),
    head: { appendChild: (el) => { doc._script = el; } }
  };
  const win = {
    document: doc,
    addEventListener: (n, fn) => { (listeners[n] = listeners[n] || []).push(fn); },
    location: { protocol: opts.protocol || 'https:', hostname: opts.host === undefined ? 'remnant.example' : opts.host, search: opts.search || '', pathname: '/' },
    localStorage: makeStore(opts.local),
    sessionStorage: makeStore(opts.session),
    URLSearchParams, Object, JSON, Date, Math, String, Number, Array, setTimeout, setInterval, clearTimeout, clearInterval,
    console: { info: () => {}, log: () => {} }
  };
  win.window = win;
  vm.createContext(win);
  vm.runInContext(fs.readFileSync(path.join(GAME, 'js', 'track.js'), 'utf8'), win, { filename: 'track.js' });
  const T = win.RTRACK;
  /* 모의 SDK를 붙이고 초기화를 끝낸 척한다 */
  function attachSdk() {
    function Identify() { this.ops = { set: {}, setOnce: {}, unset: [], postInsert: {} }; }
    Identify.prototype.set = function (k, v) { this.ops.set[k] = v; return this; };
    Identify.prototype.setOnce = function (k, v) { this.ops.setOnce[k] = v; return this; };
    Identify.prototype.unset = function (k) { this.ops.unset.push(k); return this; };
    Identify.prototype.postInsert = function (k, v) { this.ops.postInsert[k] = v; return this; };
    win.amplitude = {
      Identify,
      init: () => {},
      track: (name, props) => sent.push({ event: name, props }),
      identify: (id) => sent.push({ event: '[identify]', props: id.ops }),
      setTransport: () => {}, flush: () => {}
    };
    if (doc._script && doc._script.onload) doc._script.onload();
  }
  return { win, doc, T, sent, listeners, attachSdk };
}

/* ---------- 1. 환경 분리 ---------- */
{
  eq(makeEnv({ host: 'remnant.example' }).T.environment, 'production', '운영 호스트 → production');
  eq(makeEnv({ host: 'remnant.example' }).T.mode, 'send', '운영에서는 전송');
  eq(makeEnv({ host: 'localhost' }).T.environment, 'development', 'localhost → development');
  eq(makeEnv({ host: 'localhost' }).T.mode, 'mock', '개발에서는 테스트 키가 없어 전송하지 않음 (모의)');
  eq(makeEnv({ host: 'remnant-staging.example' }).T.environment, 'staging', 'staging 호스트 판정');
  eq(makeEnv({ host: 'remnant-staging.example' }).T.mode, 'mock', '스테이징도 테스트 키가 없으면 전송하지 않음');
  const exe = makeEnv({ protocol: 'app:', host: '' });
  eq(exe.T.mode, 'off', 'Windows 앱(app://)에서는 완전히 꺼짐');
  exe.T.track('game_start', {});
  eq(exe.T.log.length, 0, 'EXE 에서는 모의 기록조차 남기지 않음');
  eq(exe.doc._script, undefined, 'EXE 에서는 SDK 를 내려받지 않음 (외부 요청 없음)');
  eq(makeEnv({ protocol: 'file:' }).T.mode, 'off', '파일 직접 열기(file://)도 꺼짐');

  eq(makeEnv({ host: 'remnant.example' }).T.trafficType, 'player', '운영 기본 트래픽은 player');
  eq(makeEnv({ host: 'localhost' }).T.trafficType, 'developer', '개발 기본 트래픽은 developer');
  const partner = makeEnv({ host: 'remnant.example', search: '?traffic=partner' });
  eq(partner.T.trafficType, 'partner', '?traffic=partner 로 파트너 분리');
  eq(partner.win.localStorage.getItem('remnant.track.traffic'), 'partner', '트래픽 구분은 로컬 설정에 남는다');
  const bad = makeEnv({ host: 'remnant.example', search: '?traffic=hacker' });
  eq(bad.T.trafficType, 'player', '모르는 트래픽 값은 무시');

  /* 공통 속성이 모든 이벤트에 붙는지 */
  const e = makeEnv({ host: 'remnant.example' });
  e.attachSdk();
  e.T.track('landing_view', { play_availability: 'available' });
  const p = e.sent[e.sent.length - 1].props;
  eq(p.environment, 'production', 'environment 공통 속성');
  eq(p.traffic_type, 'player', 'traffic_type 공통 속성');
  eq(p.case_id, 'present-01', 'case_id 공통 속성');
  eq(p.build_version, 'demov3', 'build_version 공통 속성');
  eq(p.utm_source, 'untagged', '태그 없는 방문은 utm_source=untagged');
  ok(!('utm_medium' in p) && !('utm_campaign' in p) && !('utm_content' in p), '태그 없는 방문은 나머지 UTM 을 넣지 않음');
}

/* ---------- 2. 유입(UTM) ---------- */
{
  /* 값 다듬기: itch.io → itch_io, 새 게시물 번호는 코드 수정 없이 통과 */
  const a = makeEnv({ search: '?utm_source=itch.io&utm_medium=referral&utm_campaign=case01_demo&utm_content=game_page' });
  eq(a.T.visit().utm.utm_source, 'itch_io', 'itch.io → itch_io 로 다듬음');
  const n = makeEnv({ search: '?utm_source=x&utm_medium=social&utm_campaign=case01_demo&utm_content=post_999' });
  eq(n.T.visit().utm.utm_content, 'post_999', '처음 보는 게시물 번호도 그대로 수집 (하드코딩 없음)');
  const long = makeEnv({ search: '?utm_source=' + 'a'.repeat(200) });
  eq(long.T.visit().utm.utm_source.length, 64, 'UTM 값 길이를 64자로 제한');

  /* A1 → A2 → A3 (같은 브라우저, 저장소를 이어서 쓴다) */
  const local = {}, session1 = {};
  const a1 = makeEnv({ local, session: session1, search: '?utm_source=x&utm_medium=social&utm_campaign=case01_demo&utm_content=post_001' });
  Object.assign(local, a1.win.localStorage._m);
  let attr = a1.T.attribution();
  eq(attr.first.source, 'x', 'A1 first_source = x');
  eq(attr.last.source, 'x', 'A1 last_source = x');
  eq(a1.T.utmProps().utm_source, 'x', 'A1 이벤트 utm_source = x');

  const a2 = makeEnv({ local, session: {}, search: '?utm_source=itch.io&utm_medium=referral&utm_campaign=case01_demo&utm_content=game_page' });
  Object.assign(local, a2.win.localStorage._m);
  attr = a2.T.attribution();
  eq(attr.first.source, 'x', 'A2 first_source 는 x 그대로 (한 번만 기록)');
  eq(attr.last.source, 'itch_io', 'A2 last_source = itch_io');
  eq(attr.last.content, 'game_page', 'A2 last_content 도 한 묶음으로 교체');
  eq(a2.T.utmProps().utm_source, 'itch_io', 'A2 이벤트 utm_source = itch_io');

  const a3 = makeEnv({ local, session: {}, search: '' });
  Object.assign(local, a3.win.localStorage._m);
  attr = a3.T.attribution();
  eq(attr.first.source, 'x', 'A3 first_source 는 x 그대로');
  eq(attr.last.source, 'itch_io', 'A3 태그 없는 방문은 last_* 를 덮어쓰지 않음');
  eq(a3.T.utmProps().utm_source, 'untagged', 'A3 이벤트 utm_source = untagged');

  /* B1 → B2 (빈 브라우저) */
  const local2 = {};
  const b1 = makeEnv({ local: local2, session: {}, search: '' });
  Object.assign(local2, b1.win.localStorage._m);
  eq(b1.T.attribution().first.source, 'untagged', 'B1 first_source = untagged');
  ok(!b1.T.attribution().last, 'B1 last_* 는 미설정 (문자열로 보내지 않음)');
  const b2 = makeEnv({ local: local2, session: {}, search: '?utm_source=x&utm_medium=social&utm_campaign=case01_demo&utm_content=profile' });
  Object.assign(local2, b2.win.localStorage._m);
  eq(b2.T.attribution().first.source, 'untagged', 'B2 first_source 는 untagged 그대로 (소급하지 않음)');
  eq(b2.T.attribution().last.source, 'x', 'B2 last_source = x');
  eq(b2.T.utmProps().utm_source, 'x', 'B2 이벤트 utm_source = x');

  /* 처음 보는 게시물 값도 설정을 고치지 않고 그대로 담긴다 */
  const localN = {};
  const nw = makeEnv({ local: localN, session: {}, search: '?utm_source=x&utm_medium=social&utm_campaign=case01_demo&utm_content=post_999' });
  Object.assign(localN, nw.win.localStorage._m);
  eq(nw.T.utmProps().utm_content, 'post_999', '처음 보는 post_999 도 코드 수정 없이 수집');
  eq(nw.T.attribution().last.content, 'post_999', '처음 보는 값이 last_content 에 들어감');
  const nw2 = makeEnv({ local: {}, session: {}, search: '?utm_source=threads&utm_medium=social&utm_campaign=case02_teaser&utm_content=post_002' });
  eq(nw2.T.utmProps().utm_source, 'threads', '처음 보는 채널(threads) 도 그대로 수집');
  eq(nw2.T.utmProps().utm_campaign, 'case02_teaser', '처음 보는 캠페인도 그대로 수집');

  /* 일부만 있는 경우: 빠진 값은 비운다 */
  const local3 = {};
  const p1 = makeEnv({ local: local3, session: {}, search: '?utm_source=x&utm_content=post_001' });
  Object.assign(local3, p1.win.localStorage._m);
  const p2 = makeEnv({ local: local3, session: {}, search: '?utm_source=x' });
  p2.attachSdk();
  const idOps = p2.sent.find((x) => x.event === '[identify]');
  ok(idOps && idOps.props.unset.indexOf('last_content') >= 0, 'source 만 온 방문은 이전 last_content 를 해제');
  eq(p2.T.attribution().last.content, undefined, '최근 태그의 빠진 값은 비운다');

  /* 새로고침·내부 이동은 새 유입이 아니다 */
  const sess = {};
  const v1 = makeEnv({ local: {}, session: sess, search: '?utm_source=x&utm_campaign=case01_demo' });
  Object.assign(sess, v1.win.sessionStorage._m);
  eq(v1.T.newInflow(), true, '첫 진입은 새 유입');
  const v2 = makeEnv({ local: {}, session: sess, search: '?utm_source=x&utm_campaign=case01_demo' });
  eq(v2.T.newInflow(), false, '처리한 주소를 새로고침해도 새 유입이 아님');
  const v3 = makeEnv({ local: {}, session: sess, search: '' });
  eq(v3.T.newInflow(), false, '같은 방문의 내부 이동(허브·게임)은 새 유입이 아님');
  eq(v3.T.utmProps().utm_source, 'x', '허브·게임으로 넘어가도 방문 유입값을 유지');
  eq(v3.T.utmProps().utm_campaign, 'case01_demo', '캠페인도 유지');

  /* 탭을 새로 열고 새 캠페인으로 들어오면 새 유입 */
  const v4 = makeEnv({ local: {}, session: {}, search: '?utm_source=x&utm_content=post_002' });
  eq(v4.T.newInflow(), true, '새 탭·새 캠페인은 새 유입');
}

/* ---------- 3. 활성 시간 ---------- */
{
  const e = makeEnv({ host: 'remnant.example' });
  let t = 0;
  const base = Date.now();
  e.T.__setClock(() => base + t);
  eq(e.T.activeSec(), 0, '시작은 0초');
  t = 40000; e.T.__pump();
  eq(e.T.activeSec(), 40, '활성 40초');
  e.doc.visibilityState = 'hidden'; e.T.__pump();
  e.T.__pump();                                        // 중복된 숨김 신호
  eq(e.T.activeSec(), 40, '숨긴 뒤에는 멈춤 (중복 신호로 더 더하지 않음)');
  t = 160000; e.T.__pump();
  eq(e.T.activeSec(), 40, '백그라운드 120초는 세지 않음');
  e.doc.visibilityState = 'visible'; e.T.__pump();
  t = 180000;
  eq(e.T.activeSec(), 60, '활성 40 + 백그라운드 120 + 활성 20 = 60초');
  /* 초점만 잃어도 멈춘다. 둘 다 회복해야 다시 센다 */
  e.doc._focus = false; e.T.__pump();
  t = 200000; e.T.__pump();
  eq(e.T.activeSec(), 60, '초점을 잃으면 멈춤');
  e.doc.visibilityState = 'hidden'; e.T.__pump();
  e.doc.visibilityState = 'visible'; e.T.__pump();
  t = 210000;
  eq(e.T.activeSec(), 60, '초점이 아직 없으면 보이기만 해서는 다시 세지 않음');
  e.doc._focus = true; e.T.__pump();
  t = 215000;
  eq(e.T.activeSec(), 65, '둘 다 회복하면 다시 센다');
}

/* ---------- 4. 전송 실패·차단에도 멈추지 않는다 ---------- */
{
  const e = makeEnv({ host: 'remnant.example' });
  e.T.track('landing_view', {});
  ok(e.doc._script, 'SDK 스크립트를 내려받으려 한다');
  e.doc._script.onerror();                              // 차단된 상황
  let threw = false;
  try { e.T.track('demo_cta_click', { cta_location: 'hero' }); } catch (x) { threw = true; }
  eq(threw, false, 'SDK 가 차단되어도 전송 호출이 터지지 않는다');

  const e2 = makeEnv({ host: 'remnant.example' });
  e2.win.localStorage.setItem = () => { throw new Error('denied'); };
  let threw2 = false;
  try { makeEnv({ host: 'remnant.example', local: {} }); } catch (x) { threw2 = true; }
  eq(threw2, false, '저장소를 못 써도 코어가 터지지 않는다');
}

/* ---------- 5. 게임 이벤트 (모의 전송) ---------- */
function gameCtx(opts) {
  opts = opts || {};
  const events = [];
  const mem = opts.mem || {};
  const ctx = {
    console,
    localStorage: {
      getItem: (k) => (k in mem ? mem[k] : null),
      setItem: (k, v) => { mem[k] = String(v); },
      removeItem: (k) => { delete mem[k]; }
    },
    RTRACK: {
      surface: 'game', environment: 'production', trafficType: 'player', mode: 'mock',
      track: (name, props) => { events.push({ event: name, props: props }); },
      user: () => {}, flush: () => {}, activeSec: () => ctx._active || 0,
      onPause: () => {}, onceInTab: () => true, log: []
    },
    setInterval: () => 0, setTimeout: () => 0,
    Object, JSON, Date, Math, Array, String, Number
  };
  ctx.window = ctx;
  ctx._active = 0;
  vm.createContext(ctx);
  ['data/clues.js', 'data/hotspots.js', 'data/fieldnotes.js', 'data/connections.js', 'data/text.js', 'data/intranet.js',
    'data/finale.js', 'data/sfx.js', 'assets/assets.js', 'js/logic.js', 'js/store.js', 'js/analytics.js']
    .forEach((f) => vm.runInContext(fs.readFileSync(path.join(GAME, f), 'utf8'), ctx, { filename: f }));
  return { ctx, events, mem, R: ctx.R01 };
}
const names = (events) => events.map((e) => e.event);
const count = (events, name) => events.filter((e) => e.event === name).length;
const last = (events, name) => events.filter((e) => e.event === name).pop();

/* 5-1. 새 판 → 1차 수색까지: 이벤트 이름·속성·중복 방지 */
{
  const g = gameCtx();
  const { R } = g, L = R.logic, S = R.store, A = R.analytics;
  const s = L.recompute(L.newState());
  A.ensureId(s); A.begin(s);
  A.gameStart(s, 'new');
  A.stage(s, '01', 'forward', null);
  eq(count(g.events, 'game_start'), 1, 'game_start 1건');
  eq(last(g.events, 'game_start').props.start_mode, 'new', 'start_mode = new');
  ok(last(g.events, 'game_start').props.playthrough_id, 'game_start 에 playthrough_id');
  eq(last(g.events, 'stage_entered').props.stage_id, '01', 'stage_entered stage_id = 01 (두 자리 문자열)');
  eq(last(g.events, 'stage_entered').props.entry_type, 'forward', 'entry_type = forward');

  A.gameStart(s, 'new');
  eq(count(g.events, 'game_start'), 1, '같은 판에서 game_start 를 다시 보내지 않음');

  /* 01 입사 */
  L.openingNext(s); L.openingNext(s);                 // monologue → posting → resume
  A.milestones(s);
  L.submitResume(s, '테스트이름');
  A.step(s, 'application');
  eq(count(g.events, 'application_submitted'), 1, 'application_submitted 1건');
  ok(!JSON.stringify(g.events).includes('테스트이름'), '이름은 어떤 속성에도 들어가지 않음');
  A.milestones(s);
  L.issueIdCard(s, 1);
  A.step(s, 'id_card');
  eq(count(g.events, 'id_card_issued'), 1, 'id_card_issued 1건');
  A.step(s, 'id_card');
  eq(count(g.events, 'id_card_issued'), 1, 'id_card_issued 중복 없음');

  /* 02 인트라넷 */
  L.go(s, '02'); A.stage(s, '02', null, '01');
  L.finishIntro(s); A.tutorial(s, 'intranet');
  eq(count(g.events, 'tutorial_completed'), 1, 'tutorial_completed(intranet) 1건');
  eq(last(g.events, 'tutorial_completed').props.tutorial_id, 'intranet', 'tutorial_id = intranet');
  L.readPredecessor(s); L.openClueNote(s);
  A.clueNote(s);
  eq(last(g.events, 'clue_note_opened').props.open_count, 1, 'clue_note_opened open_count');
  A.milestones(s);
  g.ctx._active = 30;
  L.submitCode(s, '틀린답'); A.codeAttempt(s, false);
  eq(last(g.events, 'security_code_attempted').props.success, false, '오답도 기록 (답안은 보내지 않음)');
  ok(!JSON.stringify(g.events).includes('틀린답'), '코드 답안은 어떤 속성에도 들어가지 않음');
  const okCode = L.submitCode(s, R.CLUE_NOTE.code);
  A.codeAttempt(s, okCode);
  eq(count(g.events, 'security_code_attempted'), 2, 'security_code_attempted 2건 (오답 + 정답)');
  eq(last(g.events, 'security_code_attempted').props.attempt_no, 2, 'attempt_no 누적');
  eq(count(g.events, 'security_code_solved'), 1, 'security_code_solved 1건');
  eq(last(g.events, 'security_code_solved').props.attempt_count, 2, 'attempt_count = 2');
  eq(last(g.events, 'security_code_solved').props.elapsed_sec, 30, 'elapsed_sec = 쪽지를 연 뒤 활성 30초');

  /* 03 1차 수색 */
  L.finishBriefing(s); L.go(s, '03'); A.stage(s, '03', null, '02');
  A.place(s, 'archive');
  eq(last(g.events, 'place_viewed').props.revisit, false, 'place_viewed 첫 방문');
  A.place(s, 'archive');
  eq(last(g.events, 'place_viewed').props.revisit, true, 'place_viewed 재방문');
  A.spot(s, 'archive-shelf', 'archive');
  eq(last(g.events, 'hotspot_checked').props.first_check, true, 'hotspot_checked first_check');
  A.spot(s, 'archive-shelf', 'archive');
  eq(last(g.events, 'hotspot_checked').props.first_check, false, '같은 지점 재조사는 first_check=false');

  g.ctx._active = 60;
  L.viewItem(s, { clue: '03A', part: 'roster' }); A.partRead(s, '03A', 'roster');
  eq(count(g.events, 'material_part_read'), 1, 'material_part_read 1건');
  A.partRead(s, '03A', 'roster');
  eq(count(g.events, 'material_part_read'), 1, '같은 부분 재열람은 보내지 않음');
  L.viewItem(s, { clue: '03A', part: 'worklog' }); A.partRead(s, '03A', 'worklog');
  A.milestones(s);
  eq(count(g.events, 'clue_acquired'), 1, '하위 부분을 모두 보면 clue_acquired 1건');
  const ca = last(g.events, 'clue_acquired');
  eq(ca.props.clue_id, '03-A', 'clue_acquired clue_id = 표시 ID');
  eq(ca.props.target_id, '03A', 'clue_acquired target_id = 내부 key');
  eq(ca.props.acquisition_type, 'direct', 'acquisition_type = direct');
  eq(ca.props.optional, false, 'optional = false');
  eq(count(g.events, 'first_clue_acquired'), 1, 'first_clue_acquired 1건');
  eq(last(g.events, 'first_clue_acquired').props.clue_id, '03-A', '기존 clue_id 의미 유지');
  A.milestones(s);
  eq(count(g.events, 'first_clue_acquired'), 1, 'first_clue_acquired 중복 없음');

  L.openFromSearch(s, '03B'); A.milestones(s);
  /* 조합: 성공·실패·중복 시도 모두 기록 */
  g.ctx._active = 90;
  let res = L.tryConnect(s, '03A', '03B');
  A.combo(s, '03A', '03B', res, 'archive');
  const c1 = last(g.events, 'clue_combo_attempted');
  eq(c1.props.result, 'success', '조합 성공 기록');
  eq(c1.props.combo_id, 'C01', 'combo_id = C01');
  eq(c1.props.pair_key, '03A+03B', 'pair_key 는 순서 무관');
  eq(c1.props.context, 'archive', 'context = archive');
  A.milestones(s);
  eq(count(g.events, 'first_clue_combo_success'), 1, 'first_clue_combo_success 1건');
  L.openFromSearch(s, '03C'); A.milestones(s);
  res = L.tryConnect(s, '03A', '03C');
  A.combo(s, '03A', '03C', res, 'archive');
  eq(last(g.events, 'clue_combo_attempted').props.result, 'wrong', '오답 조합도 기록');
  res = L.tryConnect(s, '03C', '03A');
  A.combo(s, '03C', '03A', res, 'archive');
  eq(last(g.events, 'clue_combo_attempted').props.result, 'blocked', '같은 조합 재시도는 blocked 로 구분');
  eq(count(g.events, 'clue_combo_attempted'), 3, '조합 시도 3건 (성공·오답·중복)');

  /* 04 해금 */
  eq(count(g.events, 'stage_unlocked'), 1, '04 심문 해금 1건');
  eq(last(g.events, 'stage_unlocked').props.target_stage_id, '04', 'target_stage_id = 04');
  A.milestones(s);
  eq(count(g.events, 'stage_unlocked'), 1, '이미 해금된 단계를 다시 보내지 않음');

  /* 힌트 */
  A.hintOpen(s);
  A.hintDelivered(s, 'missed', '03A');
  eq(last(g.events, 'hint_delivered').props.hint_key, 'missed', 'hint_key 고정 분류값');
  eq(last(g.events, 'hint_delivered').props.target_id, '03A', 'hint_delivered target_id');
  eq(last(g.events, 'hint_delivered').props.use_count, 1, 'use_count 1');
  A.hintDelivered(s, 'missed', '03A');
  eq(last(g.events, 'hint_delivered').props.use_count, 2, '같은 대상·힌트 키 재요청은 use_count 누적');
  A.hintDelivered(s, 'combine', null);
  ok(!('target_id' in last(g.events, 'hint_delivered').props), '대상이 분명하지 않으면 target_id 를 넣지 않음');

  /* 그 밖의 UI 이벤트 */
  A.archiveOpen(s);
  eq(last(g.events, 'archive_opened').props.board_locked, false, 'archive_opened board_locked');
  A.memoOpen(s);
  eq(count(g.events, 'memo_opened'), 1, 'memo_opened');
  ok(!JSON.stringify(g.events).includes('"memo"'), '메모 내용은 보내지 않음');

  /* 활성 시간 체크포인트 — 60초마다 */
  g.ctx._active = 95;
  A.checkpoint(s, 'interval');                       // 기준선
  g.ctx._active = 150;
  eq(A.checkpoint(s, 'interval'), false, '60초 전에는 체크포인트를 보내지 않음');
  g.ctx._active = 156;
  eq(A.checkpoint(s, 'interval'), true, '활성 60초를 넘으면 체크포인트');
  eq(last(g.events, 'active_time_checkpoint').props.active_sec_total, 156, 'active_sec_total');
  eq(last(g.events, 'active_time_checkpoint').props.reason, 'interval', 'reason = interval');
  eq(A.checkpoint(s, 'interval'), false, '증가분이 없으면 다시 보내지 않음');
  g.ctx._active = 170;
  eq(A.checkpoint(s, 'hidden'), true, '숨길 때 증가분이 있으면 보완 전송');

  /* 60초 간격: 179초에서는 한 번 더, 181초에서는 다시 한 번 */
  {
    const g2 = gameCtx();
    const A2 = g2.R.analytics, L2 = g2.R.logic;
    const s2 = L2.recompute(L2.newState());
    A2.ensureId(s2, true); A2.begin(s2);
    g2.ctx._active = 59;  eq(A2.checkpoint(s2, 'interval'), false, '59초: 아직 체크포인트 없음');
    g2.ctx._active = 61;  eq(A2.checkpoint(s2, 'interval'), true, '61초: 첫 체크포인트');
    g2.ctx._active = 119; eq(A2.checkpoint(s2, 'interval'), false, '119초: 아직 두 번째가 아님');
    g2.ctx._active = 121; eq(A2.checkpoint(s2, 'interval'), true, '121초: 두 번째 체크포인트');
    g2.ctx._active = 179; eq(A2.checkpoint(s2, 'interval'), false, '179초: 세 번째는 아직');
    eq(count(g2.events, 'active_time_checkpoint'), 2, '179초까지 체크포인트 2건');
    g2.ctx._active = 181; eq(A2.checkpoint(s2, 'interval'), true, '181초: 세 번째 체크포인트');
    eq(count(g2.events, 'active_time_checkpoint'), 3, '181초까지 체크포인트 3건');
    eq(last(g2.events, 'active_time_checkpoint').props.active_sec_total, 181, '누적값은 그 시점의 활성 초');
  }

  /* 저장 → 새로고침(복원) 에서 중복 전송 없음 */
  S.saveCase(s);
  const g2 = gameCtx({ mem: g.mem });
  const A2 = g2.R.analytics;
  const s2 = g2.R.store.loadCase();
  eq(s2.playthrough_id, s.playthrough_id, '새로고침 뒤에도 같은 회차 ID');
  A2.ensureId(s2); A2.begin(s2);
  A2.milestones(s2);
  A2.stage(s2, s2.page, 'reload', null);
  eq(count(g2.events, 'game_start'), 0, '새로고침에서 game_start 를 다시 보내지 않음');
  eq(count(g2.events, 'first_clue_acquired'), 0, '새로고침에서 최초 획득을 다시 보내지 않음');
  eq(count(g2.events, 'first_clue_combo_success'), 0, '새로고침에서 최초 조합을 다시 보내지 않음');
  eq(count(g2.events, 'clue_acquired'), 0, '새로고침에서 자료 획득을 다시 보내지 않음');
  eq(count(g2.events, 'stage_unlocked'), 0, '새로고침에서 해금을 다시 보내지 않음');
  eq(count(g2.events, 'stage_entered'), 1, '새로고침은 stage_entered 한 건 (entry_type=reload)');
  eq(last(g2.events, 'stage_entered').props.entry_type, 'reload', 'entry_type = reload');
  eq(s2.analytics_sent.active_sec >= 170, true, '활성 누적 초가 저장에 남아 이어진다');
  A2.resume(s2, 'continue', false);
  eq(last(g2.events, 'game_resume').props.resume_type, 'continue', 'game_resume resume_type');
}

/* 5-2. 심문 → 최종 추론 → 엔딩 → 재도전 */
{
  const g = gameCtx();
  const { R } = g, L = R.logic, S = R.store, A = R.analytics;
  const s = L.recompute(L.newState());
  Object.assign(s, { page: '03', opening_step: 'hired', resume_submitted: true, id_card_issued: true,
    intranet_intro_done: true, security_code_correct: true, briefing_done: true });
  A.ensureId(s); A.begin(s);
  ['03A', '03B', '03C'].forEach((k) => L.openFromSearch(s, k));
  L.recompute(s);
  A.milestones(s);
  L.go(s, '04'); A.stage(s, '04', null, '03');
  g.events.length = 0;

  /* 진술 재열람 추정 */
  A.statementSeen(s, ['A:Q1']);
  A.statementSeen(s, ['A:Q1']);
  eq(JSON.stringify(s.analytics_sent.rec_viewed), '["A:Q1"]', '같은 질문은 viewed 에 한 번');
  eq(JSON.stringify(s.analytics_sent.rec_reread), '["A:Q1"]', '다시 펼쳐 보면 reread 로 센다');

  [0, 1, 2, 3].forEach((q) => L.ask(s, 'A', q));
  A.milestones(s);
  eq(count(g.events, 'interview_completed'), 1, '직원 A 심문 완료 1건');
  const iv = last(g.events, 'interview_completed');
  eq(iv.props.person_id, 'A', 'person_id = A');
  eq(JSON.stringify(iv.props.viewed_ids), '["A:Q1"]', 'viewed_ids');
  eq(JSON.stringify(iv.props.reread_ids), '["A:Q1"]', 'reread_ids');
  ok(!JSON.stringify(iv.props).includes('래미'), '진술 원문은 보내지 않음');
  ['B', 'C'].forEach((w) => [0, 1, 2, 3].forEach((q) => L.ask(s, w, q)));
  A.milestones(s);
  eq(count(g.events, 'interview_completed'), 3, '직원 3명 완료 3건');
  eq(count(g.events, 'stage_unlocked'), 1, '05 2차 수색 해금 1건');
  const auto = g.events.filter((e) => e.event === 'clue_acquired' && e.props.target_id === '04A')[0];
  eq(auto.props.acquisition_type, 'system', '04-A 는 시스템 지급으로 구분');

  /* 2차·3차 수색 */
  L.go(s, '05'); A.stage(s, '05', null, '04');
  ['05A', '05C', '05D', '05B_VHS', '05B_PERSONNEL'].forEach((k) => L.openFromSearch(s, k));
  L.recompute(s); A.milestones(s);
  L.go(s, '06'); A.stage(s, '06', null, '05');
  ['06A', '06B', '06DE'].forEach((k) => L.openFromSearch(s, k));
  L.recompute(s); A.milestones(s);
  [['05C', '05D'], ['05D', '06B'], ['03B', '04A'], ['05B_VHS', '05B_PERSONNEL'], ['03B', '06DE'], ['05B_PERSONNEL', '06DE']]
    .forEach(([a, b]) => { const r = L.tryConnect(s, a, b); A.combo(s, a, b, r, 'archive'); });
  A.milestones(s);
  ok(s.identity_revealed === false, '아직 최종 추론 전');

  /* 07 최종 추론 */
  g.events.length = 0;
  L.startFinal(s);
  A.finalStart(s);
  A.stage(s, '07', null, '06');
  const fd = last(g.events, 'final_deduction_started');
  eq(fd.props.identity_revealed, true, 'final_deduction_started identity_revealed');
  eq(fd.props.normal_combo_count, L.connCount(s), 'normal_combo_count');
  A.finalStart(s);
  eq(count(g.events, 'final_deduction_started'), 1, '같은 시도에서 중복 없음');
  A.milestones(s);
  const g6 = g.events.filter((e) => e.event === 'clue_acquired' && e.props.target_id === '06G')[0];
  eq(g6.props.acquisition_type, 'system', '06-G 는 시스템 지급으로 구분');

  /* C13 대조는 조합 이벤트 한 곳에서만 (중복 금지) */
  const before = count(g.events, 'clue_combo_attempted');
  const r13 = L.c13Try(s, '06DE');
  A.combo(s, '06G', '06DE', r13, 'c13');
  eq(count(g.events, 'clue_combo_attempted') - before, 1, 'C13 대조는 한 건만 기록');
  eq(last(g.events, 'clue_combo_attempted').props.context, 'c13', 'context = c13');
  eq(last(g.events, 'clue_combo_attempted').props.combo_id, 'C13', 'combo_id = C13');
  L.finishC13(s);

  /* 최종 선택 → 엔딩 2 */
  A.choicesViewed(s, s.disconnect_eligible ? ['transfer', 'disconnect'] : ['transfer']);
  eq(count(g.events, 'final_choices_viewed'), 1, 'final_choices_viewed 1건');
  A.choicesViewed(s, ['transfer']);
  eq(count(g.events, 'final_choices_viewed'), 1, '같은 시도에서 중복 없음');
  L.finalChoice(s, 'transfer');
  S.recordEnding(s.ending_id, s.investigation_grade);
  A.choiceMade(s, 'transfer');
  eq(last(g.events, 'final_choice_made').props.choice, 'transfer', 'final_choice_made choice');
  A.milestones(s);
  eq(count(g.events, 'demo_ending_reached'), 1, 'demo_ending_reached 1건');
  eq(last(g.events, 'demo_ending_reached').props.ending_id, 2, 'ending_id = 2');
  A.resultViewed(s);
  const rv = last(g.events, 'ending_result_viewed');
  eq(rv.props.ending_id, 2, 'ending_result_viewed ending_id');
  eq(rv.props.is_new_ending, true, '첫 엔딩은 is_new_ending = true');
  const attempt1 = rv.props.ending_attempt_id;
  ok(!!attempt1, '첫 시도에도 ending_attempt_id 를 붙인다');
  A.resultViewed(s);
  eq(count(g.events, 'ending_result_viewed'), 1, '같은 시도에서 결과 재표시는 보내지 않음');
  A.postludeStep(s, 'case02-film'); A.postludeStep(s, 'case02-film');
  eq(count(g.events, 'postlude_step_viewed'), 1, 'postlude_step_viewed 중복 없음');
  A.collectionViewed(s);
  eq(last(g.events, 'ending_collection_viewed').props.seen_count, 1, 'ending_collection_viewed seen_count');
  A.collectionNext(s);
  eq(count(g.events, 'collection_next_clicked'), 1, 'collection_next_clicked');

  /* 새로고침: 엔딩 관련 이벤트가 다시 올라가지 않는다 */
  S.saveCase(s);
  const g2 = gameCtx({ mem: g.mem });
  const s2 = g2.R.store.loadCase();
  g2.R.analytics.ensureId(s2); g2.R.analytics.begin(s2); g2.R.analytics.milestones(s2);
  g2.R.analytics.resultViewed(s2); g2.R.analytics.collectionViewed(s2);
  eq(count(g2.events, 'demo_ending_reached'), 0, '새로고침에서 첫 엔딩을 다시 보내지 않음');
  eq(count(g2.events, 'ending_result_viewed'), 0, '새로고침에서 결과 보기를 다시 보내지 않음');

  /* 재도전: 같은 회차, 새 시도 번호 — 엔딩 2 → 재선택 → 3 */
  const g3 = gameCtx({ mem: g.mem });
  const L3 = g3.R.logic, A3 = g3.R.analytics, S3 = g3.R.store;
  const prev = S3.loadCase();
  const priorEnding = prev.ending_id;
  const page = L3.choiceReplayPage(prev);
  const s3 = S3.replay('replay-choice', prev);
  A3.ensureId(s3); A3.begin(s3);
  A3.retryStarted(s3, page, priorEnding);
  const rt = last(g3.events, 'choice_retry_started');
  eq(rt.props.prior_ending_id, 2, 'choice_retry_started prior_ending_id');
  eq(rt.props.playthrough_id, prev.playthrough_id, '재도전은 같은 회차 ID 를 유지');
  ok(rt.props.ending_attempt_id !== attempt1, '재도전은 새 시도 번호');
  eq(count(g3.events, 'game_start'), 0, '재도전에서 game_start 를 보내지 않음');
  A3.milestones(s3);
  A3.choicesViewed(s3, ['transfer', 'disconnect']);
  L3.finalChoice(s3, 'disconnect');
  S3.recordEnding(s3.ending_id, s3.investigation_grade);
  A3.choiceMade(s3, 'disconnect');
  A3.milestones(s3);
  eq(s3.ending_id, 3, '재선택으로 엔딩 3');
  eq(count(g3.events, 'demo_ending_reached'), 0, '두 번째 결말에서 demo_ending_reached 를 다시 보내지 않음');
  A3.resultViewed(s3);
  eq(count(g3.events, 'ending_result_viewed'), 1, '추가 결말도 ending_result_viewed 1건');
  eq(last(g3.events, 'ending_result_viewed').props.is_new_ending, true, '처음 보는 결말은 is_new_ending = true');
}

/* 5-3. 다른 경로로 조사하기 = 새 회차 03, 소급 전송 없음 */
{
  const g = gameCtx();
  const { R } = g, L = R.logic, S = R.store, A = R.analytics;
  const prev = L.recompute(L.newState());
  Object.assign(prev, { ending_evaluation: true, ending_id: 1, investigation_grade: 'PARTIAL',
    resume_submitted: true, id_card_issued: true, playthrough_id: 'pt-old' });
  S.saveCase(prev);
  const s = S.replay('restart-search', prev);
  A.ensureId(s, true); A.begin(s);
  A.gameStart(s, 'restart_search');
  A.stage(s, '03', 'forward', null);
  eq(s.page, '03', '다른 경로로 조사하기는 03 부터');
  ok(s.playthrough_id !== 'pt-old', '새 회차 ID');
  eq(count(g.events, 'game_start'), 1, 'game_start 1건');
  eq(last(g.events, 'game_start').props.start_mode, 'restart_search', 'start_mode = restart_search');
  A.milestones(s);
  eq(count(g.events, 'application_submitted'), 0, '재조사에서 입사를 소급 전송하지 않음');
  eq(count(g.events, 'id_card_issued'), 0, '재조사에서 사원증 발급을 소급 전송하지 않음');
  eq(count(g.events, 'tutorial_completed'), 0, '재조사의 자동 완료 안내는 보내지 않음');
  eq(count(g.events, 'security_code_solved'), 0, '재조사에서 보안코드를 소급 전송하지 않음');
  eq(count(g.events, 'stage_entered'), 1, 'stage_entered 는 03 한 건');
  /* 재조사해도 이전 회차의 엔딩 목록은 그대로 */
  eq(count(g.events, 'demo_ending_reached'), 0, '과거 세이브의 엔딩을 재생하지 않음');
}

/* 5-4. 옛 세이브(기록 기능 이전)를 불러와도 과거 이벤트를 재생하지 않는다 */
{
  const g = gameCtx();
  const { R } = g, L = R.logic, S = R.store, A = R.analytics;
  const old = L.recompute(L.newState());
  Object.assign(old, { page: '05', opening_step: 'hired', resume_submitted: true, id_card_issued: true,
    security_code_correct: true, briefing_done: true, intranet_intro_done: true,
    interview_page_started: true, second_investigation_started: true });
  ['03A', '03B', '03C'].forEach((k) => { old['clue_' + k + '_found'] = true; old.clue_order.push(k); });
  old.playthrough_id = null; old.analytics_sent = {};
  L.recompute(old);
  S.saveCase(old);
  const s = S.loadCase();
  A.ensureId(s); A.begin(s); A.milestones(s);
  eq(count(g.events, 'game_start'), 0, '옛 세이브에 game_start 를 소급 전송하지 않음');
  eq(count(g.events, 'first_clue_acquired'), 0, '옛 세이브에 최초 획득을 소급 전송하지 않음');
  eq(count(g.events, 'clue_acquired'), 0, '옛 세이브의 자료 획득을 재생하지 않음');
  eq(count(g.events, 'stage_unlocked'), 0, '옛 세이브의 해금을 재생하지 않음');
  ok(!!s.playthrough_id, '옛 세이브에도 회차 ID 를 붙인다');
}

/* 5-5. 예전 저장 칸을 불러와도 같은 회차에서 이미 보낸 지점은 다시 나가지 않는다 */
{
  const g = gameCtx();
  const { R } = g, L = R.logic, S = R.store, A = R.analytics;

  /* 03 까지 진행한 상태를 저장 칸에 담아 둔다 */
  const s = L.recompute(L.newState());
  Object.assign(s, { opening_step: 'hired', resume_submitted: true, id_card_issued: true,
    intranet_intro_done: true, predecessor_msg_read: true, clue_note_open: true,
    security_code_correct: true, briefing_done: true });
  L.recompute(s); L.go(s, '03');
  A.ensureId(s, true); A.begin(s);
  A.gameStart(s, 'new');
  L.openFromSearch(s, '03A'); L.recompute(s); A.milestones(s);
  const slot = JSON.parse(JSON.stringify(s));            // 이 시점의 저장 칸

  /* 계속 진행해서 03B·03C 까지 획득 → 04 해금 */
  ['03B', '03C'].forEach((k) => L.openFromSearch(s, k));
  L.recompute(s); A.milestones(s);
  S.saveCase(s);
  eq(count(g.events, 'clue_acquired'), 3, '자료 3건 획득');
  eq(count(g.events, 'stage_unlocked'), 1, '04 해금 1건');

  /* 예전 저장 칸을 불러온다 — 그 칸의 기록 표시는 03A 까지만 적혀 있다 */
  g.events.length = 0;
  S.saveCase(slot);
  const back = S.loadCase();
  eq(back.playthrough_id, s.playthrough_id, '같은 회차 ID 를 이어 간다');
  A.ensureId(back); A.begin(back);
  A.milestones(back);
  eq(count(g.events, 'game_start'), 0, '예전 칸을 불러와도 game_start 를 다시 보내지 않음');
  eq(count(g.events, 'first_clue_acquired'), 0, '최초 획득을 다시 보내지 않음');
  eq(count(g.events, 'clue_acquired'), 0, '이미 보낸 자료 획득을 다시 보내지 않음');

  /* 그 칸에서 다시 03B 를 획득해도 같은 회차에서는 한 번만 */
  L.openFromSearch(back, '03B'); L.recompute(back); A.milestones(back);
  eq(count(g.events, 'clue_acquired'), 0, '같은 회차에서 같은 자료는 다시 보내지 않음');
  eq(count(g.events, 'stage_unlocked'), 0, '이미 해금된 단계를 다시 보내지 않음');
}

console.log(`pass ${pass} / fail ${fail}`);
process.exit(fail ? 1 : 0);
