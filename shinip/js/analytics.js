/* 플레이 기록 전송 (Amplitude) — 게임 쪽 이벤트
   보내는 방법(SDK·유입·환경·활성 시간)은 js/track.js 한 곳에 있다. 이 파일은 '언제 무엇을 보낼지'만 정한다.
   랜딩은 landing/analytics.js, 허브는 index (1).html, 데모 종료는 shinip_demo_complete.html 에서 같은 코어를 쓴다.

   규칙
   - 판 구분은 playthrough_id. 진행 칸(state)에 함께 저장되므로 새로고침·이어하기에도 그대로다.
   - 한 번만 보내야 하는 지점은 state.analytics_sent 에 적어 함께 저장한다 (새로고침·복원에 다시 올라가지 않는다).
   - 플레이어가 입력한 이름·아바타·메모·코드 답안처럼 사람을 알아볼 수 있는 값은 어떤 속성에도 넣지 않는다.
   - SDK를 못 받거나 전송이 막혀도(오프라인, Windows 앱의 외부 요청 차단) 게임 진행에는 영향이 없다.
     이 파일의 모든 실패는 조용히 무시하고 게임은 그대로 돌아간다.
   - 게임 로직(js/logic.js)은 고치지 않는다. 여기서는 상태를 읽기만 한다. */
