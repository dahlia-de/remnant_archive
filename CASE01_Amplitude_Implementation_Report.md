# CASE 01 Amplitude 이벤트 측정 — 구현 결과 보고서

작성일: 2026-12-17 · 대상: REMNANT ARCHIVE CASE 01 웹 데모 · 기준 명세: `CASE01_Claude_Amplitude_FINAL.md`

이 보고서는 개발자가 아닌 분도 읽을 수 있도록 쉬운 말로 썼습니다. 용어가 처음 나오는 곳에 괄호로 뜻을 덧붙였습니다.

**요약**

- 명세서의 이벤트 44개를 모두 구현했습니다. 기존에 있던 6개는 이름을 그대로 두고 속성만 보완했고, 38개를 새로 넣었습니다.
- 게임 진행·대사·화면·저장 데이터는 하나도 바꾸지 않았습니다. 기존 저장 파일로 이어하기도 그대로 됩니다.
- **아직 실제 Amplitude로 데이터를 보낸 적은 없습니다.** 테스트용 프로젝트 키를 받지 못해서, 지금은 "보낼 내용을 화면 안에 기록만 하는 모드(모의 전송)"로만 확인했습니다. 운영 프로젝트로는 테스트 데이터를 한 건도 보내지 않았습니다.
- Git 커밋·푸시·배포는 하지 않았습니다. 바뀐 파일은 작업 폴더에만 있습니다.

---

## 1. 기존 프로젝트 분석 결과

### 1-1. 폴더와 Git 상태

| 항목 | 확인 내용 |
|---|---|
| 작업 폴더 | `remnant_archive` (현재 열려 있는 프로젝트) |
| 브랜치 | `main`, 최신 커밋 `dea6cd7 문서에 랜딩 변경 반영 (D121)` |
| 최신 소스 여부 | 최신입니다. 커밋되지 않은 변경 사항이 몇 개 있었고 **그대로 보존**했습니다 |
| 작업 전 미커밋 파일 | `CASE01_Claude_Amplitude_FINAL.md`(명세서, 새 파일) 1개뿐이었습니다 |

### 1-2. 화면 연결 구조

플레이어가 지나가는 길은 다음과 같습니다. 괄호 안이 실제 파일입니다.

```
홍보용 랜딩  (landing/index.html)
   │  [브라우저로 플레이] 클릭
   ▼
플레이 전 안내  (first-launch-notice-terminal.html)   ← 처음 한 번만
   ▼
로딩 화면  (loading.html)
   ▼
허브(인트로)  (index (1).html)
   │  [입사 지원하기] / [이어서 출근하기] / [유출된 기억]
   ▼
게임 본편  (shinip/index.html + shinip/js/*.js)   ← 01~07 단계, 엔딩, 엔딩 수집
   ▼
데모 종료 안내  (shinip_demo_complete.html)
   │  [다른 경로로 조사하기] [최종 선택 다시하기] [허브로 돌아가기] [공식 X]
   └─▶ 게임 본편 또는 허브로 되돌아감
```

배포할 때는 `python release/build_release.py site` 가 이 파일들을 `site/` 폴더로 모읍니다.
`/` 가 랜딩, `/play/` 가 허브와 게임입니다. **둘이 같은 주소(도메인)** 이므로 사용자 구분값이 자동으로 이어집니다.

### 1-3. 기존 Amplitude 설정 상태

작업 전에는 이렇게 되어 있었습니다.

- 랜딩(`landing/analytics.js`)과 게임(`shinip/js/analytics.js`)이 **각자 따로** Amplitude SDK(수집 도구)를 불러오고 있었습니다.
- 두 곳이 같은 프로젝트 키를 쓰고 있었지만, 키 문자열이 **두 파일에 각각 적혀 있어** 한쪽만 바꾸면 갈라질 위험이 있었습니다.
- UTM(어느 게시물에서 들어왔는지 표시하는 주소 꼬리표) 처리가 없었습니다.
- 환경 구분(개발/운영)과 테스트 데이터 분리가 없어, 개발 중 클릭도 실제 지표에 섞일 수 있었습니다.
- 구현되어 있던 이벤트는 6개였습니다: `landing_view`, `demo_cta_click`, `game_start`, `first_clue_acquired`, `first_clue_combo_success`, `demo_ending_reached`.
- Windows 앱(EXE)도 같은 게임 파일을 복사해 쓰므로, 분석 코드가 들어가면 앱에서도 외부로 요청이 나갈 수 있는 상태였습니다.

### 1-4. 44개 이벤트 분류

| 분류 | 개수 | 내용 |
|---|---|---|
| 기존 유지·보완 | 6개 | 위 6개. 이름은 그대로 두고 빠진 속성(회차 ID, 활성 시간, UTM 등)을 채웠습니다 |
| 신규 구현 | 38개 | 나머지 전부 |

---

## 2. 수정 및 신규 생성 파일 목록

### 새로 만든 파일

| 파일 | 왜 만들었나 |
|---|---|
| `shinip/js/track.js` (417줄) | **보내는 방법**을 한 곳에 모은 공통 부품입니다. 랜딩·허브·게임·데모 종료 네 화면이 모두 이 파일 하나를 씁니다. 프로젝트 키, 빌드 버전, UTM 해석, 환경 구분, 활성 시간 재기, 전송 실패 방어가 전부 여기 있습니다. 덕분에 "네 화면이 같은 프로젝트를 쓰는가"를 파일 하나만 보면 확인할 수 있습니다 |
| `tests/track.test.js` (672줄) | 브라우저 없이 자동으로 돌려 보는 검사입니다. 환경 분리, UTM 5가지 시나리오, 활성 시간 계산, 전송 실패 내성, 게임 이벤트 중복 방지를 확인합니다 |
| `CASE01_Amplitude_Implementation_Report.md` | 이 보고서입니다 |

