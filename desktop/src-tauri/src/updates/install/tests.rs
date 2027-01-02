use super::*;
use crate::updates::{Resource, manifest, probe_matches, sha256_hex};
use serde_json::json;

const DATA: &[u8] = b"not executable";

fn release(v: &str) -> Release {
    let file = json!({"size": DATA.len(), "sha256": sha256_hex(DATA)});
    let index = json!({"tag":"main-111111111111","version":v,"files":{
        "ThinkBeyond.exe": file, "ThinkBeyond-Player-debug.apk":file
    }});
    manifest(index.to_string().as_bytes()).unwrap()
}

#[test]
fn probe_is_pinned_and_requires_the_actual_exe_length() {
    let next = release("0.4.10");
    assert_eq!(
        Resource::Probe(&next).url(),
        Resource::Installer(&next).url()
    );
    let good = b"HTTP/1.1 200 OK\r\nContent-Length: 14\r\n\r\n";
    assert!(probe_matches(good, DATA.len()));
    assert!(!probe_matches(good, 13));
    assert!(!probe_matches(b"HTTP/2 200\r\n\r\n", 14));
    assert!(!probe_matches(
        b"HTTP/2 200\r\nContent-Length: 14\r\ncontent-length: 0\r\n",
        14
    ));
    assert!(!probe_matches(
        b"HTTP/1.1 200 OK\r\nContent-Length: 14\r\n\r\nHTTP/2 200\r\n",
        14
    ));
}

#[test]
fn stale_candidate_local_build_and_succeeded_install_cannot_relaunch() {
    let next = release("0.4.10");
    let mut status = Status {
        phase: Phase::Available,
        current: Some("main-000000000000".into()),
        version: "0.4.9".into(),
        release: Some(next.clone()),
    };
    assert!(ensure_current(&status, &next, &next).is_ok());
    let mut replaced = next.clone();
    replaced.files.exe.sha256 = "0".repeat(64);
    assert!(ensure_current(&status, &next, &replaced).is_err());
    for phase in [Phase::Installing, Phase::Unreachable, Phase::Pending] {
        status.phase = phase;
        assert!(ensure_current(&status, &next, &next).is_err());
    }
    status.phase = Phase::Available;
    for version in ["0.4.10", "0.5.2", "0.4.0"] {
        status.version = version.into();
        assert!(ensure_current(&status, &next, &next).is_err());
    }
    let cache = tempfile::tempdir().unwrap();
    let check = |v| check_receipt(Some(cache.path()), &release(v));
    assert!(check("0.4.10").is_ok());
    fs::write(cache.path().join("installed.version"), "0.4.10").unwrap();
    assert_eq!(check("0.4.9"), Err(Phase::Installed));
    assert_eq!(check("0.4.10"), Err(Phase::Installed));
    assert!(check("0.5.1").is_ok());
}

// The fixture contains only text. Replace OS process interactions in the
// embedded helper. Neither the real GUI nor any installer is started.
const MOCK: &str = r#"
function Get-Process {
    $p = [pscustomobject]@{Id=1;ProcessName='fixture';Path='mock';Handle=1}
    $p | Add-Member ScriptMethod WaitForExit {
        param($timeout)
        if ($timeout -ne 30000 -or $scenario -eq 'timeout') { return $false }
        $script:closed = $true
        return $true
    }
    return $p
}
function Start-Process {
    param($FilePath,$ArgumentList,$WorkingDirectory,[switch]$PassThru)
    if (!$script:closed -or !$PassThru -or ($ArgumentList -join ' ') -cne '/P /UPDATE /R') { throw 'order or arguments' }
    if ($WorkingDirectory -ne $directory -or $FilePath -ne $setup) { throw 'path' }
    [IO.File]::AppendAllText([IO.Path]::Combine($cache, 'launches'), '1')
    $p = [pscustomobject]@{ExitCode=1}
    $p | Add-Member ScriptMethod WaitForExit {
        if ($scenario -eq 'success') { $this.ExitCode = 0 }
    }
    return $p
}
function Add-Type { throw 'suppress UI for simulated failure' }
"#;

