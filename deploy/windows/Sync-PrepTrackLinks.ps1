# Run locally on the PrepTrack server after its Tailscale name changes.
$ErrorActionPreference = 'Stop'
$ts = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
$settings = Join-Path $PSScriptRoot '.env.production'
$compose = @('compose','--env-file',$settings,'-f','compose.windows.yaml')
$server = 'preptrack-server.taile19751.ts.net'
$machine = & $ts status --json | ConvertFrom-Json
if ($machine.Self.DNSName.TrimEnd('.') -ne $server) {
    throw 'Run on the renamed PrepTrack Windows machine.'
}
Push-Location (Join-Path $PSScriptRoot '../..')
try {
    $old = [IO.File]::ReadAllText($settings)
    $pattern = '(?im)^LECTURE_REVIEW_URL=https://[a-z0-9-]+\.taile19751\.ts\.net(?:/videos)?/?(?=\r?$)'
    if ([regex]::Matches($old,$pattern).Count -ne 1) { throw 'Review URL missing or unexpected. No changes made.' }
    $new = $old -replace $pattern,"LECTURE_REVIEW_URL=https://$server/videos"
    $mode = Invoke-RestMethod 'http://127.0.0.1:8083/api/auth/signup' -TimeoutSec 10
    if (!$mode.otpRequired) { throw 'Check signup configuration.' }
    $code = & curl.exe -sS -o NUL -w '%{http_code}' http://127.0.0.1:8083/api/admin/lectures
    if ($code -ne '404') { throw 'Public gateway check failed.' }
    & $ts serve --bg --https=443 http://127.0.0.1:8081
    if ($LASTEXITCODE) { throw 'Private route failed.' }
    & $ts funnel --bg --https=8443 http://127.0.0.1:8083
    if ($LASTEXITCODE) { throw 'Public route failed.' }
    if ($new -ne $old) {
        [IO.File]::WriteAllText($settings,$new,[Text.UTF8Encoding]::new($false))
    }
    & docker @compose up -d --no-deps --no-build --wait --wait-timeout 180 api
    if ($LASTEXITCODE) { throw 'API health check failed. Check Docker Desktop.' }
    & docker update --restart always preptrack-api-1
    if ($LASTEXITCODE) { throw 'Check API restart policy.' }
    Write-Host 'PrepTrack links updated. API healthy.'
} finally { Pop-Location }