### 고친 파일

| 파일 | 무엇을 바꿨나 |
|---|---|
| `shinip/js/analytics.js` | **언제 무엇을 보낼지**만 담당하도록 전면 정리했습니다. 게임 상태를 읽기만 하고 고치지 않습니다. 회차 ID·중복 방지 표시·활성 시간 누적을 관리합니다 |
| `shinip/js/main.js` | 화면이 실제로 바뀐 순간에만 단계 진입을 기록하도록 연결했습니다. 새 판·이어하기·재도전·새로고침을 구분하는 자리입니다 |
| `shinip/js/pages.js` | 장소 진입, 오브젝트 조사, 자료 부분 열람, 자료실 열기, 단서 조합, 메모장, 진술 재열람, 최종 추론 시작, 엔딩 수집 화면에 기록 지점을 넣었습니다 |
| `shinip/js/intranet.js` | 인트라넷 안내 완료, 보안 쪽지 열람, 보안 코드 시도·성공에 기록 지점을 넣었습니다 (입력한 답은 보내지 않습니다) |
| `shinip/js/finale.js` | C13 대조, 최종 선택지 노출·선택, 엔딩 결과 화면, 후일담 단계에 기록 지점을 넣었습니다 |
| `shinip/js/ramihint.js` | 힌트 패널 열기와 **실제로 답이 나간 순간**을 구분해 기록합니다. 힌트 종류를 고정된 6가지 분류값으로 정했습니다 |
| `shinip/index.html` | `track.js` 를 먼저 불러오도록 한 줄 추가하고, 캐시 번호를 `?v=37` → `?v=38` 로 올렸습니다 |
| `index (1).html` (허브) | `track.js` 를 불러오고, 허브 도착·메뉴 선택·사원 조회를 기록합니다 |
| `shinip_demo_complete.html` | 종료 화면 표시, 버튼 클릭, 공식 X 이동을 기록합니다. 회차·엔딩·시도 번호를 게임 저장에서 **읽기만** 합니다 |
| `landing/analytics.js` | 자체 SDK 로딩을 걷어내고 공통 부품(`track.js`)을 불러 쓰도록 바꿨습니다. 랜딩 5개 이벤트를 담당합니다 |
| `tests/logic.test.js` | 기존 Amplitude 관련 검사를 새 구조에 맞게 교체하고, 44개 이벤트 이름 존재·키 한 곳 보관·인증정보 미포함 검사를 추가했습니다 |

### 손대지 않은 파일

- `shinip/js/logic.js`(게임 규칙), `shinip/js/store.js`(저장), `shinip/data/*`(단서·대사·힌트 데이터) — **한 글자도 고치지 않았습니다.**
- `desktop/`(Windows 앱), `release/build_release.py`(배포 스크립트) — 고칠 필요가 없었습니다. 배포 스크립트는 `shinip/` 폴더를 통째로 복사하므로 새 파일이 자동으로 포함됩니다.
- `case 01/*.md`(설정 문서) — 설정이 바뀐 것이 없으므로 수정하지 않았습니다.

---

## 3. 이벤트 44개 구현 상태

파일 위치는 "이벤트를 실제로 만들어 보내는 함수가 있는 줄"입니다. 그 함수를 호출하는 화면 코드는 비고에 적었습니다.

### 핵심 진행 (18개)

| # | 이벤트명 | 발생 시점 | 파일 위치 | 상태 |
|---|---|---|---|---|
| 1 | `landing_view` | 랜딩 문서가 열리고 버튼 상태가 정해진 직후 1회 | `landing/analytics.js:49` | 기존 보완 · 완료 |
| 2 | `demo_cta_click` | 활성 상태인 플레이 버튼을 눌러 실제로 이동할 때 | `landing/analytics.js:106` | 기존 보완 · 완료 |
| 3 | `hub_view` | 허브가 정상 표시된 직후 1회 | `index (1).html:744` | 신규 · 완료 |
| 4 | `game_start` | 새 판의 첫 화면이 뜬 순간 (새 입사 / 다른 경로로 조사하기) | `shinip/js/analytics.js:218` | 기존 보완 · 완료 |
| 5 | `game_resume` | 저장된 판을 실제로 불러와 화면이 뜬 순간 | `shinip/js/analytics.js:226` | 신규 · 완료 |
| 6 | `stage_entered` | 01~07 화면에 실제로 들어간 순간 | `shinip/js/analytics.js:257` | 신규 · 완료 (호출: `main.js:144`) |
| 7 | `application_submitted` | 지원서 제출이 성공했을 때 | `shinip/js/analytics.js:275` | 신규 · 완료 (호출: `pages.js`) |
| 8 | `id_card_issued` | 사원증 발급이 성공했을 때 | `shinip/js/analytics.js:275` | 신규 · 완료 |
| 9 | `security_code_solved` | 보안 코드가 맞아 다음으로 넘어갈 때 | `shinip/js/analytics.js:275` | 신규 · 완료 (호출: `intranet.js`) |
| 10 | `tutorial_completed` | 인트라넷·수색·조합 안내가 실제로 끝날 때 각각 | `shinip/js/analytics.js:307` | 신규 · 완료 |
| 11 | `first_clue_acquired` | 첫 필수 자료를 얻었을 때 (선택·시스템 자료 제외) | `shinip/js/analytics.js:533` | 기존 보완 · 완료 |
| 12 | `first_clue_combo_success` | 일반 조합 8종 중 첫 성공 (C13 제외) | `shinip/js/analytics.js:542` | 기존 보완 · 완료 |
| 13 | `stage_unlocked` | 04·05·06·07 해금 조건이 처음 충족된 순간 | `shinip/js/analytics.js:553` | 신규 · 완료 |
| 14 | `interview_completed` | 직원 A·B·C 심문이 각각 끝났을 때 | `shinip/js/analytics.js:398` | 신규 · 완료 |
| 15 | `final_deduction_started` | 최종 추론이 시작되어 보드가 잠겼을 때 | `shinip/js/analytics.js:423` | 신규 · 완료 |
| 16 | `final_choice_made` | 최종 선택이 실제로 처리됐을 때 (자동 엔딩 1 제외) | `shinip/js/analytics.js:437` | 신규 · 완료 |
| 17 | `demo_ending_reached` | 엔딩이 처음 확정된 순간, **회차당 1회** | `shinip/js/analytics.js:563` | 기존 보완 · 완료 |
| 18 | `news_click` | 공식 X로 이동하기 직전 (랜딩/데모 종료 구분) | `landing/analytics.js:134`, `shinip_demo_complete.html` | 신규 · 완료 |

