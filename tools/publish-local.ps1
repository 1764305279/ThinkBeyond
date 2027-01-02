#Requires -Version 7.4
[CmdletBinding()]
param([switch]$VerifyOnly)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if ($env:GITHUB_ACTIONS -or $env:CI) { throw 'Use a local checkout outside CI.' }
if ((git rev-parse --is-shallow-repository) -cne 'false') { throw 'Full history required.' }
$sha = git rev-parse HEAD
$run = git rev-list --count HEAD
if ($sha -cnotmatch '^[a-f0-9]{40}$' -or $run -cnotmatch '^[1-9][0-9]*$') { throw 'Invalid build identity.' }

function Assert-MainCheckout {
    if ((git branch --show-current) -cne 'main' -or (git rev-parse HEAD) -cne $sha -or
        (git status --porcelain --untracked-files=all)) { throw 'Release requires a clean main checkout.' }
    $fetch = @(git remote get-url --all origin)
    $push = @(git remote get-url --push --all origin)
    $expected = 'https://github.com/1764305279/ThinkBeyond.git'
    if ($fetch.Count -ne 1 -or $push.Count -ne 1 -or
        $fetch[0] -cne $expected -or $push[0] -cne $expected) { throw 'Unexpected origin.' }
}

if (!$VerifyOnly) { Assert-MainCheckout }
if (!(Test-Path -LiteralPath outputs/SHA256SUMS.txt -PathType Leaf)) { throw 'Missing release manifest.' }
$handoff = Get-Content -LiteralPath outputs/release.sha256 -Raw -Encoding utf8
if (!$handoff -or $handoff -cnotmatch '\Asha256=([a-f0-9]{64})(?:\r?\n)?\z') { throw 'Invalid release handoff.' }
$env:RELEASE_SHA256 = $Matches[1]
$env:GITHUB_REPOSITORY = '1764305279/ThinkBeyond'
$env:GITHUB_SHA = $sha
$env:GITHUB_RUN_NUMBER = $run
$env:THINKBEYOND_RELEASE_SHA = $sha
$env:LINUX_RULES_SHA256 = (Get-FileHash -LiteralPath outputs/native/thinkbeyond-rules -Algorithm SHA256).Hash.ToLowerInvariant()
$env:WINDOWS_VERSION = $null
if (Test-Path -LiteralPath desktop/src-tauri/tauri.conf.json) {
    $desktop = Get-Content -LiteralPath desktop/src-tauri/tauri.conf.json -Raw | ConvertFrom-Json
    if ($desktop.version -notmatch '^(\d+\.\d+)\.0$') { throw 'Expected desktop X.Y.0.' }
    $env:WINDOWS_VERSION = "$($Matches[1]).$run"
}
$env:INSTALLER_VERSION = $env:WINDOWS_VERSION
node tools/release-gates.cjs inspect
node tools/release-gates.cjs verify
if ($VerifyOnly) { return }

Assert-MainCheckout
$remote = @(git ls-remote --exit-code --refs origin refs/heads/main)
if ($remote.Count -ne 1 -or $remote[0] -cne "$sha`trefs/heads/main") { throw 'Remote main differs from the build.' }
node tools/release-gates.cjs verify
node tools/release.cjs
