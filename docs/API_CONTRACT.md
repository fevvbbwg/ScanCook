# ScanCook API 계약

작성 기준: 2026-11-16. 현재 Spring Boot 컨트롤러와 인증 필터를 기준으로 정리했습니다. 로컬 기본 포트는 8082이며, 운영 배포용 HTTPS 주소·요청 제한·중앙 오류 형식은 아직 운영 환경에 연결되지 않았습니다. 사용자 여정은 [USER_FLOW_AUDIT.md](USER_FLOW_AUDIT.md), 목표 데이터 계약은 [PRODUCT_SPEC_V2.md](PRODUCT_SPEC_V2.md), 운영 위험과 출시 준비는 [SECURITY_AND_OPERATIONS.md](SECURITY_AND_OPERATIONS.md)를 참고합니다.

## 인증 규칙

보호 API에는 `Authorization: Bearer <token>`을 보냅니다. 토큰은 서버 서명, 만료 시각, 계정 인증 버전을 확인합니다. 프로필·냉장고·개인 레시피·바코드·최근 본 기록은 토큰 주체 사용자만 조회하거나 변경할 수 있습니다.

| 인증 범위 | 경로 |
| --- | --- |
| 공개 | `POST /api/users/register`, `POST /api/users/login`, `POST /api/users/kakao-login`, `POST /api/users/check-userID`, `POST /api/users/find-id`, `POST /api/users/recovery/reset` |
| 공개 레시피 탐색 | `GET /api/recipes/**`, `GET /api/ai/recipes/categorized` |
| 로그인 필요 | `POST /api/ai/recipes/by-ingredients`, 모든 `/api/ingredient/**`, `/api/barcodes/**`, `/api/recipe-history/**`, `/api/user-recipes/**`, `/api/mypage/**` |
| 로그인 필요 | `POST /api/users/change-password`, `POST /api/users/recovery/rotate`, `GET /api/users/session`, `POST /api/users/logout`, `PUT /api/users/profile` |

로그인된 사용자는 모든 보호 요청에 토큰 주체 ID를 사용합니다. 일부 기존 요청에는 `userID` 필드나 쿼리값도 남아 있습니다. 이는 추가 일치 확인이나 화면 호환용이며 소유권의 근거는 토큰입니다. 클라이언트가 보낸 ID가 다르면 403으로 거절합니다.

`GET /api/mypage/history`는 과거 컨트롤러에 주석으로 남아 있을 뿐 현재 라우트로 등록되지 않습니다. 최근 본 레시피는 `/api/recipe-history/{userID}`를 사용합니다.

## 계정 API

| 요청 | 인증 | 현재 동작 |
| --- | --- | --- |
| `POST /api/users/register` | 공개 | `userID`, `username`, `password`, `email`, 선택 `phone`, `birthdate`. 비밀번호 8–128자, userID 4–30자 영문·숫자·밑줄. 성공 시 복구 코드 반환. userID 충돌 400 또는 DB 경합 409 |
| `POST /api/users/login` | 공개 | userID·비밀번호 검증 후 7일 서명 토큰 반환. 잘못된 JSON·JSON null은 Spring 요청 파싱 400, 자격 증명 실패는 계정 정보가 같은 401 문구 |
| `POST /api/users/kakao-login` | 공개 | Kakao access token을 Kakao API에서 검증한 뒤 ScanCook 토큰 발급. 유효하지 않으면 401 |
| `POST /api/users/check-userID` | 공개 | userID 형식 검증 후 `{ isAvailable }` 반환 |
| `POST /api/users/find-id` | 공개 | 이름·전화번호 후보의 계정을 모두 확인하고 복구 코드가 일치한 계정을 선택. 성공 시 userID, 실패 시 일반화된 404 |
| `POST /api/users/recovery/reset` | 공개 | userID·기존 복구 코드·새 비밀번호를 확인하고 비밀번호와 복구 코드를 교체 |
| `POST /api/users/recovery/rotate` | 토큰 | 현재 사용자 복구 코드를 회전해 평문은 한 번 반환 |
| `POST /api/users/change-password` | 토큰 | 기존 비밀번호 확인 후 비밀번호 변경, 계정 인증 버전 증가로 기존 토큰 무효화. JSON null은 400 |
| `GET /api/users/session` | 토큰 | 유효한 사용자 세션 확인 |
| `POST /api/users/logout` | 토큰 | 인증 버전 증가로 모든 현재 토큰 무효화 |
| `GET /api/mypage/me` | 토큰 | 토큰 주체의 프로필 반환. 쿼리 userID는 권한 판정에 사용하지 않음 |
| `PUT /api/users/profile` | 토큰 | 이름·이메일·전화번호·생년월일 형식 검증 후 본인 정보 변경. 이메일은 연락처 필드이며 중복 허용 |

## 냉장고·재고 API