### 엔딩 이후 (6개)

| # | 이벤트명 | 발생 시점 | 파일 위치 | 상태 |
|---|---|---|---|---|
| 19 | `ending_result_viewed` | 엔딩 결과 화면이 실제로 보인 시점, **결말 시도마다 1회** | `shinip/js/analytics.js:449` | 신규 · 완료 |
| 20 | `postlude_step_viewed` | 후일담(영상·타이틀·참가자 자료 등)에 실제로 들어갈 때 | `shinip/js/analytics.js:460` | 신규 · 완료 |
| 21 | `ending_collection_viewed` | 엔딩 후 수집 화면 (허브의 [보존 기록]은 제외) | `shinip/js/analytics.js:469` | 신규 · 완료 |
| 22 | `collection_next_clicked` | 수집 화면에서 [다음페이지]를 눌렀을 때 | `shinip/js/analytics.js:475` | 신규 · 완료 |
| 23 | `demo_end_viewed` | 데모 종료 화면의 버튼 표시가 모두 정해진 직후 | `shinip_demo_complete.html:129` | 신규 · 완료 |
| 24 | `demo_end_action_clicked` | 종료 화면의 재조사·재선택·허브 버튼 클릭 | `shinip_demo_complete.html:97` | 신규 · 완료 |
| 25 | `choice_retry_started` | [최종 선택 다시하기]로 06/07 복귀가 성공했을 때 | `shinip/js/analytics.js:241` | 신규 · 완료 |

### UI 및 세부 행동 (19개)

| # | 이벤트명 | 발생 시점 | 파일 위치 | 상태 |
|---|---|---|---|---|
| 26 | `demo_cta_impression` | 플레이 버튼이 50% 이상 1초 보였을 때, 위치별 1회 | `landing/analytics.js:69` | 신규 · 완료 |
| 27 | `pc_notice_viewed` | PC 전용 안내가 처음 실제로 보였을 때 | `landing/analytics.js:93` | 신규 · 완료 |
| 28 | `hub_menu_selected` | 허브에서 활성 메뉴를 눌렀을 때 | `index (1).html:749` | 신규 · 완료 |
| 29 | `employee_lookup_submitted` | 사원 조회를 제출했을 때 (입력값은 보내지 않음) | `index (1).html:754` | 신규 · 완료 |
| 30 | `clue_note_opened` | 보안 쪽지를 열었을 때 | `shinip/js/analytics.js:299` | 신규 · 완료 |
| 31 | `security_code_attempted` | 코드를 제출해 맞고 틀림이 판정됐을 때 | `shinip/js/analytics.js:290` | 신규 · 완료 |
| 32 | `place_viewed` | 조사 장소에 실제로 들어갔을 때 | `shinip/js/analytics.js:317` | 신규 · 완료 |
| 33 | `hotspot_checked` | 오브젝트를 실제로 조사했을 때 | `shinip/js/analytics.js:326` | 신규 · 완료 |
| 34 | `material_part_read` | 자료의 부분을 새로 열람했을 때 | `shinip/js/analytics.js:334` | 신규 · 완료 |
| 35 | `clue_acquired` | 자료를 처음 얻었을 때 (직접/시스템 구분) | `shinip/js/analytics.js:524` | 신규 · 완료 |
| 36 | `archive_opened` | My Archive가 닫힘 → 열림이 됐을 때 | `shinip/js/analytics.js:343` | 신규 · 완료 |
| 37 | `memo_opened` | 추리 메모장이 실제로 표시됐을 때 (내용은 보내지 않음) | `shinip/js/analytics.js:350` | 신규 · 완료 |
| 38 | `clue_combo_attempted` | 조합 결과가 나온 지점 **한 곳**에서 성공·실패 모두 | `shinip/js/analytics.js:368` | 신규 · 완료 |
| 39 | `hint_opened` | 래미 힌트 패널을 열었을 때 | `shinip/js/analytics.js:373` | 신규 · 완료 |
| 40 | `hint_delivered` | 힌트 **답이 실제로 나간** 순간 | `shinip/js/analytics.js:381` | 신규 · 완료 |
| 41 | `stage_jumped` | 단계 탭으로 이전 단계로 돌아갔을 때 | `shinip/js/analytics.js:268` | 신규 · 완료 |
| 42 | `final_choices_viewed` | 최종 선택지가 실제로 보였을 때 | `shinip/js/analytics.js:433` | 신규 · 완료 |
| 43 | `active_time_checkpoint` | 활성 누적 60초마다, 그리고 탭 숨김·단계 이동으로 증가분이 있을 때 | `shinip/js/analytics.js:491` | 신규 · 완료 |
| 44 | `game_load_failed` | 초기화에 꼭 필요한 파일을 못 받았거나 처리되지 않은 오류가 났을 때 | `shinip/js/track.js:352` | 신규 · 완료 |

### 힌트 종류 ↔ 대사 대응표

`hint_delivered` 의 `hint_key` 는 아래 6가지 고정값만 씁니다. 대사 원문은 보내지 않습니다.

