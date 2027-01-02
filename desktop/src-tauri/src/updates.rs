//! The webview can request a confirmed release, never a path, URL or command.
mod install;

use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    fmt::Write as _,
    io::Write,
    path::{Path, PathBuf},
    process::Stdio,
    sync::Mutex,
    time::Duration,
};
use tauri::{AppHandle, Emitter, Manager, State, WebviewWindow};
use tempfile::NamedTempFile;
use tokio::{
    io::AsyncReadExt,
    process::Command,
    sync::Notify,
    time::{Instant, timeout, timeout_at},
};

const PERIOD: Duration = Duration::from_secs(10 * 60);
const LATEST: &str = "https://tb.jihutuku.cn/download";
const MAX_INSTALLER: usize = 64 * 1024 * 1024;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Checking,
    Current,
    Available,
    Local,
    Pending,
    Unreachable,
    Installed,
    Installing,
}

#[derive(Clone, Serialize)]
pub struct Status {
    phase: Phase,
    version: String,
    current: Option<String>,
    #[serde(flatten)]
    release: Option<Release>,
}

impl Status {
    fn newer(&self, release: &Release) -> bool {
        self.current.as_ref().is_some_and(|tag| *tag != release.tag)
            && matches!((version(&self.version), version(&release.version)),
                (Some(current), Some(candidate)) if candidate > current && current[2] > 0)
    }

    fn finish(&mut self, result: Result<Release, Phase>) {
        self.phase = match result {
            Ok(release) => {
                let phase = match &self.current {
                    None => Phase::Local,
                    Some(_) if self.newer(&release) => Phase::Available,
                    Some(_) => Phase::Current,
                };
                self.release = Some(release);
                phase
            }
            // Keep the last confirmed release visible through a temporary outage.
            Err(phase) => phase,
        }
    }

    fn available(&self, tag: &str) -> Result<Release, &'static str> {
        self.release
            .as_ref()
            .filter(|r| self.phase == Phase::Available && r.tag == tag && self.newer(r))
            .cloned()
            .ok_or("平台版本已变化或尚未确认，请重新检查更新。")
    }
}

pub struct Updates {
    status: Mutex<Status>,
    manual: Notify,
    download: tokio::sync::Mutex<()>,
    cache: Option<PathBuf>,
}