window.R01 = window.R01 || {};
(function (R) {
  const A = (R.analytics = {});
  const T = window.RTRACK || null;

  const CP_STEP = 60;                  // 활성 누적 60초마다 체크포인트
  const STAGES = ['01', '02', '03', '04', '05', '06', '07'];
  const UNLOCK_TARGETS = ['04', '05', '06', '07'];
  /* 해금 조건이 충족되는 동안 머무르는 단계 (elapsed_sec 의 기준 시점) */
  const UNLOCK_FROM = { '04': '03', '05': '04', '06': '05', '07': '06' };

  function safe(fn, dflt) { try { return fn(); } catch (e) { return dflt; } }
  function send(name, props) { if (T) safe(() => T.track(name, props)); }
  function user(set, setOnce, inserts) { if (T) safe(() => T.user(set, setOnce, inserts)); }
  function persist(s) { safe(() => R.store.saveCase(s)); mergeMirror(s); writeMirror(s); }

  /* 판 번호 (store.js 의 세이브 번호와 같은 방식) */
  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- 기록 칸 ---------- */
  function bag(s) {
    const sent = (s.analytics_sent = s.analytics_sent || {});
    ['stages', 'unlocked', 'tutorials', 'interviews', 'clues', 'parts', 'places', 'spots', 'avail',
      'steps', 'hints', 'result_viewed', 'result_new', 'postlude', 'collection', 'choices_viewed'].forEach((k) => {
      if (!sent[k] || typeof sent[k] !== 'object') sent[k] = {};
    });
    ['endings_known', 'rec_viewed', 'rec_reread'].forEach((k) => { if (!Array.isArray(sent[k])) sent[k] = []; });
    if (typeof sent.active_sec !== 'number') sent.active_sec = 0;
    if (typeof sent.cp_sec !== 'number') sent.cp_sec = 0;
    if (typeof sent.note_opens !== 'number') sent.note_opens = 0;
    if (typeof sent.code_attempts !== 'number') sent.code_attempts = 0;
    if (typeof sent.archive_opens !== 'number') sent.archive_opens = 0;
    return sent;
  }
  /* ---------- 같은 회차의 '이미 보냈다' 표시를 저장 칸 바깥에도 둔다 ----------
     예전 저장 칸을 불러오면 그 칸에 적힌 표시까지 함께 되감긴다. 같은 회차에서
     이미 보낸 지점이 다시 나가지 않도록, 회차 단위 표시를 따로 모아 두고 합친다.
     회차가 다르면(새 입사·다른 경로로 조사하기) 합치지 않는다. */
  const MIRROR_KEY = 'remnant.track.sent';
  function writeMirror(s) {
    if (!s || !s.playthrough_id) return;
    safe(() => window.localStorage.setItem(MIRROR_KEY,
      JSON.stringify({ pt: s.playthrough_id, sent: s.analytics_sent })));
  }
  function mergeMirror(s) {
    const m = safe(() => JSON.parse(window.localStorage.getItem(MIRROR_KEY) || 'null'), null);
    if (!m || !m.sent || m.pt !== s.playthrough_id) return false;
    const sent = bag(s);
    Object.keys(m.sent).forEach((k) => {
      const now = sent[k], old = m.sent[k];
      if (old === undefined || old === null || k === 'attempt_id') return;
      if (Array.isArray(old) && Array.isArray(now)) {
        old.forEach((v) => { if (now.indexOf(v) < 0) now.push(v); });
        return;
      }
      if (old && typeof old === 'object' && now && typeof now === 'object') {
        /* 가능 시점(avail)은 이른 쪽을 남긴다. 나머지는 '보냈다' 표시를 더한다 */
        Object.keys(old).forEach((kk) => {
          if (k === 'avail') { if (now[kk] === undefined || old[kk] < now[kk]) now[kk] = old[kk]; }
          else if (!now[kk]) now[kk] = old[kk];
        });
        return;
      }
      if (typeof old === 'number') { if (!(now > old)) sent[k] = old; return; }
      if (old === true) sent[k] = true;
    });
    return true;
  }

  /* 한 번만 보내는 표시. 이미 있으면 false */
  function once(map, key) {
    if (map[key]) return false;
    map[key] = true;
    return true;
  }

  /* ---------- 활성 시간 ---------- */
  let baseSec = 0;                     // 이 문서를 열 때까지 쌓여 있던 활성 초
  let started = false;
  A.activeSec = function (s) {
    const sent = bag(s);
    const now = baseSec + (T ? safe(() => T.activeSec(), 0) : 0);
    return Math.max(sent.active_sec || 0, now);
  };
  function storeActive(s) {
    const sent = bag(s);
    const now = A.activeSec(s);
    if (now > sent.active_sec) sent.active_sec = now;
    return sent.active_sec;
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
  const unlocked = {
    '04': (s) => !!s.interview_unlocked,
    '05': (s) => !!(s.interview_completed && s.second_investigation_unlocked),
    '06': (s) => !!s.restricted_unlocked,
    '07': (s) => !!s.human04_base_read
  };
  function highestStage(s) {
    let best = '01';
    STAGES.forEach((p) => { if (p === s.page || R.logic.stepReached(s, p)) best = p > best ? p : best; });
    if (s.ending_evaluation) best = '07';
    return best;
  }
  function base(s) {
    return {
      playthrough_id: s.playthrough_id || null,
      stage_id: STAGES.includes(s.page) ? s.page : null,
      active_sec_total: A.activeSec(s)
    };
  }
  /* 엔딩 시도 번호 — 첫 시도에도 붙인다. 새로고침·복원에서는 그대로다 */
  function attemptId(s) {
    const sent = bag(s);
    if (!sent.attempt_id) { sent.attempt_id = newId('ea'); persist(s); }
    return sent.attempt_id;
  }
  A.attemptId = attemptId;

  /* ---------- 가능 시점 기록 (elapsed_sec 계산용) ----------
     '미획득을 0초로 채우지 않는다' — 가능 시점을 모르면 elapsed_sec 을 넣지 않는다 */
  function markAvail(s, key) {
    const sent = bag(s);
    if (sent.avail[key] === undefined) { sent.avail[key] = A.activeSec(s); return true; }
    return false;
  }
  function elapsed(s, key) {
    const from = bag(s).avail[key];
    if (typeof from !== 'number') return null;
    return Math.max(0, A.activeSec(s) - from);
  }
  A.markAvail = markAvail;

  /* 지금 열람할 수 있게 된 자료·조합의 가능 시점을 채운다 */
  function scanAvail(s) {
    const L = R.logic;
    let changed = false;
    (R.CLUES || []).forEach((c) => {
      if (!c.search || L.has(s, c.key)) return;
      if (safe(() => L.clueAvailable(s, c), false) && markAvail(s, 'clue:' + c.key)) changed = true;
    });
    Object.keys(R.CONNECTIONS || {}).forEach((id) => {
      if (s['connection_' + id]) return;
      const cn = R.CONNECTIONS[id];
      const both = cn.pair.every((k) => L.has(s, k));
      if (!both) return;
      if (cn.c13 ? s.c13_step_open : !s.board_locked) {
        if (markAvail(s, 'combo:' + id)) changed = true;
      }
    });
    UNLOCK_TARGETS.forEach((t) => {
      const from = UNLOCK_FROM[t];
      if (bag(s).stages[from] && markAvail(s, 'unlock:' + t)) changed = true;
    });
    if (s.opening_step === 'resume' && markAvail(s, 'step:application')) changed = true;
    if (s.opening_step === 'idcard' && markAvail(s, 'step:id_card')) changed = true;
    if (s.clue_note_open && markAvail(s, 'step:security_code')) changed = true;
    return changed;
  }

  /* ---------- 밖에서 부르는 함수 ---------- */

  /* 판 번호를 붙인다. 이 기능이 생기기 전에 시작된 세이브라면, 이미 지난 지점은 '보낸 것'으로 적어
     뒤늦게 올라가지 않게 한다 (그 판의 남은 지점은 정상으로 기록된다).
     상태를 고쳤으면 true — 부르는 쪽에서 저장한다 */
  A.ensureId = function (s, fresh) {
    if (!s) return false;
    const sent = bag(s);
    /* 예전 저장 칸을 불러왔다면, 같은 회차에서 이미 보낸 표시를 먼저 되살린다 */
    if (s.playthrough_id) { mergeMirror(s); return false; }
    s.playthrough_id = newId('pt');
    /* fresh = 이번에 막 시작한 판 (새 입사·다른 경로로 조사하기). 시작 지점이 03이어도 '이어하기'로 보지 않는다 */
    const resumed = !fresh && ((s.clue_order || []).length > 0 || s.page !== '01' || !!s.ending_evaluation);
    if (resumed) {
      sent.game_start = true;
      if (firstClueKey(s)) sent.first_clue = true;
      if (firstComboId(s)) sent.first_combo = true;
      if (s.ending_evaluation) sent.ending = true;
      /* 지난 지점은 모두 보낸 것으로 적는다 (옛 세이브를 불러와도 과거 이벤트를 다시 재생하지 않는다) */
      STAGES.forEach((p) => { if (p === s.page || R.logic.stepReached(s, p)) sent.stages[p] = true; });
      UNLOCK_TARGETS.forEach((t) => { if (unlocked[t](s)) sent.unlocked[t] = true; });
      ['intranet', 'search1', 'combo'].forEach((k) => { if (s['tut_' + k + '_done']) sent.tutorials[k] = true; });
      ['A', 'B', 'C'].forEach((w) => { if (s['interview_' + w + '_done']) sent.interviews[w] = true; });
      (s.clue_order || []).forEach((k) => { sent.clues[k] = true; });
      (s.parts_seen || []).forEach((k) => { sent.parts[k] = true; });
      (s.spots_checked || []).forEach((k) => { sent.spots[k] = true; });
      if (s.resume_submitted) sent.steps.application = true;
      if (s.id_card_issued) sent.steps.id_card = true;
      if (s.security_code_correct) sent.steps.security_code = true;
      if (s.final_deduction_started) { sent.steps.final_started = true; sent.steps['final_started:' + attemptId(s)] = true; }
    }
    return true;
  };

  /* 문서를 열 때 한 번. 활성 시간의 출발점을 잡고 체크포인트 시계를 켠다 */
  A.begin = function (s) {
    if (!s) return false;
    mergeMirror(s);
    if (started) return false;
    started = true;
    const sent = bag(s);
    baseSec = sent.active_sec || 0;
    if (T) {
      safe(() => T.onPause(() => { A.checkpoint(R.app && R.app.state ? R.app.state : s, 'hidden'); }));
      safe(() => setInterval(() => {
        const st = R.app && R.app.state ? R.app.state : null;
        if (st) A.checkpoint(st, 'interval');
      }, 5000));
    }
    scanAvail(s);
    return true;
  };

  /* 새 판의 첫 조작이 가능해진 순간 */
  A.gameStart = function (s, mode) {
    if (!s) return false;
    const sent = bag(s);
    if (sent.game_start) return false;
    sent.game_start = true;
    if (mode === 'restart_search') {
      /* 다른 경로로 조사하기: 입사·튜토리얼은 이미 끝난 것으로 넘어온다 — 소급 전송하지 않는다 */
      ['application', 'id_card', 'security_code'].forEach((k) => { sent.steps[k] = true; });
      ['intranet', 'search1', 'combo'].forEach((k) => { sent.tutorials[k] = true; });
      sent.stages['01'] = true; sent.stages['02'] = true;
    }
    sent.endings_known = safe(() => Object.keys(R.store.endingsSeen() || {}), []) || [];
    send('game_start', Object.assign(base(s), { start_mode: mode || 'new' }));
    A.profile(s);
    return true;
  };

  /* 저장 복원 (허브 [이어서 출근하기]·중간 세이브·자동 복원) */
  A.resume = function (s, type, fallback) {
    if (!s) return false;
    send('game_resume', Object.assign(base(s), {
      resume_type: type || 'auto',
      fallback: !!fallback
    }));
    A.profile(s);
    return true;
  };

  /* 재도전 (데모 종료 [최종 선택 다시하기] → 같은 판의 06·07 복귀) */
  A.retryStarted = function (s, targetStage, priorEndingId) {
    if (!s) return false;
    const sent = bag(s);
    sent.attempt_id = newId('ea');            // 복귀가 성공했을 때만 새 시도 번호를 발급한다
    sent.attempts = (sent.attempts || 1) + 1;
    persist(s);
    send('choice_retry_started', Object.assign(base(s), {
      target_stage_id: targetStage,
      prior_ending_id: priorEndingId || null,
      ending_attempt_id: sent.attempt_id
    }));
    return true;
  };

  /* 단계 진입 (실제 화면이 바뀐 순간) */
  A.stage = function (s, page, entryType, prev) {
    if (!s || !STAGES.includes(page)) return false;
    const sent = bag(s);
    const first = !sent.stages[page];
    sent.stages[page] = true;
    scanAvail(s);
    persist(s);
    send('stage_entered', Object.assign(base(s), {
      stage_id: page,
      previous_stage_id: prev || null,
      entry_type: entryType || (first ? 'forward' : 'revisit')
    }));
    A.profile(s);
    return true;
  };

  /* 단계 되돌아가기 (진행 단계 표시줄) */
  A.jump = function (s, from, to) {
    send('stage_jumped', Object.assign(base(s), { from_stage_id: from, to_stage_id: to }));
  };

  /* 01·02 진행 지점 */
  A.step = function (s, name, extra) {
    if (!s) return false;
    const sent = bag(s);
    const map = { application: 'application_submitted', id_card: 'id_card_issued', security_code: 'security_code_solved' };
    if (!map[name] || !once(sent.steps, name)) return false;
    const el = elapsed(s, 'step:' + name);
    const props = Object.assign(base(s), extra || {});
    if (el !== null) props.elapsed_sec = el;
    persist(s);
    send(map[name], props);
    return true;
  };

  /* 보안코드 제출 (답안은 보내지 않는다) */
  A.codeAttempt = function (s, ok) {
    const sent = bag(s);
    sent.code_attempts += 1;
    persist(s);
    send('security_code_attempted', Object.assign(base(s), { attempt_no: sent.code_attempts, success: !!ok }));
    if (ok) A.step(s, 'security_code', { attempt_count: sent.code_attempts });
  };

  /* 래미가 주워 온 쪽지 */
  A.clueNote = function (s) {
    const sent = bag(s);
    sent.note_opens += 1;
    persist(s);
    send('clue_note_opened', Object.assign(base(s), { open_count: sent.note_opens }));
  };

  /* 래미 안내 (인트라넷·수색1·첫 조합). 재시작으로 자동 완료된 것은 보내지 않는다 */
  A.tutorial = function (s, id) {
    const sent = bag(s);
    if (!['intranet', 'search1', 'combo'].includes(id) || !once(sent.tutorials, id)) return false;
    persist(s);
    send('tutorial_completed', Object.assign(base(s), { tutorial_id: id }));
    return true;
  };

  /* 조사 장소 */
  A.place = function (s, placeId) {
    const sent = bag(s);
    const revisit = !!sent.places[placeId];
    sent.places[placeId] = true;
    persist(s);
    send('place_viewed', Object.assign(base(s), { place_id: placeId, revisit: revisit }));
  };

  /* 조사 지점(오브젝트)을 눌렀을 때 */
  A.spot = function (s, spotId, placeId) {
    const sent = bag(s);
    const first = !sent.spots[spotId];
    sent.spots[spotId] = true;
    persist(s);
    send('hotspot_checked', Object.assign(base(s), { spot_id: spotId, place_id: placeId, first_check: first }));
  };

  /* 자료의 하위 부분 열람 (03-A 명부·업무 기록, 03-C 두 수첩) */
  A.partRead = function (s, clueKey, partId) {
    const sent = bag(s);
    if (!once(sent.parts, clueKey + ':' + partId)) return false;
    persist(s);
    send('material_part_read', Object.assign(base(s), { clue_id: clueId(clueKey), target_id: clueKey, part_id: partId }));
    return true;
  };

  /* My Archive 열기 */
  A.archiveOpen = function (s) {
    const sent = bag(s);
    sent.archive_opens += 1;
    persist(s);
    send('archive_opened', Object.assign(base(s), {
      clue_count: (s.clue_order || []).length, board_locked: !!s.board_locked
    }));
  };

  /* 추리 메모장 */
  A.memoOpen = function (s) {
    send('memo_opened', base(s));
  };

  /* 단서 조합 시도 — 성공·실패를 모두 한 곳에서 기록한다 (c13Try 중복 금지) */
  A.combo = function (s, a, b, res, context) {
    if (!s || !res) return false;
    const props = Object.assign(base(s), {
      pair_key: R.logic.pairKey(a, b),
      result: res.result,
      combo_id: res.id || R.logic.findConnection(a, b) || null,
      context: context || 'archive'
    });
    if (res.result === 'success' && props.combo_id) {
      const el = elapsed(s, 'combo:' + props.combo_id);
      if (el !== null) props.elapsed_sec = el;
    }
    scanAvail(s);
    persist(s);
    send('clue_combo_attempted', props);
    return true;
  };

  /* 래미 AI 힌트 */
  A.hintOpen = function (s) { send('hint_opened', base(s)); };
  A.hintDelivered = function (s, hintKey, targetId) {
    const sent = bag(s);
    const slot = hintKey + '|' + (targetId || '-');
    sent.hints[slot] = (sent.hints[slot] || 0) + 1;
    persist(s);
    const props = Object.assign(base(s), { hint_key: hintKey, use_count: sent.hints[slot] });
    if (targetId) props.target_id = targetId;         // 대상이 분명하지 않으면 넣지 않는다
    send('hint_delivered', props);
  };

  /* 04 심문 — 직원별 완료. 진술 원문은 보내지 않고 질문 ID만 */
  A.interviewDone = function (s, who) {
    const sent = bag(s);
    if (!once(sent.interviews, who)) return false;
    const el = elapsed(s, 'interview:' + who);
    const props = Object.assign(base(s), {
      person_id: who,
      viewed_ids: sent.rec_viewed.slice(),
      reread_ids: sent.rec_reread.slice()
    });
    if (el !== null) props.elapsed_sec = el;
    const next = { A: 'B', B: 'C' }[who];
    if (next) markAvail(s, 'interview:' + next);
    persist(s);
    send('interview_completed', props);
    return true;
  };

  /* 진술 기록을 펼쳐 같은 질문이 1초 이상 실제로 보였을 때 (재열람 추정) */
  A.statementSeen = function (s, ids) {
    const sent = bag(s);
    let changed = false;
    (ids || []).forEach((id) => {
      if (sent.rec_viewed.includes(id)) {
        if (!sent.rec_reread.includes(id)) { sent.rec_reread.push(id); changed = true; }
      } else { sent.rec_viewed.push(id); changed = true; }
    });
    if (changed) persist(s);
    return changed;
  };

  /* 07 최종 추론 */
  A.finalStart = function (s) {
    const sent = bag(s);
    const att = attemptId(s);
    /* 재도전으로 06에서 다시 올라오면 새 시도 번호라 한 번 더 기록한다 (같은 시도 안에서는 한 번) */
    if (!once(sent.steps, 'final_started:' + att)) return false;
    sent.steps.final_started = true;
    persist(s);
    send('final_deduction_started', Object.assign(base(s), {
      normal_combo_count: R.logic.connCount(s),
      identity_revealed: !!s.identity_revealed
    }));
    return true;
  };
  A.choicesViewed = function (s, choices) {
    const sent = bag(s);
    if (!once(sent.choices_viewed, attemptId(s))) return false;
    persist(s);
    send('final_choices_viewed', Object.assign(base(s), { available_choices: choices || [] }));
    return true;
  };
  A.choiceMade = function (s, choice) {
    send('final_choice_made', Object.assign(base(s), {
      choice: choice, disconnect_eligible: !!s.disconnect_eligible, ending_attempt_id: attemptId(s)
    }));
  };

  /* 엔딩 결과 화면이 실제로 보인 시점 (시도당 1회, 첫 결과 포함) */
  A.resultViewed = function (s) {
    if (!s || !s.ending_evaluation || !s.ending_id) return false;
    const sent = bag(s);
    const att = attemptId(s);
    if (!once(sent.result_viewed, att)) return false;
    persist(s);
    send('ending_result_viewed', Object.assign(base(s), {
      ending_id: s.ending_id, ending_attempt_id: att, is_new_ending: !!sent.result_new[att]
    }));
    return true;
  };
  /* 엔딩 후속 장면 */
  A.postludeStep = function (s, step) {
    const sent = bag(s);
    const att = attemptId(s);
    if (!step || !once(sent.postlude, att + ':' + step)) return false;
    persist(s);
    send('postlude_step_viewed', Object.assign(base(s), { ending_id: s.ending_id, step_id: step }));
    return true;
  };
  /* 엔딩 수집 화면 (허브 [보존 기록] 은 제외 — 거기서는 이 함수를 부르지 않는다) */
  A.collectionViewed = function (s) {
    const sent = bag(s);
    const att = attemptId(s);
    if (!once(sent.collection, att)) return false;
    persist(s);
    send('ending_collection_viewed', Object.assign(base(s), {
      ending_id: s.ending_id, seen_count: safe(() => Object.keys(R.store.endingsSeen() || {}).length, 0)
    }));
    return true;
  };
  A.collectionNext = function (s) {
    send('collection_next_clicked', Object.assign(base(s), { ending_id: s.ending_id }));
    if (T) safe(() => T.flush());
  };

  /* 활성 시간 체크포인트 — 누적 60초마다, 그리고 숨김·단계 이동으로 증가분이 있을 때 */
  A.checkpoint = function (s, reason) {
    if (!s) return false;
    const sent = bag(s);
    const total = storeActive(s);
    if (reason === 'interval' && total - (sent.cp_sec || 0) < CP_STEP) return false;
    if (total <= (sent.cp_sec || 0)) return false;
    sent.cp_sec = total;
    persist(s);
    const props = Object.assign(base(s), { active_sec_total: total, reason: reason || 'interval' });
    if (sent.rec_viewed.length) props.viewed_ids = sent.rec_viewed.slice();
    if (sent.rec_reread.length) props.reread_ids = sent.rec_reread.slice();
    send('active_time_checkpoint', props);
    return true;
  };

  /* 사용자 속성 — 최고 단계와 본 엔딩 목록 */
  A.profile = function (s) {
    user({ highest_stage_case01: highestStage(s) }, null, null);
    const seen = safe(() => Object.keys(R.store.endingsSeen() || {}), []) || [];
    seen.forEach((id) => user(null, null, { endings_seen_case01: Number(id) }));
  };

  /* 진행이 바뀔 때마다 불러, 아직 안 보낸 지점이 지나갔으면 보낸다 (main.js commit) */
  A.milestones = function (s) {
    if (!s) return false;
    const sent = bag(s);
    const L = R.logic;
    let changed = false;

    if (scanAvail(s)) changed = true;

    /* 자료 획득 (직접·선택·시스템) */
    (R.CLUES || []).forEach((c) => {
      if (!L.has(s, c.key) || sent.clues[c.key]) return;
      sent.clues[c.key] = true;
      changed = true;
      const props = Object.assign(base(s), {
        clue_id: c.id,
        target_id: c.key,
        acquisition_type: c.source === 'system' || c.source === 'interview' ? 'system' : 'direct',
        optional: !!c.optional
      });
      const el = elapsed(s, 'clue:' + c.key);
      if (el !== null) props.elapsed_sec = el;
      send('clue_acquired', props);
    });

    /* 첫 필수 자료 (기존 이벤트 — clue_id 의미를 그대로 둔다) */
    if (!sent.first_clue) {
      const key = firstClueKey(s);
      if (key) {
        sent.first_clue = true;
        changed = true;
        send('first_clue_acquired', Object.assign(base(s), { clue_id: clueId(key), target_id: key }));
      }
    }
    /* 첫 일반 조합 성공 (기존 이벤트) */
    if (!sent.first_combo) {
      const id = firstComboId(s);
      if (id) {
        sent.first_combo = true;
        changed = true;
        send('first_clue_combo_success', Object.assign(base(s), { combo_id: id, target_id: id }));
      }
    }
    /* 단계 해금 (false → true 가 된 순간. 이동과는 따로 센다) */
    UNLOCK_TARGETS.forEach((t) => {
      if (sent.unlocked[t] || !unlocked[t](s)) return;
      sent.unlocked[t] = true;
      changed = true;
      const props = Object.assign(base(s), { target_stage_id: t });
      const el = elapsed(s, 'unlock:' + t);
      if (el !== null) props.elapsed_sec = el;
      send('stage_unlocked', props);
    });
    /* 직원별 심문 완료 */
    ['A', 'B', 'C'].forEach((w) => {
      if (s['interview_' + w + '_done'] && !sent.interviews[w]) { A.interviewDone(s, w); changed = true; }
    });
    /* 엔딩 확정 (판당 1회). 재선택 때 초기화하지 않는다 */
    if (!sent.ending && s.ending_evaluation && s.ending_id) {
      sent.ending = true;
      changed = true;
      send('demo_ending_reached', Object.assign(base(s), {
        ending_id: s.ending_id, investigation_grade: s.investigation_grade || null
      }));
    }
    /* 이번 시도에서 처음 보는 결말인지 (ending_result_viewed 가 쓴다) */
    if (s.ending_evaluation && s.ending_id) {
      const att = attemptId(s);
      if (sent.result_new[att] === undefined) {
        sent.result_new[att] = !sent.endings_known.includes(String(s.ending_id));
        if (!sent.endings_known.includes(String(s.ending_id))) sent.endings_known.push(String(s.ending_id));
        changed = true;
        A.profile(s);
      }
    }
    const beforeSec = sent.active_sec || 0;
    if (storeActive(s) > beforeSec) changed = true;
    /* 진행 칸 저장은 부르는 쪽(main.js)이 한다. 회차 단위 표시만 여기서 남긴다 */
    if (changed) writeMirror(s);
    return changed;
  };
})(window.R01);
