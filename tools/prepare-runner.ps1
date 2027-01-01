# Download only. Registration stays in the official interactive runner console.
#Requires -Version 7.2
[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'
if (!$IsWindows -or [Runtime.InteropServices.RuntimeInformation]::OSArchitecture -ne 'X64') {
    throw 'Windows x64 is required.'
}
$parent = Join-Path $env:LOCALAPPDATA 'ThinkBeyond'
$folder = Join-Path $parent 'actions-runner'
if (Test-Path -LiteralPath $folder) {
    throw 'Runner directory already exists. Inspect the existing installation before continuing.'
}
$release = Invoke-RestMethod -Uri 'https://api.github.com/repos/actions/runner/releases/latest'
$tag = $release.tag_name
if ($tag -notmatch '^v\d+\.\d+\.\d+$') { throw 'Unexpected runner version.' }
$name = "actions-runner-win-x64-$($tag.Substring(1)).zip"
$asset = @($release.assets | Where-Object name -CEQ $name)
if ($asset.Count -ne 1 -or $asset[0].digest -cnotmatch '^sha256:[a-f0-9]{64}$') {
    throw 'Missing runner checksum.'
}
$archive = Join-Path $parent $name
if (Test-Path -LiteralPath $archive) { throw 'Download already exists. Check its origin first.' }
New-Item -ItemType Directory -Path $parent -Force | Out-Null
try {
    Invoke-WebRequest -Uri "https://github.com/actions/runner/releases/download/$tag/$name" -OutFile $archive
    if ((Get-FileHash -LiteralPath $archive -Algorithm SHA256).Hash -ne $asset[0].digest.Substring(7)) {
        throw 'Runner checksum mismatch.'
    }
    Expand-Archive -LiteralPath $archive -DestinationPath $folder
    foreach ($file in 'config.cmd', 'run.cmd', 'bin/Runner.Listener.exe') {
        if (!(Test-Path -LiteralPath (Join-Path $folder $file) -PathType Leaf)) {
            throw 'Incomplete runner download.'
        }
    }
    Write-Output "GitHub Actions runner $tag verified. Follow CONTRIBUTING.md to register it."
} finally {
    if (Test-Path -LiteralPath $archive -PathType Leaf) { Remove-Item -LiteralPath $archive }
}
