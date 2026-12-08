# Start the local H2 backend with an OpenAI key kept only in this PowerShell process.
$secureKey = Read-Host 'OpenAI API 키 (입력 내용은 표시되지 않습니다)' -AsSecureString
$keyPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
try {
    $plainKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($keyPointer)
    if ([string]::IsNullOrWhiteSpace($plainKey)) {
        throw 'OpenAI API 키가 비어 있습니다.'
    }
    $env:SCANCOOK_OPENAI_API_KEY = $plainKey
    $env:SCANCOOK_AI_PROVIDER = 'openai'
    $env:SCANCOOK_AI_MODEL = if ([string]::IsNullOrWhiteSpace($env:SCANCOOK_OPENAI_MODEL)) { 'gpt-4o-mini' } else { $env:SCANCOOK_OPENAI_MODEL }
    Remove-Variable plainKey
    & (Join-Path $PSScriptRoot 'gradlew.bat') bootRun --args='--spring.profiles.active=local'
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($keyPointer)
    Remove-Item Env:SCANCOOK_OPENAI_API_KEY -ErrorAction SilentlyContinue
    Remove-Item Env:SCANCOOK_AI_PROVIDER,Env:SCANCOOK_AI_MODEL -ErrorAction SilentlyContinue
}
