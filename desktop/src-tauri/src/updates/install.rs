//! Stage privately and transfer ownership only after the Windows helper has
//! locked the verified bytes and acquired the per-user installation lock.
use super::{FileInfo, Phase, Release, Status, save_verified, version, windows_dir};
use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    process::Stdio,
    time::Duration,
};
use tempfile::TempDir;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    process::{Child, Command},
    time::timeout,
};

pub(super) const BUSY: &str = "此版本已安装或有其他窗口正在更新。请关闭其他思无界窗口后重新检查。";
const FAILED: &str = "无法启动更新，思无界未退出。请重试或前往平台下载页。";
const HELPER: &str = include_str!("install.ps1");

// The receipt covers old shortcuts and duplicate installations. It can only
// suppress an upgrade, never select a release or supply a path to run.
pub(super) fn check_receipt(cache: Option<&Path>, candidate: &Release) -> Result<(), Phase> {
    let path = cache.ok_or(Phase::Pending)?.join("installed.version");
    match fs::read_to_string(path) {
        Ok(value) if version(value.trim()) >= version(&candidate.version) => Err(Phase::Installed),
        Ok(_) => Ok(()),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(()),
        Err(_) => Err(Phase::Pending),
    }
}

pub(super) fn ensure_current(
    status: &Status,
    pinned: &Release,
    fresh: &Release,
) -> Result<(), &'static str> {
    if pinned != fresh || !status.newer(pinned) || status.available(&pinned.tag)? != *pinned {
        return Err("平台版本已变化，请重新检查更新。");
    }
    Ok(())
}

pub(super) async fn stage(
    cache: PathBuf,
    file: FileInfo,
    data: Vec<u8>,
) -> Result<TempDir, &'static str> {
    tokio::task::spawn_blocking(move || {
        fs::create_dir_all(&cache).map_err(|_| FAILED)?;
        let dir = tempfile::Builder::new()
            .prefix("setup-")
            .tempdir_in(cache)
            .map_err(|_| FAILED)?;
        save_verified(&dir.path().join("ThinkBeyond.exe"), &data, &file)?;
        Ok(dir)
    })
    .await
    .map_err(|_| FAILED)?
}

fn launch(dir: &TempDir, release: &Release, script: &str) -> Result<Child, &'static str> {
    let system = windows_dir().ok_or(FAILED)?.join("System32");
    // All code is embedded at build time. Paths and metadata are passed as
    // values, never interpolated into PowerShell or supplied by the webview.
    Command::new(system.join(r"WindowsPowerShell\v1.0\powershell.exe"))
        .current_dir(system)
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .env("TB_SETUP_PARENT", std::process::id().to_string())
        .env("TB_SETUP_DIR", dir.path())
        .env("TB_SETUP_VERSION", &release.version)
        .env("TB_SETUP_HASH", &release.files.exe.sha256)
        .env("TB_SETUP_SIZE", release.files.exe.size.to_string())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(0x08000000)
        .spawn()
        .map_err(|_| FAILED)
}

async fn agree(child: &mut Child) -> Result<(), &'static str> {
    let signal = child
        .stdout
        .take()
        .ok_or(FAILED)?
        .read_u8()
        .await
        .map_err(|_| FAILED)?;
    match signal {
        b'B' => return Err(BUSY),
        b'R' => {}
        _ => return Err(FAILED),
    }
    child
        .stdin
        .take()
        .ok_or(FAILED)?
        .write_all(b"go\n")
        .await
        .map_err(|_| FAILED)
}

pub(super) async fn handoff(dir: TempDir, release: &Release) -> Result<(), &'static str> {
    let mut child = launch(&dir, release, HELPER)?;
    let result = timeout(Duration::from_secs(30), agree(&mut child))
        .await
        .unwrap_or(Err(FAILED));
    if result.is_err() {
        let _ = child.kill().await;
    } else {
        // The helper now owns cleanup. It waits for the GUI process to exit
        // normally before asking Windows to open the installer.
        let _ = dir.keep();
    }
    result
}

#[cfg(test)]
mod tests;
