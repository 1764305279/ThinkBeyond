//! Read-only checks for the private GitHub release channel. Authentication
//! stays in the user's GitHub CLI or Git installation, never in the webview.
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
const LATEST: &str = "https://github.com/1764305279/ThinkBeyond/releases/latest";
const REMOTE: &str = "https://github.com/1764305279/ThinkBeyond.git";
const ENDPOINT: &str = "/repos/1764305279/ThinkBeyond/releases/latest";

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Checking,
    Current,
    Available,
    Local,
    Pending,
    MissingClient,
    Unreachable,
}

#[derive(Clone, Serialize)]
pub struct Status {
    phase: Phase,
    version: String,
    current: Option<String>,
    latest: Option<String>,
}

impl Status {
    fn finish(&mut self, result: Result<String, Phase>) {
        self.phase = match result {
            Ok(tag) => {
                self.latest = Some(tag);
                match &self.current {
                    None => Phase::Local,
                    Some(_) if self.current == self.latest => Phase::Current,
                    Some(_) => Phase::Available,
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

fn github_release(bytes: &[u8]) -> Option<String> {
    let release: serde_json::Value = serde_json::from_slice(bytes).ok()?;
    let name = tag(release.get("target_commitish")?.as_str()?)?;
    if release.get("draft")? != false
        || release.get("prerelease")? != false
        || release.get("tag_name")? != &name
    {
        return None;
    }
    let assets = release.get("assets")?.as_array()?;
    ["ThinkBeyond.exe", "ThinkBeyond.msi", "SHA256SUMS.txt"]
        .iter()
        .all(|&file| {
            assets.iter().any(|a| {
                a["name"] == file && a["state"] == "uploaded" && a["size"].as_u64().unwrap_or(0) > 0
            })
        })
        .then_some(name)
}

// Main creates its matching tag only when the verified draft is published.
// Never compare SHA prefixes lexicographically or treat an untagged push as ready.
fn git_release(bytes: &[u8]) -> Option<String> {
    let refs = std::str::from_utf8(bytes).ok()?;
    let sha = refs
        .lines()
        .find_map(|line| line.strip_suffix("\trefs/heads/main"))?;
    let name = tag(sha)?;
    let expected = format!("{sha}\trefs/tags/{name}");
    refs.lines().any(|line| line == expected).then_some(name)
}

fn executable(name: &str) -> Option<PathBuf> {
    std::env::split_paths(&std::env::var_os("PATH")?)
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(name))
        .find(|file| file.is_file())
}

fn windows_dir() -> Option<PathBuf> {
    std::env::var_os("SystemRoot")
        .map(PathBuf::from)
        .filter(|p| p.is_absolute())
}

async fn query(path: PathBuf, args: &[&str]) -> Option<Vec<u8>> {
    let mut cmd = Command::new(path);
    cmd.current_dir(windows_dir()?)
        .args(args)
        .env("GH_PROMPT_DISABLED", "1")
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GCM_INTERACTIVE", "Never")
        .stdin(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .kill_on_drop(true)
        .creation_flags(0x08000000); // CREATE_NO_WINDOW
    let out = timeout(LIMIT, cmd.output()).await.ok()?.ok()?;
    out.status.success().then_some(out.stdout)
}

async fn latest() -> Result<String, Phase> {
    let gh = executable("gh.exe");
    let git = executable("git.exe");
    if gh.is_none() && git.is_none() {
        return Err(Phase::MissingClient);
    }
    if let Some(path) = gh
        && let Some(bytes) = query(path, &["api", "--hostname", "github.com", ENDPOINT]).await
    {
        return github_release(&bytes).ok_or(Phase::Pending);
    }
    if let Some(path) = git
        && let Some(bytes) = query(
            path,
            &[
                "-c",
                "credential.interactive=false",
                "ls-remote",
                "--quiet",
                "--refs",
                REMOTE,
                "refs/heads/main",
                "refs/tags/main-*",
            ],
        )
        .await
    {
        return git_release(&bytes).ok_or(Phase::Pending);
    }
    Err(Phase::Unreachable)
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

    const SHA: &str = "1234567890abcdef1234567890abcdef12345678";
    const NAME: &str = "main-1234567890ab";

    #[test]
    fn accepts_only_a_complete_stable_release() {
        let assets = ["ThinkBeyond.exe", "ThinkBeyond.msi", "SHA256SUMS.txt"]
            .map(|name| json!({"name":name, "state":"uploaded", "size":1}));
        let good = json!({"target_commitish":SHA,"tag_name":NAME,"draft":false,
            "prerelease":false,"assets":assets});
        let parse = |value: &serde_json::Value| github_release(value.to_string().as_bytes());
        assert_eq!(parse(&good).as_deref(), Some(NAME));
        for (key, bad) in [
            ("/prerelease", json!(true)),
            ("/draft", json!(true)),
            ("/target_commitish", json!("main")),
            ("/tag_name", json!("main-aaaaaaaaaaaa")),
            ("/assets/0/size", json!(0)),
            ("/assets/1/state", json!("starter")),
            ("/assets/2/name", json!("unused")),
            ("/assets", json!([])),
        ] {
            let mut invalid = good.clone();
            *invalid.pointer_mut(key).unwrap() = bad;
            assert_eq!(parse(&invalid), None);
        }
        assert_eq!(github_release(b"{"), None);
    }

    #[test]
    fn git_requires_a_tag_matching_the_full_main_commit() {
        let head = format!("{SHA}\trefs/heads/main\n");
        let release = format!("{SHA}\trefs/tags/{NAME}\r\n");
        assert_eq!(
            git_release(format!("{head}{release}").as_bytes()).as_deref(),
            Some(NAME)
        );
        for incomplete in [
            head.clone(),
            release.clone(),
            format!("{head}{}", release.replace("ef12", "0012")),
            format!("{head}{}", release.replace(NAME, "main-ffffffffffff")),
        ] {
            assert!(git_release(incomplete.as_bytes()).is_none());
        }
        assert!(tag("000000000000").is_none());
        assert!(tag(&"z".repeat(40)).is_none());
    }

    #[test]
    fn distinguishes_current_available_local_and_offline() {
        let mut status = Status {
            phase: Phase::Checking,
            current: None,
            latest: None,
            version: String::from("0.2.1"),
        };
        status.finish(Ok(NAME.into()));
        assert_eq!(status.phase, Phase::Local);
        status.current = Some(NAME.into());
        status.finish(Ok(NAME.into()));
        assert_eq!(status.phase, Phase::Current);
        let new = "main-000000000000";
        status.finish(Ok(new.into()));
        assert_eq!(status.phase, Phase::Available);
        status.finish(Err(Phase::Unreachable));
        assert_eq!(status.phase, Phase::Unreachable);
        assert_eq!(status.latest.as_deref(), Some(new));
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
