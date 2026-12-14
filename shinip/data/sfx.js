/* 효과음 중앙 설정 (D83, 1차 음량 보정)
   - 원본: 저장소 루트 `효과음_26개+후보/` (Git에 넣지 않음, 수정·삭제하지 않음). 게임용 사본: `shinip/assets/sfx/` (같은 MP3는 한 번만 복사해 공유)
   - 측정값(peak·rms, dBFS): 저장소 루트 `CASE01_효과음_음량측정.csv` (Git에 넣지 않음)를 옮겨 적었다. 테스트가 클리핑 여유를 이 값으로 검사한다
   - vol: 이벤트별 재생 볼륨(1 = 원본 그대로). 1보다 크면 Web Audio GainNode로 증폭한다(file://에서 HTMLAudio로 재생할 때는 1에서 멈춘다)
   - gap: 같은 효과음을 다시 울리기까지의 최소 간격(ms) / loop: 반복 재생 / clip: 앞부분만 재생(hold초 유지 → fade초 페이드아웃 → 정지·처음으로)
   - 볼륨은 측정값 기준 1차 보정이다. 실제 청감 균형은 브라우저에서 들어 보고 다시 맞춘다 */
window.R01 = window.R01 || {};
R01.SFX_VER = '1';

/* 효과음 묶음 마스터 볼륨 / BGM 묶음 볼륨(아직 BGM 없음, 자리만) / 출력단 리미터 */
R01.SFX_MIX = { master: 0.8, bgm: 0.5, limiter: { threshold: -3, knee: 0, ratio: 20, attack: 0.003, release: 0.25 } };

