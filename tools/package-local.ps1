#Requires -Version 7.4
[CmdletBinding()]
param([switch]$Verify, [switch]$Release)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Packaging requires Windows x64.'
}
if ($Release) {
    if ($env:GITHUB_ACTIONS -ne 'true' -or $env:GITHUB_REF -cne 'refs/heads/main' -or
        $env:GITHUB_REPOSITORY -ne '1764305279/ThinkBeyond' -or
        $env:GITHUB_EVENT_NAME -notin 'push','workflow_dispatch' -or
        $env:GITHUB_RUN_NUMBER -notmatch '^[1-9][0-9]{0,4}$' -or [int]$env:GITHUB_RUN_NUMBER -gt 65535 -or
        $env:GITHUB_SHA -cne (git rev-parse HEAD) -or !(Test-Path Env:GITHUB_OUTPUT)) {
        throw 'Release builds require the matching main workflow checkout and a valid MSI build number.'
    }
    $Verify = $true
    # Checkout cleans the worktree. Keep only Cargo intermediates outside it,
    # while final binaries still appear at the project's normal target paths.
    if ($env:RUNNER_ENVIRONMENT -eq 'self-hosted' -and !$env:CARGO_BUILD_BUILD_DIR) {
        $env:CARGO_BUILD_BUILD_DIR = Join-Path $env:RUNNER_TOOL_CACHE 'ThinkBeyond/cargo-build'
    }
} else {
    # A local preview must never inherit a release identity.
    $env:THINKBEYOND_RELEASE_SHA = $null
}

if ((node -p 'process.versions.node.split(".")[0]') -ne '24' -or (pnpm --version) -ne '11.25.0') {
    throw 'Use Node.js 24 and pnpm 11.25.0.'
}
$android = Test-Path -LiteralPath 'android/AndroidManifest.xml'
$desktop = Test-Path -LiteralPath 'desktop/src-tauri/tauri.conf.json'
if ($android) {
    if ($env:JAVA_HOME_21_X64) { $env:JAVA_HOME = $env:JAVA_HOME_21_X64 }
    if (!$env:JAVA_HOME) { throw 'Set JAVA_HOME to JDK 21.' }
    $env:PATH = "$(Join-Path $env:JAVA_HOME 'bin');$env:PATH"
    if (!$env:ANDROID_HOME) { $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT ?? (Join-Path $env:LOCALAPPDATA 'Android/Sdk') }
    if (!(Test-Path -LiteralPath "$env:ANDROID_HOME/platforms/android-35/android.jar") -or
        !(Test-Path -LiteralPath "$env:ANDROID_HOME/build-tools/35.0.0")) {
        throw 'Install Android SDK platform 35 and build-tools 35.0.0.'
    }
}

if ($Verify) {
    node --test tools/release.test.cjs tools/local-packaging.test.cjs
    pnpm test
} else {
    pnpm run desktop:prepare
}
if ($android) {
    node work/android.cjs
    if ($Verify) {
        node --test --test-concurrency=1 work/client-roles.test.cjs work/portrait.test.cjs work/android-library.test.cjs
    }
}
if ($Verify) {
    pnpm run test:browser
    pnpm run test:multiplayer
    pnpm run test:service
    pnpm run test:team
}
cargo build --release --locked -p weft-multiplayer
Compress-Archive -LiteralPath 'target/release/thinkbeyond-multiplayer.exe','work/multiplayer/README.md' -DestinationPath 'outputs/ThinkBeyond-Multiplayer.zip' -Force
pnpm run package

# Rust ships a cross linker. Only the Linux build uses it.
$env:CARGO_TARGET_X86_64_UNKNOWN_LINUX_MUSL_LINKER = 'rust-lld'
cargo build --locked --release --target x86_64-unknown-linux-musl -p weft-wasm --bin thinkbeyond-rules --features php-service
New-Item -ItemType Directory -Force -Path 'outputs/native' | Out-Null
Copy-Item -LiteralPath 'target/x86_64-unknown-linux-musl/release/thinkbeyond-rules' -Destination 'outputs/native/thinkbeyond-rules' -Force
cargo build --locked --release -p weft-wasm --bin thinkbeyond-rules --features php-service
node server/php/build.cjs
node server/php/package.cjs --universal

$assets = @('ThinkBeyond.html','ThinkBeyond-Source.zip','ThinkBeyond-Multiplayer.zip','ThinkBeyond-Admin.zip')
if ($android) { $assets += 'ThinkBeyond-Player-debug.apk' }
if ($desktop) {
    if ($Verify) { pnpm run test:desktop }
    $config = Get-Content -LiteralPath 'desktop/src-tauri/tauri.conf.json' -Raw | ConvertFrom-Json
    $version = $config.version
    if ($Release) {
        if ($version -notmatch '^\d+\.\d+\.0$') { throw 'Expected an X.Y.0 desktop version.' }
        $version = $version -replace '\.0$', ".$env:GITHUB_RUN_NUMBER"
        $override = Join-Path $PWD 'outputs/release.config.json'
        @{version=$version} | ConvertTo-Json | Set-Content -Encoding utf8NoBOM $override
        $env:THINKBEYOND_RELEASE_SHA = $env:GITHUB_SHA
        pnpm run desktop:build --config $override
    } else {
        pnpm run desktop:build
    }
    foreach ($format in 'nsis','msi') {
        $pattern = if ($format -eq 'nsis') { '*.exe' } else { '*.msi' }
        $files = @(Get-ChildItem "target/release/bundle/$format" -Filter $pattern -File |
            Where-Object { $_.Name.Contains("_${version}_") })
        if ($files.Count -ne 1) { throw "Expected one $format installer for $version." }
        $file = "ThinkBeyond$($files[0].Extension)"
        Copy-Item -LiteralPath $files[0].FullName -Destination "outputs/$file" -Force
        $assets += $file
    }
    $installer = New-Object -ComObject WindowsInstaller.Installer
    $db = $installer.OpenDatabase((Resolve-Path outputs/ThinkBeyond.msi).Path, 0)
    $view = $db.OpenView("SELECT ``Value`` FROM ``Property`` WHERE ``Property``='ProductVersion'")
    $view.Execute()
    $productVersion = $view.Fetch().StringData(1)
    $view.Close()
    if ($productVersion -ne $version) { throw 'MSI version mismatch.' }
    if ($Release) { "version=$productVersion" >> $env:GITHUB_OUTPUT }
}
$sums = foreach ($asset in $assets) {
    $item = Get-Item -LiteralPath (Join-Path 'outputs' $asset)
    if (!$item.Length) { throw "Empty package: $asset" }
    $digest = (Get-FileHash -LiteralPath $item.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    "$digest  $asset"
}
$sums | Set-Content -LiteralPath outputs/SHA256SUMS.txt -Encoding utf8NoBOM
Write-Output "Verified $($assets.Count) local packages in outputs/."
