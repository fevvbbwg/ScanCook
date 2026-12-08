# ScanCook

> **오늘 만들 요리가 내일 냉장고와 장보기 목록을 어떻게 바꾸는지 보여주는 앱**

React Native 앱과 Spring Boot API로 재료 등록, 영수증 검토, 장보기 계획, 조리 후 재고 정리를 연결했습니다. 대표 기능 **냉장고 미래 보기**는 두 요리의 순서를 비교하고, 실제 구매와 사용량이 들어오면 남은 계획을 다시 계산합니다.

[18초 에뮬레이터 시연](docs/assets/flagship/demo.mp4) · [대표 기능 설계와 구현 상태](docs/SCANCOOK_FLAGSHIP_BUILD_SPEC.md) · [전체 사용 흐름](docs/PROJECT_DESIGN_SPEC.md)

## 숫자 하나로 따라가는 사용 흐름

**간장 40ml → 영수증 확인 +500ml → 실제 조리 −35ml = 현재 505ml → 내일 요리 후 예상 485ml.** 영수증의 `1병`은 내용량을 확인하기 전까지 `ml`로 환산하지 않습니다. 두 날짜의 계획은 재고와 소비기한을 각각 계산하며, 장보기 목록에 적힌 양을 두 요리에 중복 배정하지 않습니다.

| ① 두 요리의 순서 비교 | ② 포장 내용량 확인 |
| --- | --- |
| <img src="docs/assets/flagship/compare.png" alt="오늘과 내일 요리 순서에 따른 재고와 장보기 비교" width="320" /> | <img src="docs/assets/flagship/receipt-proof.png" alt="간장 한 병의 내용량을 500ml로 확인한 기록" width="320" /> |
| 두부 300g의 소비기한과 남은 간장에 따라 필요한 장보기가 달라집니다. | 확인한 품목만 실제 재고에 반영하고, 원본 영수증 사진은 서버에 보관하지 않습니다. |

| ③ 실제 사용량 기록 | ④ 다음 요리 다시 계산 |
| --- | --- |
| <img src="docs/assets/flagship/movement-ledger.png" alt="간장 직접 등록, 영수증 구매, 요리 사용의 재고 변화" width="320" /> | <img src="docs/assets/flagship/tomorrow.png" alt="현재 간장 505ml와 다음 요리 후 예상 485ml" width="320" /> |
| 제안된 30ml 대신 35ml를 쓰면 재고 차감과 계획 완료를 한 요청으로 처리합니다. | 확정 재고 505ml와 아직 차감하지 않은 미래 예상 485ml를 구분해 보여줍니다. |

화면은 Android 에뮬레이터의 로컬 테스트 계정에서 촬영했습니다. [시연 영상](docs/assets/flagship/demo.mp4)에서 연결된 흐름을 볼 수 있습니다.

## 왜 이 계산을 신뢰할 수 있나

```mermaid
flowchart LR
  A[실제 재고·소비기한] --> B[오늘·내일 A/B 비교]
  B --> C[두 날짜 계획 저장]
  D[영수증 내용량 확인] --> E[실제 재고 +500ml]
  E --> F[실제 조리 −35ml]
  C --> F
  F --> G[남은 요리 재계산]
  G --> H[변화 기록과 예상량 검산]
```

- [계산 엔진](backend/src/main/java/org/example/backend/Service/MealPreviewService.java)은 소비기한이 빠른 재고 행부터 날짜순으로 가상 배정합니다. 미리보기는 재고를 바꾸지 않습니다.
- [계획 저장](backend/src/main/java/org/example/backend/Service/MealPlanService.java)은 최신 재고로 다시 계산하고, 비교 시점과 달라졌으면 저장을 거절합니다. 같은 요청의 재전송도 두 계획을 중복 생성하지 않습니다.
- [영수증 확정](backend/src/main/java/org/example/backend/Service/ReceiptImportService.java)과 [조리 완료](backend/src/main/java/org/example/backend/Controller/IngredientController.java)는 수량 변경과 [재고 변화 기록](backend/src/main/java/org/example/backend/Service/InventoryLedger.java)을 같은 트랜잭션에 남깁니다.
- [통합 테스트](backend/src/test/java/org/example/backend/PortfolioFlowTests.java)의 `receiptAndActualCookingRecalculateNextDayWithTraceableAmounts`가 **40 → 540 → 505 → 예상 485ml**와 근거 행을 API·DB에서 검증합니다.

