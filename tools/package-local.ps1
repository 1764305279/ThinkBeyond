#Requires -Version 7.4
[CmdletBinding()]
param(
    [string]$LinuxRules,
    [ValidatePattern('^[a-fA-F0-9]{64}$')][string]$LinuxRulesSha256
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$ciEnabled = ([string]$env:CI).Trim() -notin @('', '0', 'false', 'no', 'off')
if ($env:GITHUB_ACTIONS -or $ciEnabled -or !$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Build locally on Windows x64, outside GitHub Actions and other CI environments.'
}
if ([bool]$LinuxRules -ne [bool]$LinuxRulesSha256) {
    throw 'Supply the tested Linux binary and its independent SHA-256 together.'
}

function Assert-Checkout([string]$Commit) {
    if ($Commit -cnotmatch '^[0-9a-f]{40}$' -or
        (git branch --show-current) -cne 'main' -or
        (git rev-parse --is-shallow-repository) -cne 'false' -or
        (git rev-parse HEAD) -cne $Commit -or
        (git rev-parse refs/remotes/origin/main) -cne $Commit -or
        (git status --porcelain --untracked-files=normal)) {
        throw 'Fetch first and use a clean main checkout with complete history at origin/main.'
    }
}

$commit = git rev-parse HEAD
Assert-Checkout $commit
$revision = git rev-list --count HEAD
if ($revision -cnotmatch '^[1-9][0-9]{0,4}$' -or [int]$revision -gt 65535) {
    throw 'Revision is outside the supported Windows and Android build range.'
}
if ((node -p 'process.versions.node.split(".")[0]') -ne '24' -or (pnpm.cmd --version) -ne '11.25.0') {
    throw 'Use Node.js 24 and pnpm 11.25.0.'
}

# Existing version, Android and release-gate readers share these process-local inputs.
$env:GITHUB_REF = 'refs/heads/main'
$env:GITHUB_SHA = $commit
$env:GITHUB_RUN_NUMBER = $revision
$env:THINKBEYOND_CHANNEL = 'main'
$env:THINKBEYOND_RELEASE_SHA = $null
$env:CARGO_TARGET_DIR = $null
$desktop = Test-Path -LiteralPath 'desktop/src-tauri/tauri.conf.json'
$android = Test-Path -LiteralPath 'android/AndroidManifest.xml'
if ($desktop -or $android) {
    $version = (Get-Content -Raw -LiteralPath 'desktop/src-tauri/tauri.conf.json' | ConvertFrom-Json).version
    if ($version -cnotmatch '^\d+\.\d+\.0$') { throw 'Expected a desktop X.Y.0 base version.' }
    $version = $version -replace '\.0$', ".$revision"
}
if ($desktop -and (Get-ChildItem -Path 'target/release/bundle/nsis/*.exe' -File -ErrorAction SilentlyContinue)) {
    throw 'Preserve previous installers elsewhere before building in this worktree.'
}
if ($android) {
    if ($env:JAVA_HOME_21_X64) { $env:JAVA_HOME = $env:JAVA_HOME_21_X64 }
    if ($env:JAVA_HOME) { $env:PATH = "$(Join-Path $env:JAVA_HOME 'bin');$env:PATH" }
    $env:ANDROID_HOME ??= $env:ANDROID_SDK_ROOT ?? (Join-Path $env:LOCALAPPDATA 'Android/Sdk')
    $buildTools = Join-Path $env:ANDROID_HOME 'build-tools/35.0.0'
    if (!(Test-Path -LiteralPath "$env:ANDROID_HOME/platforms/android-35/android.jar") -or
        !(Test-Path -LiteralPath "$buildTools/apksigner.bat")) {
        throw 'Install Android platform 35 and build-tools 35.0.0.'
    }
}

# Invalidate an old completion marker before replacing any artifact.
New-Item -ItemType Directory -Force -Path 'outputs/native' | Out-Null
$receipt = 'outputs/release.sha256'
if (Test-Path -LiteralPath $receipt) { Remove-Item -LiteralPath $receipt }
$linux = 'outputs/native/thinkbeyond-rules'
if ($LinuxRules) {
    $env:LINUX_RULES_SHA256 = $LinuxRulesSha256.ToLowerInvariant()
    if ((Get-FileHash -LiteralPath $LinuxRules -Algorithm SHA256).Hash -ne $env:LINUX_RULES_SHA256) {
        throw 'Tested Linux rules digest mismatch.'
    }
    if ((Resolve-Path -LiteralPath $LinuxRules).Path -ne (Join-Path $PWD $linux)) {
        Copy-Item -LiteralPath $LinuxRules -Destination $linux -Force
    }
} else {
    $env:CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER = 'rust-lld'
    cargo build --release --locked --target x86_64-unknown-linux-musl -p weft-wasm --bin thinkbeyond-rules --features php-service
    Copy-Item -LiteralPath 'target/x86_64-unknown-linux-musl/release/thinkbeyond-rules' -Destination $linux -Force
    $env:LINUX_RULES_SHA256 = (Get-FileHash -LiteralPath $linux -Algorithm SHA256).Hash.ToLowerInvariant()
    # Run the same ELF and decoding checks locally. WSL's temporary file can be
    # executed even when the source drive is mounted without execute permission.
    node -e @'
const {execFileSync} = require('node:child_process')
const {checkRules} = require('./tools/release-gates.cjs')
const binary = 'outputs/native/thinkbeyond-rules'
checkRules(binary, true, (program, args, options) => {
  const command = program === binary
    ? ['sh', '-ec', 'tmp=$(mktemp); trap \'rm -f "$tmp"\' EXIT; install -m 700 "$1" "$tmp"; "$tmp"', 'rules', binary]
    : [program, ...args]
  return execFileSync('wsl.exe', ['--cd', process.cwd(), '--exec', ...command], options)
})
'@
}

pnpm.cmd install --frozen-lockfile
node --test tools/release.test.cjs tools/release-gates.test.cjs tools/package-local.test.cjs server/php/package-rules.test.cjs
pnpm.cmd test
cargo fmt --all --check
cargo clippy --workspace --locked --all-targets -- -D warnings
cargo clippy -p weft-wasm --locked --target wasm32-unknown-unknown -- -D warnings
if ($android) {
    node work/android.cjs
    $apk = 'outputs/ThinkBeyond-Player-debug.apk'
    & "$buildTools/apksigner.bat" verify $apk
    & "$buildTools/zipalign.exe" -c 4 $apk
    $info = & "$buildTools/aapt.exe" dump badging $apk
    if (!($info -cmatch "^package: .*versionCode='$revision' versionName='$([regex]::Escape($version))'")) {
        throw 'APK version does not match this release.'
    }
    node --test --test-concurrency=1 work/client-roles.test.cjs work/portrait.test.cjs work/android-library.test.cjs
}
pnpm.cmd run test:browser
pnpm.cmd run test:multiplayer
pnpm.cmd run test:service
pnpm.cmd run test:team
if ($desktop) { pnpm.cmd run test:desktop }

cargo build --locked --release -p weft-multiplayer
Compress-Archive -LiteralPath 'target/release/thinkbeyond-multiplayer.exe','work/multiplayer/README.md' -DestinationPath 'outputs/ThinkBeyond-Multiplayer.zip' -Force
pnpm.cmd run package
cargo build --locked --release -p weft-wasm --bin thinkbeyond-rules --features php-service
node tools/release-gates.cjs windows
node server/php/build.cjs
node server/php/package.cjs --universal
if ($desktop) {
    $override = Join-Path $PWD 'outputs/release.config.json'
    @{version=$version} | ConvertTo-Json | Set-Content -Encoding utf8NoBOM -LiteralPath $override
    $env:THINKBEYOND_RELEASE_SHA = $commit
    pnpm.cmd run desktop:build --config $override
    Copy-Item -LiteralPath "target/release/bundle/nsis/ThinkBeyond_$($version)_x64-setup.exe" -Destination 'outputs/ThinkBeyond.exe' -Force
}

# Keep the publisher's file order and bytes. Only a fully verified build receives a receipt.
node -e @'
const {existsSync, writeFileSync} = require('node:fs')
const {collect} = require('./tools/release.cjs')
const assets = collect('outputs', existsSync('desktop/src-tauri/tauri.conf.json'), existsSync('android/AndroidManifest.xml'), true)
writeFileSync('outputs/SHA256SUMS.txt', assets.get('SHA256SUMS.txt'))
'@
$env:GITHUB_OUTPUT = Join-Path $PWD "outputs/release-$PID.tmp"
try {
    New-Item -ItemType File -Path $env:GITHUB_OUTPUT -ErrorAction Stop | Out-Null
    node tools/release-gates.cjs prepare
    $digest = Get-Content -Raw -LiteralPath $env:GITHUB_OUTPUT
    if ($digest -cnotmatch '\Asha256=([0-9a-f]{64})\r?\n\z') { throw 'Missing release digest.' }
    $env:RELEASE_SHA256 = $Matches[1]
    node tools/release-gates.cjs verify
    Assert-Checkout $commit
    Move-Item -LiteralPath $env:GITHUB_OUTPUT -Destination $receipt
} finally {
    if (Test-Path -LiteralPath $env:GITHUB_OUTPUT) { Remove-Item -LiteralPath $env:GITHUB_OUTPUT }
}
Write-Output "Verified local release r$revision at $commit. No files were uploaded."