/* 게임용 파일 → 원본 파일 (같은 내용의 원본이 여러 개면 모두 적는다) */
R01.SFX_FILES = {
  /* 배경음 (D91): dir = 게임용 사본 폴더(shinip/assets/bgm), srcDir = 원본 폴더(저장소 루트 `배경음/`, Git에 넣지 않음) */
  'hub-after-ending.mp3':    { dir: 'bgm', srcDir: '배경음', src: ['1원본+허밍.mp3'], peak: -0.7, rms: -16.0, sec: 143.36 },   // 원본 WAV(`1원본＋허밍.wav`)와 측정값 같음
  /* 추가 음원 (D110): 원본 폴더는 저장소 루트 `추가음원/` (Git에 넣지 않음). 측정은 브라우저 디코드 */
  'intro-webtoon1.mp3':      { dir: 'bgm', srcDir: '추가음원', src: ['웹1.mp3'], peak: -1.8, rms: -20.8, sec: 58.26 },
  'intro-webtoon2.mp3':      { dir: 'bgm', srcDir: '추가음원', src: ['웹2.mp3'], peak: -0.9, rms: -14.8, sec: 61.13 },
  'ending3-postlude.mp3':    { dir: 'bgm', srcDir: '추가음원', src: ['엔딩3배경.mp3'], peak: -0.3, rms: -13.0, sec: 195.26 },
  'page-turn.mp3':           { srcDir: '추가음원', src: ['엔딩3페이지.mp3'], peak: -9.2, rms: -40.0, sec: 1.22 },
  'ending1-glitch.mp3':      { srcDir: '추가음원', src: ['엔딩1글리치.mp3'], peak: 0.2, rms: -17.1, sec: 2.64 },
  'notice-typing.mp3':       { src: ['0-안내문-타이핑.mp3'], peak: -8.6, rms: -38.4, sec: 8.10 },     // D86, 측정: 브라우저 디코드(같은 방식으로 CSV 값과 일치 확인)
  'rami-next.mp3':           { src: ['11-래미대화창-대화창넘기기.mp3'], peak: -16.8, rms: -40.4, sec: 1.03 },  // D86
  'hub-click.mp3':           { src: ['1,32.mp3'], peak: -11.8, rms: -41.0, sec: 0.14 },
  'hub-menu.mp3':            { src: ['2-메인허브-메뉴전환.mp3'], peak: -6.0, rms: -24.7, sec: 118.08 },
  'select-beep.mp3':         { src: ['3-입사화면-사원증 이미지.mp3', '8-보안인증-보안키입력.mp3'], peak: -17.0, rms: -36.7, sec: 1.03 },
  'idcard-issue.mp3':        { src: ['4-입사화면-이름입력후 발급버튼.mp3'], peak: -5.1, rms: -31.2, sec: 0.48 },
  'intranet-tab.mp3':        { src: ['5-인트라넷-탭전환.mp3'], peak: -20.8, rms: -43.0, sec: 0.94 },
  'messenger-alert.mp3':     { src: ['6-인트라넷-메신저알림.mp3'], peak: -15.7, rms: -36.6, sec: 1.75 },
  'message-open.mp3':        { src: ['7-인트라넷-메시지열람.mp3'], peak: -0.5, rms: -26.2, sec: 1.03 },
  'auth-success.mp3':        { src: ['9-보안인증-인증성공.mp3'], peak: -22.1, rms: -41.1, sec: 1.03 },
  'fail-beep.mp3':           { src: ['10-보안인증-인증실패.mp3', '18-cctv-재생실패.mp3'], peak: -16.3, rms: -36.6, sec: 1.03 },
  'system-connect.mp3':      { src: ['12-제한시스템-접속시작.mp3'], peak: -2.7, rms: -21.3, sec: 1.57 },
  'clue-open.mp3':           { src: ['14-장소수색-단서열람.mp3'], peak: -11.2, rms: -37.0, sec: 0.96 },
  'cctv-play.mp3':           { src: ['16-cctv-영상재생.mp3'], peak: -6.6, rms: -34.9, sec: 0.41 },
  'cctv-noise.mp3':          { src: ['17-cctv-영상노이즈.mp3'], peak: -6.0, rms: -21.1, sec: 18.26 },
  'video-tape.mp3':          { src: ['32-비디오테이프.mp3'], peak: -26.0, rms: -42.7, sec: 72.96 },   // D95 (측정: 브라우저 디코드)
  'question-select.mp3':     { src: ['19-직원면담-질문선택.mp3'], peak: -1.0, rms: -28.8, sec: 0.13 },
  'record-new.mp3':          { src: ['20,25.mp3'], peak: -17.6, rms: -36.8, sec: 1.03 },
  'card-place.mp3':          { src: ['22-my arhive-카드배치.mp3'], peak: -21.6, rms: -46.4, sec: 0.74 },
  'combo-fail.mp3':          { src: ['23-my arhive-조합실패.mp3'], peak: -15.8, rms: -29.9, sec: 0.53 },
  'combo-success.mp3':       { src: ['24-my arhive-조합성공.mp3'], peak: -14.7, rms: -38.3, sec: 1.03 },
  'rami-warning-glitch.mp3': { src: ['26-제한구역-래미의접근경고.mp3'], peak: 1.4, rms: -13.8, sec: 4.03 },
  'analysis-complete.mp3':   { src: ['27-최종추론-분석완료.mp3'], peak: -12.2, rms: -30.2, sec: 0.65 },
  'ending1-logout.mp3':      { src: ['29-1-엔딩1-로그아웃.mp3'], peak: -4.9, rms: -36.4, sec: 1.63 },   // D88, 측정: 브라우저 디코드
  'final-confirm.mp3':       { src: ['28-최종추론-최종선택확인.mp3', '29-엔딩1.mp3'], peak: -17.8, rms: -34.4, sec: 1.03 },
  'ending2.mp3':             { src: ['30-엔딩2.mp3'], peak: -23.4, rms: -36.3, sec: 1.63 },   // 후보 `30-엔딩2(후보).mp3`는 쓰지 않고 원본 폴더에 보존
  'ending3.mp3':             { src: ['31-엔딩3.mp3'], peak: -20.2, rms: -37.1, sec: 9.53 }   // D86 새 파일로 교체 (측정: 브라우저 디코드)
};

