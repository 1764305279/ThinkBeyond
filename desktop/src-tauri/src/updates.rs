//! Read only the public installer manifest. The webview never supplies a URL.
use serde::Serialize;
use std::{path::PathBuf, sync::Mutex, time::Duration};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::{
    process::Command,
    sync::Notify,
    time::{Instant, timeout, timeout_at},
};

const PERIOD: Duration = Duration::from_secs(10 * 60);
const LIMIT: Duration = Duration::from_secs(30);
const LATEST: &str = "https://tb.jihutuku.cn/download";
const INDEX: &str = "https://tb.jihutuku.cn/download/index.json";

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
    latest: Option<String>,
    latest_version: Option<String>,
}

impl Status {
    fn finish(&mut self, result: Result<Release, Phase>) {
        self.phase = match result {
            Ok(release) => {
                let newer = match (version(&self.version), version(&release.version)) {
                    (Some(current), Some(candidate)) => candidate > current,
                    _ => false,
                };
                self.latest = Some(release.tag);
                self.latest_version = Some(release.version);
                match &self.current {
                    None => Phase::Local,
                    Some(_) if self.current != self.latest && newer => Phase::Available,
                    Some(_) => Phase::Current,
                }
            }
            // Keep the last confirmed release visible through a temporary outage.
            Err(phase) => phase,
        }
    }
}

pub struct Updates {
    status: Mutex<Status>,
    manual: Notify,
}

fn tag(sha: &str) -> Option<String> {
    (sha.len() == 40 && sha.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f')))
        .then(|| format!("main-{}", &sha[..12]))
}

struct Release {
    tag: String,
    version: String,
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
    let data: serde_json::Value = serde_json::from_slice(bytes).ok()?;
    let name = data["tag"].as_str()?;
    let v = data["version"].as_str()?;
    let hex =
        |s: &str, len| s.len() == len && s.bytes().all(|c| matches!(c, b'0'..=b'9' | b'a'..=b'f'));
    if !hex(name.strip_prefix("main-")?, 12) || version(v)?[2] == 0 {
        return None;
    }
    for file in ["ThinkBeyond.exe", "ThinkBeyond.msi"] {
        let item = &data["files"][file];
        if !(1..=67_108_864).contains(&item["size"].as_u64()?) || !hex(item["sha256"].as_str()?, 64)
        {
            return None;
        }
    }
    Some(Release {
        tag: name.into(),
        version: v.into(),
    })
}

fn windows_dir() -> Option<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
}

async fn latest() -> Result<Release, Phase> {
    // Use the Windows system copy only. Ignore curlrc, disallow redirects and
    // reject non-200 responses even when the body resembles a valid index.
    let system = windows_dir().ok_or(Phase::Unreachable)?.join("System32");
    let mut cmd = Command::new(system.join("curl.exe"));
    cmd.current_dir(system)
        .args([
            "--disable",
            "--silent",
            "--fail",
            "--max-time",
            "15",
            "--max-filesize",
            "16384",
            "--proto",
            "=https",
            "--write-out",
            "%{http_code}",
            INDEX,
        ])
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .kill_on_drop(true)
        .creation_flags(0x08000000);
    let out = timeout(LIMIT, cmd.output())
        .await
        .map_err(|_| Phase::Unreachable)?
        .map_err(|_| Phase::Unreachable)?;
    if !out.status.success() || out.stdout.len() > 16387 {
        return Err(Phase::Unreachable);
    }
    manifest(out.stdout.strip_suffix(b"200").ok_or(Phase::Unreachable)?).ok_or(Phase::Pending)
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
            latest: None,
            latest_version: None,
            phase: Phase::Checking,
        }),
        manual: Notify::new(),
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
        assert_eq!(INDEX, format!("{LATEST}/index.json"));
    }

    #[test]
    fn distinguishes_newer_from_equal_older_same_tag_local_and_offline() {
        let mut status = Status {
            phase: Phase::Checking,
            current: None,
            latest: None,
            latest_version: None,
            version: String::from("0.3.9"),
        };
        let release = |v: &str| {
            Ok(Release {
                tag: NAME.into(),
                version: v.into(),
            })
        };
        status.finish(release("0.3.10"));
        assert_eq!(status.phase, Phase::Local);
        status.current = Some(NAME.into());
        status.finish(release("0.3.10"));
        assert_eq!(status.phase, Phase::Current);
        status.current = Some("main-000000000000".into());
        for v in ["0.3.9", "0.2.999", "0.3.8"] {
            status.finish(release(v));
            assert_eq!(status.phase, Phase::Current);
        }
        for v in ["0.3.10", "0.4.1", "1.0.1"] {
            status.finish(release(v));
            assert_eq!(status.phase, Phase::Available);
        }
        status.finish(Err(Phase::Unreachable));
        assert_eq!(status.phase, Phase::Unreachable);
        assert_eq!(status.latest.as_deref(), Some(NAME));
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
