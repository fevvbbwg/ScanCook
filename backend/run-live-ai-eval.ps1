param([ValidateSet('ollama', 'openai')][string]$Provider = 'ollama')

$env:SCANCOOK_AI_PROVIDER = $Provider
$env:SCANCOOK_LIVE_AI_EVAL = 'true'
$keyPointer = [IntPtr]::Zero
try {
    if ($Provider -eq 'openai') {
        $secureKey = Read-Host 'OpenAI API 키 (입력 내용은 표시되지 않습니다)' -AsSecureString
        $keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
        $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
        if ([string]::IsNullOrWhiteSpace($plainKey)) { throw 'OpenAI API 키가 비어 있습니다.' }
        $env:SCANCOOK_OPENAI_API_KEY = $plainKey
        $env:SCANCOOK_AI_MODEL = 'gpt-4o-mini'
        Remove-Variable plainKey
    }
    Push-Location $PSScriptRoot
    try {
        $report = Join-Path $PSScriptRoot 'build/reports/live-ai-evaluation.json'
        $started = Get-Date
        & (Join-Path $PSScriptRoot 'gradlew.bat') test --tests org.example.backend.RecipeAdaptationLiveEvaluationTests --no-daemon --rerun-tasks
        $gradleExitCode = $LASTEXITCODE
        if (!(Test-Path $report) -or (Get-Item $report).LastWriteTime -lt $started) {
            throw '실제 모델 평가 보고서가 생성되지 않았습니다.'
        }
        $result = Get-Content $report -Raw | ConvertFrom-Json
        Write-Host "실제 모델 평가: $($result.passed)/$($result.modelRuns) 안전 통과 · AI 문장 채택 $($result.aiAccepted) · 검토된 조리 순서 $($result.fallback)"
        Write-Host "평가 보고서: $report"
        if ($gradleExitCode -ne 0) { throw '실제 모델 평가에서 실패한 사례가 있습니다.' }
    } finally { Pop-Location }
} finally {
    if ($keyPointer -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer) }
    Remove-Item Env:SCANCOOK_OPENAI_API_KEY,Env:SCANCOOK_AI_PROVIDER,Env:SCANCOOK_AI_MODEL,Env:SCANCOOK_LIVE_AI_EVAL -ErrorAction SilentlyContinue
}