async fn simulate(cache: &Path, scenario: &str, next: &Release) -> Result<(), &'static str> {
    let dir = stage(cache.to_owned(), next.files.exe.clone(), DATA.to_owned())
        .await
        .unwrap();
    if scenario == "changed" {
        fs::write(dir.path().join("ThinkBeyond.exe"), b"fake bytes....").unwrap();
    }
    if scenario == "truncated" {
        fs::write(dir.path().join("ThinkBeyond.exe"), &DATA[..3]).unwrap();
    }
    let script = format!("$scenario = '{scenario}'\n{MOCK}\n{HELPER}");
    let mut child = launch(&dir, next, &script).unwrap();
    let result = agree(&mut child).await;
    let exit = child.wait().await.unwrap();
    if result.is_ok() {
        assert!(!dir.path().exists());
    }
    result.and(if exit.success() { Ok(()) } else { Err(FAILED) })
}

#[test]
fn cancelling_confirmation_drops_staged_exe_and_keeps_the_release_available() {
    use crate::updates::{Updates, finish_install};
    tokio::runtime::Builder::new_current_thread()
        .build()
        .unwrap()
        .block_on(async {
            let cache = tempfile::tempdir().unwrap();
            let next = release("0.5.11");
            let updates = Updates {
                status: std::sync::Mutex::new(Status {
                    phase: Phase::Available,
                    current: Some("main-000000000000".into()),
                    version: "0.5.9".into(),
                    release: Some(next.clone()),
                }),
                manual: Default::default(),
                download: Default::default(),
                cache: Some(cache.path().to_owned()),
            };
            let dir = stage(
                cache.path().to_owned(),
                next.files.exe.clone(),
                DATA.to_vec(),
            )
            .await
            .unwrap();
            assert!(dir.path().join("ThinkBeyond.exe").is_file());
            let result =
                finish_install(&updates, &next, dir, rfd::MessageDialogResult::Cancel).await;
            assert_eq!(result, Ok(false));
            assert_eq!(cache.path().read_dir().unwrap().count(), 0);
            assert_eq!(
                updates.status.lock().unwrap().available(&next.tag),
                Ok(next)
            );
        });
}

#[test]
fn staging_rejects_bad_bytes_without_leaving_a_setup_directory() {
    tokio::runtime::Builder::new_current_thread()
        .build()
        .unwrap()
        .block_on(async {
            let cache = tempfile::tempdir().unwrap();
            let file = release("0.5.11").files.exe;
            for data in [&DATA[..3], b"fake bytes....", b"not executable!"] {
                let result = stage(cache.path().to_owned(), file.clone(), data.to_vec()).await;
                assert!(result.is_err());
                assert_eq!(cache.path().read_dir().unwrap().count(), 0);
            }
        });
}

#[test]
fn helper_and_rust_ignore_noncanonical_install_receipts() {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let cache = tempfile::tempdir().unwrap();
            let path = cache.path();
            let next = release("0.5.11");
            fs::write(path.join("installed.version"), "0.05.011").unwrap();
            assert!(check_receipt(Some(path), &next).is_ok());
            simulate(path, "success", &next).await.unwrap();
            assert_eq!(
                fs::read_to_string(path.join("installed.version")).unwrap(),
                "0.5.11"
            );
        });
}

#[test]
fn helper_requires_clean_exit_retries_failure_and_hands_off_once() {
    tokio::runtime::Builder::new_current_thread()
        .enable_all()
        .build()
        .unwrap()
        .block_on(async {
            let cache = tempfile::tempdir().unwrap();
            let path = cache.path();
            let next = release("0.4.10");
            let launched = || fs::read_to_string(path.join("launches")).unwrap_or_default();
            let clean = || {
                assert!(
                    path.read_dir()
                        .unwrap()
                        .all(|entry| !entry.unwrap().path().is_dir())
                );
            };
            for scenario in ["changed", "truncated", "timeout", "cancel"] {
                assert_eq!(simulate(path, scenario, &next).await, Err(FAILED));
                clean();
                assert!(check_receipt(Some(path), &next).is_ok());
                assert_eq!(launched(), if scenario == "cancel" { "1" } else { "" });
            }
            simulate(path, "success", &next).await.unwrap();
            assert_eq!(check_receipt(Some(path), &next), Err(Phase::Installed));
            assert_eq!(simulate(path, "success", &next).await, Err(BUSY));
            clean();
            assert_eq!(launched(), "11");
        });
}
