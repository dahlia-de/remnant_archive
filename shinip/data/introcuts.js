/* 인트로 컷신 설정 — 웹툰 11컷을 영화 오프닝처럼 보여 준다.
   ★ 연출을 다듬는 곳은 여기 한 곳이다. introcut.js·introcut.css 는 건드리지 않아도 된다.

   ■ 그림과 자막이 따로다
       웹툰/1~11.png      = 그림만 (자막 없음)        → assets/img/intro/p01~p11
       웹툰/1~8_대사.png  = 자막 박스만 (투명 배경)   → assets/img/intro/c01~c08
     그래서 그림은 마음껏 당기고 움직여도 자막이 잘리지 않는다.
     (사본을 다시 만들려면: python release/build_intro_assets.py)

   ■ 한 컷의 생김새
       id      컷 이름. part1/part2 목록에서 이 이름으로 고른다
       img     그림 파일 이름 (확장자 없이)
       fit     'cover'  화면을 꽉 채운다 (가장자리는 잘림) — 기본
               'contain' 그림 전체를 보여 준다. 남는 자리는 같은 그림을 크게 흐린 배경으로 채운다
       hold    다음 컷으로 자동으로 넘어가기까지 ms. 0이면 멈춘다 (마지막 컷)
       trans   앞 컷에서 이 컷으로 넘어오는 방식
               'cross'  겹치며 바뀜 | 'black' 암전을 거침 | 'flash' 섬광 | 'whip' 빠르게 밀려남 | 'glitch' 글리치
       ms      그 전환에 걸리는 시간 ms (없으면 기본값)

       cam     카메라. from(시작) → to(끝) 로 천천히 움직인다
               s  배율   (1 = 꽉 찬 크기. 1.2 = 20% 당김)
               x  좌우   (+ 오른쪽으로 그림이 이동 = 카메라가 왼쪽으로)
               y  위아래 (+ 아래로 그림이 이동 = 카메라가 위로)
               ease  'slow'(기본, 아주 천천히 멈춤) | 'linear' | 'in' | 'snap'
               dur   움직이는 시간 ms (없으면 hold + 1.2초)
         ※ 빈 가장자리가 생기지 않게: s 는 (1 + 가장 큰 x·y 값 ÷ 50) 보다 크게 둔다.
            예) x 를 3 까지 쓰면 s 는 1.06 이상.

       cap     자막. 없으면 자막 없는 컷
               pos 자막 자리 (글자 자막일 때). 그림의 주인공을 가리지 않는 쪽으로 고른다
                   'bottom' 가운데 아래 | 'bl' 왼쪽 아래 | 'br' 오른쪽 아래 | 'tl' 왼쪽 위
               text 화면에 쓸 대사 (없으면 alt 를 그대로 쓴다)
               n   자막 파일 번호 (c01~c08) — capStyle:'box' 일 때만 쓴다
               w   자막 박스 가로 폭 — 원본 PNG에 그려진 그대로의 비율.
                   build_intro_assets.py 가 찍어 주는 값을 그대로 적는다.
                   실제 화면 크기는 여기에 아래 capScale 을 곱한 값이다
               y   화면 아래에서 띄울 높이 (0~1, 화면 높이 기준)
               at  컷이 시작하고 몇 ms 뒤에 나타나는지
               in  나타나는 방식 'fade' | 'rise'(아래에서) | 'type'(한 글자씩 + 커서)
                   ※ 글자 자막에서는 'wipe' 를 쓰지 않는다 (fade 로 바뀐다).
                     'type' 은 눈을 강하게 끄니 이야기가 꺾이는 한 줄에만 쓴다 (지금은 c8)

       fx      그 컷에만 더하는 효과 (여러 개 가능)
               'motes'   떠다니는 빛 먼지        'neon'     네온이 은은하게 맥동
               'glow'    청록 빛이 한 번 번짐    'focus'    흐릿하게 시작해 초점이 맞음
               'flicker' 형광등·모니터 깜빡임    'shake'    짧게 흔들림
               'rgb'     색이 어긋나는 글리치    'red'      빨간 경고 점멸
               'speed'   속도선                  'breathe'  아주 느린 밝기 호흡

       alt     화면 낭독기용 문장 (화면에는 안 보인다. 그림 속 자막과 같게 적는다)

   ■ 1부 = CASE 01 [입사 지원하기] 직후, 2부 = 입사 절차를 마친 뒤 */