/* 이벤트 번호 → 파일·볼륨. at: 재생 위치 (13·15·21번은 없음, 번호 없는 후보 3개는 배치하지 않음) */
R01.SFX = {
  0:  { file: 'notice-typing.mp3', vol: 0.70, gap: 0, at: '플레이 전 안내 글자 타이핑(한 번, 8초). 누르면 즉시 정지, 글이 다 나오면 정지·초기화' },  // D86 8초 연속음이라 0.70
  1:  { file: 'hub-click.mp3', vol: 1.00, gap: 60, at: '메인 허브 버튼 클릭' },
  2:  { file: 'hub-menu.mp3', vol: 0.20, gap: 0, clip: { hold: 3, fade: 1 }, at: '쓰지 않음 (D94: 허브 메뉴 이동은 소리 없음). 이전 용도: 메인 허브 메뉴 전환, 118초 원본 중 앞 3초 + 1초 페이드' },
  3:  { file: 'select-beep.mp3', vol: 1.00, gap: 80, at: '입사 화면 사원증 사진 선택' },
  4:  { file: 'idcard-issue.mp3', vol: 0.35, gap: 300, at: '입사 화면 [발급]' },
  5:  { file: 'intranet-tab.mp3', vol: 1.80, gap: 80, at: '인트라넷 상단 탭 전환' },                  // 원본이 작아 +5.1dB 증폭 (피크 -15.7dBFS)
  6:  { file: 'messenger-alert.mp3', vol: 1.00, gap: 1000, at: '메신저 알림(래미 소개가 끝나 RA-H 메시지 점이 켜질 때)' },
  7:  { file: 'message-open.mp3', vol: 0.25, gap: 150, at: '메신저 대화방 열기' },
  8:  { file: 'select-beep.mp3', vol: 1.00, gap: 80, at: '래미가 주워 온 쪽지를 펼칠 때 (D102)' },
  9:  { file: 'auth-success.mp3', vol: 1.40, gap: 300, at: '보안코드 인증 성공' },                    // 원본이 작아 +2.9dB 증폭 (피크 -19.2dBFS)
  10: { file: 'fail-beep.mp3', vol: 1.00, gap: 300, at: '보안코드 인증 실패' },
  11: { file: 'rami-next.mp3', vol: 0.80, gap: 0, at: '래미 대화창을 눌러 다음 대사로 넘기거나 마지막 대사를 닫을 때(첫 대사가 뜰 때는 없음). 앞의 소리는 끊고 처음부터' },  // D86 자주 울리는 소리라 0.80
  12: { file: 'system-connect.mp3', vol: 0.25, gap: 500, at: '[제한 시스템 접속] (1차 수색 시작)' },
  14: { file: 'clue-open.mp3', vol: 0.80, gap: 250, at: '장소 수색에서 자료·보조자료 창 열기' },
  16: { file: 'cctv-play.mp3', vol: 0.40, gap: 300, at: 'CCTV [영상 재생]·[다시 재생]' },
  17: { file: 'cctv-noise.mp3', vol: 0.14, gap: 0, loop: true, at: 'CCTV 영상이 재생되는 동안 반복(멈춤·끝·창 닫기에서 정지)' },  // 18초 반복 소리라 0.18 → 0.14
  18: { file: 'fail-beep.mp3', vol: 1.00, gap: 500, at: 'CCTV 재생 실패 안내' },
  33: { file: 'video-tape.mp3', vol: 1.68, gap: 0, loop: true, at: '03-B CCTV 기록 영상이 재생되는 동안(멈춤·끝·창 닫기·재생 실패에서 정지). 원본 이름은 32-비디오테이프지만 32번은 데모 종료 클릭음이라 33번 (D95)' },  // 17번 실제 크기(RMS -21.1 + 0.14 → -38.2dBFS)에 맞춰 +4.5dB
  19: { file: 'question-select.mp3', vol: 0.25, gap: 100, at: '심문 질문 선택' },
  20: { file: 'record-new.mp3', vol: 1.00, gap: 250, delay: 200, at: '심문 새 진술 기록 저장(질문 선택 직후)' },
  22: { file: 'card-place.mp3', vol: 2.50, gap: 80, at: 'My Archive 조합 칸에 카드 놓기([+]·끌어 놓기)' },  // 원본이 작아 +8dB 증폭 (피크 -13.6dBFS)
  23: { file: 'combo-fail.mp3', vol: 0.45, gap: 250, at: 'My Archive 조합 실패' },                    // 성공음보다 커지지 않게 0.65 → 0.45
  24: { file: 'combo-success.mp3', vol: 1.00, gap: 250, at: 'My Archive 조합 성공' },
  25: { file: 'record-new.mp3', vol: 1.00, gap: 250, delay: 450, at: 'My Archive NEW 카드 생성(조합 성공음 뒤)' },
  26: { file: 'rami-warning-glitch.mp3', vol: 0.10, gap: 3000, clip: { hold: 1.26, fade: 0.54 }, at: '제한구역 첫 진입: 노이즈 화면과 함께 시작, 노이즈가 흐려지는 1.26초부터 페이드아웃해 노이즈가 사라지는 1.8초에 끝' },  // 피크 +1.4dBFS → 0.10 (피크 -18.6dBFS). 노이즈 길이는 css .glitch-over 1.8s (D87)
  27: { file: 'analysis-complete.mp3', vol: 0.60, gap: 1000, at: '최종 추론 신원 확인 절차가 끝났을 때' },
  28: { file: 'final-confirm.mp3', vol: 1.00, gap: 500, at: '최종 선택으로 진행 확인 창 [진행]' },
  29: { file: 'final-confirm.mp3', vol: 1.00, gap: 2000, at: '엔딩 1 연출 시작' },
  '29-1': { file: 'ending1-logout.mp3', vol: 1.00, gap: 5000, at: '엔딩 1 결과 화면 뒤 ‘로그아웃되었습니다.’ 장면이 나타나는 순간 한 번(1.63초, 반복 없음). 장면이 사라지면 정지' },  // D88
  30: { file: 'ending2.mp3', vol: 1.00, gap: 2000, at: '엔딩 2 연출 시작' },
  31: { file: 'ending3.mp3', vol: 1.00, gap: 2000, at: '엔딩 3 연출 시작' },
  32: { file: 'hub-click.mp3', vol: 1.00, gap: 60, at: '데모 종료 화면 [허브로 돌아가기]' },
  /* 배경음: BGM 묶음(SFX_MIX.bgm)을 지난다. 0.10 × 0.5 = -26dB → 실제 RMS 약 -42dBFS(효과음보다 조금 작게), 피크 -26.7dBFS (D91) */
  bgm1: { file: 'hub-after-ending.mp3', vol: 0.10, bus: 'bgm', gap: 0, maxWait: 15000, at: '엔딩을 보고 데모 종료 화면 [허브로 돌아가기]로 허브에 돌아온 그때만 한 번(143초, 반복 없음). 허브를 떠나면 멈춤' },
  /* 장면 음악 (D110). 번호가 없는 추가 음원이라 이름으로 부른다. 모두 BGM 묶음·반복 없음, 파일이 커서 maxWait 를 길게 둔다 */
  web1: { file: 'intro-webtoon1.mp3', vol: 0.18, bus: 'bgm', gap: 0, maxWait: 15000, at: '인트로 컷신 1부(첫 웹툰)가 화면에 나타날 때. 채용공고까지 이어지고, 이름 입력(이력서) 창이 열리면 2초 페이드아웃으로 정지 — 웹툰을 건너뛰어도 같다' },
  web2: { file: 'intro-webtoon2.mp3', vol: 0.09, bus: 'bgm', gap: 0, maxWait: 15000, at: '사원증 발급 뒤 인트로 컷신 2부(두 번째 웹툰)가 나타날 때. 02 사내 인트라넷 화면으로 넘어가면 1초 페이드아웃으로 정지 — 건너뛰어도 같다' },
  end3bgm: { file: 'ending3-postlude.mp3', vol: 0.05, bus: 'bgm', gap: 0, maxWait: 15000, at: '엔딩 3 [추가 자료 확인하기] 직후 2초 암전과 함께 시작해 참가자 기록 → 정정 요청 → 갈림길 → 엔딩 수집까지 이어진다. 엔딩 수집 [다음페이지]에서 정지' },
  end3page: { file: 'page-turn.mp3', vol: 1.00, gap: 300, at: '엔딩 3 참가자 기록에서 [다음 페이지]로 정정 요청으로 넘어가는 순간 한 번 (배경음은 계속)' },
  end1glitch: { file: 'ending1-glitch.mp3', vol: 0.12, gap: 0, at: '엔딩 1·2 CASE 02 영상이 5.0초에 이르러 전체 화면 노이즈가 시작될 때 한 번. 영상이 끝나 암전되면 정지' }
};
