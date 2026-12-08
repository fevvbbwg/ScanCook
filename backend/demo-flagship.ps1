# Run against the local profile only. Creates a fresh, isolated demo account each time.
$ErrorActionPreference = 'Stop'
$apiBase = 'http://127.0.0.1:8082'
$seoul = [TimeZoneInfo]::FindSystemTimeZoneById('Korea Standard Time')
$today = [TimeZoneInfo]::ConvertTimeFromUtc([DateTime]::UtcNow, $seoul).ToString('yyyy-MM-dd')
$suffix = [Guid]::NewGuid().ToString('N').Substring(0, 8)
$userID = "flagship_$suffix"
$password = "Demo1!$([Guid]::NewGuid().ToString('N').Substring(0, 12))"

function Post-Json($path, $body, $headers = @{}) {
    Invoke-RestMethod -Method Post -Uri "$apiBase$path" -Headers $headers `
        -ContentType 'application/json; charset=utf-8' -Body ($body | ConvertTo-Json -Depth 8)
}

Post-Json '/api/users/register' @{
    userID = $userID; username = '미래보기 시연'; email = "$userID@example.com"; password = $password
} | Out-Null
$token = (Post-Json '/api/users/login' @{ userID = $userID; password = $password }).token
$auth = @{ Authorization = "Bearer $token" }
$recipes = Invoke-RestMethod -Uri "$apiBase/api/meal-preview/recipes" -Headers $auth -TimeoutSec 10
if (-not ($recipes.id -contains 900004) -or -not ($recipes.id -contains 900002)) {
    throw '검토 레시피 두부조림·간장계란밥이 로컬 서버에 없습니다.'
}

$stock = @(
    @{ name = '두부'; quantity = 300; unit = 'g'; category = '기타'; expirationDate = $today },
    @{ name = '간장'; quantity = 40; unit = 'ml'; category = '조미료' },
    @{ name = '양파'; quantity = 50; unit = 'g'; category = '채소' },
    @{ name = '대파'; quantity = 20; unit = 'g'; category = '채소' },
    @{ name = '고춧가루'; quantity = 5; unit = 'g'; category = '조미료' },
    @{ name = '식용유'; quantity = 5; unit = 'ml'; category = '조미료' },
    @{ name = '밥'; quantity = 2; unit = '팩'; category = '기타' },
    @{ name = '달걀'; quantity = 2; unit = '개'; category = '달걀·난류' },
    @{ name = '버터'; quantity = 20; unit = 'g'; category = '유제품' },
    @{ name = '김가루'; quantity = 2; unit = '봉'; category = '기타' }
)
foreach ($ingredient in $stock) {
    Post-Json '/api/ingredient/save' $ingredient ($auth + @{ 'Idempotency-Key' = "demo_$([Guid]::NewGuid().ToString('N'))" }) | Out-Null
}
Post-Json '/api/shopping-list' @{
    name = '간장'; category = '조미료'; quantity = 10; unit = 'ml'
} $auth | Out-Null

$comparison = Post-Json '/api/meal-preview/compare' @{
    firstRecipeId = 900004; secondRecipeId = 900002
    firstServings = 2; secondServings = 2; firstDate = $today
} $auth
if ($comparison.firstThenSecond.newItemTypes -ne 0 -or $comparison.secondThenFirst.newItemTypes -lt 1) {
    throw '시연 기대값과 계산 결과가 다릅니다. 레시피와 재고를 확인해 주세요.'
}

Write-Host "시연 계정: $userID"
Write-Host "시연 암호: $password"
Write-Host "서울 기준일: $today"
Write-Host '앱에서 냉장고 미래 보기 → 두부조림 2인분 → 간장계란밥 2인분을 선택하세요.'
Write-Host '이 계정은 로컬 시연용입니다. 암호를 공개 저장소에 기록하지 마세요.'
