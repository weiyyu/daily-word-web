$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$private = Join-Path $root '.private'
$encrypted = Join-Path $private 'leader-code.dpapi'
New-Item -ItemType Directory -Force -Path $private | Out-Null

if (Test-Path -LiteralPath $encrypted) {
    $secure = (Get-Content -LiteralPath $encrypted -Raw).Trim() | ConvertTo-SecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { $code = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
} else {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) }
    finally { $rng.Dispose() }
    $code = [Convert]::ToBase64String($bytes).TrimEnd('=').Replace('+', '-').Replace('/', '_')
    ConvertTo-SecureString $code -AsPlainText -Force | ConvertFrom-SecureString |
        Set-Content -LiteralPath $encrypted -Encoding ASCII
}

$envFile = Join-Path $env:TEMP ('daily-word-leader-' + [guid]::NewGuid().ToString('N') + '.env')
try {
    Set-Content -LiteralPath $envFile -Value ('LEADER_SETUP_CODE=' + $code) -Encoding ASCII
    Push-Location $root
    try {
        & npx.cmd supabase secrets set --remote=qqxpycasicgxjybqwbjt --env-file $envFile --yes
        if ($LASTEXITCODE -ne 0) { throw 'Could not set leader code.' }
    } finally { Pop-Location }
} finally {
    if (Test-Path -LiteralPath $envFile) { Remove-Item -LiteralPath $envFile -Force }
    $code = $null
}