| 요청 | 인증 | 주요 규칙 |
| --- | --- | --- |
| `GET /api/ingredient/list` | 토큰 | 본인 재료 목록만 반환 |
| `POST /api/ingredient/save` | 토큰 | 이름 1–80자, 허용 분류 목록, 수량·단위 한도, 선택 날짜 검증. owner는 토큰에서 설정 |
| `PUT /api/ingredient/update/{id}` | 토큰 | 허용 분류·필드 검증 후 소유자 행 잠금. 타인 재료 403, 없는 ID 404 |
| `DELETE /api/ingredient/delete/{id}` | 토큰 | 소유자 행 잠금 후 삭제 |
| `POST /api/ingredient/increase/{id}` | 토큰 | 기존 단위와 같을 때만 수량 합산. 상한 초과 거절 |
| `POST /api/ingredient/consume` | 토큰 | 최대 100개 항목, ID 중복·소유자·잔여 수량 확인 후 전체 트랜잭션 차감 |
| `POST /api/ingredient/receipt-batch` | 토큰 | requestId 8–80자, 1–100개 식품. 전체 입력 검사 뒤 재고와 요청 지문을 함께 저장 |
| `GET /api/shopping-list` | 토큰 | 본인 장보기 항목만 반환 |
| `POST /api/shopping-list` | 토큰 | 재료 1–80자. 본인 동명 항목에 레시피 출처를 합쳐 중복 방지 |
| `POST /api/shopping-list/batch` | 토큰 | 1–50개 재료를 전체 검증 후 한 트랜잭션에서 추가. 정규화 중복 제거 후 `requestedCount`, `uniqueCount`, `createdCount`, `mergedCount`, `items` 반환 |
| `PUT /api/shopping-list/{id}` | 토큰 | 이름·분류·수량·단위·메모 수정. 등록 완료 항목과 활성 중복 이름은 거절 |
| `PATCH /api/shopping-list/{id}` | 토큰 | 본인 항목 구매 상태 변경 |
| `DELETE /api/shopping-list/{id}` | 토큰 | 본인 장보기 항목 삭제. 냉장고 재고에는 영향 없음 |
| `POST /api/shopping-list/{id}/to-fridge` | 토큰 | 구매 완료 항목에 분류·수량·단위·선택 소비기한 입력. 냉장고 등록 ID를 연결해 재시도 중복 방지 |
| `DELETE /api/shopping-list/completed` | 토큰 | 냉장고 등록 완료 장보기 기록만 삭제. 냉장고 재고 유지 |
| `POST /api/barcodes` | 토큰 | 바코드 값 1–128자 저장. 소유자는 토큰 주체 |
| `GET /api/barcodes` | 토큰 | 현재 사용자의 최신 100개 스캔 코드만 반환 |

단위는 `개`, `팩`, `봉`, `병`, `통`, `g`, `ml`입니다. 개별 포장 수량은 1–99, g/ml는 1–9999 정수입니다. 차감 요청 userID가 토큰 사용자와 다르면 403이며, 한 항목이라도 검증에 실패하면 전체 변경을 취소합니다.

영수증 요청의 동일성은 사용자 + requestId + 이름·분류·수량·단위 항목 집합의 SHA-256으로 판단합니다. 항목 순서는 무시합니다. 사용자 DB 행을 잠근 뒤 중복 여부를 검사해 같은 사용자의 동시 요청도 직렬화합니다. 동일 본문 재시도는 이전 `savedCount`를 돌려주고, 수정 본문 또는 지문 없는 구 기록은 409입니다. OCR 이미지와 OCR 원문은 이 API로 전송하지 않습니다.

`/api/barcodes`는 인증된 서버 API로 구현돼 있으나 현재 `QRCodeScanner`는 이 API에 스캔 기록을 전송하지 않습니다. 스캐너는 외부 상품 제공자를 직접 조회합니다.

## 레시피 API