fn tag(sha: &str) -> Option<String> {
    (sha.len() == 40 && sha.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f')))
        .then(|| format!("main-{}", &sha[..12]))
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
struct Release {
    #[serde(rename(serialize = "latest"))]
    tag: String,
    #[serde(rename(serialize = "latest_version"))]
    version: String,
    #[serde(skip_serializing)]
    files: Installers,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
struct Installers {
    #[serde(rename = "ThinkBeyond.exe")]
    exe: FileInfo,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
struct FileInfo {
    size: usize,
    sha256: String,
}

fn version(value: &str) -> Option<[u32; 3]> {
    let mut parts = value.split('.');
    let mut number = || {
        let field = parts.next()?;
        if field.len() > 5
            || !field.bytes().all(|b| b.is_ascii_digit())
            || (field.len() > 1 && field.starts_with('0'))
        {
            return None;
        }
        field.parse().ok()
    };
    let result = [number()?, number()?, number()?];
    parts.next().is_none().then_some(result)
}

fn manifest(bytes: &[u8]) -> Option<Release> {
    let release: Release = serde_json::from_slice(bytes).ok()?;
    let hex =
        |s: &str, len| s.len() == len && s.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'));
    if !hex(release.tag.strip_prefix("main-")?, 12) || version(&release.version)?[2] == 0 {
        return None;
    }
    let item = &release.files.exe;
    if !(1..=MAX_INSTALLER).contains(&item.size) || !hex(&item.sha256, 64) {
        return None;
    }
    Some(release)
}

fn windows_dir() -> Option<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
}

// Only these two kinds of paths can leave the process. The tag comes from
// manifest(), never from the webview. Ignore any URLs supplied by the server.
enum Resource<'a> {
    Index,
    Probe(&'a Release),
    Installer(&'a Release),
}

impl Resource<'_> {
    fn url(&self) -> String {
        match self {
            Self::Index => format!("{LATEST}/index.json"),
            Self::Probe(r) | Self::Installer(r) => format!("{LATEST}/{}/ThinkBeyond.exe", r.tag),
        }
    }
}

fn response(mut bytes: Vec<u8>, success: bool, limit: usize) -> Result<Vec<u8>, Phase> {
    let body_len = bytes.len().checked_sub(3).ok_or(Phase::Unreachable)?;
    match &bytes[body_len..] {
        b"200" if success && body_len <= limit => {
            bytes.truncate(body_len);
            Ok(bytes)
        }
        b"404" | b"410" => Err(Phase::Pending),
        _ => Err(Phase::Unreachable),
    }
}

async fn fetch(resource: Resource<'_>) -> Result<Vec<u8>, Phase> {
    let (limit, seconds) = match resource {
        Resource::Index | Resource::Probe(_) => (16384, 15),
        Resource::Installer(r) => (r.files.exe.size, 300),
    };
    let system = windows_dir().ok_or(Phase::Unreachable)?.join("System32");
    let mut cmd = Command::new(system.join("curl.exe"));
    cmd.current_dir(system).args([
        "--disable",
        "--silent",
        "--fail",
        "--no-location",
        "--header",
        "Cache-Control: no-cache",
        "--max-time",
        &seconds.to_string(),
        "--proto",
        "=https",
        "--write-out",
        "%{http_code}",
    ]);
    if matches!(resource, Resource::Probe(_)) {
        // The HEAD response describes the EXE, not the size of the headers.
        cmd.arg("--head");
    } else {
        cmd.arg("--max-filesize").arg(limit.to_string());
    }
    cmd.arg(resource.url())
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .kill_on_drop(true)
        .creation_flags(0x08000000);
    timeout(Duration::from_secs(seconds + 5), async {
        let mut child = cmd.spawn().map_err(|_| Phase::Unreachable)?;
        // Older Windows curl versions cannot bound a chunked transfer.
        // Allow three bytes for the HTTP status and one for overflow detection.
        let mut bytes = Vec::with_capacity(limit + 4);
        child
            .stdout
            .take()
            .ok_or(Phase::Unreachable)?
            .take(limit as u64 + 4)
            .read_to_end(&mut bytes)
            .await
            .map_err(|_| Phase::Unreachable)?;
        if bytes.len() > limit + 3 {
            return Err(Phase::Unreachable);
        }
        let exit = child.wait().await.map_err(|_| Phase::Unreachable)?;
        response(bytes, exit.success(), limit)
    })
    .await
    .map_err(|_| Phase::Unreachable)?
}

async fn latest() -> Result<Release, Phase> {
    manifest(&fetch(Resource::Index).await?).ok_or(Phase::Pending)
}

fn probe_matches(headers: &[u8], expected: usize) -> bool {
    // curl can include an earlier CONNECT response. Only trust the final set.
    let headers = String::from_utf8_lossy(headers);
    let final_headers = headers.rsplit("HTTP/").next().unwrap_or_default();
    let mut lengths = final_headers.lines().filter_map(|line| {
        let (name, value) = line.split_once(':')?;
        name.eq_ignore_ascii_case("content-length")
            .then(|| value.trim().parse::<usize>().ok())
    });
    lengths.next() == Some(Some(expected)) && lengths.next().is_none()
}

async fn check(updates: &Updates) -> Result<Release, Phase> {
    let release = latest().await?;
    if updates.status.lock().unwrap().newer(&release) {
        install::check_receipt(updates.cache.as_deref(), &release)?;
        let headers = fetch(Resource::Probe(&release)).await?;
        if !probe_matches(&headers, release.files.exe.size) {
            return Err(Phase::Pending);
        }
    }
    Ok(release)
}

fn sha256_hex(data: &[u8]) -> String {
    let mut output = String::with_capacity(64);
    for byte in Sha256::digest(data) {
        write!(&mut output, "{byte:02x}").expect("writing to a String cannot fail");
    }
    output
}

fn save_verified(path: &Path, data: &[u8], file: &FileInfo) -> Result<(), &'static str> {
    if data.len() != file.size || sha256_hex(data) != file.sha256 {
        return Err("安装包校验失败，未保存文件。请重新检查更新。");
    }
    // Preserve Windows' Internet zone warning on the verified installer.
    // Only publish the completed file, never replace an existing download.
    let save = || -> std::io::Result<()> {
        let mut temp =
            NamedTempFile::new_in(path.parent().ok_or(std::io::ErrorKind::InvalidInput)?)?;
        temp.write_all(data)?;
        temp.as_file().sync_all()?;
        let mut zone = temp.path().as_os_str().to_owned();
        zone.push(":Zone.Identifier");
        std::fs::write(zone, b"[ZoneTransfer]\r\nZoneId=3\r\n")?;
        temp.persist_noclobber(path)?;
        Ok(())
    };
    save().map_err(|err| match err.kind() {
        std::io::ErrorKind::AlreadyExists => "同名文件已存在，请使用新的文件名。",
        _ => "无法保存安装包，请选择其他位置或前往平台下载页。",
    })
}

#[tauri::command]
pub async fn download_installer(
    window: WebviewWindow,
    updates: State<'_, Updates>,
    tag: String,
) -> Result<bool, &'static str> {
    let _guard = updates
        .download
        .try_lock()
        .map_err(|_| "已有安装包正在下载。")?;
    let release = updates.status.lock().unwrap().available(&tag)?;
    let cache = updates
        .cache
        .as_deref()
        .ok_or("无法访问更新目录，请前往平台下载页。")?;
    install::check_receipt(Some(cache), &release).map_err(|_| install::BUSY)?;
    let data = fetch(Resource::Installer(&release))
        .await
        .map_err(|_| "平台安装包暂不可用，请检查网络并重新检查更新。")?;
    let dir = install::stage(cache.to_owned(), release.files.exe.clone(), data).await?;
    // The user may have continued editing or closed the panel during the GET.
    let confirmation = rfd::AsyncMessageDialog::new()
        .set_parent(&window)
        .set_title("安装更新并重启思无界")
        .set_description(format!(
            "v{} 安装包已校验。请确认工程已保存。点击确定将退出思无界并安装，成功后自动重启。",
            release.version
        ))
        .set_buttons(rfd::MessageButtons::OkCancel)
        .show()
        .await;
    let accepted = finish_install(&updates, &release, dir, confirmation).await?;
    if accepted {
        window.app_handle().exit(0);
    }
    Ok(accepted)
}

async fn finish_install(
    updates: &Updates,
    release: &Release,
    dir: tempfile::TempDir,
    confirmation: rfd::MessageDialogResult,
) -> Result<bool, &'static str> {
    if confirmation != rfd::MessageDialogResult::Ok {
        return Ok(false);
    }
    // Recheck after both the transfer and the confirmation, before committing to exit.
    let fresh = latest()
        .await
        .map_err(|_| "无法再次确认平台版本，请检查网络后重试。")?;
    install::ensure_current(&updates.status.lock().unwrap(), release, &fresh)?;
    install::handoff(dir, release).await?;
    updates.status.lock().unwrap().phase = Phase::Installing;
    Ok(true)
}

