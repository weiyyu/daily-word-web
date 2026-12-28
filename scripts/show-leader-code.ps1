$ErrorActionPreference = 'Stop'
$encrypted = Join-Path (Join-Path (Split-Path -Parent $PSScriptRoot) '.private') 'leader-code.dpapi'
if (-not (Test-Path -LiteralPath $encrypted)) { throw 'Leader code is not configured on this Windows account.' }
$secure = (Get-Content -LiteralPath $encrypted -Raw).Trim() | ConvertTo-SecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { Write-Output ([Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