| `hint_key` | 화면에 보이는 요청 | `target_id` |
|---|---|---|
| `combine` | 단서 조합 방법 | 추천한 조합 ID (알 수 있을 때만) |
| `missed` | 놓친 기록 확인 | 놓친 자료의 내부 key (알 수 있을 때만) |
| `next` | 지금 할 일 확인 | 없음 |
| `ending` | 엔딩 관련 안내 | 없음 |
| `card_compare` | 이 자료, 어떤 단서와 비교할까요? | 보고 있던 자료의 내부 key |
| `card_look` | 이 기록에서 뭘 눈여겨봐야 하나요? | 보고 있던 자료의 내부 key |

대상이 분명하지 않으면 `target_id` 를 **억지로 채우지 않고 생략**합니다(명세서 지시).

---

## 4. UTM 자동 수집 및 사용자 연결

### 4-1. 게시물이 늘어나도 코드를 안 고쳐도 되는 이유

주소 꼬리표 네 가지(`utm_source`·`utm_medium`·`utm_campaign`·`utm_content`)를 **값 목록 없이** 읽습니다.
읽은 값은 아래 규칙으로만 다듬습니다.

1. 앞뒤 공백 제거 → 2. 소문자로 → 3. 영문·숫자·`_`·`-` 가 아닌 글자는 `_` 로 → 4. `_` 가 연달면 하나로 → 5. 64자까지만

예: `itch.io` → `itch_io`, `X post_001` → `post_001`.
`post_002`, `post_999`, 처음 보는 채널(`threads`)이나 캠페인(`case02_teaser`) 도 코드 수정 없이 그대로 수집됩니다. 자동 검사로 확인했습니다.

> **새 게시물을 올릴 때 필요한 작업은 UTM 링크를 만드는 것뿐입니다. 코드·설정 변경은 필요 없습니다.**

### 4-2. 최초 / 최근 / 현재의 구분

| 구분 | 어디에 담기나 | 언제 바뀌나 |
|---|---|---|
| 최초 유입 | 사용자 속성 `first_source` / `first_medium` / `first_campaign` / `first_content` | **딱 한 번**만 기록. 이후 절대 덮어쓰지 않음 |
| 최근 태그 유입 | 사용자 속성 `last_source` / `last_medium` / `last_campaign` / `last_content` | UTM이 붙은 새 방문마다 **네 값을 한 묶음으로** 교체. 이번에 없는 항목은 비움 |
| 현재 방문 | 모든 이벤트의 속성 `utm_source` 등 | 이번 방문에 붙은 값 그대로 |

꼬리표가 하나도 없는 새 방문은 현재 이벤트의 `utm_source` 만 `untagged` 로 두고, 나머지 세 개는 넣지 않으며, 저장된 최초·최근 값은 **건드리지 않습니다**.

명세서의 5가지 시나리오를 자동 검사로 모두 확인했습니다.

| 시험 | 시작 링크 | first_source | last_source | 이벤트 utm_source | 결과 |
|---|---|---|---|---|---|
| A1 | X post_001 | x | x | x | 통과 |
| A2 | itch.io game_page | x | itch_io | itch_io | 통과 |
| A3 | 태그 없는 공유 링크 | x | itch_io | untagged | 통과 |
| B1 | 첫 방문부터 태그 없음 | untagged | (속성 없음) | untagged | 통과 |
| B2 | X profile | untagged | x | x | 통과 |

### 4-3. 새 유입인지 아닌지 판정하는 규칙

방문 맥락을 "탭이 살아 있는 동안만 남는 저장소"에 보관합니다. 판정 규칙은 다음과 같습니다.

| 상황 | 판정 |
|---|---|
| 주소에 UTM이 있고, 저장된 방문과 다름 | **새 유입** (최초·최근 갱신) |
| 주소에 UTM이 있고, 저장된 방문과 같음 | 처리한 주소의 새로고침 → 새 유입 아님 |
| 주소에 UTM이 없고, 저장된 방문이 있음 | 같은 방문 안의 내부 이동 → 방문값 유지 |
| 주소에 UTM이 없고, 저장된 방문도 없음 | 태그 없는 새 방문 (`untagged`) |

### 4-4. 사용자 연결 (같은 사람으로 이어 보기)

현재 배포 구조에서는 랜딩(`/`)과 게임(`/play/`)이 **같은 주소**입니다. 따라서 Amplitude SDK가 익명 사용자 구분값을 자동으로 이어 줍니다. 별도 장치가 필요 없습니다.

브라우저에서 실제로 확인한 경로입니다.

```
랜딩(?utm_source=x&utm_content=post_001)
  → [브라우저로 플레이] 클릭        demo_cta_click
  → 플레이 전 안내 → 로딩 → 허브    hub_view (entry_source=landing_cta, utm_content=post_001)
  → 게임 시작                        game_start (utm_content=post_001)
  → … 엔딩 …                        demo_ending_reached
  → 데모 종료 화면                   demo_end_viewed (utm_content=post_001)
```

중간에 안내 화면과 로딩 화면을 **세 번 거치는데도** 유입 정보와 회차 번호가 끝까지 유지되는 것을 확인했습니다.

이름·이메일·메모·코드 답안·사원 조회 입력값은 어떤 속성에도, 어떤 주소에도 넣지 않습니다. 플레이어 이름 `테스트플레이어`로 한 판을 돌린 뒤 전체 기록에 그 글자가 없는 것을 검사로 확인했습니다.

---

## 5. 필수 QA 9개 항목

상태는 **통과 / 실패 / 미검증** 중 하나입니다.
"모의 테스트"는 실제 전송 없이 보낼 내용만 확인한 것이고, "실제 수신 확인"은 Amplitude 화면에서 데이터를 본 것입니다. **이번 작업에서 실제 수신 확인은 한 건도 하지 않았습니다.**