```powershell
cd backend
.\gradlew.bat test --tests org.example.backend.PortfolioFlowTests.receiptAndActualCookingRecalculateNextDayWithTraceableAmounts
```

[계산 엔진](backend/src/main/java/org/example/backend/Service/MealPreviewService.java) · [계획 저장](backend/src/main/java/org/example/backend/Service/MealPlanService.java) · [재고 변화 기록](backend/src/main/java/org/example/backend/Service/InventoryLedger.java) · [앱 타임라인](src/screen/Main/MealTimelineScreen.js)

로컬 서버를 실행한 뒤 `backend`에서 `.\demo-flagship.ps1`을 실행하면 **실행 당일 서울 날짜**로 별도 시연 계정을 만듭니다. 출력된 계정으로 앱에 로그인해 두부조림과 간장계란밥을 각각 2인분 선택하면 A/B 비교를 재현할 수 있습니다. 스크립트는 로컬 서버(`127.0.0.1:8082`)에만 데이터를 만듭니다.

## 주요 기능

| 영역 | 사용 흐름 |
| --- | --- |
| 계정 | 일반 회원가입과 로그인, 카카오 로그인, 세션 복원, 프로필 수정, 복구 코드로 비밀번호 재설정 |
| 식재료 | 직접 입력, 바코드 상품 조회, 영수증 OCR 후보 검토 후 등록 |
| 냉장고 | 수량과 단위, 소비기한, 분류 확인 및 수정, 같은 재료의 수량 합치기 |
| 레시피 | 보유 재료를 선택해 키워드 기반 추천, 보유·부족 재료 확인, 개인 레시피 작성·수정·삭제 |
| AI 레시피 재구성 | 검토된 공개 레시피 5개에서 냉장고 재료에 맞는 대체안·조리 순서를 제안하고 저장 |
| 장보기 | 부족 재료 일괄 담기, 검색·수량·분류·메모 관리, 구매 진행률, 구매 후 냉장고 등록과 완료 기록 정리 |
| 요리 후 | 실제 사용한 냉장고 재료와 수량을 선택해 일괄 차감 |
| 냉장고 미래 보기 | 두 요리 순서 비교, 날짜별 계획 저장, 영수증·조리 반영 후 남은 재고 예상과 변화 기록 확인 |

영수증 OCR 결과와 외부 바코드 상품 정보는 저장 전 사용자가 확인합니다. 레시피 추천은 **키워드 기반**이며, 재료의 필요량까지 검증하는 완성도 판정은 제공하지 않습니다.

## 기술 구성

- 앱: React Native 0.81, React Navigation, Android/iOS
- 서버: Java 17, Spring Boot 3.5, Spring Data JPA
- 데이터베이스: 로컬 실행용 H2 파일 DB, 기존 서버 운영용 MariaDB
- 기기 기능: 카메라 바코드 스캔, 사진 선택, 한국어 ML Kit OCR
- 인증: 서버 검증 토큰, PBKDF2 비밀번호 해시, 카카오 액세스 토큰 서버 검증

## 로컬 실행

Node.js 20 이상과 Java 17이 필요합니다. Android 실행에는 Android SDK와 에뮬레이터 또는 연결된 기기가 필요합니다.

1. 서버를 로컬 프로필로 실행합니다.

```powershell
cd backend
.\gradlew.bat bootRun --args='--spring.profiles.active=local'
```

로컬 API는 `http://localhost:8082`에서 실행되고 H2 데이터는 `backend/data/`에 저장됩니다.

AI 레시피 재구성을 로컬 모델로 사용하려면 Ollama와 `qwen3:4b-instruct` 모델을 설치한 뒤 `backend`에서 `./run-local-ollama.ps1`을 실행합니다. 이 스크립트는 Ollama 서버를 확인하고 로컬 API를 실행합니다. OpenAI 제공자를 사용하려면 `./run-local-ai.ps1`로 서버를 실행하고 표시되지 않는 프롬프트에 API 키를 입력합니다. 지원 레시피와 검증 결과는 [AI 구현 현황](docs/AI_RECIPE_ADAPTATION_IMPLEMENTATION.md)에 기록했습니다.

2. 별도 터미널에서 앱을 실행합니다.

```powershell
npm install
npm start
npm run android
```

