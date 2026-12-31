//! A game is one public revision. It cannot contain a project, scripts, or file paths.
use crate::project::{Credit, Design, Revision, label, replace};
use serde::{Deserialize, Serialize};
use std::{fs::File, io::Read, path::Path};

pub const EXT: &str = "tbgame";
const LIMIT: usize = 256 * 1024;
const INVALID: &str = "游戏包内容无效，请选择思无界发布的 .tbgame 文件。";
const LARGE: &str = "游戏包超过 256 KiB。";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
pub struct Publication {
    format: String,
    version: u32,
    release: Release,
}

#[derive(Debug, Deserialize, Serialize)]
#[serde(deny_unknown_fields)]
struct Release {
    id: String,
    v: u32,
    title: String,
    intro: String,
    author: String,
    allow: bool,
    line: Vec<Credit>,
    cfg: Revision,
    ui: Design,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    effects: Option<weft_spec::effects::Effects>,
}

fn check_path(path: &Path) -> Result<()> {
    path.extension()
        .is_some_and(|s| s.eq_ignore_ascii_case(EXT))
        .then_some(())
        .ok_or("请选择 .tbgame 游戏包。")
}

impl Publication {
    pub fn decode(data: &[u8]) -> Result<Self> {
        if data.len() > LIMIT {
            return Err(LARGE);
        }
        let game: Self = serde_json::from_slice(data).map_err(|_| INVALID)?;
        if game.format != "ThinkBeyond.Game" || game.version != 1 {
            return Err("此游戏包需要其他版本的思无界。");
        }
        let r = &game.release;
        if !label(&r.id, 128)
            || !r.id.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
            || r.v == 0
            || !label(&r.title, 24)
            || !label(&r.author, 128)
            || !label(&r.intro.replace(['\r', '\n'], " "), 160)
            || r.line.len() > 128
            || r.line.iter().any(|c| !c.is_valid())
            || !r.ui.is_valid()
            || r.effects.as_ref().is_some_and(|fx| fx.validate().is_err())
        {
            return Err(INVALID);
        }
        r.cfg.validate()?;
        Ok(game)
    }

    pub fn read(path: &Path) -> Result<Self> {
        check_path(path)?;
        let mut bytes = Vec::new();
        File::open(path)
            .and_then(|f| f.take(LIMIT as u64 + 1).read_to_end(&mut bytes))
            .map_err(|_| "无法读取游戏包。")?;
        Self::decode(&bytes)
    }

    pub fn file_name(&self) -> String {
        let title = self
            .release
            .title
            .replace(['<', '>', ':', '"', '/', '\\', '|', '?', '*'], "_");
        format!("ThinkBeyond-{title}-v{}.{EXT}", self.release.v)
    }

    pub fn write(&self, path: &Path) -> Result<()> {
        check_path(path)?;
        let data = serde_json::to_vec(self).map_err(|_| INVALID)?;
        if data.len() > LIMIT {
            return Err(LARGE);
        }
        replace(path, &data).map_err(|_| "游戏包保存失败，请检查目录权限和可用空间。")
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};
    fn sample() -> Value {
        json!({"format":"ThinkBeyond.Game","version":1,"release":{
            "id":"game-1","v":2,"author":"示例作者","title":"森林 / 旅行",
            "intro":"第一行\n第二行","allow":false,
            "line":[{"id":"seed","v":1,"title":"原作","author":"示例原作者"}],
            "ui":{"skin":"glass","tone":"mint","dock":"tr","align":"center","loader":"dots","display":"fill"},
            "cfg":weft_spec::GameSpec::default()
        }})
    }
    fn parse(input: &Value) -> Result<Publication> {
        Publication::decode(&serde_json::to_vec(input).unwrap())
    }
    #[test]
    fn one_release_round_trips_without_an_editable_project() {
        let dir = tempfile::tempdir().unwrap();
        let mut value = sample();
        for cfg in [
            value["release"]["cfg"].clone(),
            json!(weft_rules::spatial::preset(false)),
            json!(weft_rules::spatial::preset(true)),
        ] {
            value["release"]["cfg"] = cfg;
            let game = parse(&value).unwrap();
            assert_eq!(game.file_name(), "ThinkBeyond-森林 _ 旅行-v2.tbgame");
            let file = dir.path().join(game.file_name());
            game.write(&file).unwrap();
            assert_eq!(json!(Publication::read(&file).unwrap()), value);
            assert!(crate::project::read(&file).is_err());
        }
    }
    #[test]
    fn reject_private_fields_invalid_versions_rules_and_assets() {
        for (path, bad) in [
            ("/version", json!(2)),
            ("/format", json!("ThinkBeyond")),
            ("/release/allow", json!("true")),
            ("/release/v", json!(0)),
            ("/release/id", json!("bad id")),
            ("/release/line/0/title", json!("")),
            ("/release/cfg/time", json!(0)),
            ("/release/ui/dock", json!("unknown")),
        ] {
            let mut input = sample();
            *input.pointer_mut(path).unwrap() = bad;
            assert!(parse(&input).is_err(), "{path}");
        }
        for key in [
            "versions", "receipt", "prompt", "stats", "account", "script", "pid",
        ] {
            let mut input = sample();
            input["release"][key] = json!("测试");
            assert!(parse(&input).is_err());
        }
        let mut input = sample();
        input["release"]["cfg"] = json!(weft_rules::spatial::preset(false));
        input["release"]["cfg"]["stage"]["version"] = json!(99);
        assert!(parse(&input).is_err());
        assert!(Publication::decode(b"<html>").is_err());
    }
    #[test]
    fn bad_extension_and_size_leave_existing_files_alone() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("demo.thinkbeyond");
        std::fs::write(&path, b"original").unwrap();
        assert!(parse(&sample()).unwrap().write(&path).is_err());
        assert!(Publication::read(&path).is_err());
        assert_eq!(std::fs::read(&path).unwrap(), b"original");
        let path = dir.path().join("demo.TBGAME");
        std::fs::write(&path, vec![0; LIMIT + 1]).unwrap();
        assert_eq!(Publication::read(&path).unwrap_err(), LARGE);
    }
}