#[tauri::command]
pub fn update_status(updates: State<'_, Updates>, refresh: bool) -> Status {
    let mut status = updates.status.lock().unwrap();
    if refresh && !matches!(status.phase, Phase::Checking | Phase::Installing) {
        status.phase = Phase::Checking;
        updates.manual.notify_one();
    }
    status.clone()
}

#[tauri::command]
pub fn open_release_page() -> Result<(), ()> {
    // No URL, program, or command line from the webview or release metadata.
    std::process::Command::new(windows_dir().ok_or(())?.join("explorer.exe"))
        .arg(LATEST)
        .spawn()
        .map(|_| ())
        .map_err(|_| ())
}

async fn wait_for_check(manual: &Notify, next: &mut Instant) {
    let _ = timeout_at(*next, manual.notified()).await;
    let now = Instant::now();
    if now >= *next {
        *next = now + PERIOD;
    }
}

pub fn start(app: &AppHandle) {
    app.manage(Updates {
        status: Mutex::new(Status {
            current: option_env!("THINKBEYOND_RELEASE_SHA")
                .and_then(tag)
                .filter(|_| app.package_info().version.patch > 0),
            version: app.package_info().version.to_string(),
            release: None,
            phase: Phase::Checking,
        }),
        manual: Notify::new(),
        download: tokio::sync::Mutex::new(()),
        cache: app
            .path()
            .app_local_data_dir()
            .ok()
            .map(|p| p.join("updates")),
    });
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let updates = handle.state::<Updates>();
        let mut next = Instant::now();
        loop {
            // A single worker serializes startup, manual and periodic checks.
            // Manual checks do not postpone the next scheduled one.
            wait_for_check(&updates.manual, &mut next).await;
            // Never replace a pinned release during an install or queue a second install.
            let _guard = updates.download.lock().await;
            {
                let mut status = updates.status.lock().unwrap();
                if status.phase == Phase::Installing {
                    break;
                }
                status.phase = Phase::Checking;
                let _ = handle.emit("update-status", status.clone());
            }
            let result = check(&updates).await;
            let mut status = updates.status.lock().unwrap();
            status.finish(result);
            let _ = handle.emit("update-status", status.clone());
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    const NAME: &str = "main-1234567890ab";

    fn sample(v: &str) -> Release {
        // Independently computed digest of the test fixture.
        let data = json!({"tag":NAME,"version":v,"files":{
            "ThinkBeyond.exe":{"size":10,"sha256":"873010dd93934077512100b14803ed10ee674ad32097092826e4de507dd83be9"}
        }});
        manifest(data.to_string().as_bytes()).unwrap()
    }

    #[test]
    fn requires_valid_exe_metadata_and_accepts_legacy_manifests() {
        let file = json!({"size":1,"sha256":"a".repeat(64)});
        let good = json!({"tag":NAME,"version":"0.3.10","files":{"ThinkBeyond.exe":file}});
        let parse = |value: &serde_json::Value| manifest(value.to_string().as_bytes());
        assert_eq!(parse(&good).unwrap().tag, NAME);
        let mut legacy = good.clone();
        legacy["files"]["ThinkBeyond.msi"] = file;
        assert_eq!(parse(&legacy), parse(&good));
        legacy["files"]
            .as_object_mut()
            .unwrap()
            .remove("ThinkBeyond.exe");
        assert!(parse(&legacy).is_none());
        for (key, bad) in [
            ("/tag", json!("main-01234567890z")),
            ("/version", json!("0.3.0")),
            ("/version", json!("0.3.1.4")),
            ("/version", json!("00.5.11")),
            ("/version", json!("0.05.11")),
            ("/version", json!("0.5.011")),
            ("/version", json!("0.3.02")),
            ("/version", json!("0.3.-1")),
            ("/files/ThinkBeyond.exe", json!(null)),
            ("/files/ThinkBeyond.exe/size", json!(0)),
            ("/files/ThinkBeyond.exe/size", json!(67108865)),
            ("/files/ThinkBeyond.exe/sha256", json!("z".repeat(64))),
            ("/files/ThinkBeyond.exe/sha256", json!("a".repeat(63))),
        ] {
            let mut invalid = good.clone();
            *invalid.pointer_mut(key).unwrap() = bad;
            assert!(parse(&invalid).is_none());
        }
        assert!(manifest(b"{").is_none());
        assert!(manifest(br#"{"tag":null}"#).is_none());
    }

    #[test]
    fn platform_owns_every_url_and_only_bounded_200_responses_are_accepted() {
        let release = sample("0.4.20");
        assert_eq!(
            Resource::Index.url(),
            "https://tb.jihutuku.cn/download/index.json"
        );
        assert_eq!(
            Resource::Installer(&release).url(),
            format!("https://tb.jihutuku.cn/download/{NAME}/ThinkBeyond.exe")
        );
        assert_eq!(response(b"abc200".to_vec(), true, 3).unwrap(), b"abc");
        assert_eq!(response(b"404".to_vec(), false, 3), Err(Phase::Pending));
        for (bytes, ok) in [
            ("abc302", true),
            ("abc403", false),
            ("abc200", false),
            ("abcd200", true),
            ("", false),
        ] {
            assert!(response(bytes.as_bytes().to_vec(), ok, 3).is_err());
        }
    }

    #[test]
    fn saves_only_matching_installer_with_internet_zone_and_never_overwrites() {
        let dir = tempfile::tempdir().unwrap();
        let r = sample("0.4.2");
        let data = b"sample-exe";
        let path = dir.path().join("测试.exe");
        let info = &r.files.exe;
        for bad in [&data[..4], &b"corrupted!"[..]] {
            assert!(save_verified(&path, bad, info).is_err());
            assert!(!path.exists());
        }
        save_verified(&path, data, info).unwrap();
        assert_eq!(std::fs::read(&path).unwrap(), data);
        let zone = format!("{}:Zone.Identifier", path.display());
        assert!(std::fs::read_to_string(zone).unwrap().contains("ZoneId=3"));
        std::fs::write(&path, b"keep").unwrap();
        assert!(save_verified(&path, data, info).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"keep");
        assert_eq!(dir.path().read_dir().unwrap().count(), 1);
    }

    #[test]
    fn distinguishes_newer_from_equal_older_same_tag_local_and_offline() {
        let mut status = Status {
            phase: Phase::Checking,
            current: None,
            release: None,
            version: String::from("0.3.9"),
        };
        let release = |v: &str| Ok(sample(v));
        assert!(status.available(NAME).is_err());
        status.finish(release("0.3.10"));
        assert_eq!(status.phase, Phase::Local);
        assert!(status.available(NAME).is_err());
        status.current = Some(NAME.into());
        status.finish(release("0.3.10"));
        assert_eq!(status.phase, Phase::Current);
        status.current = Some("main-000000000000".into());
        for v in ["0.3.9", "0.2.999", "0.3.8"] {
            status.finish(release(v));
            assert_eq!(status.phase, Phase::Current);
            assert!(status.available(NAME).is_err());
        }
        for v in ["0.3.10", "0.4.1", "1.0.1"] {
            status.finish(release(v));
            assert_eq!(status.phase, Phase::Available);
            assert_eq!(status.available(NAME).unwrap(), sample(v));
            assert!(status.available("main-222222222222").is_err());
            assert_eq!(json!(status)["latest_version"], v);
            assert!(json!(status).get("files").is_none());
        }
        status.finish(Err(Phase::Unreachable));
        assert_eq!(status.phase, Phase::Unreachable);
        assert_eq!(json!(status)["latest"], NAME);
        assert!(status.available(NAME).is_err());
    }

    #[test]
    fn download_requires_a_strictly_newer_release_even_with_a_stale_available_flag() {
        let mut status = Status {
            phase: Phase::Available,
            version: "0.5.9".into(),
            current: Some("main-000000000000".into()),
            release: Some(sample("0.5.11")),
        };
        assert!(status.available(NAME).is_ok());
        for current in ["0.5.11", "0.5.12", "0.6.1", "0.05.9", "0.5.0"] {
            status.version = current.into();
            assert!(status.available(NAME).is_err(), "{current}");
        }
        status.version = "0.5.9".into();
        status.current = Some(NAME.into());
        assert!(status.available(NAME).is_err());
        status.current = None;
        assert!(status.available(NAME).is_err());
    }

    #[test]
    fn outages_disable_downloads_until_a_successful_retry() {
        let mut status = Status {
            phase: Phase::Checking,
            current: Some("main-000000000000".into()),
            version: "0.5.9".into(),
            release: None,
        };
        status.finish(Ok(sample("0.5.11")));
        for (body, phase) in [
            ("", Phase::Unreachable),
            ("503", Phase::Unreachable),
            ("404", Phase::Pending),
        ] {
            let failure = response(body.as_bytes().to_vec(), false, 16).unwrap_err();
            status.finish(Err(failure));
            assert_eq!(status.phase, phase);
            assert_eq!(json!(status)["latest_version"], "0.5.11");
            assert!(status.available(NAME).is_err());
            status.finish(Ok(sample("0.5.11")));
            assert!(status.available(NAME).is_ok());
        }
    }

    #[test]
    fn startup_and_ten_minute_schedule_survive_manual_checks_and_sleep() {
        tokio::runtime::Builder::new_current_thread()
            .enable_time()
            .start_paused(true)
            .build()
            .unwrap()
            .block_on(async {
                let start = Instant::now();
                let wake = Notify::new();
                let mut next = start;
                wait_for_check(&wake, &mut next).await;
                assert_eq!(Instant::now(), start);
                tokio::time::advance(Duration::from_secs(599)).await;
                wake.notify_one();
                wait_for_check(&wake, &mut next).await;
                assert_eq!(Instant::now() - start, Duration::from_secs(599));
                for seconds in [600, 1200, 1800] {
                    wait_for_check(&wake, &mut next).await;
                    assert_eq!(Instant::now() - start, Duration::from_secs(seconds));
                }
                tokio::time::advance(Duration::from_secs(3600)).await;
                wait_for_check(&wake, &mut next).await;
                assert_eq!(next - Instant::now(), Duration::from_secs(600));
            });
    }
}