Android 에뮬레이터의 API 주소는 `src/config.js`에서 `10.0.2.2:8082`로 설정되어 있습니다. 실기기에서는 컴퓨터와 같은 네트워크의 서버 주소로 변경해야 합니다. iOS 시뮬레이터는 `localhost:8082`를 사용합니다. Android 디버그만 HTTP를 허용하고 릴리스는 HTTP를 차단하므로, 배포 전에는 `src/config.js`에 공개 HTTPS API 주소를 설정해야 합니다.

3. 서버 통합 테스트:

```powershell
cd backend
.\gradlew.bat test
```

테스트는 별도의 메모리 DB에서 계정·접근 권한, 식재료 등록·동시 차감·원자적 차감, 영수증 순서 변경·동시 재시도·본문 변경, 레시피 페이지 순서·입력 상한, 개인 레시피, 비밀번호 복구 경합, 로그아웃을 검증합니다.

## 기존 MariaDB 데이터베이스

기본 서버 프로필에는 `SCANCOOK_DB_URL`, `SCANCOOK_DB_USER`, `SCANCOOK_DB_PASSWORD`, `SCANCOOK_AUTH_SECRET` 환경 변수가 필요합니다. 인증 키는 32자 이상으로 설정합니다. 기본 프로필은 스키마 자동 변경을 하지 않습니다. 기존 DB에서 업그레이드할 때 `backend/src/main/resources/db/manual/`의 SQL을 확인하고 다음 순서로 한 번씩 적용합니다.

1. `ingredient_quantity.sql`
2. `ingredient_note.sql`
3. `ingredient_unit.sql`
4. `user_auth.sql`
5. `scanned_barcode.sql` (기존 `scanned_barcode` 테이블이 없는 경우)
6. `portfolio_features.sql`
7. `recipe_content_history.sql`
8. `shopping_list.sql`

장보기 목록 v1 테이블을 이미 만든 환경만 `shopping_list_v2.sql`을 추가로 한 번 적용합니다. 새 환경은 `shopping_list.sql`만 적용합니다. 새 장보기 계획·회차와 상온 보관 필드는 모든 환경에서 `shopping_list_v3.sql`을 한 번 적용합니다. 직접 등록·수량 증가·조리 차감의 중복 요청 방지를 위해 `ingredient_mutation.sql`도 적용합니다.

AI 레시피 재구성을 사용하려면 `recipe_adaptation.sql`도 적용합니다. 운영 기본 제공자인 OpenAI를 사용한다면 서버에 `SCANCOOK_OPENAI_API_KEY`를 설정합니다. 현재 지원 레시피와 제한은 [구현 현황](docs/AI_RECIPE_ADAPTATION_IMPLEMENTATION.md)에 정리했습니다.

두 요리 비교 계획을 사용하려면 `meal_preview.sql`을 `shopping_list_v3.sql` 뒤에 적용합니다. 이어서 `inventory_timeline.sql`을 적용해야 재고 변화 기록과 영수증 확정 품목을 저장할 수 있습니다. 기존 재고는 이 마이그레이션에서 한 번 `BASELINE`으로 기록됩니다.

릴리스 앱 번들을 만들 때 `SCANCOOK_API_BASE_URL`에 공개 HTTPS 서버 주소를 설정합니다. 예: PowerShell에서 `$env:SCANCOOK_API_BASE_URL='https://api.example.com'`을 설정한 뒤 Android/iOS 릴리스 빌드를 실행합니다. 빌드 환경에 이 값이 없으면 앱이 시작할 때 설정 오류를 표시합니다. 개발 빌드는 기본적으로 기존 에뮬레이터 주소를 사용하며, 실기기에서 개발할 때는 같은 환경 변수에 개발 PC의 LAN 주소를 지정할 수 있습니다.

이미 적용된 컬럼은 중복 실행하지 마세요. 마이그레이션 전 DB 백업이 필요합니다.

## 설계와 검증

- [대표 기능 개발 설계서: 냉장고 미래 보기·실제 구매·조리 검산](docs/SCANCOOK_FLAGSHIP_BUILD_SPEC.md)

<details>
<summary>기존 설계·구현·검증 문서 펼치기</summary>