| 시트 셀 | 필수 항목 | 상태 | 확인일 및 근거 |
|---|---|---|---|
| C4 | 01 동일 프로젝트 | **통과** (코드 확인) | 2026-12-17. 랜딩·허브·게임·데모 종료 네 문서가 모두 `shinip/js/track.js` **한 파일**을 불러 쓰며, 프로젝트 키 상수도 그 파일에만 있습니다. 다른 파일에 키 형식 문자열이 없다는 것을 자동 검사로 확인했습니다(`tests/logic.test.js`). 키 값 자체는 이 보고서에 적지 않습니다 |
| C5 | 02 익명 사용자 연결 | **통과** (브라우저 실측, 동일 주소 기준) | 2026-12-17. 배포 산출물 `site/` 를 로컬 서버로 띄워 랜딩 → 안내 → 로딩 → 허브 → 게임 → 엔딩 → 데모 종료까지 실제로 플레이. 같은 방문 맥락·같은 회차 ID·같은 UTM이 끝까지 유지됨. **운영 도메인에서의 실측과 다른 주소를 쓸 경우의 교차 도메인 연결은 미검증** (7절 참고) |
| C6 | 03 UTM 전달 | **통과** (브라우저 실측 + 자동 검사) | 2026-12-17. `landing_view` → `demo_cta_click` → `hub_view` → `game_start` → `demo_ending_reached` 다섯 지점에서 UTM 네 값이 동일함을 확인. 처음 보는 값(`post_042`, `post_999`, `threads`, `case02_teaser`)도 코드 수정 없이 수집됨. **단, 명세서는 CTA 위치 3곳(topbar·hero·info)을 요구하나 현재 랜딩에는 2곳(hero·info)만 있습니다** (6절 충돌 항목 참고) |
| C7 | 04 최초·최근·현재 유입 | **통과** (자동 검사 + 브라우저 실측) | 2026-12-17. 위 4-2 표의 A1~A3·B1~B2 전부 통과. `last_*` 는 묶음 교체이며 이번에 없는 항목은 명시적으로 비웁니다. 태그 없는 방문은 `last_*` 를 건드리지 않습니다 |
| C8 | 05 중복 방지 | **통과** (브라우저 실측) | 2026-12-17. ① 새로고침 2회 연속 → 각각 `stage_entered(entry_type=reload)` 1건만, `game_start`·`game_resume` 0건. ② 허브에서 이어하기(복원) → `game_resume` 1건 + `stage_entered(entry_type=restore)`. ③ 엔딩 2 → [최종 선택 다시하기] → 엔딩 3 에서 `game_start` 1건 / `demo_ending_reached` 1건 / `ending_result_viewed` 2건 / 회차 ID 1개 / 시도 ID 2개를 확인. ④ 예전 저장 칸을 불러와도 같은 회차에서 이미 보낸 지점은 다시 나가지 않음(자동 검사) |
| C9 | 06 활성 시간 | **통과** (모의 시계 검사) | 2026-12-17. 활성 40초 → 숨김 120초 → 활성 20초 = **60초**. 중복된 숨김 신호로 같은 시간을 더하지 않음. 초점을 잃으면 멈추고 보이기+초점이 **둘 다** 회복돼야 다시 셈. 60초 간격 체크포인트는 179초에서 2건, 181초에서 3건으로 확인 |
| C10 | 07 테스트 분리 | **통과** (코드 확인 + 브라우저 실측) | 2026-12-17. 모든 이벤트에 `environment`(development/staging/production)와 `traffic_type`(developer/partner/player)이 공통으로 붙습니다. 로컬·스테이징은 테스트용 키가 비어 있어 **전송이 꺼진 모의 모드**로 동작합니다(브라우저에서 `mode=mock` 확인). Windows 앱(`app://`)과 파일 직접 열기(`file://`)에서는 아예 꺼져 SDK 파일조차 내려받지 않습니다. 이름·이메일은 보내지 않습니다 |
| C11 | 08 이탈 추정 | **통과** (코드 확인) | 2026-12-17. 종료 이벤트를 새로 만들지 않았습니다. 모든 진행 이벤트에 `playthrough_id`·`stage_id`·`active_sec_total`이 공통으로 붙어 "회차별 마지막 유효 진행"을 복원할 수 있습니다. 체크포인트·탭 숨김·로딩 오류는 **이벤트 이름이 달라** 마지막 진행 행동을 덮어쓰지 않습니다. 다만 "7일 이내 다음 목표 미도달" 판정 자체는 운영 데이터가 쌓여야 가능하므로 **지금은 보류**입니다 |
| C12 | 09 인증정보 보호 | **통과** (소스·빌드 결과물 검사) | 2026-12-17. 소스와 배포 산출물(`site/`)에서 API Secret·관리자 토큰·Bearer·비밀번호 류 문자열이 **발견되지 않았습니다**. 소스맵(`.map`) 파일도 없습니다. 프런트엔드에 들어 있는 것은 **웹 공개용 프로젝트 키 하나뿐**이며, 이는 브라우저에서 수집하려면 반드시 공개되어야 하는 값입니다. 테스트용 키 자리는 비어 있습니다. 위치: `shinip/js/track.js` 상단 상수 2개 (값은 이 보고서에 적지 않습니다) |

### 추가로 확인한 항목

