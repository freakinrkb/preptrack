# Run in the existing Windows checkout, after fast-forwarding to this release.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$settings = Join-Path $PSScriptRoot '.env.production'
$ts = Join-Path $env:ProgramFiles 'Tailscale\tailscale.exe'
$private = 'https://preptrack-server.taile19751.ts.net'
$publicUrl = "${private}:8443/signup"
$composeArgs = @('compose','--env-file',$settings,'-f','compose.windows.yaml')
function Invoke-Compose {
    & docker @composeArgs @args
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed. Check Docker Desktop and the build output.' }
}
Push-Location $root
try {
    if (!(Test-Path $settings)) { throw 'Existing Windows production settings required.' }
    $machine = & $ts status --json | ConvertFrom-Json
    if ($machine.Self.DNSName.TrimEnd('.') -ne ([uri]$private).Host) { throw 'Use the original PrepTrack Windows laptop and Tailscale account.' }
    $db = Invoke-Compose ps -q db
    if (!$db) { throw 'Start the existing PrepTrack database first.' }
    $owner = Invoke-Compose exec -T db psql -U preptrack -d preptrack -Atc "SELECT count(*) FROM user_account WHERE role='ADMIN' AND status='ACTIVE'"
    if ([int]$owner -lt 1) { throw 'No active owner. Public signup cannot be enabled.' }
    $old = [IO.File]::ReadAllText($settings)
    if ($old -notmatch '(?m)^RESEND_API_KEY=re_') {
        $inbox = Read-Host 'Resend account email for lecture requests'
        if ($inbox -notmatch '^[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+[.][a-zA-Z]+$') { throw 'Invalid inbox' }
        $secret = Read-Host 'Resend sending API key (hidden)' -AsSecureString
        $key = [Net.NetworkCredential]::new('', $secret).Password
        if ($key -notmatch '^re_[a-zA-Z0-9_-]{8,}$') { throw 'Invalid Resend key format' }
        $headers = @{Authorization="Bearer $key"}
        $body = @{from='PrepTrack <onboarding@resend.dev>';to=@($inbox);subject='PrepTrack notification check';text='Your Windows server can send lecture requests to this inbox.'} | ConvertTo-Json
        try {
            $check = Invoke-RestMethod -Method Post -Uri 'https://api.resend.com/emails' -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 20
            if (!$check.id) { throw 'No message ID' }
        } catch { throw 'Resend did not accept the test. Use your Resend account email and a sending key.' }
        $add = "`r`nRESEND_API_KEY=$key`r`nLECTURE_INBOX=$inbox`r`nLECTURE_REVIEW_URL=$private/videos`r`nPREPTRACK_SIGNUP=true`r`n"
        [IO.File]::AppendAllText($settings,$add,[Text.UTF8Encoding]::new($false))
        Remove-Variable key,headers,secret,add
    }
    Invoke-Compose build api web
    Invoke-Compose up -d --no-deps --wait --wait-timeout 180 api web
    $base = 'http://127.0.0.1:8083'
    $mode = Invoke-RestMethod "$base/api/auth/signup"
    if ($mode.enabled -ne $true) { throw 'Signup disabled. Check deployment settings.' }
    foreach ($route in @('/api/public/videos','/api/media/videos','/api/admin/lectures','/api/auth/me')) {
        $code = & curl.exe -sS -o NUL -w '%{http_code}' "$base$route"
        if ($code -notin @('401','403','404')) { throw "Unexpected anonymous response $code at $route. Stopped before enabling Funnel." }
    }
    & $ts funnel --bg --https=8443 http://127.0.0.1:8083
    if ($LASTEXITCODE -ne 0) { throw 'Approve Funnel in Tailscale if prompted, then rerun this setup.' }
    Write-Host "Public learner link $publicUrl"
    Write-Host "Private approval page $private/videos"
} finally { Pop-Location }
