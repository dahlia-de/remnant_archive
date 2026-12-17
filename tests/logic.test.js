// 진행 규칙(logic.js)·저장(store.js)을 브라우저 없이 검사한다. 사용: node tests/logic.test.js (저장소 루트에서)
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = process.argv[2] || path.join(__dirname, '..', 'shinip');
const mem = {};
const ctx = { window: {}, console,
  localStorage: { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } } };
ctx.window = ctx; vm.createContext(ctx);
['data/clues.js', 'data/hotspots.js', 'data/fieldnotes.js', 'data/connections.js', 'data/text.js', 'data/intranet.js', 'data/finale.js', 'data/sfx.js', 'assets/assets.js', 'js/logic.js', 'js/store.js']
  .forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
const R = ctx.R01, L = R.logic, S = R.store;
let fail = 0, pass = 0;
const ok = (c, msg) => { if (c) pass++; else { fail++; console.log('FAIL:', msg); } };

function playTo06(opts = {}) {
  const s = L.recompute(L.newState());
  ok(!L.go(s, '02'), '이력서 전 02 이동 불가');
  ok(!L.canUseIdCard(s) && !L.submitResume(s, 'x'), '오프닝 중 이력서·사원증 불가');
  ok(s.opening_step === 'monologue', 'D36 시작하자마자 독백');
  ok(L.openingNext(s) && s.opening_step === 'posting', 'D35 독백 → 채용 공고 바로');
  ok(!L.submitResume(s, 'x') && !L.issueIdCard(s, 0), '공고 단계에서 이력서·사원증 불가');
  ok(L.openingNext(s) && s.opening_step === 'resume', '[지원하기] → 이력서');
  ok(!L.openingNext(s), '이력서는 제출로만 넘어감');
  ok(L.submitResume(s, '') && s.player_name === '신입사원' && s.opening_step === 'idcard', 'R-10·D35 제출 → 사원증 만들기 자동');
  ok(!L.submitResume(s, '다른 이름') && s.player_name === '신입사원', '이력서 다시 제출 불가');
  ok(!L.go(s, '02'), '사원증 전 02 이동 불가');
  ok(!L.issueIdCard(s, 9) && L.issueIdCard(s, 2) && s.player_avatar === 2 && s.opening_step === 'hired', '사원증 발급');
  ok(L.go(s, '02'), '02 이동');
  ok(!L.readPredecessor(s) && !L.openClueNote(s), '래미 첫 안내 전 메신저·쪽지 불가');
  ok(L.finishIntro(s) && !L.openClueNote(s), '래미 첫 안내 끝, 전임자 메시지 전 쪽지 불가');
  ok(!L.submitCode(s, R.CLUE_NOTE.code), '쪽지를 열기 전 코드 입력 불가 (R-11)');
  ok(L.readPredecessor(s) && L.openClueNote(s), '전임자 메시지 → 래미가 주워 온 쪽지');
  /* D102 래미가 주워 온 쪽지: 전임자 코드를 대조표로 바꾸면 회사 신조가 나온다 */
  ok(!L.submitCode(s, 'nothing is lost'), '틀린 답은 통과하지 않음');
  ok(!L.submitCode(s, 'nothing is ever'), '모자란 답도 통과하지 않음');
  ok(L.submitCode(s, ' nothing is ever lost. '), '모두 소문자로 적어도 통과 (띄어쓰기·마침표도 무시)');
  ok(!s.clue_note_open === false && s.security_code_correct, '보안코드 통과');
  {
    const variants = ['nothing is ever lost', 'NOTHING is EVER lost', 'Nothing Is Ever Lost', 'nothingiseverlost', 'ｎothing is ever lost', '기록은 사라지지 않습니다.'];
    const bad = variants.filter((v) => { const t = L.newState(); t.page = '02'; t.clue_note_open = true; return !L.submitCode(t, v); });
    ok(bad.length === 0, '소문자·대문자 섞임·전각·한글 답을 모두 받는다' + (bad.length ? ' — ' + bad.join(' / ') : ''));
  }
  /* D102 쪽지 한 장 — 전임자 코드와 대조표 그림이 짝이 맞는지 */
  {
    const lines = R.MESSENGER.predecessor.lines.map((l) => (typeof l === 'string' ? l : l.text)).join(' ');
    ok(/K7 · M3 · N6 · D9/.test(lines), '전임자 메시지에 코드 네 개가 순서대로 있다');
    ok(/래미를 찾아/.test(lines), '전임자 메시지가 래미를 가리킨다');
    ok(R.CLUE_NOTE.code === 'NOTHING IS EVER LOST', '코드를 풀면 회사 신조가 나온다');
    ok(fs.existsSync(path.join(dir, R.ASSETS[R.CLUE_NOTE.img])), '쪽지 그림 파일이 있다');
    ok(fs.readFileSync(path.join(dir, 'js/intranet.js'), 'utf8').includes('R.ASSETS[CN.img]'), '쪽지 화면이 그림을 쓴다');
  }
  ok(!L.go(s, '03'), '브리핑 전 03 이동 불가');
  ok(L.finishBriefing(s), '브리핑 끝');
  ok(L.workClock({ work_started_at: 1000 }, 1000 + 75 * 60000) === '10:15', '근무 시각 09:00 + 경과');
  ok(L.go(s, '03'), '03 이동');
  return searchTo06(s, opts);
}

function searchTo06(s, opts = {}) {
  ok(!L.go(s, '04'), 'R-12 03 자료 전 면담 불가');
  ['03A', '03B'].forEach((k) => L.openFromSearch(s, k));
  ok(L.openFromSearch(s, '05A').length === 0, '수색1에서 05-A 열람 불가');
  ok(!L.canGo(s, '04'), '03-C 전 면담 불가');
  L.openFromSearch(s, '03C');
  if (opts.c01) ok(L.tryConnect(s, '03A', '03B').result === 'success', 'C01 성공');
  ok(L.tryConnect(s, '03A', '03C').result === 'wrong', '오답');
  ok(L.tryConnect(s, '03C', '03A').result === 'blocked', 'R-37a 같은 조합(순서 반대) 재시도 차단');
  ok(L.go(s, '04'), '04 이동');
  ok(!L.ask(s, 'B', 0), 'R-13 A 전에 B 불가');
  [0, 1, 2, 3].forEach((q) => L.ask(s, 'A', q));
  ok(s.interview_A_done && !s.interview_completed, 'A 완료');
  ok(!L.go(s, '05'), '심문 미완 2차 불가');
  ['B', 'C'].forEach((w) => [0, 1, 2, 3].forEach((q) => L.ask(s, w, q)));
  ok(s.clue_04A_found && s.interview_completed, '04-A 생성');
  ok(L.go(s, '05'), '05 이동');
  ok(L.openFromSearch(s, '05C').length === 0, 'R-16 05-A 전 업무실험실 닫힘');
  L.openFromSearch(s, '05A');
  ok(L.openFromSearch(s, '05D').length === 0, 'R-17 05-C 전 05-D 불가');
  L.openFromSearch(s, '05C');
  if (opts.c08Early) { L.openFromSearch(s, '05B_VHS'); ok(!s.clue_05B_PERSONNEL_found, 'D73 05-B-VHS만 열람 (PERSONNEL은 따로)');
    L.openFromSearch(s, '05B_PERSONNEL'); ok(s.clue_05B_PERSONNEL_found, 'R-18a 05-B-PERSONNEL 따로 열람');
    ok(L.tryConnect(s, '05B_VHS', '05B_PERSONNEL').result === 'success' && !s.c08_human03_confirmed, 'C08 05-D 전 성공, 갱신 전'); }
  ok(!s.restricted_unlocked, '05-D 전 제한구역 닫힘');
  L.openFromSearch(s, '05D');
  if (opts.c08Early) ok(s.c08_human03_confirmed, 'D17 05-D 열람 후 C08 갱신');
  ok(s.restricted_unlocked, 'R-20 필수 7개 → 제한구역');
  if (!opts.c08Early) { L.openFromSearch(s, '05B_VHS'); L.openFromSearch(s, '05B_PERSONNEL'); }
  if (opts.e05) L.openFromSearch(s, '05E');
  ok(L.go(s, '06'), '06 이동');
  ok(!L.canStartFinal(s), '06-A 전 최종 추론 불가');
  L.openFromSearch(s, '06A'); L.openFromSearch(s, '06B');
  if (opts.de !== false) L.openFromSearch(s, '06DE');
  if (opts.s06) L.openFromSearch(s, '06S');
  ok(L.canStartFinal(s), 'R-22 06-A → 최종 추론');
  return s;
}
const connect = (s, ids) => ids.forEach((id) => { const r = L.tryConnect(s, ...R.CONNECTIONS[id].pair); ok(r.result === 'success', id + ' 성공'); });

// 경로 1: 완벽 → 엔딩 3 COMPLETE
let s = playTo06({ c01: true, e05: true, s06: true });
connect(s, ['C04', 'C05', 'C06', 'C07', 'C08', 'C10', 'C11']);
ok(L.connCount(s) === 8, '연결 성공 8');
L.startFinal(s);
ok(s.board_locked && s.identity_revealed && s.c13_step_open, '최종 추론 → C13 단계');
ok(L.tryConnect(s, '05A', '05C').result === 'locked', 'R-51 보드 잠금');
ok(!L.c13Candidates(s).includes('06G'), 'D28 후보에서 06-G 제외');
ok(L.c13Try(s, '05E').result === 'wrong' && L.c13Try(s, '05E').result === 'blocked', 'D27 C13 오답 후 같은 조합 차단');
ok(L.c13Try(s, '06B').result === 'wrong', 'D27 다른 후보 계속 가능');
ok(L.c13Try(s, '06DE').result === 'success' && s.connection_C13, 'C13 성공');
ok(L.c13Try(s, '03A').result === 'locked', 'D29 성공 후 조합 영역 잠금');
ok(L.connCount(s) === 8, 'D31 연결 성공 n에 C13 미포함');
ok(!s.disconnect_eligible && L.finishC13(s) && s.disconnect_eligible, '확인 창 [진행] 때 엔딩 3 자격 판정');
ok(L.finalChoice(s, 'disconnect') && s.ending_id === 3 && s.investigation_grade === 'COMPLETE', '엔딩 3 COMPLETE');
ok(!L.finalChoice(s, 'transfer'), 'R-64 판정 1회');

// 경로 2: C07 실패 → 엔딩 1
s = playTo06({});
connect(s, ['C06']);
L.startFinal(s);
ok(!s.identity_revealed && !s.c13_step_open && s.clue_06G_found && !s.clue_order.includes('06G'), 'R-53 06-G 생성되나 보관함 비표시');
ok(L.resolveEnding1(s) && s.ending_id === 1, '엔딩 1');

// 경로 3: C10 미완 → 차단 비활성 → 엔딩 2
s = playTo06({ c08Early: true });
connect(s, ['C04', 'C06', 'C07', 'C11']);
L.startFinal(s); L.c13Try(s, '06DE'); L.finishC13(s);
ok(!s.disconnect_eligible && !L.finalChoice(s, 'disconnect'), 'R-56 차단 비활성');
ok(L.finalChoice(s, 'transfer') && s.ending_id === 2, '엔딩 2');

// 경로 4: 06-D/E 미열람 → C13 정답 후보 없음
s = playTo06({ de: false });
connect(s, ['C06', 'C07']);
L.startFinal(s);
ok(!L.c13Candidates(s).includes('06DE') && L.c13Try(s, '06DE').result === 'invalid', 'C13 순환 금지 (06-D/E 미열람)');

// 경로 5: C13 미시도 → 확인 창 [진행]
s = playTo06({});
connect(s, ['C06', 'C07']);
L.startFinal(s); L.finishC13(s);
ok(s.c13_step_done && !s.connection_C13 && !s.disconnect_eligible, 'C13 미시도 진행 가능');

// 저장·복원 (R-80~R-85)
S.setStatus('in_progress');
s = playTo06({}); connect(s, ['C06', 'C07']); L.startFinal(s); L.c13Try(s, '05A');
S.saveCase(s);
const r = S.loadCase();
ok(r.c13_step_open && r.tried_pairs.includes(L.pairKey('06G', '05A')) && r.page === '07', 'R-80 tried_pairs·C13 단계 복원');
ok(S.status() === 'in_progress', 'status in_progress');
S.recordEnding(2, 'PARTIAL'); S.recordEnding(2, 'INCOMPLETE'); S.recordEnding(1, 'COMPLETE');
ok(S.status() === 'finished' && S.endingsSeen()[2] === 'PARTIAL' && S.endingsSeen()[1] === 'COMPLETE', '엔딩 기록·최고 등급 유지');
S.clearCase();
ok(S.loadCase() === null && S.endingsSeen()[1] === 'COMPLETE', 'R-84 진행 칸만 비움, 공통 칸 유지');