window.INTRO_CUTS = {
  /* 게임(shinip/) 기준 경로. 허브처럼 다른 위치에서 부를 때는 play({ base: '...' })로 넘긴다 */
  base: 'assets/img/intro/',

  part1: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'],
  part2: ['c7', 'c8', 'e1', 'e2', 'e3'],

  /* ★ 자막 방식
     'text' = 박스 없이 글자만 그림 위에 얹는다 (글자 뒤 구석만 살짝 어둡게)   ← 지금 값
     'box'  = 예전처럼 대사 PNG(c01~c08) 박스를 띄운다. 되돌리고 싶으면 이 한 줄만 바꾼다 */
  capStyle: 'text',

  /* ★ 자막 박스 크기 (capStyle:'box' 일 때만) — 모든 컷에 한꺼번에 곱한다. 이 숫자 하나만 고치면 자막이 함께 커지고 작아진다.
     1    = 원본 대사 PNG에 그려진 크기 그대로 (화면을 거의 가로지른다)
     0.48 = 예전 웹툰(웹툰/기존)에 찍혀 있던 자막과 같은 크기        ← 지금 값
     컷 하나만 다르게 하고 싶으면 그 컷의 cap.w 를 손본다 */
  capScale: 0.48,

  /* 화면 전체에 늘 깔리는 질감. 0 ~ 1 사이로 세기를 조절한다 (0 = 끔) */
  look: {
    grain: 0.055,        // 필름 노이즈
    scan: 0.038,         // 가로 주사선
    vignette: 0.55,      // 가장자리 어둡게
    scope: 0,            // 위아래 검은 띠(시네마스코프). 0.05 정도면 영화 같아진다
    chroma: 0.35         // 가장자리 색수차
  },

  shots: [
    /* ── 1부 ─────────────────────────────────────────────── */
    { id: 'c1', img: 'p01', hold: 5400, trans: 'black', ms: 1500,
      cam: { from: { s: 1.06, x: -2.4, y: 0.8 }, to: { s: 1.17, x: 1.6, y: -0.8 }, ease: 'slow' },
      cap: { n: 1, w: 0.766, y: 0.11, at: 1700, in: 'fade', pos: 'bottom' },
      fx: ['motes', 'neon'],
      alt: '4XXX년, 세상은 눈부시게 발전했다.' },

    { id: 'c2', img: 'p02', hold: 5200, trans: 'whip', ms: 520,
      cam: { from: { s: 1.13, x: -3.0, y: 0.4 }, to: { s: 1.08, x: 2.8, y: -0.4 }, ease: 'linear' },
      cap: { n: 2, w: 0.895, y: 0.11, at: 1500, in: 'fade', pos: 'bottom' },
      fx: ['speed'],
      alt: '그러나 그 발전 속에, 인간의 자리는 없었다.' },

    { id: 'c3', img: 'p03', hold: 5200, trans: 'black', ms: 900,
      cam: { from: { s: 1.04, x: 1.0, y: 0 }, to: { s: 1.20, x: -3.4, y: -0.8 }, ease: 'in' },
      cap: { n: 3, w: 0.766, y: 0.11, at: 1600, in: 'fade', pos: 'bl' },
      fx: ['motes', 'breathe'],
      alt: '살아남는 것조차 쉽지 않던 어느 날.' },

    { id: 'c4', img: 'p04', hold: 5600, trans: 'cross', ms: 800,
      cam: { from: { s: 1.05, x: 2.0, y: 0.6 }, to: { s: 1.21, x: -2.4, y: -0.4 }, ease: 'slow' },
      cap: { n: 4, w: 0.766, y: 0.11, at: 1800, in: 'fade', pos: 'bl' },
      fx: ['glow', 'flicker'],
      alt: '우연히, 하나의 채용공고를 발견했다.' },

    { id: 'c5', img: 'p05', hold: 4800, trans: 'flash', ms: 420,
      cam: { from: { s: 1.18, x: 0, y: -2.8 }, to: { s: 1.07, x: 0, y: 2.4 }, ease: 'slow' },
      cap: { n: 5, w: 0.359, y: 0.11, at: 1400, in: 'rise', pos: 'br' },
      fx: ['neon', 'motes'],
      alt: '그리고 오늘,' },

    { id: 'c6', img: 'p06', hold: 5000, trans: 'cross', ms: 700,
      cam: { from: { s: 1.19, x: -1.2, y: 0.8 }, to: { s: 1.07, x: 0.6, y: -0.4 }, ease: 'slow' },
      cap: { n: 6, w: 0.573, y: 0.16, at: 1800, in: 'fade', pos: 'tl' },
      fx: ['focus'],
      alt: '나는 그 회사에 입사했다.' },

    /* ── 2부 ─────────────────────────────────────────────── */
    { id: 'c7', img: 'p07', hold: 5600, trans: 'black', ms: 1200,
      cam: { from: { s: 1.04, x: 0.6, y: 0 }, to: { s: 1.11, x: -1.0, y: -0.4 }, ease: 'linear' },
      cap: { n: 7, w: 0.784, y: 0.11, at: 1700, in: 'fade', pos: 'br' },
      fx: ['flicker', 'breathe'],
      alt: '처음에는, 평범한 회사라고 생각했다.' },

    { id: 'c8', img: 'p08', hold: 5400, trans: 'glitch', ms: 460,
      cam: { from: { s: 1.03, x: 0, y: 0 }, to: { s: 1.16, x: -1.6, y: 0.6 }, ease: 'snap' },
      cap: { n: 8, w: 0.904, y: 0.09, at: 1500, in: 'type', pos: 'br' },
      fx: ['shake', 'rgb', 'red'],
      alt: '그런데 이 회사, 무언가 이상하다.' },

    /* ── 끝맺음 글자 카드 ──────────────────────────────── */
    { id: 'e1', img: 'p09', fit: 'contain', hold: 4400, trans: 'black', ms: 1600,
      cam: { from: { s: 1.00, x: 0, y: 0 }, to: { s: 1.04, x: 0, y: 0 }, ease: 'slow' },
      fx: ['breathe'],
      alt: '기록은 사라지지 않습니다.' },

    { id: 'e2', img: 'p10', fit: 'contain', hold: 3000, trans: 'glitch', ms: 420,
      cam: { from: { s: 1.05, x: 0, y: 0 }, to: { s: 1.00, x: 0, y: 0 }, ease: 'snap' },
      fx: ['rgb', 'neon'],
      alt: 'NOTHING IS EVER LOST.' },

    { id: 'e3', img: 'p11', fit: 'contain', hold: 0, trans: 'cross', ms: 1500,
      cam: { from: { s: 1.00, x: 0, y: 0 }, to: { s: 1.03, x: 0, y: 0 }, ease: 'slow', dur: 14000 },
      fx: ['neon'],
      alt: 'NOTHING IS EVER LOST. 렘넌트 아카이브' }
  ],

  /* 화면 글자 (대사가 아니라 조작 안내다) */
  ui: { skip: '건너뛰기 SKIP', go: '출근하기 ▶', loading: 'LOADING' }
};