| 항목 | 결과 |
|---|---|
| 기존 저장 데이터로 이어하기 | **통과.** 기존 저장 키(`remnant.present-01`, `remnant.present-01.saves`, `remnant.global`)의 이름·구조를 바꾸지 않았습니다. 분석용 표시는 저장 안의 `analytics_sent` 칸에만 추가했고, 그 밖의 값은 `remnant.track.*` 라는 **새 키**에만 둡니다. 기록 기능이 없던 옛 저장을 불러와도 지나간 이벤트를 소급 전송하지 않습니다 |
| Amplitude가 없는 상태에서 플레이 | **통과(모의 기준).** 로컬에서는 SDK 파일을 **아예 내려받지 않는** 모드로 동작하는데, 이 상태에서 랜딩부터 엔딩 2·3과 데모 종료까지 전부 정상 진행됐습니다. 전송 함수가 예외를 던져도 게임이 멈추지 않는 것, 저장소를 못 쓰는 상황에서도 터지지 않는 것을 자동 검사로 확인했습니다. **실제 광고 차단기가 Amplitude 요청을 막는 상황은 미검증**입니다 |
| 모바일 폭에서 CTA 전송 0건 | **통과.** 잠긴 플레이 버튼을 눌러도 `demo_cta_click` 이 0건이고 이동도 일어나지 않았습니다. 대신 `pc_notice_viewed`(reason=`narrow_viewport`)가 1건 기록됐습니다 |
| 자동 검사 | `node tests/logic.test.js` → **pass 1119 / fail 0** · `node tests/track.test.js` → **pass 203 / fail 0** |
| 배포 빌드 | `python release/build_release.py site` → 성공(파일 197개). `site/play/shinip/js/track.js` 포함 확인 |
| Windows 앱 준비 | `node desktop/scripts/stage.js` → 성공(페이지 4개 + `shinip/`, 글꼴 508개). 앱 번들 안에서도 전송 차단 조건이 그대로 들어 있음을 확인 |

---

## 6. 발견한 오류 및 수정 내용

### 작업 중 제가 만든 문제를 고친 것

| # | 문제 | 어떻게 고쳤나 |
|---|---|---|
| 1 | 새로고침할 때마다 `game_resume` 이 계속 나감 | 탭 단위로 "이 탭에서 처음 열었는가"를 기억하도록 하고, 처음이 아니면 복원이 아니라 `entry_type=reload` 로만 기록하도록 바꿈 |
| 2 | 허브에서 **원하지 않는 `game_load_failed`** 가 1건씩 기록됨 | 원인은 장식용 이미지 `images/intro.jpg` 의 404였습니다. 명세서가 "무응답을 모두 오류로 단정하지 말 것"을 요구하므로, **스크립트와 스타일시트 실패만** 오류로 세도록 좁혔습니다. 그림·소리·영상이 하나 빠진 것은 화면이 스스로 대체하므로 오류로 보지 않습니다. 수정 후 허브에서 재확인 → 0건 |
| 3 | 자료를 얻는 순간, `clue_acquired` 가 그 원인이 된 `material_part_read` **보다 먼저** 기록됨 | 조사·열람 기록을 상태 변경과 같은 자리 안에서 남기도록 순서를 바로잡았습니다. 조합(`clue_combo_attempted` ↔ `first_clue_combo_success`)도 같은 방식으로 수정 |
| 4 | [다른 경로로 조사하기]로 시작한 판에서 `game_start` 가 안 나감 | "이번에 막 시작한 판"인지를 호출하는 쪽에서 알려 주도록 바꿔, 시작 지점이 03이어도 새 판으로 인식하게 수정 |
| 5 | **예전 저장 칸을 불러오면** 그 칸에 적힌 "보냈다" 표시까지 함께 되감겨, 같은 회차에서 자료 획득이 두 번 기록될 수 있었음 | 회차 단위 "보냈다" 표시를 저장 칸 바깥(`remnant.track.sent`)에도 따로 두고, 같은 회차일 때만 합치도록 했습니다. 회차가 다르면(새 입사·다른 경로로 조사하기) 합치지 않습니다 |

### 명세서와 실제 게임이 어긋난 곳 (게임 동작을 우선함)

| # | 어긋난 내용 | 어떻게 처리했나 |
|---|---|---|
| A | 명세서는 CTA(플레이 버튼) 위치를 **topbar·hero·info 3곳**으로 봅니다. 그런데 현재 랜딩에는 **hero·info 2곳**뿐입니다 (결정 D121로 상단 플레이 탭이 제거됨) | **기존 게임·랜딩 동작을 우선**했습니다. `cta_location` 값은 실제로 존재하는 `hero`·`info` 두 가지만 나갑니다. 상단 탭이 다시 생기면 코드 수정 없이 `topbar` 가 자동으로 수집됩니다(버튼에 위치 표시만 붙이면 됩니다) |
| B | 명세서 4절은 자료 획득·조합에도 `elapsed_sec`(가능해진 뒤 걸린 시간)을 요구하는데, 5절 속성 표에는 그 항목이 없습니다 | 4절을 따라 `elapsed_sec` 을 **넣었습니다**. 가능 시점을 알 수 없으면 0으로 채우지 않고 속성 자체를 생략합니다 |
| C | 명세서 8번(이탈 추정)은 모든 진행 이벤트에서 활성 누적 초를 복원할 수 있어야 한다고 보는데, 5절 표에는 일부 이벤트에만 `active_sec_total` 이 적혀 있습니다 | 모든 게임 이벤트에 `playthrough_id`·`stage_id`와 함께 `active_sec_total` 을 **공통으로** 넣었습니다 |
| D | 명세서는 `logic.submitResume`, `analytics.firstClueKey`, `countHint` 등 함수 이름을 예시로 듭니다 | 명세서가 밝힌 대로 **참고용**으로 보고, 현재 코드의 같은 역할 함수에 연결했습니다 |

### 게임과 무관하게 발견한 점 (수정하지 않음)

- 배포 스크립트가 `images/intro.jpg`(허브 배경 사진)를 `site/` 로 복사하지 않습니다. 허브에는 "못 찾으면 HTML에 넣어 둔 같은 이미지로 대체"하는 장치가 이미 있어 **화면은 정상으로 보입니다.** 다만 허브를 열 때마다 헛된 요청이 한 번 발생합니다.
  이것은 이번 작업 범위 밖이고 배포 스크립트를 고쳐야 하는 일이라 **손대지 않았습니다.** 원하시면 `release/build_release.py` 에 복사 한 줄을 추가하겠습니다.

