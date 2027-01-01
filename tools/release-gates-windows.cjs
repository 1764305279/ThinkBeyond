'use strict'
const {execFileSync} = require('node:child_process')
const {lstatSync, readFileSync, readdirSync} = require('node:fs')
const {join} = require('node:path')

// Read version resources without starting the installer.
const metadata = `
$ErrorActionPreference = 'Stop'
$exe = [Diagnostics.FileVersionInfo]::GetVersionInfo($env:TB_CHECK_EXE)
@{exe = $exe.ProductVersion; file = $exe.FileVersion; product = $exe.ProductName} | ConvertTo-Json -Compress
`

function readWindowsVersions(exe) {
  if (process.platform !== 'win32') throw Error('Windows is required to inspect installer versions')
  try {
    const result = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', metadata], {
      env: {...process.env, TB_CHECK_EXE: exe},
      encoding: 'utf8', timeout: 30000, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
    })
    return JSON.parse(result)
  } catch {
    throw Error('Cannot read Windows installer version resources')
  }
}

function checkInstallers(root, assets, version, readVersions = readWindowsVersions) {
  const dir = join(root, 'target/release/bundle/nsis')
  if (!lstatSync(dir).isDirectory()) throw Error('Invalid installer directory: nsis')
  const names = readdirSync(dir).filter(name => name.toLowerCase().endsWith('.exe'))
  if (names.length !== 1) throw Error('Expected exactly one original .exe installer')
  if (names[0] !== 'ThinkBeyond_' + version + '_x64-setup.exe') throw Error('Original installer name/version mismatch: .exe')
  const exe = join(dir, names[0])
  const snapshot = assets.get('ThinkBeyond.exe')
  function compare() {
    for (const file of [exe, join(root, 'outputs/ThinkBeyond.exe')]) {
      if (!lstatSync(file).isFile() || !snapshot.equals(readFileSync(file))) {
        throw Error('Original and staged installer mismatch: ThinkBeyond.exe')
      }
    }
  }
  compare()
  const evidence = readVersions(exe)
  // Windows sometimes exposes the zero fourth component of the NSIS version.
  const matches = value => value === version || value === version + '.0'
  if (!matches(evidence?.exe) || (evidence.file && !matches(evidence.file))) {
    throw Error('EXE version resource mismatch')
  }
  if (evidence.product !== 'ThinkBeyond') throw Error('EXE product mismatch')
  compare()
}

module.exports = {checkInstallers}
