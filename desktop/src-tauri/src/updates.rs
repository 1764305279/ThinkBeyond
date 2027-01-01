//! Checks and user-requested downloads use the public ThinkBeyond platform only.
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
    fn finish(&mut self, result: Result<Release, Phase>) {
        self.phase = match result {
            Ok(release) => {
                let newer = match (version(&self.version), version(&release.version)) {
                    (Some(current), Some(candidate)) => candidate > current,
                    _ => false,
                };
                let phase = match &self.current {
                    None => Phase::Local,
                    Some(current) if current != &release.tag && newer => Phase::Available,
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
            .filter(|r| self.phase == Phase::Available && r.tag == tag)
            .cloned()
            .ok_or("平台版本已变化或尚未确认，请重新检查更新。")
    }
}

pub struct Updates {
    status: Mutex<Status>,
    manual: Notify,
    download: tokio::sync::Mutex<()>,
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
    #[serde(rename = "ThinkBeyond.msi")]
    msi: FileInfo,
}

#[derive(Debug, Clone, Deserialize, PartialEq, Eq)]
struct FileInfo {
    size: usize,
    sha256: String,
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Format {
    Exe,
    Msi,
}

impl Format {
    fn extension(self) -> &'static str {
        match self {
            Self::Exe => "exe",
            Self::Msi => "msi",
        }
    }

    fn file(self, release: &Release) -> &FileInfo {
        match self {
            Self::Exe => &release.files.exe,
            Self::Msi => &release.files.msi,
        }
    }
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
    for item in [&release.files.exe, &release.files.msi] {
        if !(1..=MAX_INSTALLER).contains(&item.size) || !hex(&item.sha256, 64) {
            return None;
        }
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
    Installer(&'a Release, Format),
}

impl Resource<'_> {
    fn url(&self) -> String {
        match self {
            Self::Index => format!("{LATEST}/index.json"),
            Self::Installer(r, f) => format!("{LATEST}/{}/ThinkBeyond.{}", r.tag, f.extension()),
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
        Resource::Index => (16384, 15),
        Resource::Installer(r, f) => (f.file(r).size, 300),
    };
    let system = windows_dir().ok_or(Phase::Unreachable)?.join("System32");
    let mut cmd = Command::new(system.join("curl.exe"));
    cmd.current_dir(system)
        .args([
            "--disable",
            "--silent",
            "--fail",
            "--no-location",
            "--header",
            "Cache-Control: no-cache",
            "--max-time",
            &seconds.to_string(),
            "--max-filesize",
            &limit.to_string(),
            "--proto",
            "=https",
            "--write-out",
            "%{http_code}",
            &resource.url(),
        ])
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
    format: Format,
    tag: String,
) -> Result<bool, &'static str> {
    let _guard = updates
        .download
        .try_lock()
        .map_err(|_| "已有安装包正在下载。")?;
    let release = updates.status.lock().unwrap().available(&tag)?;
    let ext = format.extension();
    let Some(target) = rfd::AsyncFileDialog::new()
        .set_parent(&window)
        .set_title("保存思无界安装包")
        .add_filter("Windows 安装包", &[ext])
        .set_file_name(format!("ThinkBeyond-{}.{}", release.version, ext))
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let path = target.path().to_owned();
    if !path
        .extension()
        .is_some_and(|value| value.eq_ignore_ascii_case(ext))
    {
        return Err("请保留所选安装包的文件扩展名。");
    }
    // The platform serves only its active tag. Pin the bytes to the release
    // displayed at the click, even if the user left the file picker open.
    if updates.status.lock().unwrap().available(&tag)? != release {
        return Err("平台版本已变化，请重新检查更新。");
    }
    let data = fetch(Resource::Installer(&release, format))
        .await
        .map_err(|_| "平台安装包暂不可用，请检查网络并重新检查更新。")?;
    tokio::task::spawn_blocking(move || save_verified(&path, &data, format.file(&release)))
        .await
        .map_err(|_| "无法保存安装包，请重试。")??;
    Ok(true)
}

#[tauri::command]
pub fn update_status(updates: State<'_, Updates>, refresh: bool) -> Status {
    let mut status = updates.status.lock().unwrap();
    if refresh && status.phase != Phase::Checking {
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
            current: option_env!("THINKBEYOND_RELEASE_SHA").and_then(tag),
            version: app.package_info().version.to_string(),
            release: None,
            phase: Phase::Checking,
        }),
        manual: Notify::new(),
        download: tokio::sync::Mutex::new(()),
    });
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        let updates = handle.state::<Updates>();
        let mut next = Instant::now();
        loop {
            // A single worker serializes startup, manual and periodic checks.
            // Manual checks do not postpone the next scheduled one.
            wait_for_check(&updates.manual, &mut next).await;
            {
                let mut status = updates.status.lock().unwrap();
                status.phase = Phase::Checking;
                let _ = handle.emit("update-status", status.clone());
            }
            let result = latest().await;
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
        // Independently computed digests of the two test fixtures.
        let data = json!({"tag":NAME,"version":v,"files":{
            "ThinkBeyond.exe":{"size":10,"sha256":"873010dd93934077512100b14803ed10ee674ad32097092826e4de507dd83be9"},
            "ThinkBeyond.msi":{"size":10,"sha256":"1d1904609643d6f9f6ca4793dc551436a8a4df0ea7c518dddbafdf3ef72f4be4"}
        }});
        manifest(data.to_string().as_bytes()).unwrap()
    }

    #[test]
    fn requires_both_windows_installers_and_complete_metadata() {
        let file = json!({"size":1,"sha256":"a".repeat(64)});
        let good = json!({"tag":NAME,"version":"0.3.10","files":{"ThinkBeyond.exe":file,"ThinkBeyond.msi":file}});
        let parse = |value: &serde_json::Value| manifest(value.to_string().as_bytes());
        assert_eq!(parse(&good).unwrap().tag, NAME);
        for (key, bad) in [
            ("/tag", json!("main-01234567890z")),
            ("/version", json!("0.3.0")),
            ("/version", json!("0.3.1.4")),
            ("/version", json!("0.3.02")),
            ("/version", json!("0.3.-1")),
            ("/files/ThinkBeyond.exe", json!(null)),
            ("/files/ThinkBeyond.msi/size", json!(0)),
            ("/files/ThinkBeyond.exe/size", json!(67108865)),
            ("/files/ThinkBeyond.msi/sha256", json!("z".repeat(64))),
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
        for format in [Format::Exe, Format::Msi] {
            assert_eq!(
                Resource::Installer(&release, format).url(),
                format!(
                    "https://tb.jihutuku.cn/download/{NAME}/ThinkBeyond.{}",
                    format.extension()
                )
            );
        }
        assert!(serde_json::from_str::<Format>(r#""../other.exe""#).is_err());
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
        for (format, data) in [(Format::Exe, b"sample-exe"), (Format::Msi, b"sample-msi")] {
            let path = dir.path().join(format!("测试.{}", format.extension()));
            let info = format.file(&r);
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
        }
        assert_eq!(dir.path().read_dir().unwrap().count(), 2);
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
