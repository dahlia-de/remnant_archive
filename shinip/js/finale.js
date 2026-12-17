/* 07 최종 추론·엔딩 (prd.md 5단계) — case01-logic.md 9~11절, dialogue.md 4·6절
   흐름: 신원 확인 → (정체 인식 실패) 엔딩 1 / (정체 인식) C13 최종 추론 모드 → 확인 창 → 최종 선택 → 엔딩
   엔딩: 연출 → 결과 화면(하단 슬로건만) → 공동 연출(엔딩별 하단 문구 + 슬로건 블록, 한 번) → 정정 요청 → 갈림길 → 데모 종료 안내 */
window.R01 = window.R01 || {};
(function (R) {
  const { h, button, modal, toast } = R.ui;
  const L = R.logic, P = R.pages, T = R.TEXT, F = R.FINALE;
  const commit = (fn) => R.app.commit(fn);
  /* 플레이 기록 전송 (js/analytics.js). 없거나 실패해도 게임은 그대로 돌아간다 */
  const track = (fn) => { try { if (R.analytics) fn(R.analytics, R.app.state); } catch (e) { /* 무시 */ } };
  const reduced = () => document.body.classList.contains('reduced'); // 허브 설정 또는 기기 설정 (main.js applyReduced)
  const typeLabel = (c) => (c.type === 'cctv' ? 'CCTV' : '문서');

  /* 줄을 하나씩 보여 준다 (연출 줄이기 설정이면 한 번에). 끝나면 onDone */
  function reveal(box, items, gap, onDone) {
    if (reduced()) { items.forEach((el) => box.append(el)); if (onDone) onDone(); return; }
    let i = 0;
    (function next() {
      if (!box.isConnected && i > 0) return;
      if (i < items.length) { box.append(items[i]); i += 1; setTimeout(next, gap); } else if (onDone) onDone();
    })();
  }

  /* 엔딩 본문에서 ENDING_TEXT.mark 에 적힌 말만 노란 글씨로 감싼다 (D116).
     문장과 띄어쓰기는 그대로 두고 그 말만 <span class="end-mark"> 로 나눈다.
     조사는 목록에 없으므로 저절로 본문 색으로 남는다 */
  function markBody(text, words) {
    if (!words || !words.length) return text;
    const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('(' + words.slice().sort((a, b) => b.length - a.length).map(esc).join('|') + ')', 'g');
    const parts = text.split(re);
    if (parts.length === 1) return text;
    return parts.filter((t) => t !== '').map((t) => (words.includes(t) ? h('span', { class: 'end-mark' }, t) : t));
  }

  /* ---------- 신원 확인 (9절 3~5단계) ---------- */
  let scanDone = false;
  let scanSfx = false;     // 27 분석 완료음은 한 번만 (화면을 다시 그려도 반복하지 않게)
  function scanView(s) {
    const box = h('div', { class: 'scan-lines' });
    const act = h('div', { class: 'row end' });
    const wrap = h('section', { class: 'fin' },
      h('p', { class: 'step mono' }, F.scan.label), h('h2', null, '최종 추론'), box, act);
    setTimeout(() => reveal(box, F.scan.lines.map((t) => h('p', { class: 'mono' }, '> ' + t)), 700, () => {
      if (!scanSfx && box.isConnected) { scanSfx = true; R.sound.play(27); }
      if (!box.isConnected) return;
      if (s.identity_revealed) {
        act.append(button('계속', () => { scanDone = true; R.app.render(); }, { primary: true }));
      } else {
        commit((st) => { if (L.resolveEnding1(st)) R.store.recordEnding(1, st.investigation_grade); });
      }
    }), 0);
    return wrap;
  }

  /* ---------- C13 최종 추론 모드 (D28~D31) ---------- */
  let pick = null;
  let c13Tab = 'all';
  function c13View(s) {
    const done = !!s.connection_C13;
    const tried = (k) => s.tried_pairs.includes(L.pairKey('06G', k));
    const g = L.clue('06G');
    // 후보 = 획득한 원자료 전체, 06-G·NEW 카드 제외, 획득 순서, 탭 유지 (D28·D29)
    const cands = L.c13Candidates(s).map(L.clue)
      .filter((c) => c13Tab === 'all' || (c13Tab === 'cctv' ? c.type === 'cctv' : c.type === 'doc'));
    const rows = cands.map((c) => {
      const t = tried(c.key);
      return h('button', { type: 'button', class: 'c13-row' + (t ? ' tried' : '') + (pick === c.key ? ' on' : ''),
        disabled: done || t, onClick: () => { pick = c.key; R.app.render(); } },
      h('span', { class: 'arch-title' }, c.name), h('span', { class: 'arch-meta' }, typeLabel(c)));
    });
    const compare = () => {
      if (!pick) return;
      let res = null;
      const target = pick;
      commit((st) => { res = L.c13Try(st, target); track((A) => A.combo(st, '06G', target, res, 'c13')); });
      pick = null;
      if (res && res.result === 'wrong') toast(T.wrongPair);
      R.app.render();
    };
    const toChoice = () => modal({   // D29: 상태와 관계없이 항상 같은 확인 창
      lines: [T.toFinalConfirm],
      buttons: [{ label: T.toFinalConfirmCancel }, { label: T.toFinalConfirmOk, primary: true, onClick: () => { R.sound.play(28); commit((st) => L.finishC13(st)); } }]
    });
    return h('section', { class: 'fin' },
      h('p', { class: 'step mono' }, 'FINAL INFERENCE'),
      h('h2', null, '최종 추론'),
      h('div', { class: 'c13' },
        h('div', { class: 'c13-slots' },
          h('button', { type: 'button', class: 'c13-pin', onClick: () => P.showEvidence(g) },
            h('span', { class: 'mono new-mat' }, T.newMaterial), h('strong', null, g.name)),
          h('span', { class: 'combo-plus' }, '+'),
          h('div', { class: 'slot' + (pick ? ' full' : '') }, pick ? h('span', { class: 'slot-name' }, L.clue(pick).name) : h('span', { class: 'muted' }, '—'))),
        done
          ? h('div', { class: 'c13-done' }, h('p', { class: 'mono accent' }, '[ ' + T.c13Done + ' ]'), T.c13Result.map((t) => h('p', null, t)))
          : [h('div', { class: 'side-tabs' }, [['all', '전체'], ['doc', '문서'], ['cctv', 'CCTV']].map(([k, l]) =>
              h('button', { type: 'button', class: c13Tab === k ? 'on' : '', onClick: () => { c13Tab = k; R.app.render(); } }, l))),
            h('div', { class: 'c13-list' }, rows)],
        h('div', { class: 'row end' },
          done ? null : button('대조하기', compare, { disabled: !pick }),
          button(T.toFinalChoice, toChoice, { primary: true }))));
  }

  /* ---------- 최종 선택 (9절) ---------- */
  function choiceView(s) {
    /* 실제로 노출된 선택지만 기록한다 (선택 불가와 선택 포기 구분) */
    track((A, st) => A.choicesViewed(st, st.disconnect_eligible ? ['transfer', 'disconnect'] : ['transfer']));
    const choose = (c) => {
      let ok = false;
      commit((st) => { ok = L.finalChoice(st, c); if (ok) R.store.recordEnding(st.ending_id, st.investigation_grade); });
      if (ok) track((A, st) => A.choiceMade(st, c));
    };
    return h('section', { class: 'fin fin-choice' },
      h('div', { class: 'choice-text' }, T.finalChoice.map((t) => h('p', { class: 'mono' }, t))),
      h('div', { class: 'row center' },
        button(T.choiceTransfer, () => choose('transfer'), { primary: true }),
        button(T.choiceDisconnect, () => choose('disconnect'), { disabled: !s.disconnect_eligible })),
      s.disconnect_eligible ? null : h('p', { class: 'muted center' }, T.disconnectDisabled));
  }

  P['07'] = function (s) {
    // 조합 0개로 최종 추론에 들어온 기록(수정 전에 저장된 것 포함)은 바로 엔딩 1 (D41)
    if (!s.identity_revealed && L.connCount(s) === 0 && !s.ending_evaluation) {
      setTimeout(() => commit((st) => { if (L.resolveEnding1(st)) R.store.recordEnding(1, st.investigation_grade); }), 0);
      return h('section', { class: 'fin' });
    }
    if (!s.identity_revealed || (!scanDone && !s.c13_step_done)) return scanView(s);
    if (!s.c13_step_done) return c13View(s);
    return choiceView(s);
  };

  /* ---------- 엔딩 연출 (10절) ---------- */
  function seq1(s, box, done) {
    const Q = R.ENDING_SEQ[1];
    const lacking = s.investigation_grade === 'INCOMPLETE';   // R-74: 래미가 일부 항목을 ‘데이터 부족’으로
    const items = F.dataItems.map((t, i) => h('p', { class: 'seq-row' }, h('span', null, t),
      h('span', { class: 'mono ' + (lacking && i >= 3 ? 'warn' : 'accent') }, lacking && i >= 3 ? F.lacking : F.collected)));
    box.append(h('p', { class: 'seq-title' }, Q.title));
    reveal(box, items.concat([h('p', { class: 'seq-human mono' }, Q.human)]), 650, done);
  }
  function progress(box, label, onEnd) {
    const bar = h('span', { class: 'seq-bar-in' });
    const pct = h('span', { class: 'mono' }, '0%');
    box.append(h('div', { class: 'seq-progress' }, h('p', null, label, ' ', pct), h('span', { class: 'seq-bar' }, bar)));
    if (reduced()) { bar.style.width = '100%'; pct.textContent = '100%'; onEnd(); return; }
    let p = 0;
    const t = setInterval(() => {
      p = Math.min(100, p + 4); bar.style.width = p + '%'; pct.textContent = p + '%';
      if (p >= 100) { clearInterval(t); setTimeout(onEnd, 300); }
    }, 60);
  }
  function seq2(s, box, done) {
    const Q = R.ENDING_SEQ[2];
    progress(box, Q.progress, () => reveal(box, [
      h('p', { class: 'seq-row' }, h('span', null, s.player_name + ' · ' + R.OPENING.employeeNo), h('span', { class: 'mono warn' }, Q.deactivated)),
      h('p', { class: 'seq-row' }, h('span', null, s.player_name), h('span', { class: 'mono accent' }, Q.created))
    ], 900, done));
  }
  function seq3(s, box, done) {
    const Q = R.ENDING_SEQ[3];
    box.append(h('div', { class: 'seq-note mono' }, R.ENDING_TEXT[3].note.map((t) => h('p', null, t))));  // R-63: 연출 화면 안에서만
    const name = h('strong', null, s.player_name);
    const me = h('p', { class: 'seq-row' }, h('span', null, name, ' · ' + R.OPENING.employeeNo), h('span', { class: 'mono' }, ''));
    setTimeout(() => progress(box, Q.progress, () => {
      box.append(h('p', { class: 'seq-title' }, Q.users),
        ...['A', 'B', 'C'].map((w) => h('p', { class: 'seq-row' }, h('span', null, R.STAFF[w].name + ' · ' + R.STAFF[w].role), h('span', null, ''))),
        
        me);
      const step2 = () => { name.textContent = 'NULL'; me.classList.add('nulled'); };
      const step3 = () => { me.classList.add('deleted'); me.lastChild.textContent = Q.deleted; box.closest('.ending-screen').classList.add('glitch'); done(); };
      if (reduced()) { step2(); step3(); } else { setTimeout(step2, 900); setTimeout(step3, 1900); }
    }), reduced() ? 0 : 1600);
  }

  function postlude(next, label = F.toJoint, finish = false, accessibleLabel = label, sfx = null) {
    return h('div', { class: 'row end' }, h('button', { type: 'button', class: label === null ? 'dialogue-advance-button' : 'btn primary', 'aria-label': accessibleLabel, onClick: () => {
      if (sfx) R.sound.play(sfx);
      commit((st) => {
        st.ending_postlude = next;
        if (finish) st.page = 'collection';
      });
      if (!finish) document.querySelector('.ending-postlude h2')?.focus({ preventScroll: true });
    } }, label ?? R.ui.dialogueAdvanceIcon()));
  }

  function case02Film() {
    const film = h('video', { playsinline: true, preload: 'auto', 'aria-label': '빈 의자와 모니터 속 실험자' });
    const play = button('영상 재생', () => film.play().catch(() => {}), { primary: true });
    play.classList.add('case02-play');
    play.hidden = true;
    const screen = h('section', { class: 'case02-screen case02-film' }, film, play);
    let finishing = false;
    let noiseSfx = false;                      // 5초 글리치음은 영상 한 번에 한 번만 (D110)
    function finish() {
      if (finishing || !screen.isConnected) return;
      finishing = true;
      play.hidden = true;
      R.sound.stop('end1glitch', 0.05);        // 영상이 끝나 암전되는 순간 효과음도 정지 (D110)
      screen.classList.add('case02-blackout');
      setTimeout(() => {
        if (!screen.isConnected) return;
        commit((st) => { st.ending_postlude = 'case02-title'; });
        document.querySelector('.case02-title h2')?.focus({ preventScroll: true });
      }, 500);
    }
    function startNoise(time) {
      if (finishing || !screen.isConnected || time < 5) return false;
      screen.classList.add('case02-signal-loss');
      if (!noiseSfx) { noiseSfx = true; R.sound.play('end1glitch'); }   // 노이즈와 동시에 한 번 (D110)
      return true;
    }
    if (!reduced() && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      if (typeof film.requestVideoFrameCallback === 'function') {
        const checkFrame = (_, frame) => {
          if (!finishing && screen.isConnected && !startNoise(frame.mediaTime)) film.requestVideoFrameCallback(checkFrame);
        };
        film.requestVideoFrameCallback(checkFrame);
      } else {
        film.addEventListener('timeupdate', () => startNoise(film.currentTime));
      }
    }
    film.muted = !R.sound.isOn();
    film.addEventListener('ended', finish, { once: true });
    film.addEventListener('error', finish, { once: true });
    film.addEventListener('playing', () => { play.hidden = true; });
    film.src = R.ASSETS.endingCase02Film;
    requestAnimationFrame(async () => {
      if (!screen.isConnected) return;
      try {
        await film.play();
      } catch (error) {
        if (error.name !== 'NotAllowedError') { finish(); return; }
        film.muted = true;
        try { await film.play(); }
        catch { if (!finishing && screen.isConnected) play.hidden = false; }
      }
    });
    return screen;
  }

  function case02Title() {
    /* 엔딩 1·2가 함께 쓰는 마지막 전환 (D114). 아이콘만 있던 넘기기 버튼을 글자가 보이는 버튼으로 바꾸고,
       제목 연출이 끝난 뒤 떠오르듯 나타나게 한다 (움직임은 css/base.css 의 .case02-next, 연출 줄이기면 빠진다) */
    const next = postlude(null, F.toCollection, true);
    next.classList.add('case02-next');
    return h('section', { class: 'case02-screen case02-title' },
      h('h2', { tabindex: '-1' }, 'CASE 02 · 두 번째 실험자의 기억'),
      next);
  }

  function participantReview() {
    /* 엔딩 3 배경음 (D110): [추가 자료 확인하기] 직후 2초 암전과 함께 시작해 엔딩 수집까지 이어진다.
       화면을 다시 그려도 처음부터 다시 틀지 않게 한 판에 한 번만 */
    if (!end3Bgm && R.sound.play('end3bgm')) end3Bgm = true;   // 소리가 아직 열리지 않았으면(새로고침 직후) 다음 그리기에서 다시 시도
    const rows = [
      ['HUMAN-01', '종료'],
      ['HUMAN-02', '종료'],
      ['HUMAN-03', '중단 → 기록 삭제'],
      ['HUMAN-04', '통합 실험 보고서']
    ];
    return h('section', { class: 'ending-screen ending-postlude end-correction end-participant-review' },
      h('div', { class: 'end-correction-inner' },
        h('article', { class: 'end-document' },
          h('h2', { tabindex: '-1' }, '실험 참가자 기록'),
          h('p', { class: 'end-document-meta' }, '05-D 이전 실험 참가자 자료 · 06-A 통합 실험 보고서 발췌'),
          h('dl', { class: 'end-participant-list' }, rows.map(([id, status]) =>
            h('div', null, h('dt', { class: 'mono' }, id), h('dd', null, status))))),
        postlude('correction', '다음 페이지', false, '다음 페이지', 'end3page')));   // 쪽 넘김 소리 한 번, 배경음은 계속 (D110)
  }

  function correctionView(s) {
    const animate = s.ending_postlude !== 'correction-thought' &&
      !reduced() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const record = F.postlude;
    const emphasis = ['본인이 경험한 일', '알아본다고'];
    const thought = h('button', {
      type: 'button', class: 'end-rami correction-thought', hidden: animate,
      title: '클릭하여 다음 장면 보기',
      onClick: () => commit((st) => { st.ending_postlude = 'crossroads'; })
    }, h('span', null, record.correctionThought),
      h('span', { class: 'correction-click-hint' }, R.ui.dialogueAdvanceIcon()));
    if (animate) {
      setTimeout(() => {
        if (!thought.isConnected) return;
        thought.hidden = false;
        thought.focus({ preventScroll: true });
      }, 2100);
    }
    return h('section', { class: 'ending-screen ending-postlude end-correction' + (animate ? ' correction-animated' : '') },
      h('div', { class: 'end-correction-inner' },
        h('article', { class: 'end-document' },
          h('h2', { tabindex: '-1' }, record.title),
          h('p', { class: 'end-document-meta' }, '실험 종료 보고서 첨부'),
          h('dl', { class: 'end-record' }, record.fields.slice(0, 2).map(([label, text], i) => {
            const [before, after] = text.split(emphasis[i]);
            return h('div', null, h('dt', null, label),
              h('dd', null, before, h('mark', null, emphasis[i]), after));
          })),
          h('div', { class: 'end-document-access' },
            h('p', { class: 'end-document-meta' }, record.fields[2][1]),
            h('p', { class: 'end-document-meta' }, '기억 재생 기록 · 열람 권한 없음'))),
        thought));
  }

  function crossroadsView(s) {
    const second = s.ending_postlude === 'crossroads-final';
    const image = h('img', { src: R.ASSETS.endingCrossroads, width: '1672', height: '941',
      alt: '신입사원이 은청색 갈림길 위에 선 세 선행 실험자의 뒷모습을 바라본다.' });
    const dialogue = h('div', { class: 'crossroads-dialogue', hidden: second ? null : true },
      h('p', { tabindex: '-1' }, F.postlude.crossroadsThoughts[second ? 1 : 0]),
      postlude(second ? null : 'crossroads-final', null, second, second ? '엔딩 수집 보기' : '다음 대사'));
    function showDialogue() {
      if (!dialogue.isConnected) return;
      dialogue.hidden = false;
      dialogue.firstElementChild.focus({ preventScroll: true });
    }
    if (second) {
      requestAnimationFrame(showDialogue);
    } else {
      image.decode().catch(() => {}).then(() => {
        setTimeout(showDialogue, reduced() || matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
      });
    }
    return h('section', { class: 'ending-screen ending-postlude end-crossroads' }, image, dialogue);
  }

  let endPhase = 'seq';
  let endFor = null;
  let logoutSfx = false;    // 29-1 로그아웃 효과음은 엔딩 1 한 번에 한 번만 (D88)
  let end3Bgm = false;      // 엔딩 3 배경음은 한 판에 한 번만 시작한다 (D110)
  P.ending = function (s) {
    if (s.ending_postlude) track((A, st) => A.postludeStep(st, st.ending_postlude));
    if (s.ending_id === 3) {
      if (s.ending_postlude === 'participant-review') return participantReview();
      if (['correction', 'correction-thought'].includes(s.ending_postlude)) return correctionView(s);
      if (['crossroads', 'crossroads-final'].includes(s.ending_postlude)) return crossroadsView(s);
    } else if (s.ending_id === 1 || s.ending_id === 2) {
      if (s.ending_postlude === 'case02-film') return case02Film();
      if (s.ending_postlude === 'case02-title') return case02Title();
    }
    if (endFor !== s.ending_id) { endFor = s.ending_id; endPhase = 'seq'; logoutSfx = false; end3Bgm = false; R.sound.play({ 1: 29, 2: 30, 3: 31 }[s.ending_id]); }   // 엔딩 연출 시작음 (D83)
    const E = R.ENDING_TEXT[s.ending_id];
    if (endPhase === 'seq') {
      const box = h('div', { class: 'seq' });
      const act = h('div', { class: 'row end' });
      // 엔딩 1·2 연출 화면은 엔딩 이미지를 어둡게 깐 배경 위에 글자를 띄운다
      // 엔딩 3은 사원증 아바타에 따라 두 장 중 하나: 아바타-01·04 → 엔딩3_g, 아바타-02·03 → 엔딩3_m
      const end3 = s.player_avatar === 1 || s.player_avatar === 2 ? R.ASSETS.ending3BgM : R.ASSETS.ending3BgG;
      const bgSrc = { 1: R.ASSETS.ending1Bg, 2: R.ASSETS.ending2Bg, 3: end3 }[s.ending_id];
      const bg = bgSrc ? h('div', { class: 'ending-bg', style: 'background-image:url(' + bgSrc + ')', 'aria-hidden': 'true' }) : null;
      const wrap = h('section', { class: 'ending-screen' + (bg ? ' with-bg' : '') }, bg, h('p', { class: 'step mono' }, E.sub), box, act);
      const fn = { 1: seq1, 2: seq2, 3: seq3 }[s.ending_id];
      setTimeout(() => fn(s, box, () => act.append(button(F.toJoint, () => { endPhase = 'result'; R.app.render(); }, { primary: true }))), 0);
      return wrap;
    }
    if (endPhase === 'result') {
      track((A, st) => A.resultViewed(st));
      const g = s.investigation_grade;
      const extra = g === 'COMPLETE' ? R.GRADE_EXTRA[s.ending_id]
        .replace('{clues}', s.clue_order.length).replace('{tries}', s.tried_pairs.length).replace('{talks}', s.rami_log.length) : null;
      const less = g === 'INCOMPLETE' && s.ending_id !== 3 ? (s.ending_id === 1 ? '일부 항목: ' + F.lacking : '이전 결과 일부: ' + F.unknown) : null;
      const view = h('section', { class: 'ending-screen end-result' },
        h('h2', { class: 'end-head' }, E.head), h('p', { class: 'mono muted' }, E.sub),
        h('div', { class: 'end-body' }, E.body.map((t) => h('p', null, markBody(t, E.mark)))),
        h('div', { class: 'end-rami' }, h('span', { class: 'mono' }, 'RAMI SYSTEM MESSAGE'), E.rami.map((t) => h('p', null, '“' + t + '”'))),
        h('div', { class: 'end-grade' }, h('span', null, '조사 완성도'), h('strong', { class: 'mono' }, R.GRADE_LABEL[g]),
          extra ? h('p', { class: 'small' }, extra) : null, less ? h('p', { class: 'small warn' }, less) : null),
        h('p', { class: 'end-slogan mono' }, F.slogan),                  // R-66: 결과 화면 하단에는 슬로건만
        s.ending_id === 1 ? null : h('div', { class: 'row end' }, button(F.toJoint, () => { endPhase = 'joint'; R.app.render(); }, { primary: true })));
      if (s.ending_id === 1) {                                           // R-68: 결과 화면 직후 자동 로그아웃
        // 결과 화면을 7초 보여 준 뒤 ‘로그아웃되었습니다.’를 화면 가운데 4초 → 공동 연출
        setTimeout(() => {
          if (endPhase !== 'result' || R.app.state.page !== 'ending') return;
          const over = h('div', { class: 'logout-over', role: 'status' }, h('p', { class: 'mono' }, 'LOGOUT'), h('strong', null, F.logout));
          document.body.append(over);
          if (!logoutSfx) { logoutSfx = true; R.sound.play('29-1'); }    // 로그아웃 장면이 나타나는 순간 (D88)
          setTimeout(() => { over.remove(); R.sound.stop('29-1', 0.05); if (endPhase === 'result' && R.app.state.page === 'ending') { endPhase = 'joint'; R.app.render(); } }, 4000);
        }, 7000);
      }
      return view;
    }
    // 공동 연출: 엔딩별 하단 문구 + 슬로건 블록 (한 번)
    return h('section', { class: 'ending-screen end-joint' },
      h('div', { class: 'joint-after' }, E.after.map((t) => h('p', null, t))),
      h('div', { class: 'joint-block' }, F.joint.map((t, i) => h('p', { class: i === 0 || i === 3 ? 'mono' : '' }, t))),
      s.ending_id === 3
        ? postlude('participant-review', '추가 자료 확인하기')
        : postlude('case02-film', '계속'));
  };
})(window.R01);
