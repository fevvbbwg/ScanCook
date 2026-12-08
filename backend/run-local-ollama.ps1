$model = if ([string]::IsNullOrWhiteSpace($env:SCANCOOK_AI_MODEL)) { 'qwen3:4b-instruct' } else { $env:SCANCOOK_AI_MODEL }
$ollama = (Get-Command ollama -ErrorAction Stop).Source
try {
    $tags = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2
} catch {
    Start-Process -FilePath $ollama -ArgumentList 'serve' -WindowStyle Hidden
    for ($attempt = 0; $attempt -lt 10; $attempt++) {
        Start-Sleep -Seconds 1
        try { $tags = Invoke-RestMethod -Uri 'http://127.0.0.1:11434/api/tags' -TimeoutSec 2; break } catch { }
    }
}
if (!$tags) { throw 'Ollama 서버를 시작하지 못했습니다.' }
if (!($tags.models | Where-Object name -eq $model)) { throw "Ollama 모델 $model 이 설치되지 않았습니다." }
$env:SCANCOOK_AI_PROVIDER = 'ollama'
try {
    Push-Location $PSScriptRoot
    try { & (Join-Path $PSScriptRoot 'gradlew.bat') bootRun --args='--spring.profiles.active=local' }
    finally { Pop-Location }
} finally {
    Remove-Item Env:SCANCOOK_AI_PROVIDER -ErrorAction SilentlyContinue
}