---

## 7. 미구현 또는 미검증 항목

| 항목 | 상태 | 이유와 확인 방법 |
|---|---|---|
| 실제 Amplitude 수신 확인 | **미검증** | 테스트용 프로젝트 키를 받지 못했고, 운영 프로젝트로는 테스트 데이터를 보내지 말라는 지시가 있었습니다. 지금은 보낼 내용만 화면 안에 기록하는 모의 모드로만 확인했습니다. **확인 방법**: Amplitude에 테스트용 프로젝트를 하나 만들고 그 키를 알려 주시면, `shinip/js/track.js` 의 테스트 키 자리에 넣어 즉시 실제 수신 확인을 진행하겠습니다 |
| 다른 주소(도메인)끼리의 사용자 연결 | **미구현** | 현재 배포는 랜딩과 게임이 같은 주소라 필요 없습니다. 나중에 랜딩만 다른 주소로 옮기면 필요해지는데, 운영 주소가 확정되지 않았고 "확인되지 않은 내용은 추측해서 구현하지 말라"는 지시가 있어 **남겨 두었습니다.** 필요해지면 Amplitude가 공식 지원하는 방식으로 20줄 안쪽에 추가할 수 있습니다 |
| 운영 도메인에서의 실측 | **미검증** | 배포하지 말라는 지시에 따라 배포 산출물(`site/`)을 **로컬 서버로 띄워** 확인했습니다. 파일 내용은 운영에 올라갈 것과 동일합니다. **확인 방법**: 배포 후 실제 주소에서 같은 경로를 한 번 따라가 보면 됩니다 |
| 광고 차단기가 Amplitude를 막는 상황 | **미검증** | 전송이 꺼진 상태(SDK를 아예 안 받는 모드)로는 전 구간 정상 플레이를 확인했고, 전송 함수가 실패해도 게임이 안 멈추는 것을 자동 검사로 확인했습니다. 다만 "실제 차단기를 켠 브라우저"로는 시험하지 못했습니다. **확인 방법**: uBlock Origin 등을 켠 브라우저로 한 판 플레이 |
| 빈 프로필 2개를 쓴 UTM 시나리오 실측 | **일부 미검증** | A1~A3·B1~B2는 **자동 검사**로 전부 확인했고, 브라우저에서는 A1(x/post_001)과 A2(itch.io/game_page)를 실측했습니다. "완전히 새 브라우저 프로필 2개"로는 돌리지 못했습니다. **확인 방법**: 시크릿 창 2개로 표의 순서대로 진입 |
| `topbar` CTA 위치 | **미해당** | 6절 A 참고. 현재 랜딩에 해당 버튼이 없습니다 |

---

## 8. 추가로 필요한 Amplitude 관리자 설정

개발 쪽에서 할 수 있는 일은 끝났습니다. 아래는 **Amplitude 화면에서** 해 주셔야 하는 일입니다.

1. **테스트용 프로젝트 만들기 (가장 먼저)**
   개발자·파트너 테스트가 실제 지표에 섞이지 않게 하려면 테스트 전용 프로젝트가 필요합니다. 만든 뒤 그 프로젝트의 **API Key(웹 공개용)** 만 알려 주세요. **Secret Key는 절대 보내지 마세요.**

2. **운영 지표의 기본 필터 정하기**
   모든 이벤트에 `environment` 와 `traffic_type` 이 붙습니다.
   공식 지표는 반드시 **`environment = production` 그리고 `traffic_type = player`** 로 걸러 주세요. 이 조합만이 실제 플레이어입니다.

3. **내부 인원 표시 방법 안내**
   개발자·파트너가 자기 브라우저에서 아래를 한 번 실행하면, 그 브라우저의 기록은 `traffic_type` 이 바뀌어 운영 지표에서 빠집니다.
   ```
   localStorage.setItem('remnant.track.traffic', 'developer')   // 또는 'partner'
   ```

4. **사용자 속성 확인**
   `first_source`/`first_medium`/`first_campaign`/`first_content`, `last_*` 4개, `highest_stage_case01`(가장 멀리 간 단계), `endings_seen_case01`(본 엔딩 목록)이 들어옵니다. 필요하면 차트에서 쓰기 좋게 표시 이름을 붙여 주세요.

5. **UTM 자동 수집과 충돌 점검**
   Amplitude SDK에는 유입을 자동으로 기록하는 기능이 있습니다. 이번 구현은 **직접 읽은 UTM**을 쓰므로, 자동 기록 값이 이 값을 덮어쓰지 않는지 프로젝트 설정에서 한 번 확인해 주세요.

6. **(권장) 핵심 지표 차트 미리 만들기**
   `landing_view` → `demo_cta_click` → `hub_view` → `game_start` → `demo_ending_reached` 를 순서대로 놓은 깔때기(퍼널) 차트 하나면 유입부터 완주까지가 한눈에 보입니다.

---

## 9. 실제 배포에 포함해야 하는 파일

배포는 `python release/build_release.py site` 한 줄이면 됩니다. 아래 파일이 자동으로 `site/` 에 담깁니다.

**반드시 포함 (분석 관련)**

| 파일 | 배포 후 위치 |
|---|---|
| `shinip/js/track.js` | `site/play/shinip/js/track.js` |
| `shinip/js/analytics.js` | `site/play/shinip/js/analytics.js` |
| `landing/analytics.js` | `site/analytics.js` |
| `shinip/index.html` (캐시 번호 `?v=38`) | `site/play/shinip/index.html` |
| `index (1).html` (허브) | `site/play/index.html` |
| `shinip_demo_complete.html` | `site/play/shinip_demo_complete.html` |
| `landing/index.html` | `site/index.html` |

