# ScanCook

![ScanCook: 요리 순서에 따라 달라지는 재고와 장보기 계획](screenshots/portfolio-cover.svg)

<p align="center">
  <strong>두부조림을 오늘 할까, 간장계란밥을 오늘 할까?</strong><br />
  순서를 바꿔 보고, 내일 부족해질 재료를 장보기 목록에 반영하세요.
</p>

| 순서 A · 오늘 두부조림 | 순서 B · 오늘 간장계란밥 |
| --- | --- |
| 소비기한이 오늘까지인 두부 300g을 사용 → **새 목록 추가 0종** | 두부조림을 내일로 미룸 → **두부 300g 추가 1종** |

같은 냉장고와 두 레시피인데 결과가 달라집니다. [실제 Android 앱의 13초 녹화](https://fevvbbwg.github.io/ScanCook/#actual-demo)에서 순서를 바꾸는 순간을 볼 수 있습니다. [직접 바꿔 보는 비교 화면](https://fevvbbwg.github.io/ScanCook/#order-demo)은 2026-12-08 로컬 앱에서 확인한 수치를 사용합니다.

<p align="center">
  <img src="screenshots/compare-live.png" width="320" alt="두 요리의 순서를 비교하고 부족한 재료를 확인하는 화면" />
  &nbsp;&nbsp;
  <img src="screenshots/plan-list.png" width="320" alt="비교 결과를 날짜별 요리 계획과 장보기 목록으로 저장한 화면" />
</p>

<p align="center">
  <strong>01 · 순서를 바꿔 비교</strong>　→　<strong>02 · 필요한 재료 확인</strong>　→　<strong>03 · 이틀 계획에 저장</strong><br />
  <a href="https://fevvbbwg.github.io/ScanCook/#actual-demo">실제 앱 13초 녹화 보기</a> ·
  <a href="https://fevvbbwg.github.io/ScanCook/#order-demo">요리 순서 직접 바꿔 보기</a> ·
  <a href="TECHNICAL_NOTES.md">기술 설계와 구현 보기</a>
</p>

재료를 기록하고 레시피를 찾는 데서 끝나지 않습니다. **두 요리의 순서를 바꾸면 어떤 재료가 부족해지는지** 비교하고, 영수증으로 확인한 구매량과 실제 조리량을 반영해 다음 요리의 예상 재고를 다시 계산합니다.

냉장고 재고 기준 이틀 식단 시뮬레이션 · React Native · Spring Boot · Android 에뮬레이터 시연

## 가장 먼저 보여주고 싶은 숫자

```text
간장 40ml 등록
영수증 1병의 내용량을 사용자가 확인  +500ml
두부조림에서 실제 사용                −35ml
────────────────────────────────────────
지금 냉장고                         505ml
내일 간장계란밥에 쓸 예정            −20ml
내일 조리 후 예상                   485ml
```

`1병`을 곧바로 `500ml`로 간주하지 않습니다. 포장 내용량을 확인하기 전에는 장보기의 `간장 10ml`와도 맞추지 않습니다. 확정 재고 **505ml**와 아직 차감하지 않은 예상 **485ml**는 화면과 데이터에서 분리합니다.

## 앱에서 실제로 따라간 흐름

| 홈에서 시작 | 냉장고 재고 확인 |
| --- | --- |
| <img src="screenshots/home.png" width="320" alt="ScanCook 홈과 레시피 진입" /> | <img src="screenshots/fridge.png" width="320" alt="소비기한 임박 재료와 등록 방법을 보여주는 냉장고" /> |
| 레시피 추천, 냉장고, 영수증 등록으로 이어지는 출발점입니다. | 소비기한이 임박한 두부 300g과 직접·바코드·영수증 등록 흐름을 확인합니다. |

| 01. 포장 내용량 확인 | 02. 실제 조리량 기록 |
| --- | --- |
| <img src="screenshots/receipt-proof.png" width="320" alt="간장 한 병을 500ml로 확인한 기록" /> | <img src="screenshots/movement-ledger.png" width="320" alt="40ml 등록, 500ml 구매, 35ml 사용 기록" /> |
| 영수증의 후보를 검토한 뒤 `500ml/병`을 확인합니다. 확정한 품목과 내용량만 저장합니다. | 계획한 30ml 대신 35ml를 쓰면 재고 차감과 계획 완료를 함께 기록합니다. 변화 이력에서 출처를 확인합니다. |

| 03. 다음 요리 재계산 |
| --- |
| <img src="screenshots/tomorrow.png" width="320" alt="현재 간장 505ml와 다음 요리 후 예상 485ml" /> |
| 다음 요리에 20ml를 배정하면 485ml가 남습니다. 확정 재고 505ml와 미래 예상 485ml를 구분합니다. |

화면은 Android 에뮬레이터의 로컬 테스트 계정에서 촬영했습니다. 오늘·내일 비교와 날짜별 저장 화면은 2026-12-08 실행에서 다시 촬영했습니다. 재고 변화와 485ml 예상 장면은 앞선 시연 실행 화면이며 모두 개발용 테스트 데이터입니다.

## 한 번의 요리가 끝날 때까지

```mermaid
flowchart LR
  A[냉장고 재료 등록] --> B[두 요리의 순서 비교]
  B --> C[이틀 계획 저장]
  C --> D[영수증 후보·내용량 확인]
  D --> E[구매량을 실제 재고에 반영]
  E --> F[조리한 재료·양 확인]
  F --> G[재고 차감과 계획 완료]
  G --> H[다음 요리와 장보기 재계산]
```

냉장고 재료는 **직접 입력·바코드 조회·영수증 OCR 후보 검토**로 등록할 수 있습니다. 레시피를 고르면 부족한 재료를 장보기에 담고, 구매 후 냉장고에 옮깁니다. 카메라를 사용할 수 없을 때는 사진 선택이나 직접 입력으로 이어지도록 구성했습니다.

## 구현에서 신경 쓴 네 가지

| 문제 | 구현한 판단 | 확인할 코드 |
| --- | --- | --- |
| 두 요리가 같은 재고를 두 번 쓰는 문제 | 조리 날짜와 소비기한 순으로 재고 행을 가상 배정하고 수동 장보기 수량도 날짜순으로 한 번만 사용 | [A/B 계산](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/MealPreviewService.java) |
| 비교 뒤 재고가 바뀌는 문제 | 저장할 때 최신 상태로 재계산하고 상태 지문이 다르면 재확인 요청 | [이틀 계획 저장](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/MealPlanService.java) |
| 요청을 다시 보냈을 때 재고가 중복 변경되는 문제 | 영수증과 조리 요청에 멱등 키를 적용하고 재고·계획·변화 기록을 트랜잭션으로 처리 | [통합 시나리오](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/test/java/org/example/backend/PortfolioFlowTests.java) |
| 결과 숫자를 믿기 어려운 문제 | 실제 입출고는 재고 변화 기록에 남기고 미래 사용량은 별도의 예상으로 표시 | [재고 원장](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/InventoryLedger.java) |

**AI 레시피 재구성**도 별도 기능으로 있습니다. 검토한 레시피를 냉장고 재료에 맞춰 바꾸는 제안을 만들지만, 위 재고·장보기 계산은 재현 가능한 규칙 기반 엔진이 맡습니다. AI가 생성한 문장만으로 재고를 바꾸지 않습니다.

## 재현과 검증

백엔드의 기본 설정은 MariaDB입니다. 로컬 H2 시연에는 `local` 프로필을 사용합니다. `backend` 폴더에서 `.\gradlew.bat bootRun --args="--spring.profiles.active=local"`로 서버를 실행하면 H2 파일 DB와 8082 포트를 사용합니다. [로컬 설정](backend/src/main/resources/application-local.properties)을 참고하세요.

로컬 서버에서 [시연 계정 생성 스크립트](https://github.com/fevvbbwg/ScanCook/blob/main/backend/demo-flagship.ps1)를 실행하면 **실행 당일 서울 날짜**로 분리된 테스트 계정과 재고를 만듭니다. 앱에 로그인해 두부조림·간장계란밥을 각각 2인분 선택하면 순서 비교를 재현할 수 있습니다.

```powershell
cd backend
.\gradlew.bat test
```

프런트에는 Node.js 22 이상이 필요합니다. 보안 수정 버전과 Metro의 이미지 읽기 호환 패치는 `npm ci` 과정에서 적용됩니다. Metro 또는 관련 의존성을 갱신할 때 패치 적용과 Android 번들을 다시 확인해야 합니다.

프런트 검증은 저장소 루트에서 실행합니다.

```powershell
npm run lint
npm test -- --runInBand
```

2027-01-01 확인: 백엔드 테스트 **21건**, 프런트 Jest **11건**, ESLint 통과, npm 감사 **취약점 0건**입니다. 스캐너 이벤트 성공·상품 연결, 중복 인식 차단, 재스캔, 조회 실패 시 직접 입력 전환을 Jest로 검사했습니다. Android API 36 에뮬레이터에서 권한 허용·카메라 미리보기·다시 스캔·뒤로가기를 확인했습니다. 실제 상품 바코드 인식은 확인하지 않았습니다. 앞서 에뮬레이터에서 로그인·냉장고·장보기·추천 흐름을 확인했고 두부조림 이미지 응답도 검증했습니다. [40→540→505→485ml 통합 테스트](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/test/java/org/example/backend/PortfolioFlowTests.java)는 화면 수치와 연결되는 API·DB 근거를 검사합니다.

## 검증 범위

에뮬레이터와 로컬 H2에서 대표 흐름을 확인했습니다. 로컬 프로필에서 `SCANCOOK_AUTH_SECRET`을 설정하지 않으면 서버 재시작 때 개발용 인증 키가 바뀌어 저장된 앱 세션은 다시 로그인해야 합니다. 배포 프로필에는 32자 이상의 고정 비밀 키가 필요합니다. **실기기 카메라·OCR·카카오 로그인, MariaDB 마이그레이션, 실제 AI 생성 결과와 사용자 사용성**은 아직 검증하지 않았습니다. 화면 수치는 개발용 테스트 데이터이며 시간 절약이나 음식물 쓰레기 감소 성과를 측정한 수치는 아닙니다.

[프로젝트 전체 설계와 구현 상태](https://github.com/fevvbbwg/ScanCook/blob/main/docs/SCANCOOK_FLAGSHIP_BUILD_SPEC.md) · [소스 저장소](https://github.com/fevvbbwg/ScanCook)