- [대표 기능 재구상: 살아 있는 냉장고 타임라인과 면접 시연 장면](docs/FLAGSHIP_KITCHEN_TIMELINE_CONCEPT.md)
- [냉장고 미래 보기 통합 설계서 v2: 코드 검토·사용 흐름·구현 기준](docs/WHAT_IF_KITCHEN_SIMULATOR_V2.md)
- [면접 대표 기능 2안: 내일 냉장고까지 계산하는 요리 시뮬레이터](docs/WHAT_IF_KITCHEN_SIMULATOR_PROPOSAL.md)
- [면접 대표 기능 제안서: 영수증 한 장에서 남은 재고까지](docs/INTERVIEW_STANDOUT_FEATURE_PROPOSAL.md)
- [ScanCook 제품·기능 구체화 v5: 현재 동작, 상태 흐름, 우선 개선 기준](docs/PROJECT_CONCRETIZATION_V5.md)
- [프로젝트 구체화 설계서 v4: 제품 흐름과 개발 기준](docs/PROJECT_CONCRETIZATION_V4.md)
- [ScanCook 통합 설계서 · 현재 구현 기준](docs/SCANCOOK_CURRENT_DESIGN.md)
- [냉장고 맞춤 AI 레시피 재구성 설계서](docs/AI_RECIPE_ADAPTATION_SPEC.md)
- [AI 레시피 재구성 구현 현황](docs/AI_RECIPE_ADAPTATION_IMPLEMENTATION.md)
- [AI 레시피 재구성 고도화 실행 설계](docs/AI_RECIPE_ADAPTATION_UPGRADE_PLAN.md)
- [AI 식재료 이해·요리 계획 기능 설계서](docs/AI_INGREDIENT_INTELLIGENCE_SPEC.md)
- [ScanCook 전체 프로젝트 설계서 v2: 흐름과 상태 상세](docs/PROJECT_DESIGN_SPEC.md)
- [장보기 기능 설계서 v3: 장보기에서 요리 선택](docs/SHOPPING_LIST_FUNCTIONAL_SPEC_V3.md)
- [포트폴리오 사례 정리](docs/PORTFOLIO_CASE_STUDY.md)
- [제품 설계와 최초 단점 분석](docs/PROJECT_DESIGN_REVIEW.md)
- [상세 제품 설계 보완](docs/PRODUCT_SPEC_V2.md)
- [실제 앱 점검 기반 프로젝트 구체화 v3](docs/PROJECT_CONCRETIZATION_V3.md)
- [현재 구현 상태와 사용 흐름](docs/IMPLEMENTATION_STATUS.md)
- [사용 흐름 점검](docs/USER_FLOW_AUDIT.md)
- [현재 API 계약과 인증 범위](docs/API_CONTRACT.md)
- [장보기 목록 기능 설계서](docs/SHOPPING_LIST_FEATURE_SPEC.md)
- [장보기 목록 사용자 기능 설계서](docs/SHOPPING_LIST_FUNCTIONAL_SPEC.md)
- [장보기 목록 v2 상세 설계서](docs/SHOPPING_LIST_V2_DESIGN.md)
- [보안·운영 설계와 공개 전 체크](docs/SECURITY_AND_OPERATIONS.md)
- [릴리스 수용·QA 시나리오](docs/QA_ACCEPTANCE_MATRIX.md)
- [초기 제품 명세 (2026-11-14 기준선)](docs/PRODUCT_SPEC.md)

</details>

현재 저장소의 로컬 프로필은 기능 시연용입니다. 실기기 카메라·OCR·카카오 로그인, 배포 서버 연결과 운영 보안 설정은 해당 환경에서 별도 검증해야 합니다.

## 공개 전 남은 한계

- 레시피 추천은 재료명 키워드 매칭이며, 분량·단위·대체 재료를 계산하지 않습니다.
- 영수증 OCR은 기기 내 규칙 기반 후보 추출입니다. 저장 전 사용자가 확인해야 하며, 매장별 인식률을 검증하지 않았습니다.
- 로컬 H2 테스트는 MariaDB 배포 검증이 아닙니다. 운영 DB 마이그레이션과 백업 복구를 복제 환경에서 확인해야 합니다.
- 앱 토큰은 현재 AsyncStorage에 저장되며 운영 배포에는 Keychain/Keystore 이전, HTTPS와 계정 요청 제한이 필요합니다.
- Android 릴리스는 평문 HTTP를 차단합니다. 현재 고정 개발 주소를 공개 HTTPS API 주소로 바꾸기 전까지 배포 앱은 서버에 연결되지 않습니다.
- Kakao 콜백과 카메라·사진 권한은 실제 Android/iOS 기기에서 검증하지 않았습니다.

세부 항목과 완료 기준은 [보안·운영 체크리스트](docs/SECURITY_AND_OPERATIONS.md)와 [QA 수용 시나리오](docs/QA_ACCEPTANCE_MATRIX.md)에 있습니다.
