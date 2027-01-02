# Embedded Windows PowerShell helper. Do not run a setup on a broken pipe,
# failed verification, duplicate request, or a GUI that didn't exit.
$ErrorActionPreference = 'Stop'
$directory = $env:TB_SETUP_DIR
$cache = [IO.Directory]::GetParent($directory).FullName
$setup = [IO.Path]::Combine($directory, 'ThinkBeyond.exe')
$receipt = [IO.Path]::Combine($cache, 'installed.version')
$target = [version]$env:TB_SETUP_VERSION
$accepted = $false
$exited = $false
try {
    $parent = Get-Process -Id ([int]$env:TB_SETUP_PARENT)
    # Hold a handle even if the GUI terminates just after the handshake.
    $null = $parent.Handle
    $others = Get-Process -Name $parent.ProcessName | Where-Object { $_.Id -ne $parent.Id -and $_.Path -eq $parent.Path }
    if ($others) { [Console]::Write('B'); exit 1 }
    try {
        $lock = [IO.File]::Open([IO.Path]::Combine($cache, 'install.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    } catch {
        [Console]::Write('B')
        exit 1
    }
    # Match Rust's three canonical decimal fields before comparing numerically.
    # System.Version alone also accepts leading zeroes and extra fields.
    if ([IO.File]::Exists($receipt)) {
        $previous = [IO.File]::ReadAllText($receipt).Trim()
        if ($previous -cmatch '\A(?:0|[1-9][0-9]{0,4})(?:\.(?:0|[1-9][0-9]{0,4})){2}\z' -and [version]$previous -ge $target) {
            [Console]::Write('B')
            exit 1
        }
    }
    # Keep the EXE read-only from verification through installer completion.
    $stream = [IO.File]::Open($setup, 'Open', 'Read', 'Read')
    $sha = [Security.Cryptography.SHA256]::Create()
    $actual = [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '')
    if ($stream.Length -ne [long]$env:TB_SETUP_SIZE -or $actual -ne $env:TB_SETUP_HASH) { exit 1 }
    [Console]::Write('R')
    if ([Console]::ReadLine() -cne 'go') { exit 1 }
    $accepted = $true
    if (!$parent.WaitForExit(30000)) { exit 1 }
    $exited = $true

    # Windows PowerShell uses ShellExecute. Preserve the Internet zone and OS
    # prompts. NSIS shows progress (/P) and restarts only on success (/R).
    $installer = Start-Process -FilePath $setup -ArgumentList '/P','/UPDATE','/R' -WorkingDirectory $directory -PassThru
    $installer.WaitForExit()
    if ($installer.ExitCode -ne 0) { throw 'Setup cancelled or failed' }
    [IO.File]::WriteAllText($receipt, $target.ToString())
} catch {
    if ($exited) {
        Add-Type -AssemblyName System.Windows.Forms
        [void][Windows.Forms.MessageBox]::Show('安装未完成。请重新打开思无界，检查更新后重试，或前往平台下载页。', '思无界')
    }
    exit 1
} finally {
    if ($sha) { $sha.Dispose() }
    if ($stream) { $stream.Dispose() }
    if ($lock) { $lock.Dispose() }
    if ($accepted) {
        [IO.File]::Delete($setup)
        [IO.Directory]::Delete($directory)
    }
}