// 중간 세이브 (D43): 최종 추론 직전, 최대 3개, 허브용 요약에는 진행 내용이 없다
for (const k of Object.keys(mem)) delete mem[k];
const cpState = playTo06({});
for (let i = 0; i < 4; i++) { cpState.player_name = '판' + i; S.addSave(cpState, '3차 수색'); }
const saves = S.listSaves();
ok(saves.length === 3 && saves[0].state.player_name === '판3', 'D43 중간 세이브 최대 3개, 최신이 앞');
const gsum = S.loadGlobal().saves['present-01'];
ok(gsum.length === 3 && gsum[0].point === '3차 수색' && gsum[0].theme === '신입사원' && !('state' in gsum[0]), 'D43 허브 요약: 날짜·테마·지점만');
const loaded = S.loadSave(saves[1].id);
ok(loaded && loaded.page === '06' && loaded.player_name === '판2' && !loaded.final_deduction_started && S.status() === 'in_progress', 'D43 불러오면 3차 수색, 진행 중');
ok(S.loadCase().player_name === '판2' && S.loadGlobal().progress['present-01'].point === '3차 수색', 'D43 진행 칸·진행 요약 갱신');
ok(R.STAFF.A.name === '엘리넛 쇼' && R.STAFF.B.age === 38 && R.STAFF.C.role === '보안 담당', 'D44 직원 이름·나이·직책');

// 상단 진행 단계 표시줄: 이미 진행한 단계로만 이동, 자료·연결은 그대로, 최종 추론 뒤에는 불가
{
  const s = playTo06({ c01: true });
  const clues = s.clue_order.length, c01 = s.connection_C01;
  ok(s.page === '06' && ['03', '04', '05'].every((p) => L.canJump(s, p)) && !L.canJump(s, '06') && !L.canJump(s, '07'), '단계 표시줄: 지난 단계만 이동 가능');
  ok(L.jump(s, '03') && s.page === '03' && s.clue_order.length === clues && s.connection_C01 === c01, '1차 수색으로 돌아가도 자료·연결 유지');
  ok(L.canJump(s, '06') && L.jump(s, '05') && L.jump(s, '06') && s.page === '06', '이미 진행한 뒤 단계로 다시 이동');
  const t = L.recompute(L.newState()); t.page = '03'; t.briefing_done = true; t.security_code_correct = true;
  ok(!L.canJump(t, '04') && !L.jump(t, '04'), '진행하지 않은 단계는 이동 불가');
  L.startFinal(s);
  ok(['03', '04', '05', '06'].every((p) => !L.canJump(s, p)) && s.page === '07', '최종 추론 뒤에는 되돌릴 수 없음 (R-50)');
  ok(L.newState().memo === '' && 'memo' in L.newState(), '추리 메모장 칸');
}

// 단서 에셋 연결 (D54~D58): 모든 자료에 에셋이 있고, 등록 경로의 파일이 실제로 있다
{
  const A = R.CLUE_ASSETS;
  ok(R.CLUES.every((c) => A[c.key] && A[c.key].kind !== 'pending'), 'D58 모든 자료에 에셋 연결 (에셋 준비 중 없음)');
  const files = Object.values(A).flatMap((a) => [a.html, a.img, a.video, a.fallback].filter(Boolean));
  ok(files.every((f) => fs.existsSync(path.join(dir, f))), 'CLUE_ASSETS 경로의 파일이 모두 있음');
  const g = fs.readFileSync(path.join(dir, A['06G'].html), 'utf8');
  ok(g.includes('계정과 실험 기록은 연결되어 있지만, 실제 사용자 신원은 확인할 수 없음'), 'R-07 06-G 본문');
  ok(!/인사 기록|미등록|TEMP|HUMAN-04|06-D\/E/.test(g), 'D28 ⑨ 06-G에 06-D/E 표기·지시 없음');
  ok(!R.SPOTS['06G'].summary.join('').includes('신원은 확인할 수 없음'), 'D40 ③ 06-G 기록 요약에 본문 없음');
  ok(L.clue('06G').name === '신원 확인 결과 보고서' && !/식별 실패|IDENTIFICATION FAILURE/.test(g + R.SPOTS['06G'].summary.join('')), 'D72 06-G 화면 표시명');
  const c = fs.readFileSync(path.join(dir, A['05C'].html), 'utf8');
  ok(!/HUMAN|중단|실패|04회차/.test(c) && c.includes('확인 불가'), 'D58 05-C 절차 기록만 (HUMAN 번호·판정 없음)');
}

// D62·R-32: 05-B-PERSONNEL 화면 표시명·문서 제목에 결론(삭제된 직원) 금지
{
  const c = L.clue('05B_PERSONNEL');
  const doc = fs.readFileSync(path.join(dir, R.CLUE_ASSETS['05B_PERSONNEL'].html), 'utf8');
  ok(c.name === '인사·업무 기록' && !/삭제/.test(c.name + R.SPOTS['05B_PERSONNEL'].summary.join('')), 'D62 05-B-PERSONNEL 표시명');
  ok(!doc.includes('삭제된 직원'), 'D62 05-B-PERSONNEL 문서 제목에 결론 없음');
}

// 장소 조사 도면·보조자료 (D73, case 01/investigation-map-rules.md)
{
  const HS = R.HOTSPOTS, NOTES = R.FIELD_NOTES;
  const allSpots = Object.keys(HS).flatMap((p) => HS[p].map((x) => Object.assign({ place: p }, x)));
  const spot = (id) => allSpots.find((x) => x.id === id);
  const cap = (id) => 'place' + id[0].toUpperCase() + id.slice(1);
  // 데이터 정합
  ok(R.PLACES.every((p) => HS[p.id] && R.ASSETS[cap(p.id)] && fs.existsSync(path.join(dir, R.ASSETS[cap(p.id)]))), 'D73 장소 5곳 도면 이미지·클릭 영역');
  ok(allSpots.every((x) => x.box.length === 4 && x.box[0] >= 0 && x.box[1] >= 0 && x.box[0] + x.box[2] <= 100 && x.box[1] + x.box[3] <= 100), 'D73 클릭 영역 좌표가 도면 안');
  ok(new Set(allSpots.map((x) => x.id)).size === allSpots.length, 'D73 오브젝트 id 중복 없음');
  const noteIds = Object.keys(NOTES);
  ok(noteIds.length === 13 && noteIds.every((id, i) => id === 'RA-S' + String(i + 1).padStart(2, '0')), 'D73 보조자료 RA-S01~RA-S13');
  ok(noteIds.every((id) => allSpots.filter((x) => x.item.note === id).length === 1 && spot(allSpots.find((x) => x.item.note === id).id).place === NOTES[id].place), 'D73 보조자료마다 오브젝트 하나, 문서 위치와 같은 장소');
  ok(noteIds.every((id) => NOTES[id].img && fs.existsSync(path.join(dir, NOTES[id].img)) && NOTES[id].img.endsWith(id.toLowerCase() + '.jpg')), 'D75 보조자료 이미지 13개 일대일 연결');
  const searchClues = R.CLUES.filter((c) => c.place);
  ok(searchClues.every((c) => {
    const parts = R.CLUE_PARTS[c.key];
    const hs = allSpots.filter((x) => x.item.clue === c.key);
    return hs.every((x) => x.place === c.place) && (parts ? parts.every(([p]) => hs.some((x) => x.item.part === p)) : hs.length === 1);
  }), 'D73 수색 자료마다 그 장소 오브젝트 (03-A·03-C는 하위 부분마다)');
  ok(!allSpots.some((x) => ['04A', '06G'].includes(x.item.clue)), 'D73 04-A·06-G는 오브젝트에 두지 않음');
  // 확정 문구 대조 (저장소 루트 원문이 있을 때)
  const src = path.join(dir, '..', '보조단서(단서명,자료번호,문서위치,MYARCIVE,기록요약).txt');
  if (fs.existsSync(src)) {
    const txt = fs.readFileSync(src, 'utf8').replace(/\r/g, '');
    const blocks = txt.split(/\n(?=\d+\. RA-S\d\d)/).slice(1);
    const placeKo = { archive: '기록보관실', control: '관제실', living: '생활공간', lab: '업무실험실', restricted: '제한구역' };
    ok(blocks.length === 13 && blocks.every((b) => {
      const id = b.match(/자료번호 : (RA-S\d\d)/)[1], n = NOTES[id];
      return n && b.includes('단서명(헤드제목) : ' + n.title + '\n') && b.includes('문서위치 : ' + placeKo[n.place] + '\n') &&
        b.includes('My Archive : 미보관') && b.includes('기록 요약 : ' + n.summary);
    }), 'D73 보조자료 제목·위치·기록 요약이 확정 원문과 같음');
  }
  const noteText = noteIds.map((id) => NOTES[id].title + NOTES[id].summary).join('\n');
  ok(!/RA-H|HUMAN|SEC-17|DA-A|TEMP|SELF ARCHIVE|엘리넛|마거릿|피터|\d{1,2}:\d{2}|01\.24|04\.12/.test(noteText), 'D73 보조자료 문구에 사건 식별자·실명·날짜 없음');

  // 진행: 1차 수색
  const s = L.recompute(L.newState());
  Object.assign(s, { page: '03', briefing_done: true, security_code_correct: true, opening_step: 'hired' });
  ok(!L.itemShown(s, spot('control-server').item), '1차: 서버 랙(05-B-VHS)은 아직 열리지 않음');
  L.checkSpot(s, 'control-server');
  ok(!L.viewItem(s, spot('control-server').item) && !L.has(s, '05B_VHS') && L.spotBadge(s, spot('control-server')) === null, '잠긴 오브젝트를 눌러도 획득·확인 처리 없음');
  ok(L.viewItem(s, spot('archive-shelf').item) && !L.has(s, '03A') && s.clue_order.length === 0, '03-A 명부만 열람: 아직 미획득');
  ok(L.spotBadge(s, spot('archive-shelf')) === 'done' && L.spotBadge(s, spot('archive-return')) === null && L.placeStatus(s, 'archive') === null, '명부 [확인함], 업무 기록 표시 없음, 기록보관실 미완료');
  L.viewItem(s, spot('archive-return').item);
  ok(L.has(s, '03A') && s.clue_order.join() === '03A' && L.placeStatus(s, 'archive') === 'done', '03-A 두 부분 열람 → 획득, 기록보관실 [수색완료]');
  L.viewItem(s, spot('control-cctv').item);
  L.viewItem(s, spot('living-burgundy').item);
  ok(L.partsRead(s, '03C') === 1 && !L.has(s, '03C') && !s.interview_unlocked && !L.canGo(s, '04'), '03-C 1/2 확인: 면담 버튼 비활성');
  ok(L.spotBadge(s, spot('living-burgundy')) === 'done' && L.placeStatus(s, 'living') === null, '버건디 수첩 [확인함], 생활공간 미완료');
  const before = JSON.stringify([s.clue_order, s.interview_unlocked]);
  ['RA-S01', 'RA-S02', 'RA-S03', 'RA-S04', 'RA-S05', 'RA-S06', 'RA-S08'].forEach((id) => ok(L.viewItem(s, { note: id }), id + ' 1차 열람'));
  ok(!L.viewItem(s, { note: 'RA-S07' }) && !L.viewItem(s, { note: 'RA-S09' }), 'RA-S07(2차부터)·업무실험실 보조자료는 1차에 열람 불가');
  ok(JSON.stringify([s.clue_order, s.interview_unlocked]) === before && !L.has(s, '03C'), '보조자료를 읽어도 자료·해금 변화 없음');
  L.viewItem(s, spot('living-black').item);
  ok(L.partsRead(s, '03C') === 2 && L.has(s, '03C') && s.interview_unlocked && L.placeStatus(s, 'living') === 'done', '03-C 2/2 → 획득, 면담 해금, 생활공간 [수색완료]');
  ok(!L.viewItem(s, spot('archive-shelf').item) && s.clue_order.length === 3, '이미 읽은 자료 재열람은 상태 변화 없음');

  // 2차 수색
  ['A', 'B', 'C'].forEach((w) => { s['interview_' + w + '_done'] = true; });
  L.openClue(s, '04A'); s.interview_page_started = true;
  ok(L.go(s, '05') && L.searchStage(s) === 2, '2차 수색');
  ok(L.placeStatus(s, 'archive') === 'progress' && L.placeStatus(s, 'control') === 'progress', '2차: 기록보관실·관제실 [2차 수색 중]');
  ok(L.placeStatus(s, 'living') === 'done' && L.placeNewNotes(s, 'living'), '2차: 생활공간은 1차 완료 유지 + [보조자료 있음]');
  L.viewItem(s, { note: 'RA-S07' });
  ok(!L.placeNewNotes(s, 'living') && L.placeStatus(s, 'living') === 'done', 'RA-S07 읽으면 [보조자료 있음] 사라짐');
  ok(L.spotBadge(s, spot('control-server')) === 'new', '1차에 눌러 본 서버 랙이 2차에 [새 자료]');
  L.viewItem(s, spot('control-server').item);
  ok(L.has(s, '05B_VHS') && !L.has(s, '05B_PERSONNEL') && L.spotBadge(s, spot('control-server')) === 'done', '05-B-VHS만 획득, [확인함]');
  ok(L.tryConnect(s, '05B_VHS', '05B_PERSONNEL').result === 'invalid', 'C08은 두 05-B 자료를 모두 얻어야 가능');
  L.viewItem(s, spot('control-cabinet').item);
  ok(L.placeStatus(s, 'control') === 'done-extra', '05-B 두 자료 → 관제실 [수색완료 · 추가 조사 가능] (05-E 남음)');
  ok(L.viewItem(s, spot('control-security').item) && L.placeStatus(s, 'control') === 'done' && !s.connection_C10, '05-E 직접 열람(해금 조건 없음) → [수색완료], C10과 무관');
  ok(!L.placeOpen(s, 'lab'), '05-A 전 업무실험실 닫힘 (R-16)');
  L.viewItem(s, spot('archive-cabinet').item);
  ok(L.placeOpen(s, 'lab') && L.placeStatus(s, 'archive') === 'done', '05-A → 업무실험실 개방, 기록보관실 [수색완료]');
  L.checkSpot(s, 'lab-desk');
  ok(!L.viewItem(s, spot('lab-desk').item) && L.spotBadge(s, spot('lab-desk')) === null, '05-C 전 분석 책상(05-D) 열람 불가');
  L.checkSpot(s, 'lab-chair'); L.viewItem(s, spot('lab-chair').item);
  ok(L.spotBadge(s, spot('lab-chair')) === 'done', '실험 의자(RA-S10) [확인함]');
  L.viewItem(s, spot('lab-console').item);
  ok(L.spotBadge(s, spot('lab-desk')) === 'new' && !s.connection_C05, '05-C 열람 후 분석 책상 [새 자료] (C05와 무관)');
  ok(L.viewItem(s, spot('lab-desk').item) && L.has(s, '05D') && L.placeStatus(s, 'lab') === 'done', '05-D 열람 → 업무실험실 [수색완료]');
  ok(s.restricted_unlocked && L.connCount(s) === 0, '제한구역 개방은 필수 7개만 (장소 완료·보조자료와 무관)');

  // 이전 단계로 돌아가기
  s.second_investigation_started = true;
  ok(L.jump(s, '03') && L.spotBadge(s, spot('archive-cabinet')) === 'done' && L.itemShown(s, spot('archive-cabinet').item), '1차로 돌아가도 05-A 캐비닛 [확인함]·다시 열람');
  ok(L.placeStatus(s, 'archive') === 'done' && L.placeStatus(s, 'control') === 'done' && L.placeStatus(s, 'lab') === null, '1차 기준 장소 완료 표시');
  const n0 = s.clue_order.length;
  ok(!L.viewItem(s, spot('archive-cabinet').item) && s.clue_order.length === n0, '재열람은 새 획득 없음');
  L.jump(s, '05');

  // 3차 수색
  ok(L.go(s, '06'), '3차 수색');
  L.viewItem(s, spot('restricted-locker').item);
  ok(L.canStartFinal(s) && L.placeStatus(s, 'restricted') === null, '06-A만: 최종 추론 버튼만 활성, [수색완료] 아님');
  L.viewItem(s, spot('restricted-glass').item);
  ok(L.placeStatus(s, 'restricted') === null, '06-A·06-S만: 완료 표시 없음');
  L.viewItem(s, spot('restricted-pc').item); L.viewItem(s, spot('restricted-server').item);
  ok(L.placeStatus(s, 'restricted') === 'done', '06-A·06-B·06-D/E (+06-S) → [수색완료]');
  const t = JSON.parse(JSON.stringify(s)); t.clue_06S_found = false; t.clue_order = t.clue_order.filter((k) => k !== '06S');
  ok(L.placeStatus(t, 'restricted') === 'done-extra', '06-S 안 읽으면 [수색완료 · 추가 조사 가능]');
  ok(L.placeStatus(s, 'archive') === 'done' && L.placeStatus(s, 'living') === 'done', '3차: 이전 장소는 2차 기준 유지');

  // 보조자료는 진행에 영향 없음
  noteIds.forEach((id) => L.viewItem(s, { note: id }));
  ok(s.notes_read.length === 13 && s.clue_order.every((k) => L.clue(k)) && !s.clue_order.some((k) => /^RA/.test(k)), '보조자료 13개 열람, clue_order에 없음');
  ok(!L.c13Candidates(s).some((k) => /^RA/.test(k)) && Object.values(R.GRADE_KEYS).flat().every((k) => !/^RA/.test(k)), '보조자료는 C13 후보·완성도 키에 없음');

  // 저장·복원
  for (const k of Object.keys(mem)) delete mem[k];
  S.saveCase(s);
  const r = S.loadCase();
  ok(r.notes_read.length === 13 && r.spots_checked.includes('lab-desk') && r.parts_seen.includes('03C:black') && L.placeStatus(r, 'restricted') === 'done', '새로고침: 보조자료·눌러 본 기록·하위 열람·장소 완료 복원');
  // 이전 형식 세이브 (하위 열람·보조자료 칸 없음, 05-B 묶음 획득)
  const old = L.recompute(L.newState());
  ['parts_seen', 'notes_read', 'spots_checked'].forEach((k) => delete old[k]);
  Object.assign(old, { page: '05', briefing_done: true, security_code_correct: true, interview_A_done: true, interview_B_done: true, interview_C_done: true, interview_page_started: true, second_investigation_started: true });
  ['03A', '03B', '03C', '04A', '05B_VHS', '05B_PERSONNEL'].forEach((k) => { old['clue_' + k + '_found'] = true; old.clue_order.push(k); });
  mem['remnant.present-01'] = JSON.stringify({ version: 1, state: old });
  const m = S.loadCase();
  ok(m && m.parts_seen.length === 4 && L.partsRead(m, '03A') === 2 && L.partsRead(m, '03C') === 2, '이전 세이브: 03-A·03-C 하위 부분 모두 열람으로 채움');
  ok(['archive-shelf', 'archive-return', 'living-burgundy', 'living-black', 'control-server', 'control-cabinet'].every((id) => L.spotBadge(m, spot(id)) === 'done'), '이전 세이브: 획득 자료 오브젝트 [확인함]');
  ok(m.interview_unlocked && m.clue_order.length === 6 && L.placeStatus(m, 'control') === 'done-extra', '이전 세이브: 진행·장소 완료 그대로');
}

