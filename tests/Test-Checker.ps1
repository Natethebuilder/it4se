#Requires -Version 7.2
<#
.SYNOPSIS
    Tests Test-ContentPack.ps1 against the template pack, variants of it and a broken fixture.
.EXAMPLE
    pwsh -NoProfile -File tests/Test-Checker.ps1
#>
Set-StrictMode -Version 3.0
$ErrorActionPreference = 'Stop'

$skill = Join-Path (Split-Path $PSScriptRoot -Parent) 'plugins/it4se/skills/microhack-packaging'
$checker = Join-Path $skill 'scripts/Test-ContentPack.ps1'
$template = Join-Path $skill 'templates/content-pack'
$optionalHooks = Join-Path $skill 'templates/optional-hooks'
$failures = 0

function Invoke-Checker([string]$Path, [switch]$Strict) {
    $output = & $checker -Path $Path -Json -Strict:$Strict
    $exitCode = $LASTEXITCODE
    $result = $output | Out-String | ConvertFrom-Json
    [pscustomobject]@{
        ExitCode = $exitCode
        Rules    = @($result.findings | ForEach-Object rule | Sort-Object -Unique)
    }
}

function Assert-Checker([string]$Name, [string]$Path, [switch]$Strict, [int]$ExitCode, [string[]]$Rules = @()) {
    $result = Invoke-Checker -Path $Path -Strict:$Strict
    $missing = @($Rules | Where-Object { $_ -notin $result.Rules })
    $unexpected = @($result.Rules | Where-Object { $_ -notin $Rules })
    if ($result.ExitCode -eq $ExitCode -and -not $missing.Count -and -not $unexpected.Count) {
        Write-Host "PASS  $Name"
        return
    }
    $script:failures++
    Write-Host "FAIL  $Name"
    if ($result.ExitCode -ne $ExitCode) { Write-Host "      exit code $($result.ExitCode), expected $ExitCode" }
    if ($missing.Count) { Write-Host "      missing: $($missing -join ', ')" }
    if ($unexpected.Count) { Write-Host "      unexpected: $($unexpected -join ', ')" }
}

function Copy-Template([string]$Name) {
    $destination = Join-Path $temp $Name
    Copy-Item -LiteralPath $template -Destination $destination -Recurse
    return $destination
}

function Set-Default([string]$Pack, [string]$Key, [string]$JsonValue) {
    $file = Join-Path $Pack 'labautomation/lab-defaults.json'
    $text = Get-Content -LiteralPath $file -Raw
    $updated = $text -replace ('("' + [regex]::Escape($Key) + '"\s*:\s*)[^,\r\n]+'), ('${1}' + $JsonValue)
    if ($updated -eq $text) { throw "Key '$Key' not found in $file." }
    Set-Content -LiteralPath $file -Value $updated -NoNewline
}

$temp = Join-Path ([System.IO.Path]::GetTempPath()) ('it4se-checker-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $temp | Out-Null
try {
    Assert-Checker 'template is clean under -Strict' $template -Strict -ExitCode 0

    $withGlobal = Copy-Template 'with-global'
    Copy-Item -Path (Join-Path $optionalHooks '*') -Destination (Join-Path $withGlobal 'labautomation')
    Set-Default $withGlobal 'estimatedGlobalDeploymentDailyCostsUsd' '6'
    Assert-Checker 'template with the global hook is clean under -Strict' $withGlobal -Strict -ExitCode 0

    $subscriptionMode = Copy-Template 'subscription-mode'
    Set-Default $subscriptionMode 'deploymentType' '"subscription"'
    Assert-Checker 'subscription mode warns about scope without failing' $subscriptionMode -ExitCode 0 -Rules 'access.scope'

    $empty = Join-Path $temp 'empty'
    New-Item -ItemType Directory -Path $empty | Out-Null
    Assert-Checker 'empty folder fails' $empty -ExitCode 1 -Rules 'pack.readme', 'pack.challenges', 'pack.walkthrough'

    Assert-Checker 'bad pack reports every planted problem' (Join-Path $PSScriptRoot 'fixtures/bad-pack') -ExitCode 1 -Rules @(
        'defaults.key', 'defaults.deploymentType', 'defaults.labsPerSubscription', 'defaults.quality', 'defaults.groups',
        'defaults.cost', 'hook.global-cost', 'hook.params', 'hook.forbidden', 'hook.parse', 'secret',
        'link.broken', 'link.spoiler', 'pack.walkthrough', 'defaults.schema', 'defaults.location', 'access.rg-owner',
        'access.grant', 'hook.internet', 'hook.dotsource', 'hook.credential', 'bicep.location'
    )
}
finally {
    Remove-Item -LiteralPath $temp -Recurse -Force -ErrorAction SilentlyContinue
}

if ($failures) {
    Write-Host "$failures checker test(s) failed."
    exit 1
}
Write-Host 'All checker tests passed.'
# The last case leaves $LASTEXITCODE at 1 by design; don't let callers inherit it.
exit 0
