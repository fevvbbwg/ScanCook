# ScanCook 기술 노트

이 문서는 [ScanCook 소스 저장소](https://github.com/fevvbbwg/ScanCook)의 코드와 통합 테스트를 따라갈 수 있게 포트폴리오용으로 요약했습니다.

## 역할과 사용자 흐름

ScanCook은 식재료를 등록하고, 보유 재료로 요리를 찾고, 필요한 재료를 장보기 목록에 담은 뒤, 실제 사용량을 반영하는 앱입니다. 대표 기능인 **냉장고 미래 보기**는 오늘·내일의 두 요리를 비교해 재고 배정과 부족 품목이 순서에 따라 어떻게 달라지는지 보여줍니다.

```mermaid
flowchart LR
  A[재료 등록] --> B[오늘·내일 요리 선택]
  B --> C[A/B 순서 비교]
  C --> D[계획·장보기 저장]
  D --> E[영수증 상품·포장량 확인]
  E --> F[구매량을 재고로 등록]
  F --> G[실제 조리 재료·사용량 확인]
  G --> H[재고 차감과 계획 완료]
  H --> I[남은 요리 재계산]
```

| 사용자의 질문 | 화면에서 보여주는 근거 |
| --- | --- |
| 어떤 요리를 먼저 하면 살 것이 줄까? | 오늘·내일 각각의 필요량, 소비기한에 맞는 재고 행, 부족분, 기존 목록 반영량 |
| 장보기의 `1병`이 몇 ml인지 앱은 어떻게 알까? | 사용자가 확인한 포장 내용량만 실제 재고에 반영 |
| 레시피 양과 실제 사용량이 달라지면? | 조리 완료 때 실제 차감량을 남기고 이후 계획을 최신 재고로 다시 계산 |
| 예상 수량이 실제 재고인가? | 현재 재고와 예정 사용 뒤 미래 예상 값을 별도 항목으로 표시 |

## 구현 위치

| 책임 | 소스 |
| --- | --- |
| 검토 레시피와 계산용 재료 기준량 | [`CuratedMealCatalog`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/CuratedMealCatalog.java) |
| 날짜별 재고 배정, 소비기한, A/B 비교, 상태 지문 | [`MealPreviewService`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/MealPreviewService.java) |
| 이틀 계획 저장, 재시도 처리, 조리 후 잔여 계획 재계산 | [`MealPlanService`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/MealPlanService.java) |
| 영수증 후보 확인과 포장 내용량을 반영한 등록 | [`ReceiptImportService`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/ReceiptImportService.java) |
| 재고 변경 원장과 집계 타임라인 | [`InventoryLedger`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/main/java/org/example/backend/Service/InventoryLedger.java) |
| 이틀 선택·비교 | [`MealPreviewScreen`](https://github.com/fevvbbwg/ScanCook/blob/main/src/screen/Main/MealPreviewScreen.js) |
| 남은 요리와 조리량 차이 표시 | [`MealTimelineScreen`](https://github.com/fevvbbwg/ScanCook/blob/main/src/screen/Main/MealTimelineScreen.js) |
| 통합 시나리오·경계 검증 | [`PortfolioFlowTests`](https://github.com/fevvbbwg/ScanCook/blob/main/backend/src/test/java/org/example/backend/PortfolioFlowTests.java) |

## 데이터 일관성에서 한 선택

### 계산은 서버에서 다시 확인

A/B 비교 화면의 수량은 미리보기입니다. 계획을 저장할 때 서버가 현재 재고·기존 계획·장보기 항목을 다시 읽어 상태 지문을 비교합니다. 그 사이 데이터가 달라졌다면 오래된 결과를 저장하지 않고 다시 확인하게 합니다.

### 실제 재고 행은 보존

소비기한이 다른 같은 재료를 한 행으로 합치면 어느 날짜에 쓸 수 있는지 잃습니다. 그래서 포장별 재고 행은 유지하고, 요리 계산 때만 이름과 단위가 맞는 행을 소비기한 순으로 가상 배정합니다.

### 장보기 수량을 여러 날짜에 중복 사용하지 않음

수동 장보기 수량은 날짜별 수요에 한 번씩 배정합니다. 예를 들어 목록의 간장 10ml가 오늘 계획에 이미 배정됐다면 내일 비교에서 다시 쓸 수량으로 계산하지 않습니다. 구매 표시만 한 수량도 확인 전까지 실제 재고가 아닙니다.

### 함께 바뀌어야 하는 데이터는 한 트랜잭션

요리 완료 요청은 사용자가 선택한 재고 행과 수량을 검증한 뒤 재고를 차감하고 계획을 완료하며 변화 원장을 남깁니다. 하나가 실패하면 전체 변경을 되돌립니다. 요청 멱등 키는 네트워크 재시도 때문에 같은 차감이 두 번 적용되는 일을 막습니다.

### AI와 계산의 책임을 분리

AI 레시피 재구성은 재료 대체와 조리 순서를 제안하는 별도 기능입니다. 냉장고 미래 보기의 수량은 검토된 기준 레시피와 서버 계산 규칙에서 나옵니다. 생성 문장 자체가 재고를 수정하지 않습니다.

## 재현과 테스트

```powershell
cd backend
.\gradlew.bat test
```

대표 통합 테스트 `receiptAndActualCookingRecalculateNextDayWithTraceableAmounts`는 다음을 API와 테스트 DB로 확인합니다.

```text
간장 40ml 시작
+ 영수증에서 확인한 500ml
- 첫 요리에서 실제 사용한 35ml
= 현재 505ml
- 다음 요리 예정 20ml
= 조리 후 예상 485ml
```

별도 로컬 테스트 계정은 서버 실행 뒤 `backend/demo-flagship.ps1`로 만들 수 있습니다. 실행 날짜 기준으로 냉장고 데이터를 만들기 때문에 소비기한 경계를 오늘 기준으로 다시 재현할 수 있습니다.

## 확인 범위와 남은 한계

- Android 에뮬레이터에서 로그인, 홈, 냉장고, 장보기 목록의 두 날짜 계획, A/B 비교 및 저장을 확인했습니다.
- 백엔드 통합 테스트와 Android 디버그 설치를 확인했습니다. 테스트 실행에서 라이브 AI 호출 평가는 외부 API 설정이 없어 건너뜁니다.
- 실기기 카메라·OCR·카카오 로그인과 MariaDB 운영 스키마 업그레이드는 확인하지 않았습니다.
- OCR 정확도, 사용자 작업 시간, 음식물 쓰레기 감소는 측정하지 않았습니다.
- 현재 레시피 추천은 키워드 중심입니다. 재료명이 일치한다고 실제 조리 가능량까지 보장하지 않습니다.
- 원본 영수증 사진은 서버에 저장하지 않습니다. 보존하려면 별도의 동의·접근·보관 기간 정책이 필요합니다.
- 재고 데이터는 시연 계정의 개발용 데이터이며 성과 지표가 아닙니다.