// D75: 화면 문구에 [임시]·[초안] 표시 없음 (코드 주석 제외)
{
  const code = fs.readdirSync(dir, { recursive: true }).filter((f) => /\.(js|html)$/.test(f))
    .map((f) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$|<!--[\s\S]*?-->/gm, '')).join('\n');
  ok(!/\[(\d단계 )?임시|\[초안\]|\[에셋 준비/.test(code), 'D75 화면 문구에 [임시]·[초안] 없음');
}

// 금지 문자열 (CLAUDE.md 절대 금지)
const all = fs.readdirSync(dir, { recursive: true }).filter((f) => /\.(js|html|css)$/.test(f))
  .map((f) => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
ok(!/Edward|에드워드|밀러|SELF ARCHIVE SYSTEM/i.test(all), '금지 문자열 없음');
ok(!/실험용|TEMP/.test(all.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace('계정 유형: TEMP', '')
  .replace('<th scope="col">계정 유형</th>', '').replace('<code class="audit-type">TEMP</code>', '')), 'D13·D24 화면 문구에 실험용·TEMP 없음 (06-D/E의 ‘계정 유형: TEMP’만 허용, 주석 제외)');

// D79 데모 종료 페이지 (저장소 루트 shinip_demo_complete.html)
{
  const demoPath = path.join(dir, '..', 'shinip_demo_complete.html');
  if (fs.existsSync(demoPath)) {
    const demo = fs.readFileSync(demoPath, 'utf8');
    const gameHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const font = (x) => (x.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/) || [])[0];
    ok(font(demo) && font(demo) === font(gameHtml), 'D79 데모 페이지 글꼴이 게임과 같음');
    ok(!/Pretendard|Consolas/.test(demo), 'D79 데모 페이지에 다른 글꼴 없음');
    ok(!/Edward|에드워드|밀러|SELF ARCHIVE SYSTEM/i.test(demo), 'D79 데모 페이지 금지 문자열 없음');
    ok(!/엔딩 카드|연결해 주세요/.test(demo), 'D79 데모 페이지에 엔딩 카드·개발용 안내 문구 없음');
    ok(/const HUB_URL = 'index \(1\)\.html'/.test(demo), 'D79 데모 페이지 허브 주소');
    const main = fs.readFileSync(path.join(dir, 'js', 'main.js'), 'utf8');
    ok(main.includes("DEMO_URL = '../shinip_demo_complete.html'"), 'D79 게임에서 데모 페이지 주소');
  }
}

// D81 처음 한 번만 보이는 플레이 전 안내 (저장소 루트 first-launch-notice-terminal.html)
{
  const noticePath = path.join(dir, '..', 'first-launch-notice-terminal.html');
  const hubPath = path.join(dir, '..', 'index (1).html');
  if (fs.existsSync(noticePath) && fs.existsSync(hubPath)) {
    const notice = fs.readFileSync(noticePath, 'utf8');
    const hub = fs.readFileSync(hubPath, 'utf8');
    const gameHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const font = (x) => (x.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"]+/) || [])[0];
    ok(font(notice) && font(notice) === font(gameHtml) && font(hub) === font(gameHtml), 'D81 안내 페이지 글꼴이 게임·허브와 같음');
    ok(!/Malgun|Apple SD Gothic/.test(notice), 'D81 안내 페이지에 다른 글꼴 없음');
    ok(!/Edward|에드워드|밀러|SELF ARCHIVE SYSTEM/i.test(notice), 'D81 안내 페이지 금지 문자열 없음');
    ok(notice.includes("허브 아래쪽의 '<strong>연출 줄이기</strong>'") && !notice.includes('설정에서'), 'D81 연출 줄이기 안내 문구');
    // D84: 안내 → loading.html(3초 진행 막대) → 허브
    ok(/location\.replace\(LOADING_URL\)/.test(notice) && /const LOADING_URL = 'loading\.html'/.test(notice) && !/id="loading"/.test(notice), 'D84 안내 페이지 → loading.html');
    const loadP = path.join(dir, '..', 'loading.html');
    ok(fs.existsSync(loadP), 'D84 loading.html 있음');
    if (fs.existsSync(loadP)) {
      const ld = fs.readFileSync(loadP, 'utf8');
      ok(/data-next="index \(1\)\.html"/.test(ld) && /const duration = 3000;/.test(ld), 'D84 로딩 3초 뒤 허브');
      ok(font(ld) === font(gameHtml) && !/IBM Plex|Consolas/.test(ld), 'D84 로딩 글꼴이 게임과 같음');
      ok(!/Edward|에드워드|밀러|SELF ARCHIVE SYSTEM/i.test(ld), 'D84 로딩 금지 문자열 없음');
    }
    ok(/g\.settings\.notice_seen = true/.test(notice), 'D81 본 기록은 settings.notice_seen');
    ok(/settings\.notice_seen\)\) location\.replace\('first-launch-notice-terminal\.html'\)/.test(hub), 'D81 허브가 처음 한 번만 안내로 보냄');
    ok(!/AI로 생성/.test(hub) && /AI로 생성/.test(notice), 'D81 AI 고지는 안내 페이지에만');
    // 게임이 remnant.global을 다시 저장해도 settings.notice_seen이 남는다
    const before = mem['remnant.global'];
    mem['remnant.global'] = JSON.stringify({ settings: { notice_seen: true, reduced: false } });
    S.setStatus('in_progress');
    S.saveCase(L.recompute(L.newState()));
    S.recordEnding(1, 'INCOMPLETE');
    const g = JSON.parse(mem['remnant.global']);
    ok(g.settings.notice_seen === true && g.settings.reduced === false, 'D81 게임 저장 뒤에도 settings.notice_seen 유지');
    if (before === undefined) delete mem['remnant.global']; else mem['remnant.global'] = before;
  }
}

