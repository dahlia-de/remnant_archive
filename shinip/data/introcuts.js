/* 인트로 컷신 설정 — 웹툰 4장을 10컷으로 나눠 영화 오프닝처럼 보여 준다.
   원본은 저장소의 웹툰/1~4.jpg (가로 2367px). 여기서 쓰는 건 가로 1600px으로 줄인 사본이고,
   줄이기 전후로 그림·자막·로고는 그대로다 (images/intro-story/ 에도 같은 사본이 있다).

   ■ 좌표는 전부 '줄인 이미지(가로 1600px)'의 픽셀이다. 컷 사이 검은 여백을 측정해 잡았다.
   ■ 숫자만 고치면 컷 영역·머무는 시간·효과가 바뀐다. 다른 파일은 건드릴 필요 없다.
       y0, y1 : 그 컷으로 보여 줄 세로 구간 (양 끝 포함)
       hold   : 다음 컷으로 자동으로 넘어가기까지 ms. 0이면 자동으로 안 넘어간다 (마지막 컷)
       fx     : 컷 안에서의 연출. introcut.css 의 .fx-* 와 이름이 같다
       trans  : 앞 컷에서 이 컷으로 넘어오는 방식 — cross(겹침) | black(암전) | glitch(글리치)
       alt    : 화면 낭독기용 대체 텍스트. 그림 속 자막과 같은 문장 (화면에는 안 보인다)
   ■ 자막 박스가 컷 모서리에 있어서, 확대·이동은 자막이 잘리지 않는 범위로만 준다 (introcut.css 참고). */
window.INTRO_CUTS = {
  /* 게임(shinip/) 기준 경로. 허브처럼 다른 위치에서 부를 때는 play({ base: '...' })로 넘긴다 */
  base: 'assets/img/intro/',

  /* 줄인 사본의 실제 크기 (컷을 잘라내는 계산에 쓴다) */
  files: {
    '01': { w: 1600, h: 1950 },
    '02': { w: 1600, h: 1950 },
    '03': { w: 1600, h: 1950 },
    '04': { w: 1600, h: 3434 }
  },

  /* 1부 = 사이트 맨 앞(허브)에서, 2부 = CASE 01 입사 절차를 마친 뒤 (D-신규) */
  part1: ['c1', 'c2', 'c3', 'c4', 'c5', 'c6'],
  part2: ['c7', 'c8', 'e1', 'e2'],

  shots: [
    { id: 'c1', file: '01', y0: 0,    y1: 780,  hold: 5200, fx: 'fadeZoomOut',  trans: 'black',
      alt: '4XXX년, 세상은 눈부시게 발전했다.' },
    { id: 'c2', file: '01', y0: 797,  y1: 1949, hold: 5200, fx: 'panRight',     trans: 'cross',
      alt: '그러나 그 발전 속에, 인간의 자리는 없었다.' },
    { id: 'c3', file: '02', y0: 0,    y1: 924,  hold: 5000, fx: 'dipZoomIn',    trans: 'black',
      alt: '살아남는 것조차 쉽지 않던 어느 날.' },
    { id: 'c4', file: '02', y0: 941,  y1: 1949, hold: 5400, fx: 'zoomInGlow',   trans: 'cross',
      alt: '우연히, 하나의 채용공고를 발견했다.' },
    { id: 'c5', file: '03', y0: 0,    y1: 963,  hold: 4600, fx: 'panUp',        trans: 'cross',
      alt: '그리고 오늘,' },
    { id: 'c6', file: '03', y0: 977,  y1: 1949, hold: 4800, fx: 'focusIn',      trans: 'cross',
      alt: '나는 그 회사에 입사했다.' },

    { id: 'c7', file: '04', y0: 0,    y1: 809,  hold: 4600, fx: 'driftSlow',    trans: 'black',
      alt: '처음에는, 평범한 회사라고 생각했다.' },
    { id: 'c8', file: '04', y0: 824,  y1: 1816, hold: 5200, fx: 'glitchRed',    trans: 'glitch',
      alt: '그런데 이 회사, 무언가 이상하다.' },
    { id: 'e1', file: '04', y0: 1877, y1: 2429, hold: 4600, fx: 'slowFade',     trans: 'black',
      alt: '기록은 사라지지 않습니다.' },
    { id: 'e2', file: '04', y0: 2430, y1: 3330, hold: 0,    fx: 'titleGlitch',  trans: 'glitch',
      alt: 'NOTHING IS EVER LOST. 렘넌트 아카이브' }
  ],

  /* 화면 글자 (대사가 아니라 조작 안내다) */
  ui: { skip: '건너뛰기 SKIP', go: '출근하기 ▶', loading: 'LOADING' }
};
