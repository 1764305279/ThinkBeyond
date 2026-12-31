//! Portable offline projects contain only editable game data and attribution.
use serde::{Deserialize, Serialize};
use std::fs::File;
use std::io::{Read, Write};
use std::path::Path;
use tempfile::NamedTempFile;
use weft_spec::{DuelSpec, GameSpec, Scene3dSpec, SceneSpec};

#[derive(Debug, Deserialize, Serialize, PartialEq)]
#[serde(untagged)]
enum Revision {
    Legacy(GameSpec),
    Scene(SceneSpec),
    Duel(DuelSpec),
    Spatial(Scene3dSpec),
}

pub const EXT: &str = "thinkbeyond";
const MAX_BYTES: usize = 2 * 1024 * 1024;
const SIZE_ERROR: &str = "工程超过 2 MB，请选择较小的工程文件。";
const READ_ERROR: &str = "无法读取工程，请检查文件是否可用。";
const WRITE_ERROR: &str = "工程保存失败，请检查目录权限和可用空间。";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Debug, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
struct Credit {
    id: String,
    title: String,
    author: String,
    v: u32,
}

// Device preferences (audio, resolution and frame rate) are local to the player.
#[derive(Debug, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
struct Design {
    skin: String,
    tone: String,
    dock: String,
    align: String,
    loader: String,
    display: String,
}

impl Design {
    fn is_valid(&self) -> bool {
        matches!(self.skin.as_str(), "glass" | "pixel" | "clean")
            && matches!(
                self.tone.as_str(),
                "mint" | "blue" | "lilac" | "peach" | "gold"
            )
            && matches!(self.dock.as_str(), "tr" | "tl" | "br" | "bl")
            && matches!(self.align.as_str(), "center" | "left" | "right")
            && matches!(self.loader.as_str(), "beam" | "dots" | "off")
            && matches!(self.display.as_str(), "fill" | "inline")
    }
}

#[derive(Debug, Deserialize, Serialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Project {
    format: String,
    version: u32,
    title: String,
    line: Vec<Credit>,
    // Matches the editor's newest-first ordering. No prompts, receipts, or sessions.
    versions: Vec<Revision>,
    // Early v1 files have only rule snapshots. The editor fills in default visuals.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    designs: Option<Vec<Design>>,
}

fn label(value: &str, max: usize) -> bool {
    !value.trim().is_empty()
        && value.encode_utf16().count() <= max
        && !value.chars().any(char::is_control)
}

fn check_path(path: &Path) -> Result<()> {
    match path.extension().and_then(|s| s.to_str()) {
        Some(ext) if ext.eq_ignore_ascii_case(EXT) => Ok(()),
        _ => Err("请选择扩展名为 .thinkbeyond 的工程文件。"),
    }
}

impl Project {
    pub fn decode(bytes: &[u8]) -> Result<Self> {
        if bytes.len() > MAX_BYTES {
            return Err(SIZE_ERROR);
        }
        // Windows text editors may prefix UTF-8 files with a BOM. Count it in the size limit.
        let bytes = bytes.strip_prefix(b"\xEF\xBB\xBF").unwrap_or(bytes);
        let doc: Self =
            serde_json::from_slice(bytes).map_err(|_| "工程文件格式有误或内容不完整。")?;
        if doc.format != "ThinkBeyond" || doc.version != 1 {
            return Err("当前应用不支持此工程格式或版本。");
        }
        if !label(&doc.title, 24) {
            return Err("请将工程名称设为 1 至 24 个字符。");
        }
        if doc.line.len() > 128
            || doc.line.iter().any(|c| {
                !label(&c.id, 128) || !label(&c.title, 24) || !label(&c.author, 128) || c.v == 0
            })
        {
            return Err("工程的来源或署名无效。");
        }
        if !(1..=1000).contains(&doc.versions.len()) {
            return Err("工程需包含 1 至 1000 个草稿版本。");
        }
        if doc.versions.iter().any(|cfg| match cfg {
            Revision::Legacy(spec) => weft_rules::validate(spec).is_err(),
            Revision::Scene(spec) => weft_engine::scene::validate(spec).is_err(),
            Revision::Duel(spec) => weft_rules::validate_duel(spec).is_err(),
            Revision::Spatial(spec) => weft_engine::spatial::validate(spec).is_err(),
        }) {
            return Err("工程中有无效的游戏参数，请检查各版本的规则。");
        }
        if let Some(designs) = &doc.designs
            && (designs.len() != doc.versions.len() || designs.iter().any(|d| !d.is_valid()))
        {
            return Err("各版本的游戏界面设置无效或缺失。");
        }
        Ok(doc)
    }