// D83 효과음: 번호·파일·공유·볼륨·클리핑 여유
{
  const crypto = require('crypto');
  const SFX = R.SFX, FILES = R.SFX_FILES, MIX = R.SFX_MIX;
  const keys = Object.keys(SFX);                                   // 번호 + 보조 번호('29-1', D88)
  const ids = keys.filter((k) => /^\d+$/.test(k)).map(Number).sort((x, y) => x - y);
  ok(JSON.stringify(keys.filter((k) => !/^\d+$/.test(k))) === JSON.stringify(['29-1', 'bgm1', 'web1', 'web2', 'end3bgm', 'end3page', 'end1glitch']),
    'D88·D91·D110 번호가 아닌 항목은 29-1, bgm1, 추가 음원 다섯');
  const want = []; for (let n = 0; n <= 33; n++) if (![13, 15, 21].includes(n)) want.push(n);
  ok(JSON.stringify(ids) === JSON.stringify(want), 'D83·D86·D95 효과음 31개 (0~33번 중 13·15·21번 없음)');
  const sfxDir = path.join(dir, 'assets', 'sfx');
  const onDisk = fs.readdirSync(sfxDir).filter((f) => f.endsWith('.mp3')).sort();
  ok(JSON.stringify(onDisk) === JSON.stringify(Object.keys(FILES).filter((f) => !FILES[f].dir).sort()), 'D83 assets/sfx 파일 = SFX_FILES 목록');
  const bgmDir = path.join(dir, 'assets', 'bgm');
  ok(JSON.stringify(fs.readdirSync(bgmDir).sort()) === JSON.stringify(Object.keys(FILES).filter((f) => FILES[f].dir === 'bgm').sort()), 'D91 assets/bgm 파일 = 배경음 목록');
  ok(keys.every((n) => FILES[SFX[n].file]), 'D83 모든 번호가 있는 파일을 가리킴');
  ok(Object.keys(FILES).every((f) => keys.some((n) => SFX[n].file === f)), 'D83 쓰지 않는 파일 없음');
  const hashes = Object.keys(FILES).map((f) => crypto.createHash('md5').update(fs.readFileSync(path.join(dir, 'assets', FILES[f].dir || 'sfx', f))).digest('hex'));
  ok(new Set(hashes).size === hashes.length, 'D83 같은 MP3는 한 번만 복사');
  ok([[1, 32], [20, 25], [3, 8], [10, 18], [28, 29]].every(([x, y]) => SFX[x].file === SFX[y].file), 'D83 1·32, 20·25, 3·8, 10·18, 28·29는 같은 파일 공유');
  ok(!Object.values(FILES).some((f) => f.src.some((n) => /ksjsbwuil|후보/.test(n))), 'D83 번호 없는 후보·엔딩2 후보는 쓰지 않음');
  ok(FILES[SFX[30].file].src[0] === '30-엔딩2.mp3', 'D83 30번은 30-엔딩2.mp3');
  // 클리핑 여유: 원본 피크 + 이벤트 볼륨 + 효과음 마스터 ≤ -1 dBFS (리미터 앞 기준)
  const db = (v) => 20 * Math.log10(v);
  const hot = keys.filter((n) => FILES[SFX[n].file].peak + db(SFX[n].vol * (SFX[n].bus === 'bgm' ? MIX.bgm : MIX.master)) > -1);
  ok(hot.length === 0, 'D83 모든 효과음 피크 -1dBFS 이하 ' + hot.join(','));
  ok(SFX[26].vol <= 0.12, 'D83 26 글리치 볼륨 낮춤');
  ok(SFX[17].loop && SFX[17].vol <= 0.18, 'D83 17 CCTV 노이즈 반복·낮은 볼륨');
  ok(SFX[2].clip && SFX[2].clip.hold === 3 && SFX[2].clip.fade === 1 && SFX[2].vol === 0.2 && !SFX[2].loop, 'D83 2 메뉴 전환: 3초 + 1초 페이드, 20%, 반복 없음');
  ok([5, 9, 22].every((n) => SFX[n].vol > 1), 'D83 5·9·22 증폭');
  ok(keys.every((n) => SFX[n].vol > 0 && SFX[n].at), 'D83 볼륨·재생 위치 기록');
  // 원본 폴더가 있으면 사본이 원본과 바이트까지 같은지
  const srcDir = path.join(dir, '..', '효과음_26개+후보');
  if (fs.existsSync(srcDir)) {
    ok(Object.entries(FILES).every(([f, m]) => { const sd = path.join(dir, '..', m.srcDir || '효과음_26개+후보'); return !fs.existsSync(sd) || m.src.every((n) => fs.readFileSync(path.join(sd, n)).equals(fs.readFileSync(path.join(dir, 'assets', m.dir || 'sfx', f)))); }),
      'D83 게임용 사본 = 원본 (수정 없음)');
  }
  // 재생 모듈·연결
  const snd = fs.readFileSync(path.join(dir, 'js', 'sound.js'), 'utf8');
  ok(snd.includes("typeof v === 'boolean' ? v : true"), 'D83 소리 기본값 켜짐, 저장값 우선');
  ok(/g\.settings\.sound = on/.test(snd), 'D83 소리 설정은 remnant.global.settings.sound');
  ok(/pointerdown', unlock, true/.test(snd), 'D83 첫 사용자 입력 뒤에만 재생');
  const hubP = path.join(dir, '..', 'index (1).html');
  if (fs.existsSync(hubP)) {
    const hub = fs.readFileSync(hubP, 'utf8');
    ok(/src="shinip\/data\/sfx\.js(\?v=\d+)?"/.test(hub) && /src="shinip\/js\/sound\.js(\?v=\d+)?"/.test(hub), 'D83 허브에서 효과음 불러옴');
    ok(/SND\.setOn\(S\.sound\)/.test(hub) && /SND\.play\(1\)/.test(hub), 'D83 허브 소리 버튼·1번 연결');
    ok(!/SND\.play\(2\)/.test(hub) && !/addEventListener\('mouseenter'/.test(hub), 'D94 허브 메뉴 이동(↑↓·마우스)에는 소리 없음');
    // D96 유출된 기억: 엔딩 1개 이상이면 열림, CASE_01 열람 + CASE_02·03 잠금 카드(사진) + CASE_04·05 ‘복구 중’ 잠금
    ok(/id="m-leaked" aria-disabled="true"/.test(hub) && /if \(seenIds\.length\)\{\s+memBtn\.setAttribute\('aria-disabled', 'false'\);\s+document\.getElementById\('t-leaked'\)\.textContent = '일부 복구';/.test(hub), 'D96 엔딩을 본 뒤에만 [유출된 기억] 열림·‘일부 복구’');
    ok(['CASE_01', 'CASE_02', 'CASE_03', 'CASE_04', 'CASE_05'].every((c) => hub.includes("no:'" + c + "'")) && (hub.match(/open:true/g) || []).length === 1, 'D96 카드 5장, 열람은 CASE_01만');
    ok(['case02.jpg', 'case03.jpg'].every((f) => fs.existsSync(path.join(dir, 'assets', 'memory', f))), 'D96 CASE_02·03 사진은 shinip/assets/memory (배포에 함께 묶임)');
  }
  const demoP = path.join(dir, '..', 'shinip_demo_complete.html');
  if (fs.existsSync(demoP)) ok(/R01\.sound\.navigate\(encodeURI\(HUB_URL\),32\)/.test(fs.readFileSync(demoP, 'utf8')), 'D83 데모 [허브로 돌아가기] 32번');
  const code = ['pages.js', 'intranet.js', 'finale.js'].map((f) => fs.readFileSync(path.join(dir, 'js', f), 'utf8')).join('\n');
  const wired = new Set([...code.matchAll(/R\.sound\.play\((\d+)\)/g)].map((m) => Number(m[1])));
  if (/R\.sound\.play\(ok \? 9 : 10\)/.test(code)) { wired.add(9); wired.add(10); }
  if (/\{ 1: 29, 2: 30, 3: 31 \}/.test(code)) { wired.add(29); wired.add(30); wired.add(31); }
  if (/const loopSfx = a\.vhs \? 17 : 33;/.test(code) && /R\.sound\.play\(loopSfx\)/.test(code)) { wired.add(17); wired.add(33); }   // D95
  const gameIds = want.filter((n) => ![0, 1, 2, 32].includes(n));
  const missing = gameIds.filter((n) => !wired.has(n));
  ok(missing.length === 0, 'D83·D86·D95 게임 효과음 27개 모두 연결 ' + missing.join(','));
  // D88: 29-1 로그아웃은 엔딩 1 로그아웃 장면에서만, 한 번, 장면이 사라지면 정지
  const fin = fs.readFileSync(path.join(dir, 'js', 'finale.js'), 'utf8');
  ok((code.match(/R\.sound\.play\('29-1'\)/g) || []).length === 1 && /if \(!logoutSfx\) \{ logoutSfx = true; R\.sound\.play\('29-1'\); \}/.test(fin) && /R\.sound\.stop\('29-1'/.test(fin), 'D88 엔딩 1 로그아웃 효과음 한 번·정지');
  ok(!SFX['29-1'].loop && SFX['29-1'].file === 'ending1-logout.mp3', 'D88 로그아웃 효과음 반복 없음');
  // D86: 0 타이핑은 안내 페이지, 11 넘기기는 래미 대화창 두 곳(조사 중·인트라넷)에만
  const noticeP = path.join(dir, '..', 'first-launch-notice-terminal.html');
  if (fs.existsSync(noticeP)) { const nt = fs.readFileSync(noticeP, 'utf8'); ok(/SND\.tryPlay\('0'/.test(nt) && /function press\(\) \{ stopTyping\(\);/.test(nt), 'D86 안내 타이핑: 재생, 누르면 즉시 정지'); }
  ok((code.match(/onAdvance: \(\) => R\.sound\.play\(11\)/g) || []).length === 2, 'D86 래미 대화창 두 곳에만 11번');
  const ui = fs.readFileSync(path.join(dir, 'js', 'ui.js'), 'utf8');
  ok(/if \(!R\.sound\) R\.sound = \{/.test(ui), 'D86 효과음 모듈이 없어도 게임 진행 (빈 자리)');
}

// D85 06-D/E 화면 표시명·문서 제목에 "플레이어" 없음 (게임 화면에는 플레이어라는 말을 쓰지 않는다)
ok(R.CLUES.every((c) => !/플레이어/.test(c.name)), 'D85 자료 표시명에 플레이어 없음');
ok(L.clue('06DE').name === '계정 이력 및 시스템 감사 로그', 'D85 06-D/E 표시명');
{
  const clueDir = path.join(dir, 'assets', 'clue');
  const bad = fs.readdirSync(clueDir).filter((f) => f.endsWith('.html') && /플레이어/.test(fs.readFileSync(path.join(clueDir, f), 'utf8')));
  ok(bad.length === 0, 'D85 자료 문서에 플레이어 없음 ' + bad.join(','));
}

// D87 잠금 표시, 26번이 노이즈와 함께 끝남
{
  const pg = fs.readFileSync(path.join(dir, 'js', 'pages.js'), 'utf8');
  const css = fs.readFileSync(path.join(dir, 'css', 'base.css'), 'utf8');
  ok(/const locked = \(sp\) => !L\.itemShown\(s, sp\.item\)/.test(pg) && /lockMark\('hot-lock'\)/.test(pg) && /lockMark\('plan-lock'\)/.test(pg), 'D87 열 수 없는 오브젝트에 잠금 표시 (도면·목록)');
  ok(/\.hot\.locked::after\{display:none\}/.test(css), 'D87 잠긴 오브젝트는 가운데 점 대신 잠금');
  // 1차 수색에서 잠기는 오브젝트 = 업무 자료 캐비닛, 보안 시스템 단말, 서버 랙, 자료 캐비닛, 공용 테이블
  const s1 = L.recompute(L.newState()); s1.page = '03';
  const lockedNow = Object.values(R.HOTSPOTS).flat().filter((sp) => ['archive', 'control', 'living'].some((p) => sp.id.startsWith(p)) && !L.itemShown(s1, sp.item)).map((sp) => sp.name);
  ok(JSON.stringify(lockedNow) === JSON.stringify(['업무 자료 캐비닛', '보안 시스템 단말', '서버 랙', '자료 캐비닛', '공용 테이블']), 'D87 1차 수색 잠금 대상 ' + lockedNow.join(','));
  const life = Number((css.match(/\.glitch-over\{[^}]*animation:glitchLife ([\d.]+)s/) || [])[1]);
  const c26 = R.SFX[26];
  ok(c26.clip && !c26.delay && Math.abs(c26.clip.hold + c26.clip.fade - life) < 0.01, 'D87 26번이 노이즈(' + life + 's)와 함께 끝남');
}

// D97 추리 메모장: 상단 버튼·처음 표시 점·M 키
{
  const mainJs = fs.readFileSync(path.join(dir, 'js', 'main.js'), 'utf8');
  const pg = fs.readFileSync(path.join(dir, 'js', 'pages.js'), 'utf8');
  ok(L.newState().memo_opened === false, 'D97 memo_opened 기본값 false');
  ok(/class: 'btn small memo-top'/.test(mainJs) && /R\.pages\.memoDot\(s\)/.test(mainJs), 'D97 상단 머리줄 [추리 메모장]·표시 점');
  ok(/e\.code !== 'KeyM'/.test(mainJs) && /a\.tagName === 'INPUT' \|\| a\.tagName === 'TEXTAREA'/.test(mainJs), 'D97 M 키, 입력 중에는 동작 안 함');
  ok(/if \(!st\.memo_opened\) \{/.test(pg) && /s\.memo_opened \? null/.test(pg), 'D97 처음 열면 표시 점 지움');
}
// D90 재생·실패 효과음(16·18)은 05-B-VHS에만 / D95 재생되는 동안 소리: 05-B-VHS 17, 03-B 33
{
  const pg = fs.readFileSync(path.join(dir, 'js', 'pages.js'), 'utf8');
  ok(/const sfx = !!a\.vhs;/.test(pg) && /if \(sfx\) R\.sound\.play\(16\)/.test(pg) && /R\.sound\.stop\(loopSfx\); if \(sfx\) R\.sound\.play\(18\);/.test(pg), 'D90 16·18은 vhs 영상에만');
  ok(/const loopSfx = a\.vhs \? 17 : 33;/.test(pg) && /R\.sound\.stop\(loopSfx\)/.test(pg) && R.SFX[33].loop && R.SFX[33].file === 'video-tape.mp3', 'D95 03-B 재생 중 33 비디오테이프, 05-B-VHS는 17');
  const lv = (n) => R.SFX_FILES[R.SFX[n].file].rms + 20 * Math.log10(R.SFX[n].vol);
  ok(Math.abs(lv(33) - lv(17)) <= 0.5, 'D95 33번 크기 = 17번 크기 (RMS ±0.5dB)');
  ok(R.CLUE_ASSETS['05B_VHS'].vhs === true && R.CLUE_ASSETS['03B'].kind === 'cctv' && !R.CLUE_ASSETS['03B'].vhs, 'D90 vhs 표시는 05-B-VHS에만');
}

// D91 허브 배경음: 엔딩 뒤 데모 종료 화면에서 돌아온 그때만, 한 번, BGM 묶음, 효과음보다 작게
{
  const B = R.SFX.bgm1, F = R.SFX_FILES[B.file];
  ok(B.bus === 'bgm' && !B.loop && F.dir === 'bgm', 'D91 배경음은 BGM 묶음, 반복 없음');
  const eff = F.rms + 20 * Math.log10(B.vol * R.SFX_MIX.bgm);
  ok(eff <= -40 && eff >= -46, 'D91 배경음 실제 RMS ' + eff.toFixed(1) + 'dBFS (효과음보다 조금 작게)');
  const demo = fs.readFileSync(path.join(dir, '..', 'shinip_demo_complete.html'), 'utf8');
  const hub = fs.readFileSync(path.join(dir, '..', 'index (1).html'), 'utf8');
  ok(/sessionStorage\.setItem\('remnant\.bgmAfterEnding','1'\)/.test(demo), 'D91 데모 [허브로 돌아가기]가 표시를 남김');
  ok(/sessionStorage\.removeItem\('remnant\.bgmAfterEnding'\)/.test(hub) && /SND\.tryPlay\('bgm1'/.test(hub), 'D91 허브가 표시를 읽고 지운 뒤 한 번 재생');
}

// 플레이 기록 전송 (Amplitude): 개인정보 금지, 이벤트 이름, 버전 일치, 네 진입점, 판 번호 저장
{
  const tr = fs.readFileSync(path.join(dir, 'js', 'track.js'), 'utf8');
  const ga = fs.readFileSync(path.join(dir, 'js', 'analytics.js'), 'utf8');
  const la = fs.readFileSync(path.join(dir, '..', 'landing', 'analytics.js'), 'utf8');
  const gameHtml = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const landHtml = fs.readFileSync(path.join(dir, '..', 'landing', 'index.html'), 'utf8');
  const hubHtml = fs.readFileSync(path.join(dir, '..', 'index (1).html'), 'utf8');
  const endHtml = fs.readFileSync(path.join(dir, '..', 'shinip_demo_complete.html'), 'utf8');
  const ver = JSON.parse(fs.readFileSync(path.join(dir, '..', 'desktop', 'package.json'), 'utf8')).demoLabel;   // 데모 이름 (demov3)
  const noComment = (t) => t.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
  const allCode = noComment(tr) + noComment(ga) + noComment(la) + noComment(hubHtml) + noComment(endHtml);

  ok(!/player_name|player_avatar|\bmemo\b/.test(noComment(ga) + noComment(la) + noComment(tr)), '전송 코드에 이름·아바타·메모 없음');
  /* 명세서 44개 이벤트가 모두 어딘가에서 전송된다 */
  const EVENTS = ['landing_view', 'demo_cta_click', 'hub_view', 'game_start', 'game_resume', 'stage_entered',
    'application_submitted', 'id_card_issued', 'security_code_solved', 'tutorial_completed', 'first_clue_acquired',
    'first_clue_combo_success', 'stage_unlocked', 'interview_completed', 'final_deduction_started', 'final_choice_made',
    'demo_ending_reached', 'ending_result_viewed', 'postlude_step_viewed', 'ending_collection_viewed', 'demo_end_viewed',
    'choice_retry_started', 'news_click', 'demo_cta_impression', 'pc_notice_viewed', 'hub_menu_selected',
    'employee_lookup_submitted', 'clue_note_opened', 'security_code_attempted', 'place_viewed', 'hotspot_checked',
    'material_part_read', 'clue_acquired', 'archive_opened', 'clue_combo_attempted', 'hint_opened', 'hint_delivered',
    'memo_opened', 'stage_jumped', 'final_choices_viewed', 'collection_next_clicked', 'demo_end_action_clicked',
    'active_time_checkpoint', 'game_load_failed'];
  ok(EVENTS.length === 44, '명세서 이벤트 44개');
  EVENTS.forEach((e) => ok(allCode.includes(`'${e}'`), '이벤트 전송 자리 ' + e));

  ok(tr.includes(`BUILD_VERSION = '${ver}'`), `build_version = desktop/package.json demoLabel (${ver})`);
  ok(!ga.includes('BUILD_VERSION =') && !la.includes('BUILD_VERSION ='), 'build_version 은 track.js 한 곳에만 있다');
  /* 같은 프로젝트 키를 한 곳(track.js)에서만 읽는다 — 화면마다 다른 프로젝트로 갈라지지 않게 */
  ok((tr.match(/API_KEY_PROD = '[0-9a-f]{32}'/g) || []).length === 1, '웹 공개용 프로젝트 키는 track.js 한 곳');
  ok(!/[0-9a-f]{32}/.test(noComment(ga) + noComment(la) + noComment(hubHtml) + noComment(endHtml)),
    '다른 파일에는 프로젝트 키를 넣지 않는다');
  ok(/API_KEY_TEST = ''/.test(tr), '테스트용 키는 비어 있다 (개발·스테이징에서는 전송하지 않는다)');
  ok(!/secret|SECRET|api_secret|Bearer /.test(allCode), '소스에 Secret·관리자 토큰이 없다');

  ok(/<script src="js\/track\.js(\?v=\d+)?" data-surface="game">/.test(gameHtml), '게임이 js/track.js 를 불러옴');
  ok(/<script src="js\/analytics\.js(\?v=\d+)?">/.test(gameHtml), '게임이 js/analytics.js 를 불러옴');
  ok(/<script src="analytics\.js">/.test(landHtml), '랜딩이 analytics.js 를 불러옴');
  ok(/<script src="shinip\/js\/track\.js(\?v=\d+)?" data-surface="hub">/.test(hubHtml), '허브가 track.js 를 불러옴');
  ok(/<script src="shinip\/js\/track\.js(\?v=\d+)?" data-surface="demo_end">/.test(endHtml), '데모 종료가 track.js 를 불러옴');
  ok(['hero', 'info'].every((loc) => landHtml.includes(`data-cta="${loc}"`)), '랜딩 플레이 버튼 2곳에 cta_location');
  ok(/aria-disabled'\) === 'true'\) return;/.test(la), '잠긴 버튼에서는 demo_cta_click 보내지 않음');
  /* Windows 앱(app://)·파일 직접 열기(file://)에서는 아예 꺼진다 */
  ok(/isWeb = proto === 'http:' \|\| proto === 'https:'/.test(tr) && /!isWeb \? 'off'/.test(tr),
    '웹(http·https)이 아니면 전송하지 않는다 (EXE 동작 유지)');

  const s0 = L.recompute(L.newState());
  ok(s0.playthrough_id === null && typeof s0.analytics_sent === 'object', '새 판에 playthrough_id·analytics_sent 칸');
  S.saveCase(Object.assign(s0, { playthrough_id: 'pt-test', analytics_sent: { game_start: true } }));
  const back = S.loadCase();
  ok(back.playthrough_id === 'pt-test' && back.analytics_sent.game_start === true, '새로고침·이어하기에 판 번호·기록 상태 유지');
  /* 저장 칸 이름과 구조는 그대로 — 기록 전송은 새 이름의 칸만 쓴다 */
  ok(!/remnant\.present-01'|remnant\.global'/.test(noComment(tr)), 'track.js 는 게임 저장 칸을 건드리지 않는다');
  ok(/remnant\.track\./.test(tr), '기록 전송은 remnant.track.* 칸만 쓴다');
}

/* ── 래미 튜토리얼 (D100): 단계 데이터·휴지통·오버레이 ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tutData = rd('data/tutorial.js');
  const tutJs = rd('js/tutorial.js');
  const tutCss = rd('css/tutorial.css');
  const tutHtml = rd('index.html');
  const ran = rd('data/intranet.js');
  const inj = rd('js/intranet.js');
  const lg = rd('js/logic.js');

  ok(/<script src="data\/tutorial\.js(\?v=\d+)?">/.test(tutHtml), '게임이 data/tutorial.js 를 불러옴');
  ok(/<script src="js\/tutorial\.js(\?v=\d+)?">/.test(tutHtml), '게임이 js/tutorial.js 를 불러옴');
  ok(/href="css\/tutorial\.css(\?v=\d+)?"/.test(tutHtml), '게임이 css/tutorial.css 를 불러옴');

  ['intranet', 'search1', 'combo'].forEach((k) => ok(tutData.includes(k + ': ['), '튜토리얼 ' + k + ' 단계가 있음'));
  ok(tutData.includes('03A') && tutData.includes('03B'), 'C01 조합 안내가 03A·03B 를 가리킴');
  /* 자료 이름이 서로 겹치지 않게, 짧고 분명한 [CCTV 기록](03B)을 먼저 누르게 한다 */
  ok(tutData.indexOf("'add03B'") < tutData.indexOf("'add03A'"), '조합 안내가 CCTV 기록(03B)을 먼저 가리킴');
  ok(ran.indexOf('CCTV 기록 옆') < ran.indexOf('직원 명부 및 업무 기록'), '대사도 CCTV 기록을 먼저 부름');
  ok(ran.includes('직원 명부 및 업무 기록') && !/직원 명부 옆/.test(ran), '자료 이름을 화면에 적힌 그대로 부름');
  /* 두 자료를 가리킬 때 래미가 같은 말을 두 번 하지 않는다 — 가리키는 자료마다 대사가 따로 있다 */
  ok(R.RAMI.tutorial.comboPick && R.RAMI.tutorial.comboPick2 && R.RAMI.tutorial.comboPick !== R.RAMI.tutorial.comboPick2,
    '조합 안내 대사가 자료마다 따로 있음');
  ok(/CCTV 기록 옆/.test(R.RAMI.tutorial.comboPick) && !/직원 명부/.test(R.RAMI.tutorial.comboPick),
    '첫 대사는 CCTV 기록만 말함');
  ok(/직원 명부 및 업무 기록 옆/.test(R.RAMI.tutorial.comboPick2) && !/CCTV/.test(R.RAMI.tutorial.comboPick2),
    '두 번째 대사는 직원 명부 및 업무 기록만 말함');
  ok(/say: 'comboPick2', target: 'add03A'/.test(tutData) && !/keepText/.test(tutData),
    '두 번째로 가리킬 때 앞 대사를 그대로 쓰지 않는다');
  ok(tutData.includes('.combo-run'), '조합하기 버튼 선택자가 있음');
  ok(tutData.includes('.tab-combo'), '단서 조합 탭 선택자가 있음');

  /* 사용자 확정 ④: 대사는 화면 버튼과 같은 이름으로 */
  ok(ran.includes('[조합하기]를 눌러보세요'), '조합 안내 대사가 [조합하기]');
  ok(!ran.includes('[단서 조합]을 눌러'), '없는 버튼 이름으로 안내하지 않음');
  /* 사용자 확정 ②: 수색1 목표 3곳 */
  ok(rd('data/text.js').includes('[기록보관실], [관제실], [생활공간]을 조사하자'), '수색1 목표가 3곳');

  /* 래미가 가리키는 방향 — 그림 네 장을 자리에 맞게 쓴다 */
  const dirKeys = ['ramiPointUR', 'ramiPointDL', 'ramiPointDR', 'ramiPointUL'];
  ok(dirKeys.every((k) => R.ASSETS[k] && fs.existsSync(path.join(dir, R.ASSETS[k]))), '래미 화살표 네 방향 그림이 모두 있음');
  ok(!R.ASSETS.ramiPoint && !R.ASSETS.ramiPointUp, '방향이 없는 옛 그림 키는 쓰지 않음');
  ok(/ramiPoint' \+ \(down \? 'U' : 'D'\) \+ \(tcx >= fcx \? 'R' : 'L'\)/.test(tutJs), '대상 자리를 보고 방향을 고름');
  /* 단계의 face 는 'point'(자리를 보고 방향을 고름) 아니면 js/tutorial.js 의 FACE 에 적힌 고정 표정 이름 */
  const faceVals = (tutData.match(/face: '[^']+'/g) || []).map((m) => m.slice(7, -1));
  const facePairs = [...((tutJs.match(/const FACE = \{([^}]*)\}/) || [, ''])[1])
    .matchAll(/(\w+)\s*:\s*'(\w+)'/g)].map((m) => [m[1], m[2]]);   // ['basic','ramiBasic'] 꼴
  const fixedNames = facePairs.map((f) => f[0]);
  ok(faceVals.length > 0 && faceVals.every((v) => v === 'point' || fixedNames.includes(v)),
    "단계의 face 는 'point' 아니면 FACE 의 고정 표정 이름");
  ok(!faceVals.some((v) => /^(U|D)[RL]$/.test(v) || v.indexOf('ramiPoint') === 0), '단계에는 방향을 적지 않는다');
  ok(faceVals.includes('point') && faceVals.includes('basic'), "point·basic 을 모두 쓴다");
  /* 고정 표정 그림이 모두 실제로 있다 (기쁨 표정 포함) */
  ok(facePairs.length > 0 && facePairs.every(([, key]) => R.ASSETS[key] && fs.existsSync(path.join(dir, R.ASSETS[key]))),
    'FACE 의 고정 표정 그림이 모두 있음');
  ok(fixedNames.includes('joy') && R.ASSETS.ramiJoy, '기뻐하는 래미 그림이 있음');
  /* 새 단서 안내는 기뻐하는 래미로, [확인] 없이 [단서 조합] 탭을 눌러 끝낸다 */
  ok(/say: 'comboDone'[^}]*mode: 'click'[^}]*face: 'joy'/.test(tutData),
    '새 단서 안내가 기쁨 표정 + 탭을 눌러 진행');
  ok(tutCss.includes('.tut-box.flip'), '대상이 왼쪽이면 래미를 오른쪽에 세우는 규칙이 있음');

  /* 4절 공통 연출 */
  ok(/\.tut-dim\{[^}]*rgba\(0,\s*0,\s*0,\s*\.4\)/.test(tutCss), '덮개가 #000 40%');
  ok(/border:2px solid rgba\(86,\s*240,\s*205/.test(tutCss), '강조 테두리가 청록');
  ok(tutJs.includes("addEventListener('keydown'"), '안내 중 키보드를 막음');
  ok(tutJs.includes("addEventListener('click'"), '안내 중 클릭을 막음');
  ok(tutJs.includes('requestAnimationFrame'), '크기·자리 변화를 따라감');

  /* 저장 칸 */
  ['tut_intranet_done', 'tut_search1_done', 'tut_combo_done', 'predecessor_msg_trashed']
    .forEach((k) => ok(lg.includes(k + ':'), '저장 칸에 ' + k));
  ok(lg.includes("L.SEARCH1_CLUES = ['03A', '03B', '03C']"), '수색1 확인 대상이 직접 확보 기록 3개');

  /* 사용자 확정 ①③: 휴지통을 만들고, 거기서 읽어도 진행이 막히지 않는다 */
  const bcss = rd('css/base.css');
  ok(/\['all', '전체'\], \['group', '그룹'\]/.test(inj), '메신저함 탭이 [전체]·[그룹] 둘뿐');
  ok(!inj.includes("'personal', '개인'"), '[개인] 탭은 없앴다');
  ok(!/\['trash', R\.TRASH\.label\]/.test(inj), 'D112 [휴지통] 탭은 없앴다');
  ok(/ui\.roomTab === 'trash' \? inTrash/.test(inj), '휴지통에는 치운 쪽지만 나온다');
  ok(/r\.id === p\.id\) commit\(\(st\) => L\.readPredecessor/.test(inj), '휴지통에서 쪽지를 열어도 전임자 메시지를 읽은 것으로 침');
  ok(inj.includes("row.classList.add('leaving')") && bcss.includes('@keyframes msgrLeave'),
    '치운 뒤 자리가 접히고 아래 항목이 올라옴');
  ok(inj.includes('predecessorLines()'), '전임자 메시지 본문을 휴지통과 메신저함이 같이 씀');
  ok(!/in-icon trash/.test(inj) && !/\.in-icon\.trash/.test(tutData),
    'D111 상단 휴지통 아이콘은 없앴다 (휴지통은 메신저함 안에서만)');

  /* D112 휴지통 버튼 — 목록 오른쪽 아래에 떠 있고, 알림 점·돌아가기·입력칸 숨김이 붙어 있다 */
  ok(inj.includes('SVG.trash') && inj.includes("class: 'msgr-trash-fab'"), '휴지통 버튼이 목록 안에 있음');
  ok(/\.msgr-trash-fab\{[^}]*position:absolute/.test(bcss) && /\.msgr-rooms-wrap\{[^}]*position:relative/.test(bcss),
    '휴지통 버튼이 목록 영역 안에 떠 있음 (스크롤해도 제자리)');
  ok(/\.msgr-trash-fab \.dot\{[^}]*top:2px;right:2px/.test(bcss), '알림 점이 휴지통 버튼 오른쪽 위');
  ok(inj.includes('st.trash_opened = true') && lg.includes('trash_opened:'), '휴지통을 한 번 누르면 알림 점이 사라짐(저장 칸)');
  ok(inj.includes('leaveTrash') && R.TRASH.back, '휴지통에서 [돌아가기]로 [전체] 목록으로 돌아감');
  ok(/ui\.roomTab === 'trash' \? null\s*\n?\s*: h\('div', \{ class: 'msgr-input'/.test(inj),
    '휴지통에서 연 대화방에는 입력칸 영역이 아예 없음');

  /* D112 래미가 끌어다 버리는 연출 — 커서·사본·휴지통 강조·흔들림, 연출 동안 조작 막힘, 한 번만 */
  ok(inj.includes('dragToTrash') && /act: 'trash'/.test(tutData), '안내 3단계에서 끌어다 버리는 연출이 돈다');
  ['msgr-drag-cursor', 'msgr-ghost', "classList.add('lift')", "classList.add('near')", "classList.add('shake')"]
    .forEach((k) => ok(inj.includes(k), '연출에 ' + k));
  ok(inj.includes("box.classList.add('locked')") && /\.msgr\.locked\{pointer-events:none\}/.test(bcss),
    '연출 동안 메신저를 조작할 수 없음');
  ok(inj.includes('st.predecessor_msg_trashed = true'), '연출이 끝나면 저장해 다시 나오지 않음');
  const peek = (tutData.match(/act: 'trash', peek: (\d+)/) || [])[1];
  ok(peek && Number(peek) >= 2240, '안내가 연출이 끝날 때까지 기다림 (peek ' + peek + 'ms)');

  /* 금지 문자열 */
  [tutData, tutJs, tutCss].forEach((txt, i) => {
    ok(!/Edward Miller|에드워드 밀러/.test(txt), '튜토리얼 파일 ' + i + ' 에 전임자 실명 없음');
    ok(!/SELF ARCHIVE SYSTEM/.test(txt), '튜토리얼 파일 ' + i + ' 에 금지 문자열 없음');
  });
}

/* ── 심문 화면 (04): 직원 표정 12장, 질문별 표정, 표정이 바뀌는 때 ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const pg = rd('js/pages.js');
  const css = rd('css/base.css');
  const ORDER = ['A', 'B', 'C'];

  /* 표정 그림: 세 사람 × 네 가지가 모두 있고, 파일도 실제로 있다 */
  ok(R.STAFF_FACES && ORDER.every((w) => R.STAFF_FACES[w] && Object.keys(R.STAFF_FACES[w]).length === 4), '직원마다 표정 그림 네 가지');
  const faceFiles = ORDER.flatMap((w) => Object.values(R.STAFF_FACES[w]));
  ok(faceFiles.length === 12 && faceFiles.every((src) => fs.existsSync(path.join(dir, src))), '표정 그림 12장이 모두 있음');
  ok(ORDER.every((w) => R.STAFF_FACES[w].base), '직원마다 기본 표정(base)이 있음');
  ok(ORDER.every((w) => R.STAFF_PHOTOS[w] && fs.existsSync(path.join(dir, R.STAFF_PHOTOS[w]))), '예전 직원 사진(STAFF_PHOTOS)도 그대로 있음');

  /* 질문마다 표정이 정해져 있고, 그 이름이 그 직원의 표정 목록에 있다 */
  ORDER.forEach((w) => {
    const qa = R.INTERVIEW[w].qa;
    ok(qa.length === 4 && qa.every((x) => x.face && R.STAFF_FACES[w][x.face]), w + ' 질문 네 개에 모두 있는 표정이 적혀 있음');
    ok(typeof R.INTERVIEW[w].intro === 'string' && R.INTERVIEW[w].intro.length > 0, w + ' 질문 전 말풍선 대사(intro)가 있음');
  });
  ok(R.INTERVIEW.B.intro === '명부는 정해진 절차에 따라 관리합니다.', '마거릿 베일의 첫 대사는 시안 그대로');
  ok(R.INTERVIEW.A.qa.map((x) => x.face).join() === 'doubt,pleased,base,flustered', '엘리넛 쇼 Q1~Q4 표정');
  ok(R.INTERVIEW.B.qa.map((x) => x.face).join() === 'surprised,calm,upset,base', '마거릿 베일 Q1~Q4 표정');
  ok(R.INTERVIEW.C.qa.map((x) => x.face).join() === 'flat,doubt,weary,flat', '피터 하그리브스 Q1~Q4 표정');

  /* 표정은 질문을 누른 뒤에만 바뀐다 — 그리는 곳은 ivFace 만 보고, 바꾸는 곳은 L.ask 가 성공한 직후 한 곳뿐 */
  const iv = pg.slice(pg.indexOf('04 심문 (prd 4-3)'), pg.indexOf('07 최종 추론·엔딩은 js/finale.js'));
  ok(/ivSrc\(viewWho, face\)/.test(iv) && /const face = ivFace\[viewWho\]/.test(iv), '초상화는 ivFace 만 보고 그린다');
  /* 왼쪽 목록의 동그란 사진은 예전 그대로 — 표정 그림을 잘라 쓰지 않는다 */
  ok(/P\.staffPhoto\(w, 44\)/.test(iv) && !/staffFace/.test(pg), '목록 사진은 예전 P.staffPhoto 로 그린다');
  ok(!/emp-face/.test(pg) && !/emp-face/.test(css), '목록 사진을 잘라 쓰던 .emp-face 는 없앴다');
  ok(/\.emp\.locked \.avatar\{/.test(css), '잠긴 직원은 사진까지 흐리게');
  ok(/ok = L\.ask\(x, turn, qi\)[\s\S]{0,260}ivFace\[turn\] = qa\.face/.test(iv), '표정은 L.ask 가 성공한 직후에만 바뀐다');
  ok((iv.match(/ivFace\[[a-zA-Z]+\] =/g) || []).length === 2, '표정을 바꾸는 곳은 질문 성공·직원 바뀜 두 곳뿐');
  ok(!/mouseenter|mouseover|onMouseover|onMouseenter|onFocus/i.test(iv), '마우스를 올리거나 초점이 가도 표정이 바뀌지 않는다');
  ok(/if \(already \|\| !canAsk\) return;/.test(iv), '이미 한 질문·잠긴 질문은 눌러도 아무 일이 없다');
  /* 화면에만 있는 상태 — 저장 데이터에는 들어가지 않는다 (새로고침하면 기본 표정) */
  ok(!Object.keys(L.newState()).some((k) => /face|ivSay|ivFace/i.test(k)), '표정은 저장 데이터에 넣지 않는다');
  ok(/ivOpenWho !== viewWho[\s\S]{0,200}ivFace\[viewWho\] = 'base'/.test(iv), '다른 직원을 고르면 기본 표정으로 시작한다');
  /* 표정 그림 12장은 심문 화면에 들어올 때 미리 불러 둔다 */
  ok(/new Image\(\)\.src = R\.STAFF_FACES/.test(iv) && /ivPreload\(\);/.test(iv), '심문 화면에 들어올 때 표정 그림을 미리 불러 둔다');
  /* REC 시간은 매초 다시 그리지 않고 글자만 바꾼다 */
  ok(/setInterval\(ivTick/.test(iv) && /querySelector\('\.iv-timer'\)/.test(iv) && !/setInterval[\s\S]{0,80}R\.app\.render/.test(iv),
    'REC 시간은 글자만 바꾼다 (매초 다시 그리지 않는다)');

  /* 화면 구성: 시안의 칸들이 모두 있다 */
  ['iv-stage', 'iv-portrait', 'iv-bubble', 'ivq-list', 'iv-recwrap', 'iv-dot'].forEach((c) =>
    ok(iv.includes("'" + c) || iv.includes(c + "'") || iv.includes(c + ' '), '심문 화면에 .' + c + ' 가 있음'));
  ['.iv-stage', '.iv-portrait', '.iv-face', '.iv-bubble', '.ivq', '.ivq.is-done', '.iv-recwrap'].forEach((c) =>
    ok(new RegExp(c.replace(/\./g, '\\.') + '(?![\\w-])').test(css), 'css 에 ' + c + ' 가 있음'));
  ok(/INTERROGATION RECORD · /.test(iv) && /STATEMENT ' \+ asked\.length \+ ' \/ 4/.test(iv), '머리줄이 REC 와 STATEMENT n / 4');
  ok(/'기록됨'/.test(iv) && /ivq' \+ \(already \? ' is-done'/.test(iv), '이미 한 질문은 [기록됨]');
  ok(/'진술 기록 보기'/.test(iv) && /h\('details'/.test(iv), '진술 기록은 접어 둔다');
  ok(!/facetag/.test(pg) && !/facetag/.test(css), '초상화 옆 표정 이름 태그는 없앴다');
}

// 데모 종료 안내의 두 경로로 엔딩 3 → 2 → 1을 순서대로 보고 다시 저장을 읽는다.
{
  for (const key of Object.keys(mem)) delete mem[key];
  const first = playTo06({ c01: true, e05: true, s06: true });
  connect(first, ['C04', 'C05', 'C06', 'C07', 'C08', 'C10', 'C11']);
  ok(L.startFinal(first) && L.c13Try(first, '06DE').result === 'success' && L.finishC13(first), '다회차: 엔딩 3 최종 선택 준비');
  ok(L.finalChoice(first, 'disconnect') && first.ending_id === 3, '다회차: 엔딩 3');
  S.recordEnding(first.ending_id, first.investigation_grade);
  first.page = 'collection';
  S.saveCase(first);

  const choice = S.replay('replay-choice', S.loadCase());
  ok(choice && choice.page === '07' && choice.c13_step_done && choice.disconnect_eligible && choice.connection_C13 &&
    !choice.ending_evaluation && !choice.identity_disconnect &&
    JSON.stringify(choice.clue_order) === JSON.stringify(first.clue_order), '다회차: 조사 기록과 C13을 보존해 최종 선택 복원');
  const savedChoice = S.loadCase();
  ok(savedChoice.page === '07' && S.status() === 'in_progress' && S.endingsSeen()[3] === 'COMPLETE', '다회차: 선택 화면 저장 및 엔딩 3 기록 유지');
  ok(L.finalChoice(savedChoice, 'transfer') && savedChoice.ending_id === 2, '다회차: 연결 차단도 열린 상태에서 엔딩 2');
  S.recordEnding(savedChoice.ending_id, savedChoice.investigation_grade);
  savedChoice.page = 'collection';
  S.saveCase(savedChoice);

  const restarted = S.replay('restart-search', S.loadCase());
  ok(restarted && restarted.page === '03' && restarted.id_card_issued &&
    restarted.player_avatar === first.player_avatar && restarted.player_name === first.player_name, '다회차: 사원증을 유지하고 1차 수색에서 시작');
  ok(!restarted.clue_order.length && !restarted.parts_seen.length && !restarted.notes_read.length &&
    !restarted.tried_pairs.length && !L.connCount(restarted) && !restarted.connection_C13 &&
    !restarted.final_deduction_started, '다회차: 조사와 마지막 대조는 새 회차에서 초기화');
  const savedRestart = S.loadCase();
  ok(savedRestart.tut_search1_done && savedRestart.tut_combo_done, '다회차: 재시작 뒤 수색·첫 조합 튜토리얼 생략이 저장됨');
  const newHire = L.newState();
  ok(!newHire.tut_search1_done && !newHire.tut_combo_done, '새 입사: 수색·첫 조합 튜토리얼 유지');
  const secondSearch = searchTo06(savedRestart, { c01: true, s06: true });
  connect(secondSearch, ['C05', 'C06']);
  ok(!secondSearch.connection_C07 && L.startFinal(secondSearch) && L.resolveEnding1(secondSearch) &&
    secondSearch.ending_id === 1 && secondSearch.investigation_grade === 'COMPLETE', '다회차: C06 완료·C07 미완료로 엔딩 1 COMPLETE');
  S.recordEnding(secondSearch.ending_id, secondSearch.investigation_grade);
  secondSearch.page = 'collection';
  S.saveCase(secondSearch);
  const seen = S.endingsSeen();
  ok(S.loadCase().ending_id === 1 && [1, 2, 3].every((id) => seen[id] === 'COMPLETE'), '다회차: 세 엔딩과 최고 등급을 저장 후 다시 읽음');
  ok(!L.canReplayChoice(S.loadCase()) && S.replay('replay-choice', S.loadCase()) === null, '다회차: 엔딩 1에는 최종 선택 재진입 없음');
}

// 연결 차단이 잠긴 엔딩 2에서 돌아와 빠진 근거를 채우고 엔딩 3으로 이어간다.
for (const solvedC13 of [false, true]) {
  for (const key of Object.keys(mem)) delete mem[key];
  const first = playTo06({ c01: true, e05: true, s06: true });
  connect(first, ['C04', 'C05', 'C06', 'C07', 'C08', 'C11']);
  const cluesBefore = first.clue_order.slice();
  ok(L.startFinal(first), '엔딩 2 재조사: 첫 최종 추론 진입');
  if (solvedC13) ok(L.c13Try(first, '06DE').result === 'success', '엔딩 2 재조사: C13을 성공한 회차');
  ok(L.finishC13(first) && !first.disconnect_eligible && L.finalChoice(first, 'transfer'), '엔딩 2 재조사: C10 누락으로 기억 보존만 가능');
  S.recordEnding(first.ending_id, first.investigation_grade);
  first.page = 'collection';
  S.saveCase(first);
  ok(L.choiceReplayPage(S.loadCase()) === '06', '엔딩 2 재조사: 잠긴 회차는 3차 수색으로 복귀');
  S.replay('replay-choice', S.loadCase());
  const back = S.loadCase();
  ok(back.page === '06' && !back.board_locked && !back.ending_evaluation && back.connection_C06 && back.connection_C07 &&
    back.connection_C13 === solvedC13 && JSON.stringify(back.clue_order) === JSON.stringify(cluesBefore) &&
    JSON.stringify(back.tried_pairs) === JSON.stringify(first.tried_pairs), '엔딩 2 재조사: 단서·일반 조합·대조 결과 및 시도를 유지');
  connect(back, ['C10']);
  ok(L.startFinal(back) && back.clue_order.filter((k) => k === '06G').length === 1, '엔딩 2 재조사: 근거 보완 후 최종 추론에 다시 진입');
  if (!solvedC13) ok(L.c13Try(back, '06DE').result === 'success', '엔딩 2 재조사: 미완료 C13 보완');
  ok(L.finishC13(back) && back.disconnect_eligible && L.finalChoice(back, 'disconnect') && back.ending_id === 3,
    '엔딩 2 재조사: 연결 차단 해금 후 엔딩 3');
  S.recordEnding(back.ending_id, back.investigation_grade);
  S.saveCase(back);
  ok(S.endingsSeen()[2] === 'COMPLETE' && S.endingsSeen()[3] === 'COMPLETE' && L.choiceReplayPage(S.loadCase()) === '07',
    '엔딩 2 재조사: 두 엔딩 보존 및 엔딩 3은 최종 선택으로 복귀');
}

/* ── 래미 AI 힌트 (D113): 적용 범위·대사표·질문 구성·힌트 횟수 ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const hintData = rd('data/ramihints.js');
  const hintJs = rd('js/ramihint.js');
  const hintCss = rd('css/ramihint.css');
  const pg = rd('js/pages.js');
  const html = rd('index.html');
  const inj = rd('js/intranet.js');

  /* 게임이 새 파일을 불러온다 */
  ok(/<script src="data\/ramihints\.js(\?v=\d+)?">/.test(html), '게임이 data/ramihints.js 를 불러옴');
  ok(/<script src="js\/ramihint\.js(\?v=\d+)?">/.test(html), '게임이 js/ramihint.js 를 불러옴');
  ok(/href="css\/ramihint\.css(\?v=\d+)?"/.test(html), '게임이 css/ramihint.css 를 불러옴');

  /* 대사표를 데이터로 읽어 본다 */
  const hctx = { window: {} }; hctx.window = hctx; vm.createContext(hctx);
  vm.runInContext(hintData, hctx, { filename: 'data/ramihints.js' });
  const HIN = hctx.R01.RAMI_HINTS;

  /* 적용 범위 (D115): My Archive 를 열 수 있는 화면이면 보인다. 02 사내 인트라넷에는 넣지 않는다 */
  ok(/const hintRow = R\.hint && RH/.test(pg), '[래미 AI] 버튼이 My Archive 안에 늘 있음 (D115)');
  ok(!/s\.restricted_entered && R\.hint/.test(pg), 'D113 의 제한구역 제한은 없앴다 (D115)');
  ok(/const full = s\.page === '01' \|\| s\.page === '02'/.test(rd('js/main.js')),
    '02 사내 인트라넷은 상단 바가 없어 My Archive·[래미 AI] 가 나오지 않음');
  ok(!/RAMI_HINTS|R\.hint/.test(inj), '사내 인트라넷(js/intranet.js)에는 힌트를 넣지 않음');
  ok(/rami-hint-btn/.test(pg) && /rami-hint-btn/.test(hintCss), 'My Archive 안에 [래미 AI] 버튼이 있음');
  ok(HIN.ui.open === '래미 AI', '버튼 이름이 [래미 AI]');

  /* 데모 설정: 한도 하나로 관리, 데모는 무제한, 옆에 표시 */
  ok(typeof HIN.limit === 'number' && HIN.limit === 0, '힌트 한도가 설정값 하나이고 데모는 무제한(0)');
  ok(/limit;\s*return n > 0/.test(hintJs), '정식에서는 숫자만 바꾸면 제한이 걸린다');
  ok(HIN.demoBadge === 'DEMO · 힌트 무제한' && /demoBadge/.test(pg), '[래미 AI] 옆에 DEMO · 힌트 무제한 표시');
  ok(/hint_used:/.test(rd('js/logic.js')) && /st\.hint_used\[key\] = /.test(hintJs), '힌트 사용 횟수를 단서별로 기록');
  ok(!/hint_used/.test(pg), '힌트 사용 횟수를 화면에 보여주지 않음');

  /* 진행 질문 5개 + 다회차 전용 1개 */
  ['combine', 'missed', 'next', 'ending', 'clue'].forEach((k) => ok(HIN.ask[k], '진행 질문 ' + k));
  ok(/rows\.push\(\['ending'/.test(hintJs) && /seenEndings\(\)\.length/.test(hintJs),
    '[다른 결말을 보려면요?]는 엔딩을 본 기록이 있을 때만 (1회차에서는 숨김)');
  ok(/endingsSeen/.test(hintJs), '회차 구분을 endings_seen 으로 판단');

  /* 카드 질문 두 개와 왼쪽/오른쪽 배치 */
  ok(HIN.cardAsk.compare === '어떤 단서와 비교할까요?' && HIN.cardAsk.look === '이 기록에서 뭘 눈여겨봐야 하나요?',
    '카드 질문 두 개가 로직 개편 문서 이름과 같음');
  ok(/r\.left - cw - 12/.test(hintJs) && /cardAsks\.classList\.toggle\('right'/.test(hintJs),
    '카드 왼쪽에 두고, 잘리면 오른쪽으로');

  /* 힌트 모드의 카드 클릭이 열람·조합을 바꾸지 않는다 */
  ok(/R\.hint\.pickCard\(tag, card\); draw\(\); } else onClick\(\)/.test(pg),
    '힌트 모드에서 카드를 눌러도 자료 창을 열지 않음');
  ok(/draggable: key && canCombine && !hinting/.test(pg), '힌트 모드에서는 카드를 조합 칸으로 끌 수 없음');
  ok(/hintCard = null/.test(pg), '다른 카드를 고르면 이전 선택을 지움');

  /* 닫기: [알았어]·X·Esc 모두 같은 자리로 (D118: 버튼 이름을 시안 그대로) */
  ok(HIN.ui.ok === '알았어' && HIN.ui.more === '좀 더 알려줘', '[알았어]·[좀 더 알려줘] 이름');
  ok(/H\.close\(\)/.test(hintJs) && /e\.key === 'Escape'/.test(hintJs) && /class: 'rh-x'/.test(hintJs),
    '[알았어]·X·Esc 로 닫힘');
  ok(/if \(R\.hint && R\.hint\.active\(\)\) R\.hint\.close\(\)/.test(pg), 'My Archive 를 닫으면 힌트도 닫힘');

  /* [좀 더 알려줘] 는 다음 단계가 있을 때만 */
  ok(/if \(more\) \{/.test(hintJs), '[좀 더 알려줘]는 다음 단계가 있을 때만 표시');
  ok(!HIN.comboCard.more, '조합 결과 카드에는 [좀 더 알려줘.] 없음');
  ok(!HIN.missed.none.more && !HIN.combine.choice.more, '대사표에서 — 인 행은 후속 힌트 없음');

  /* 대사표를 그대로 옮겼는지 — 조합 9개와 기록 17개 */
  ['C01', 'C04', 'C05', 'C06', 'C07', 'C08', 'C10', 'C11', 'C13'].forEach((id) =>
    ok(HIN.compare[id] && HIN.compare[id].first && HIN.compare[id].more, '조합 대사 ' + id));
  ['03A:roster', '03A:worklog', '03B', '03C:burgundy', '03C:black', '04A', '05A', '05B_VHS', '05B_PERSONNEL',
    '05C', '05D', '05E', '06A', '06B', '06DE', '06S', '06G'].forEach((k) =>
    ok(HIN.look[k] && HIN.look[k].first, '기록 관찰 대사 ' + k));
  /* 조합 대사의 자료 쌍이 실제 연결표와 맞는지 */
  Object.keys(HIN.compare).forEach((id) => ok(R.CONNECTIONS[id], '조합 대사 ' + id + ' 가 실제 연결표에 있음'));

  /* 금지 문자열·공개 범위 */
  [hintData, hintJs, hintCss].forEach((txt, i) => {
    ok(!/Edward Miller|에드워드 밀러/.test(txt), '힌트 파일 ' + i + ' 에 전임자 실명 없음');
    ok(!/SELF ARCHIVE SYSTEM/.test(txt), '힌트 파일 ' + i + ' 에 금지 문자열 없음');
  });
  ok(!/래미.*전임자(이|입니|예요|였)/.test(hintData), '래미를 전임자로 확정하는 대사 없음');
  ok(!/HUMAN-04 ?= ?나|내가 HUMAN-04/.test(hintData), '힌트가 최종 정답을 먼저 알려주지 않음');

  /* 새 판에 저장 칸이 있다 */
  const hs = L.newState();
  ok(hs.hint_used && typeof hs.hint_used === 'object', '새 판에 hint_used 칸');

  /* ── 패널 교체 (D118): 시안 패널UI-01·02·03 ── */
  /* 버튼 이름·머리줄·인사말이 시안 그대로 */
  ok(HIN.ask.combine === '단서 조합 방법' && HIN.ask.missed === '놓친 기록 확인'
    && HIN.ask.next === '지금 할 일 확인' && HIN.ask.ending === '다른 결말 확인 방법'
    && HIN.ask.clue === '단서에 대한 힌트', 'D118 메인 패널 버튼 다섯 이름이 시안 그대로');
  ok(HIN.ui.brand === '래미' && HIN.ui.role === 'AI비서' && HIN.ui.greeting === '무엇을 도와드릴까요?'
    && HIN.ui.back === '도움말', 'D118 머리줄·인사말 문구');

  /* PNG 를 배경으로 깔지 않고 HTML·CSS 로 다시 만든다 */
  ok(!/패널UI|panelUI|panel-ui/i.test(hintCss) || !/background[^;]*패널UI/i.test(hintCss),
    'D118 시안 PNG 를 배경으로 깔지 않음');
  ok(/\.rh-panel\{/.test(hintCss) && /border-radius:26px/.test(hintCss) && /--rh-edge:#54e39d/.test(hintCss),
    'D118 패널 모양(둥근 모서리·청록 테두리)을 CSS 로 만든다');
  ok(/--rh-brand:#f2ec5c/.test(hintCss) && /\.rh-brand\{[^}]*color:var\(--rh-brand\)/.test(hintCss),
    'D118 ‘래미’ 글자가 노란색');
  ok(/\.rh-tail\{/.test(hintCss) && /rami-hint-btn/.test(hintJs),
    'D118 말풍선 꼬리가 [래미 AI] 버튼을 가리킨다');

  /* 버튼 아이콘 다섯 개 (퍼즐·문서·체크·두루마리·열쇠) + 마우스를 올리면 밝아진다 */
  ['combine', 'missed', 'next', 'ending', 'clue'].forEach((k) =>
    ok(new RegExp(k + ': SVG\\(').test(hintJs), 'D118 ' + k + ' 버튼 아이콘'));
  ok(/\.rh-item:hover[^{]*\{[^}]*background:rgba\(84,227,157,\.17\)/.test(hintCss), 'D118 버튼에 마우스를 올리면 밝아짐');

  /* 답변 화면: 상자 안에서만 스크롤, 패널 크기는 그대로 */
  ok(/\.rh-box\{[^}]*height:132px[^}]*overflow-y:auto/.test(hintCss), 'D118 긴 답변은 상자 안에서 스크롤');
  ok(/\.rh-acts\.one \.rh-act\{/.test(hintCss) && /'rh-acts' \+ \(more \? '' : ' one'\)/.test(hintJs),
    'D118 [좀 더 알려줘]가 없으면 [알았어] 하나만 가운데');
  ok(/onClick: \(\) => answerView\(more, null\)/.test(hintJs), 'D118 [좀 더 알려줘]는 같은 상자 안의 글만 바꾼다');
  ok(/class: 'rh-back', onClick: \(\) => askList\(\)/.test(hintJs), 'D118 ‹ 도움말 로 메인 패널 복귀 (답변 단계 초기화)');
  ok(/acts\.append\(h\('button', \{ type: 'button', class: 'rh-act', onClick: \(\) => H\.close\(\) \}, U\.ok\)\)/.test(hintJs),
    'D118 [알았어]로 닫으면 힌트 모드도 끝남');

  /* 래미 그림 — 두 화면 모두 눈웃음 래미를 쓴다 (메인은 머리 위주로 자른다) */
  ok(R.ASSETS.ramiSmile && fs.existsSync(path.join(dir, R.ASSETS.ramiSmile)), 'D118 눈웃음 래미 그림이 있다');
  ok(/url\(' \+ \(R\.ASSETS\.ramiSmile \|\| ''\)/.test(hintJs), 'D118 두 화면 모두 눈웃음 래미를 쓴다');
  ok(!/ramiMeaningful/.test(hintJs), 'D118 턱에 손을 올린 래미는 힌트 패널에서 쓰지 않는다');
  ok(/\.rh-face\.head\{/.test(hintCss) && /\.rh-face\.full\{/.test(hintCss), 'D118 메인은 머리 자르기, 답변은 전신');
}

/* ── 엔딩 1·2 → 엔딩 수집 전환 버튼 (D114) ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const fin = rd('js/finale.js');
  const css = rd('css/base.css');

  ok(R.FINALE.toCollection === '엔딩 수집 보기', '전환 버튼 문구가 data/finale.js 에 있음');
  ok(/postlude\(null, F\.toCollection, true\)/.test(fin), '엔딩 1·2 전환이 글자가 보이는 버튼');
  ok(!/postlude\(null, null, true, '엔딩 수집 보기'\)/.test(fin), '아이콘만 있던 옛 넘기기 버튼은 없앴다');
  ok(/next\.classList\.add\('case02-next'\)/.test(fin), '전환 버튼에 case02-next 표시');
  /* 엔딩 1·2 는 같은 화면(case02Title)을 함께 쓰므로 모양·동작이 저절로 같다 */
  ok((fin.match(/function case02Title\(/g) || []).length === 1, '엔딩 1·2가 같은 전환 화면을 함께 씀');
  ok(/\['case02-film', 'case02-title'\]/.test(rd('js/main.js')) || /case02-title/.test(fin), '엔딩 1·2 경로에 CASE 02 화면이 있음');

  /* 크기·굵기·테두리·배경·대비 */
  ok(/\.case02-next \.btn\{[^}]*font-weight:700/.test(css), '전환 버튼 글자가 굵다');
  ok(/\.case02-next \.btn\{[^}]*font-size:clamp\(15px/.test(css), '전환 버튼 글자가 커졌다');
  ok(/\.case02-next \.btn\{[^}]*border:2px solid rgba\(86,240,205/.test(css), '청록 테두리로 버튼처럼 보인다');
  ok(/\.case02-next \.btn\{[^}]*background:rgba\(10,32,30/.test(css), '어두운 배경 위에서 대비가 생긴다');

  /* 연출 뒤 페이드인 + 은은한 빛나기, 연출 줄이기에서는 빠진다 */
  ok(/@keyframes case02NextIn\{from\{opacity:0;transform:translateY\(14px\)/.test(css), '떠오르듯 나타난다');
  ok(/animation:case02NextIn [^;]*1\.1s both/.test(css), '제목 연출이 끝난 뒤에 나타난다 (늦게 시작)');
  ok(/@keyframes case02NextGlow/.test(css), '천천히 빛나는 효과가 있다');
  ok(/body:not\(\.reduced\) \.case02-next\{animation/.test(css) && /body:not\(\.reduced\) \.case02-next \.btn\{animation/.test(css),
    '연출 줄이기(body.reduced)에서는 움직임이 빠진다');
  ok(/@media\(prefers-reduced-motion:no-preference\)\{\s*\n?\s*body:not\(\.reduced\) \.case02-next/.test(css),
    '기기의 연출 줄이기 설정도 따른다');
}

/* ── 첫 조합 안내의 [래미 AI] 단계 (D115) ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const tutData = rd('data/tutorial.js');
  const pg = rd('js/pages.js');
  const LINE = '조사가 막히면 My Archive에서 [래미 AI]를 눌러 주세요. 놓친 기록이나 다음에 할 일을 물어볼 수 있어요. ' +
    '기록 하나를 고르면 어디를 봐야 할지, 어떤 단서와 비교하면 좋을지도 알려드릴게요.';

  ok(R.RAMI.tutorial.ramiHint === LINE, '[래미 AI] 안내 대사가 요청 원문 그대로');
  ok(/ramiHintBtn: q\('\.rami-hint-btn'\)/.test(tutData), '강조 대상이 My Archive 의 [래미 AI] 버튼');
  /* 기존 순서는 그대로 두고 마지막에 한 단계만 붙였다 */
  const combo = (tutData.match(/combo: \[([\s\S]*?)\n    \]/) || [, ''])[1];
  const says = [...combo.matchAll(/say: '(\w+)'/g)].map((m) => m[1]);
  ok(JSON.stringify(says) === JSON.stringify(['comboOpen', 'comboPick', 'comboPick2', 'comboRun', 'comboDone', 'ramiHint']),
    '첫 조합 안내 순서가 기존 5단계 + [래미 AI] 1단계');
  ok(/say: 'ramiHint',  target: 'ramiHintBtn', mode: 'confirm'/.test(tutData),
    '[래미 AI] 단계는 대사를 넘겨 끝낸다 (눌러서 진행하지 않음)');
  ok(/say: 'ramiHint'[^}]*face: 'point'/.test(tutData), '기존 안내와 같은 가리키는 래미 그림을 쓴다');
  ok(/say: 'ramiHint'[^}]*last: true/.test(tutData) && !/say: 'comboDone'[^}]*last: true/.test(tutData),
    '마지막 단계가 [래미 AI] 안내로 옮겨졌다');
  /* 안내 중에는 눌러도 힌트창이 열리지 않는다 */
  ok(/if \(R\.tut && R\.tut\.running\(\)\) return;/.test(pg), '안내 중 [래미 AI] 를 눌러도 힌트창이 열리지 않음');
  ok(/steps\.slice\(-2\)/.test(pg), '이미 조합해 둔 회차는 새 단서 안내 + [래미 AI] 안내만');
  /* 한 번만 나온다 — 기존 저장 칸을 그대로 쓴다 */
  ok(/st\.tut_combo_done = true/.test(pg) && /s\.tut_combo_done \|\|/.test(pg),
    '끝나면 tut_combo_done 으로 저장되어 새로고침해도 다시 나오지 않음');
}

/* ── 엔딩 본문 강조 + [엔딩 수집 보기] 가운데 정렬 (D116) ── */
{
  const rd = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
  const fin = rd('js/finale.js');
  const css = rd('css/base.css');
  const E1 = R.ENDING_TEXT[1], E2 = R.ENDING_TEXT[2];

  ok(JSON.stringify(E1.mark) === JSON.stringify(['당신은', '결과물', '인간을 보존하기 위해']), '엔딩 1 강조 단어 세 개');
  ok(JSON.stringify(E2.mark) === JSON.stringify(['기억 데이터', '보존', '새로운 자아 데이터 모델']), '엔딩 2 강조 단어 세 개');
  ok(!R.ENDING_TEXT[3].mark, '엔딩 3 본문은 강조하지 않는다');

  /* 본문 원문은 한 글자도 바뀌지 않았다 */
  ok(E1.body[3] === '당신은 회사가 오랫동안 기다려 온 결과물이 되었습니다.', '엔딩 1 본문 원문 그대로');
  ok(E1.body[4] === '이제 인간을 보존하기 위해 인간이 필요하지 않습니다.', '엔딩 1 마지막 문장 원문 그대로');
  ok(E2.body[0] === '기억 데이터의 이전이 완료되었습니다.', '엔딩 2 본문 원문 그대로');
  ok(E2.body[1] === '개인의 경험과 감정, 가치관 및 판단 기록이 안전하게 보존되었습니다.', '엔딩 2 두 번째 문장 원문 그대로');
  ok(E2.body[2] === '새로운 자아 데이터 모델이 생성되었습니다.', '엔딩 2 세 번째 문장 원문 그대로');

  /* 강조할 말이 본문에 꼭 한 번씩만 나온다 — 어디를 강조할지 헷갈리지 않는다 */
  [[E1, '엔딩 1'], [E2, '엔딩 2']].forEach(([E, name]) => {
    const all = E.body.join('\n');
    E.mark.forEach((w) => {
      const n = all.split(w).length - 1;
      ok(n === 1, name + ' 본문에 「' + w + '」 가 한 번만 나옴 (' + n + '회)');
    });
  });

  /* 강조는 본문에만 — 제목·부제·래미 상자·완성도는 그대로 */
  ok(/class: 'end-body' \}, E\.body\.map\(\(t\) => h\('p', null, markBody\(t, E\.mark\)\)\)\)/.test(fin), '강조는 본문(end-body)에만 적용');
  ok(/h\('h2', \{ class: 'end-head' \}, E\.head\), h\('p', \{ class: 'mono muted' \}, E\.sub\)/.test(fin), '제목·부제는 그대로');
  ok(/'RAMI SYSTEM MESSAGE'\), E\.rami\.map\(\(t\) => h\('p', null, '“' \+ t \+ '”'\)\)/.test(fin), 'RAMI SYSTEM MESSAGE 상자는 그대로');
  ok(!/markBody\(.*GRADE/.test(fin) && /class: 'end-grade' \}/.test(fin), '조사 완성도 칸은 그대로');

  /* 색만 바꾸고 크기·굵기는 본문과 같다. 두 엔딩이 한 가지 스타일을 쓴다 */
  ok(/\.end-mark\{color:#e3c05c\}/.test(css), '강조는 색만 바꾸는 한 가지 스타일');
  ok(!/\.end-mark\{[^}]*font-size/.test(css) && !/\.end-mark\{[^}]*font-weight/.test(css), '강조 글자의 크기·굵기는 본문과 같다');
  ok((css.match(/\.end-mark\{/g) || []).length === 1, '엔딩 1·2 가 같은 강조 색을 쓴다');

  /* [엔딩 수집 보기] 가운데 정렬 — 문구·동작은 그대로 */
  ok(/\.case02-title>\.row\.case02-next\{left:0;right:0;justify-content:center\}/.test(css), '[엔딩 수집 보기] 가 가운데');
  ok(/postlude\(null, F\.toCollection, true\)/.test(fin), '문구와 누르는 동작은 그대로 (D114)');
}

console.log(`pass ${pass} / fail ${fail}`);
process.exit(fail ? 1 : 0);
