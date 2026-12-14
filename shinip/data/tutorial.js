/* 래미 튜토리얼 단계 설정 (D100) — 대사·순서·강조 대상을 여기 한 곳에 모은다.
   대사 원문은 data/intranet.js 의 R01.RAMI.tutorial 에 있고, 여기서는 그 키만 가리킨다.

   target 은 '그때그때 화면에서 찾는 함수'다. 화면이 다시 그려져도 매번 새로 찾으므로
   버튼이 사라졌다 다시 생겨도 강조가 따라간다.
   mode  'click'   = 강조된 대상을 실제로 눌러야 다음으로 간다
         'confirm' = 대사창 [확인]으로 넘어간다
   face  'point'   = 대상을 가리키는 래미. 네 방향 그림 중 어느 것을 쓸지는 js/tutorial.js 가
                     그때의 대상 자리를 보고 고른다 (여기서 방향을 정하지 않는다)
         'basic'   = 가리키지 않는 기본 래미
         'joy'     = 기뻐하는 래미 (새 단서가 열렸을 때)
                     'point' 말고는 모두 고정 표정이다. 새 표정을 쓰려면 js/tutorial.js 의 FACE 에 한 줄 더한다 */
window.R01 = window.R01 || {};
(function (R) {
  /* 화면에 '보이는 마지막' 요소를 집는다. My Archive 같은 창은 화면 위에 덧씌워지므로,
     같은 선택자에 맞는 요소가 여럿이면 가장 나중 것(= 맨 위에 열린 것)이 지금 보고 있는 창이다 */
  const q = (sel) => () => {
    const all = document.querySelectorAll(sel);
    for (let i = all.length - 1; i >= 0; i--) {
      const r = all[i].getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return all[i];
    }
    return null;
  };

  R.TUTORIAL = {
    ui: { ok: '확인' },

    /* 화면에서 강조할 곳 — 선택자가 바뀌면 여기만 고치면 된다 */
    find: {
      mailIcon:   q('.in-icon.mail'),
      ramiIcon:   q('.in-icon.rami'),
      predRoom:   q('.msgr-room.pinned'),
      memoBtn:    q('.memo-top'),
      archiveBtn: q('.archive-btn'),
      searchGoal: q('.search-head .guide'),
      add03A:     q('.arch-add[data-clue="03A"]'),
      add03B:     q('.arch-add[data-clue="03B"]'),
      combineBtn: q('.combo .combo-run'),
      comboTab:   q('.side-tabs .tab-combo'),
      ramiHintBtn: q('.rami-hint-btn')
    },

    /* 1절 인트라넷 첫 진입: 회사 소개 → 메신저 열기 → 전임자 메시지 치움 → 래미 AI 안내 */
    intranet: [
      { say: 'welcome',          target: null,         mode: 'confirm', face: 'basic' },
      { say: 'openMessenger',    target: 'mailIcon',   mode: 'click',   face: 'point' },
      /* 대사를 넘기면 래미가 대화방을 끌어다 휴지통에 넣는다 (D112).
         peek 동안 강조를 걷어 그 장면을 보여 준다 — 연출 길이(js/intranet.js DRAG)보다 길게 잡는다 */
      { say: 'trashPredecessor', target: 'predRoom',   mode: 'confirm', face: 'point',
        act: 'trash', peek: 2600 },
      /* 메신저 창을 닫아야 위쪽 아이콘이 가려지지 않는다 */
      { say: 'callMe',           target: 'ramiIcon',   mode: 'confirm', face: 'point', pre: 'closePanel' }
    ],

    /* 2절 수색1 진입: 추리 메모장 → My Archive → 수색 목표 */
    search1: [
      /* 메모장은 눌러야 넘어간다 (대사 넘기기로는 진행되지 않는다). 누르면 peek 동안 열린 메모장을 보여 준다 (D111) */
      { say: 'memo',    target: 'memoBtn',    mode: 'click',   face: 'point', peek: 1600 },
      /* 다음 단계로 가기 전에 메모장을 닫는다 — 열려 있으면 My Archive 버튼이 가려진다 */
      { say: 'archive', target: 'archiveBtn', mode: 'confirm', face: 'point', pre: 'closeMemo' },
      { say: 'goal',    target: 'searchGoal', mode: 'confirm', face: 'point' }
    ],

    /* 3절 첫 단서 조합 (C01 = 직원 명부 + CCTV 기록).
       이미 C01을 조합해 둔 상태면 마지막 단계만 보여 준다 (5절 예외) */
    combo: [
      { say: 'comboOpen', target: 'archiveBtn', mode: 'click',   face: 'point' },
      { say: 'comboPick', target: 'add03B',     mode: 'click',   face: 'point' },
      { say: 'comboPick2', target: 'add03A',    mode: 'click',   face: 'point' },
      { say: 'comboRun',  target: 'combineBtn', mode: 'click',   face: 'point' },
      { say: 'comboDone', target: 'comboTab',   mode: 'click',   face: 'joy' },
      /* 마지막: My Archive 안의 [래미 AI] 를 가리킨다 (D115). 여기서는 강조만 하고 누를 수 없다
         (mode 'confirm' 이면 tut-block 이 대상을 덮는다) — 대사를 넘기면 안내가 끝난다 */
      { say: 'ramiHint',  target: 'ramiHintBtn', mode: 'confirm', face: 'point', last: true }
    ]
  };
})(window.R01);
