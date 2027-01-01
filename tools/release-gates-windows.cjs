'use strict'
const {execFileSync} = require('node:child_process')
const {lstatSync, readFileSync, readdirSync} = require('node:fs')
const {join} = require('node:path')

// Query resources and the MSI Property table only. Never start an installer.
const metadata = `
$ErrorActionPreference = 'Stop'
$exe = [Diagnostics.FileVersionInfo]::GetVersionInfo($env:TB_CHECK_EXE)
$db = (New-Object -ComObject WindowsInstaller.Installer).OpenDatabase($env:TB_CHECK_MSI, 0)
$view = $db.OpenView('SELECT * FROM \`Property\`')
$view.Execute()
$props = @{}
while ($row = $view.Fetch()) { $props[$row.StringData(1)] = $row.StringData(2) }
$view.Close()
@{exe = $exe.ProductVersion; file = $exe.FileVersion; msi = $props.ProductVersion; product = $props.ProductName} | ConvertTo-Json -Compress
`

function readWindowsVersions(exe, msi) {
  if (process.platform !== 'win32') throw Error('Windows is required to inspect installer versions')
  try {
    const result = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', metadata], {
      env: {...process.env, TB_CHECK_EXE: exe, TB_CHECK_MSI: msi},
      encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
    })
    return JSON.parse(result)
  } catch {
    throw Error('Cannot read Windows installer version resources or MSI properties')
  }
}

function original(root, folder, extension, pattern, version) {
  const dir = join(root, 'target/release/bundle', folder)
  if (!lstatSync(dir).isDirectory()) throw Error('Invalid installer directory: ' + folder)
  const names = readdirSync(dir).filter(name => name.toLowerCase().endsWith(extension))
  if (names.length !== 1) throw Error('Expected exactly one original ' + extension + ' installer')
  if (pattern.exec(names[0])?.[1] !== version) throw Error('Original installer name/version mismatch: ' + extension)
  return join(dir, names[0])
}

function checkInstallers(root, assets, version, readVersions = readWindowsVersions) {
  const exe = original(root, 'nsis', '.exe', /^ThinkBeyond_(\d+\.\d+\.\d+)_x64-setup\.exe$/, version)
  const msi = original(root, 'msi', '.msi', /^ThinkBeyond_(\d+\.\d+\.\d+)_x64_[a-z]{2}-[A-Z]{2}\.msi$/, version)
  function compare() {
    for (const [name, path] of [['ThinkBeyond.exe', exe], ['ThinkBeyond.msi', msi]]) {
      const snapshot = assets.get(name)
      for (const file of [path, join(root, 'outputs', name)]) {
        if (!lstatSync(file).isFile() || !snapshot.equals(readFileSync(file))) {
          throw Error('Original and staged installer mismatch: ' + name)
        }
      }
    }
  }
  compare()
  const evidence = readVersions(exe, msi)
  // Windows sometimes exposes the zero fourth component of the NSIS version.
  const matches = value => value === version || value === version + '.0'
  if (!matches(evidence?.exe) || (evidence.file && !matches(evidence.file))) {
    throw Error('EXE version resource mismatch')
  }
  if (evidence.product !== 'ThinkBeyond' || evidence.msi !== version) {
    throw Error('MSI product or version mismatch')
  }
  compare()
}

module.exports = {checkInstallers}