    pub fn file_name(&self) -> String {
        let title = self
            .title
            .replace(['<', '>', ':', '"', '/', '\\', '|', '?', '*'], "_");
        format!("ThinkBeyond-{title}.{EXT}")
    }

    pub fn write(&self, path: &Path) -> Result<()> {
        check_path(path)?;
        let data = serde_json::to_vec(self).map_err(|_| WRITE_ERROR)?;
        if data.len() > MAX_BYTES {
            return Err(SIZE_ERROR);
        }
        // Never truncate a known-good file if a write or flush fails.
        let parent = path.parent().ok_or(WRITE_ERROR)?;
        let mut temp = NamedTempFile::new_in(parent).map_err(|_| WRITE_ERROR)?;
        temp.write_all(&data).map_err(|_| WRITE_ERROR)?;
        temp.as_file().sync_all().map_err(|_| WRITE_ERROR)?;
        temp.persist(path).map_err(|_| WRITE_ERROR)?;
        Ok(())
    }
}

pub fn read(path: &Path) -> Result<Project> {
    check_path(path)?;
    let file = File::open(path).map_err(|_| READ_ERROR)?;
    let mut bytes = Vec::new();
    file.take((MAX_BYTES + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| READ_ERROR)?;
    Project::decode(&bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};

    fn sample() -> Value {
        let old = GameSpec::default();
        let new = GameSpec { time: 60, ..old };
        json!({
            "format":"ThinkBeyond","version":1,"title":"星海 / 新篇",
            "line":[{"id":"sky","title":"测试作品","author":"虚构作者","v":2}],
            "versions":[new,old]
        })
    }

    fn decode(doc: &Value) -> Result<Project> {
        Project::decode(&serde_json::to_vec(doc).unwrap())
    }

    #[test]
    fn spatial_history_round_trips_with_2d_and_checks_older_levels() {
        use weft_spec::Pack;
        let mut doc = sample();
        let mut room = Scene3dSpec::preset(Pack::Ruins1);
        room.target = 2;
        room.objects[1].at.x = 0.5;
        let coast = Scene3dSpec::preset(Pack::Coast1);
        doc["versions"] = json!([room, GameSpec::default(), coast]);
        let project = decode(&doc).unwrap();
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join(project.file_name());
        project.write(&path).unwrap();
        assert_eq!(json!(read(&path).unwrap()), doc);
        for (key, value) in [
            ("/versions/0/version", json!(2)),
            ("/versions/2/pack", json!("unknown")),
            ("/versions/2/target", json!(3)),
            ("/versions/2/objects/1/id", json!("beacon-1")),
            ("/versions/2/objects/0/at", json!({"x":0,"z":0})),
            ("/versions/2/reach", json!(99)),
        ] {
            let mut invalid = doc.clone();
            *invalid.pointer_mut(key).unwrap() = value;
            assert!(decode(&invalid).is_err(), "{key}");
        }
    }

    #[test]
    fn duel_round_trips_with_legacy_revisions_and_rejects_invalid_health() {
        let mut doc = sample();
        doc["versions"][1] = json!({"mode":"duel", "time":60, "hp":150});
        assert_eq!(json!(decode(&doc).unwrap()), doc);
        doc["versions"][1]["hp"] = json!(0);
        assert!(decode(&doc).is_err());
    }

    #[test]
    fn scenes_preserve_object_identity_and_validate_the_entire_history() {
        let mut doc = sample();
        doc["versions"][1] = json!({
            "version":2,"mode":"scene","theme":"sea","time":45,
            "entities":[
                {"id":"island","kind":"beacon","x":190,"y":135,"visible":true,"enabled":true},
                {"id":"ship","kind":"boat","x":540,"y":310,"visible":false,"enabled":false}
            ],
            "rules":[
                {"event":"tap","source":"island","action":"light"},
                {"event":"count","value":1,"target":"ship","action":"activate"},
                {"event":"tap","source":"ship","action":"win"}
            ]
        });
        assert_eq!(json!(decode(&doc).unwrap()), doc);
        doc["versions"][1]["rules"][1]["target"] = json!("missing");
        assert!(decode(&doc).is_err());
    }

    #[test]
    fn round_trip_preserves_order_and_credits_and_can_replace_a_file() {
        let dir = tempfile::tempdir().unwrap();
        let mut doc = decode(&sample()).unwrap();
        assert_eq!(doc.file_name(), "ThinkBeyond-星海 _ 新篇.thinkbeyond");
        let path = dir.path().join(doc.file_name());
        doc.write(&path).unwrap();
        assert_eq!(doc, read(&path).unwrap());
        doc.title = "第二版".into();
        doc.write(&path).unwrap();
        assert_eq!(doc, read(&path).unwrap());
        assert_eq!(dir.path().read_dir().unwrap().count(), 1);
    }

    #[test]
    fn old_windows_project_with_utf8_bom_preserves_history_and_credits() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("旧工程.THINKBEYOND");
        let legacy = sample();
        let original = format!("\u{feff}{legacy}");
        std::fs::write(&path, original.as_bytes()).unwrap();
        let project = read(&path).unwrap();
        assert_eq!(serde_json::to_value(&project).unwrap(), legacy);
        let copy = dir.path().join("副本.thinkbeyond");
        project.write(&copy).unwrap();
        assert_eq!(read(&copy).unwrap(), project);
        assert_eq!(std::fs::read(&path).unwrap(), original.as_bytes());
    }

    #[test]
    fn utf8_bom_does_not_bypass_size_or_content_checks() {
        let mut bytes = format!("\u{feff}{}", sample()).into_bytes();
        bytes.resize(MAX_BYTES, b' ');
        assert_eq!(Project::decode(&bytes).unwrap(), decode(&sample()).unwrap());
        bytes.push(b' ');
        assert_eq!(Project::decode(&bytes).unwrap_err(), SIZE_ERROR);

        let mut invalid = sample();
        invalid["versions"][1]["time"] = json!(0);
        let marked = format!("\u{feff}{invalid}");
        assert_eq!(Project::decode(marked.as_bytes()), decode(&invalid));
        assert!(Project::decode(format!("\u{feff}\u{feff}{}", sample()).as_bytes()).is_err());
    }

    #[test]
    fn reject_invalid_history_including_older_versions_and_extra_data() {
        for (pointer, value) in [
            ("/version", json!(2)),
            ("/format", json!("other")),
            ("/title", json!(" ")),
            ("/line/0/v", json!(0)),
            ("/versions/1/time", json!(0)),
            ("/versions/0/mode", json!("unknown")),
            ("/versions", json!([])),
            ("/versions", json!(vec![GameSpec::default(); 1001])),
        ] {
            let mut input = sample();
            *input.pointer_mut(pointer).unwrap() = value;
            assert!(decode(&input).is_err(), "{pointer}");
        }
        let mut extra = sample();
        extra["conversation"] = json!("虚构测试对话");
        assert!(decode(&extra).is_err());
        assert!(Project::decode(b"{").is_err());
    }

    #[test]
    fn designs_match_history_and_never_include_device_settings() {
        let mut data = sample();
        let design = json!({
            "skin":"pixel","tone":"blue","dock":"bl",
            "align":"right","loader":"dots","display":"inline"
        });
        data["designs"] = json!([design]);
        assert!(decode(&data).is_err());
        data["designs"] = json!([design, design]);
        data["designs"][1]["tone"] = json!("mint");
        let doc = decode(&data).unwrap();
        assert_eq!(serde_json::to_value(&doc).unwrap(), data);
        data["designs"][1]["tone"] = json!("invalid");
        assert!(decode(&data).is_err());
        data["designs"][1] = design;
        data["designs"][1]["volume"] = json!(50);
        assert!(decode(&data).is_err());
    }

    #[test]
    fn reject_wrong_extension_and_oversized_input_without_rewriting() {
        let dir = tempfile::tempdir().unwrap();
        let wrong = dir.path().join("demo.html");
        std::fs::write(&wrong, "demo").unwrap();
        assert!(decode(&sample()).unwrap().write(&wrong).is_err());
        assert!(read(&wrong).is_err());
        assert_eq!(std::fs::read_to_string(wrong).unwrap(), "demo");
        let path = dir.path().join("large.THINKBEYOND");
        std::fs::write(&path, vec![0u8; MAX_BYTES + 1]).unwrap();
        assert_eq!(read(&path).unwrap_err(), SIZE_ERROR);
    }
}