| 요청 | 인증 | 주요 규칙 |
| --- | --- | --- |
| `GET /api/recipes/today` | 공개 | recipe ID 오름차순으로 첫 4개 반환. 경로명은 레거시 호환용이며 날짜·제철 선정 데이터는 없음 |
| `GET /api/recipes/today-more?page=&size=` | 공개 | 같은 recipe ID 오름차순. 기본 1·10, page 1–10000 및 size 1–50; 첫 페이지 앞 4개는 홈과 동일 |
| `GET /api/recipes/popular?page=&size=` | 공개 | 추천 수 내림차순, 동률이면 recipe ID 오름차순. 기본 1·4, page 1–10000 및 size 1–50 |
| `GET /api/recipes/popular-more?page=&size=` | 공개 | 같은 동률 규칙을 사용. 기본 1·10, page 1–10000 및 size 1–50; 첫 페이지 앞 4개는 홈과 동일 |
| `GET /api/recipes/{id}` | 공개 | 숫자 ID로 상세 반환. 형식 오류 400, 없는 레시피 404 |
| `GET /api/recipes/search?keyword=` | 공개 | 최대 80자, 제목·레시피명 부분 검색, 제목 오름차순 최대 50개 |
| `GET /api/ai/recipes/categorized` | 공개 | 키워드 기반 고정 분류. 분류별 최대 50개 반환 |
| `POST /api/ai/recipes/by-ingredients` | 토큰 | 재료명 배열 최대 50개, 항목마다 최대 80자. 키워드 기반 상위 20개 반환 |
| `POST /api/recipe-history/save?userID=&recipeId=` | 토큰 | userID가 토큰과 일치해야 함. 제목·이미지는 서버 레시피 원본 사용 |
| `GET /api/recipe-history/{userID}` | 토큰 | 본인 기록만. 서버가 최신 100행에서 고유 레시피 기준 최대 30개 반환 |
| `GET /api/user-recipes/list` | 토큰 | DB projection으로 본인 레시피 요약 필드만 조회. 이미지 본문은 DB에서 읽지 않고 `hasImage`만 반환. 전체 행 페이지네이션은 미구현 |
| `GET /api/user-recipes/{id}` | 토큰 | 소유자 레시피 상세. 상세 화면에 필요한 이미지 본문과 MIME 형식 포함 |
| `POST /api/user-recipes/create` | 토큰 | 소유자를 토큰에서 설정, 저장 완료 후 새 레시피 `id`만 반환. 이미지 MIME은 JPEG·PNG·WebP·HEIC·HEIF만 허용 |
| `PUT /api/user-recipes/{id}` | 토큰 | 소유자 확인·길이 검증 후 수정, `{ success: true }` 반환 |
| `DELETE /api/user-recipes/{id}` | 토큰 | 소유자 확인 후 삭제 |

추천은 레시피 재료의 텍스트 키워드 매칭입니다. 서버는 필요량·대체 재료·남은 양을 계산하지 않으며, UI가 표시하는 부족 재료도 재료명 비교를 기반으로 합니다.

## 오류와 안정성

| 상태 | 의미 | 앱 처리 |
| --- | --- | --- |
| 400 | 형식·범위가 잘못된 입력 | 서버 `message`를 표시하고 입력 수정 |
| 401 | 로그인 필요·만료·토큰 무효 | 공통 인증 요청이 로컬 토큰을 지우고 로그인으로 이동 |
| 403 | 인증은 유효하지만 사용자·재료·레시피 소유권 불일치 | 권한 오류 안내, 타인 데이터는 표시하지 않음 |
| 404 | 레시피·재료·복구 대상 없음 | 결과 없음 또는 최신 목록 재조회 |
| 409 | 동일 영수증 requestId에 다른 내용, 혹은 지문 확인이 불가능한 구 영수증 기록 | 냉장고 목록으로 돌아가 재고 확인 |
| 네트워크 시간 초과 | 앱 화면별 제한 초과 | 영수증 batch만 같은 requestId·같은 본문으로 안전 재시도 가능. 직접 등록·수량 증가·차감·개인 레시피 생성은 아직 전용 멱등 키가 없어 저장 여부가 모호하면 냉장고/목록을 먼저 새로고침하고 반영 상태를 확인 |

현재 오류 JSON 모양은 컨트롤러마다 다르고 모든 예외를 공통 형식으로 바꾸는 `@ControllerAdvice`는 없습니다. API 전반에서 `code`, `message`, `requestId`, `fieldErrors`를 제공하는 규격과 요청 상관관계 로그는 운영 전 작업입니다. 로그인·복구 rate limit, HTTPS, Keychain/Keystore 토큰 저장도 운영 전 요구사항입니다. PBKDF2 저장값은 검증에 허용되는 반복 횟수·salt·derived key 길이를 제한합니다.

## 비기능 경계

- 데이터 소유권과 재고 트랜잭션은 `PortfolioFlowTests`의 H2 통합 테스트로 확인합니다. MariaDB 운영 스키마와 마이그레이션 스크립트는 실제 운영 DB에서 별도 검증해야 합니다.
- API 시간 제한은 앱 fetch wrapper에서 동작합니다. 백엔드 전체 요청에 일괄 제한을 적용하지 않습니다.
- 영수증 batch 외 변경 요청은 응답 유실 후 중복을 막는 공통 멱등 키가 없습니다. 직접 등록·수량 증가·차감·개인 레시피 생성은 사용자가 새로고침해 반영 여부를 확인해야 합니다. 일관된 `Idempotency-Key` 계약은 후속 작업입니다.
- 목록 검색·추천 일부에는 응답 크기 상한을 적용했습니다. 냉장고와 개인 레시피 목록은 아직 전체 목록 기반이며, 대규모 계정에 대한 페이지네이션은 후속 과제입니다.
- 카카오 프로필 연결·응답은 각각 3초 제한입니다. 실제 Kakao 개발자 계정과 기기 콜백 검증은 포함되지 않습니다.
- iOS 카메라/OCR 및 Android 실기기 UI는 이번 통합 API 확인 범위에 포함되지 않습니다.