그 밖에 `shinip/js/*.js`(수정한 5개 포함), `shinip/data/*`, `shinip/assets/*`, `loading.html`, `first-launch-notice-terminal.html` 이 함께 들어갑니다.

**배포에서 제외해야 하는 것**

| 파일·폴더 | 이유 |
|---|---|
| `tests/` | 개발용 검사. 웹에 올릴 필요 없음 (배포 스크립트가 이미 제외) |
| `desktop/` | Windows 앱 전용 (배포 스크립트가 이미 제외) |
| `case 01/*.md` | 설정 문서. 정답이 들어 있으므로 **절대 웹에 올리면 안 됩니다** |
| `CASE01_Claude_Amplitude_FINAL.md`, 이 보고서 | 내부 문서 |
| `웹툰/`, `인트라넷 UI/`, `직원/`, `엔딩/` 등 원본 자료 폴더 | 저장소 밖 자료 (`.gitignore` 로 이미 제외) |

**Windows 앱(EXE)은 다시 만들 필요가 없습니다.** 앱에서는 분석이 완전히 꺼지도록 되어 있어 동작이 전과 똑같습니다. 다른 이유로 앱을 다시 만들더라도 분석 코드는 켜지지 않습니다.

---

## 10. 배포 후 마케팅 담당자가 확인할 사항

### 배포 직후 10분 안에 (한 번만)

1. **데이터가 들어오는지 확인**
   운영 주소를 열고 Amplitude의 실시간 화면(User Look-Up 또는 Events)에서 `landing_view` 가 뜨는지 봅니다. 안 뜨면 광고 차단기를 끄고 다시 시도해 보세요.

2. **UTM이 제대로 붙는지 확인**
   `운영주소/?utm_source=x&utm_medium=social&utm_campaign=case01_demo&utm_content=test_001`
   로 들어가서 `landing_view` 의 `utm_content` 가 `test_001` 인지 확인합니다.

3. **끝까지 이어지는지 확인**
   같은 창에서 [브라우저로 플레이]를 눌러 허브까지 간 뒤, `hub_view` 의 `utm_content` 가 여전히 `test_001` 이고 `entry_source` 가 `landing_cta` 인지 확인합니다. 여기까지 되면 유입 추적은 정상입니다.

4. **테스트 흔적 지우기**
   위 확인은 `traffic_type` 이 `player` 로 잡힙니다. 지표를 깨끗이 두려면 확인 전에 8절 3번의 한 줄을 실행해 두시거나, 나중에 `utm_content = test_001` 을 차트에서 빼 주세요.

### 새 게시물을 올릴 때마다

**링크만 만들면 됩니다. 개발 작업은 필요 없습니다.**

```
운영주소/?utm_source=<채널>&utm_medium=<종류>&utm_campaign=<캠페인>&utm_content=<게시물>
```

권장 표기 (소문자, 영문·숫자·밑줄만)

| 자리 | 예시 | 설명 |
|---|---|---|
| `utm_source` | `x`, `itch_io`, `threads` | 어느 서비스에서 왔는지 |
| `utm_medium` | `social`, `referral`, `paid` | 유입 종류 |
| `utm_campaign` | `case01_demo`, `case02_teaser` | 어떤 홍보인지 |
| `utm_content` | `post_001`, `post_042`, `profile` | **게시물 하나하나를 구분하는 값** |

`utm_content` 를 게시물마다 다르게 주면, 어느 게시물이 가장 많이 플레이로 이어졌는지 Amplitude에서 바로 비교할 수 있습니다. 점(`.`)이나 대문자를 써도 자동으로 다듬어집니다(`itch.io` → `itch_io`).

### 주마다 볼 만한 것

| 보고 싶은 것 | 이벤트 |
|---|---|
| 게시물별 유입 → 플레이 전환 | `landing_view` → `demo_cta_click` → `game_start` (`utm_content` 로 쪼개기) |
| 플레이 버튼이 눈에 띄는지 | `demo_cta_impression` 대비 `demo_cta_click` 비율, `cta_location` 별 비교 |
| 모바일 수요 | `pc_notice_viewed` 건수 |
| 어디서 그만두는지 | `stage_entered` 를 `stage_id`(01~07)로 쪼개기 |
| 완주율 | `game_start` 대비 `demo_ending_reached` |
| 엔딩 분포와 재도전 | `ending_result_viewed` 의 `ending_id` · `is_new_ending`, `choice_retry_started` |
| 막히는 지점 | `hint_opened`·`hint_delivered` 의 `hint_key`, `clue_combo_attempted` 의 `result` |
| 실제로 얼마나 오래 하는지 | `active_time_checkpoint` 의 `active_sec_total` 최댓값 (회차별) |

> **주의**: 지표를 볼 때는 항상 `environment = production` + `traffic_type = player` 필터를 먼저 걸어 주세요. 그러지 않으면 개발·테스트 기록이 섞입니다.

---

## 부록 — 직접 돌려 볼 수 있는 명령

프로젝트 폴더에서 실행합니다.

| 목적 | 명령 | 이번 결과 |
|---|---|---|
| 게임 규칙·저장·금지 문자열 검사 | `node tests/logic.test.js` | pass 1119 / fail 0 |
| 분석 기능 검사 | `node tests/track.test.js` | pass 203 / fail 0 |
| 배포 폴더 만들기 | `python release/build_release.py site` | 파일 197개 |
| Windows 앱 재료 준비 | `node desktop/scripts/stage.js` | 성공 |
| 로컬에서 직접 확인 | `python -m http.server 8000 --directory site` 실행 후 `http://127.0.0.1:8000/` 열기 | — |

로컬에서는 전송이 꺼진 모의 모드로 동작합니다. 브라우저 개발자 도구 콘솔에서 `RTRACK.log` 를 치면 **보냈을 내용**이 순서대로 보입니다. 실제로는 아무 데도 전송되지 않습니다.
