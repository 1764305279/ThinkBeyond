use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::model::{self, Model};
use weft_engine::render::Frame;
use weft_engine::run::{Project, Run, World};
use weft_engine::scene;
use weft_engine::spatial::{self, Intent};
use weft_spec::Scene3dSpec;
use weft_spec::input::TimedInput;
use weft_spec::{GameSpec, Mode, SceneSpec};
use weft_spec::{ModelRef, ModelView};

pub const MAX_INPUT: usize = 16 * 1024;
const INVALID_INPUT: &str = "请检查玩法、场景、目标物和参数是否有效，数值需为整数。";
const GAME_MISSING: &str = "本局游戏已结束，请重新开始。";

#[derive(Deserialize)]
struct Point {
    x: f64,
    y: f64,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Request {
    Decode3d {
        text: String,
        old: Option<Scene3dSpec>,
    },
    Upgrade3d {
        cfg: Scene3dSpec,
    },
    Validate3d {
        cfg: Scene3dSpec,
    },
    New3d {
        cfg: Scene3dSpec,
    },
    Advance3d {
        id: u32,
        dt: f64,
        input: Intent,
    },
    Pause3d {
        id: u32,
    },
    NewView {
        cfg: ModelView,
    },
    LoadModel {
        id: u32,
        key: ModelRef,
    },
    Draw {
        id: u32,
        width: usize,
        height: usize,
        yaw: f32,
    },
    Defaults,
    Validate {
        cfg: GameSpec,
    },
    ValidateScene {
        cfg: SceneSpec,
    },
    NewScene {
        cfg: SceneSpec,
    },
    Decode {
        text: String,
        old: GameSpec,
        forced: Option<Mode>,
    },
    NewGame {
        cfg: GameSpec,
        seed: u32,
    },
    Input {
        id: u32,
        event: TimedInput,
    },
    Frame {
        id: u32,
        ms: f64,
    },
    Pause {
        id: u32,
    },
    Resume {
        id: u32,
    },
    Replay {
        id: u32,
    },
    VerifyReplay {
        id: u32,
    },
    Snapshot {
        id: u32,
    },
    Step {
        id: u32,
        dt: f64,
        dx: i32,
        dy: i32,
        touch: Option<Point>,
    },
    Tap {
        id: u32,
        x: f64,
        y: f64,
    },
    Free {
        id: u32,
    },
}

enum Session {
    Play(Box<Run>),
    View(ModelView, Option<Model>),
}

impl Session {
    fn play(&mut self) -> Result<&mut Run, String> {
        match self {
            Self::Play(run) => Ok(run),
            Self::View(..) => Err("模型预览不支持游戏操作。".into()),
        }
    }
}

#[derive(Default)]
pub struct Bridge {
    binary: Vec<u8>,
    frame: Frame,
    games: BTreeMap<u32, Session>,
    serial: u32,
}

type Reply = Result<String, String>;

fn encode(value: impl Serialize) -> Reply {
    serde_json::to_string(&value).map_err(|_| "游戏状态暂时无法读取。".into())
}

impl Bridge {
    /// Independent staging area. Consume a supplied file exactly once.
    pub fn prepare_model(&mut self, len: usize) -> Option<&mut [u8]> {
        self.binary.clear();
        if !(1..=model::MAX_MODEL).contains(&len) {
            return None;
        }
        self.binary.resize(len, 0);
        Some(&mut self.binary)
    }

    pub fn pixels(&self) -> &[u8] {
        self.frame.pixels()
    }

    pub fn call(&mut self, bytes: &[u8]) -> String {
        let result = if bytes.len() > MAX_INPUT {
            Err("输入过长，请缩短描述。".into())
        } else {
            serde_json::from_slice(bytes)
                .map_err(|_| INVALID_INPUT.to_owned())
                .and_then(|req| self.handle(req))
        };
        result.unwrap_or_else(|error| json!({ "error": error }).to_string())
    }

    fn game(&mut self, id: u32) -> Result<&mut Session, String> {
        self.games
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn insert(&mut self, session: Session) -> Reply {
        self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
        self.games.insert(self.serial, session);
        encode(json!({ "id": self.serial }))
    }

    fn start(&mut self, project: Project, seed: u32) -> Reply {
        self.insert(Session::Play(Box::new(Run::new(project, seed)?)))
    }

    fn handle(&mut self, req: Request) -> Reply {
        match req {
            Request::Decode3d { text, old } => {
                let cfg = weft_rules::spatial::decode(&text, old.as_ref())?;
                spatial::validate(&cfg)?;
                encode(json!({"cfg":cfg,"error":""}))
            }
            Request::Upgrade3d { cfg } => encode(spatial::upgrade(&cfg)?),
            Request::Validate3d { cfg } => {
                spatial::validate(&cfg)?;
                encode(json!({"error":""}))
            }
            Request::New3d { cfg } => self.start(Project::Spatial(cfg), 0),
            Request::Advance3d { id, dt, input } => {
                let World::Spatial(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                game.advance(dt, input)?;
                encode(game.snapshot())
            }
            Request::Pause3d { id } => {
                let World::Spatial(game) = self.game(id)?.play()?.legacy()? else {
                    return Err(INVALID_INPUT.into());
                };
                game.pause();
                encode(())
            }
            Request::NewView { cfg } => {
                model::validate_view(&cfg)?;
                self.insert(Session::View(cfg, None))
            }
            Request::LoadModel { id, key } => {
                let bytes = std::mem::take(&mut self.binary);
                let asset = Model::load(&key, &bytes)?;
                match self.game(id)? {
                    Session::Play(run) => run.spatial()?.install(&key, asset)?,
                    Session::View(cfg, slot) if cfg.model == key => *slot = Some(asset),
                    _ => return Err(format!("资源 {} 与此场景不匹配。", key.id)),
                }
                encode(())
            }
            Request::Draw {
                id,
                width,
                height,
                yaw,
            } => {
                if !yaw.is_finite() {
                    return Err("视角无效。".into());
                }
                match self.games.get(&id).ok_or(GAME_MISSING)? {
                    Session::Play(run) => {
                        let World::Spatial(game) = run.world() else {
                            return Err(INVALID_INPUT.into());
                        };
                        self.frame.begin(width, height)?;
                        game.draw(&mut self.frame)?;
                    }
                    Session::View(_, Some(model)) => {
                        self.frame.begin(width, height)?;
                        self.frame.preview(model, yaw);
                    }
                    Session::View(cfg, None) => {
                        return Err(format!("资源 {} 尚未加载。", cfg.model.id));
                    }
                }
                encode(())
            }
            Request::Defaults => encode(GameSpec::default()),
            Request::Validate { cfg } => {
                weft_rules::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::ValidateScene { cfg } => {
                scene::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::NewScene { cfg } => self.start(Project::Scene(cfg), 0),
            Request::Decode { text, old, forced } => {
                let cfg = weft_rules::decode(&text, &old, forced)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewGame { cfg, seed } => {
                weft_rules::validate(&cfg)?;
                self.start(Project::Classic(cfg), seed)
            }
            Request::Input { id, event } => {
                self.game(id)?.play()?.input(event)?;
                encode(())
            }
            Request::Frame { id, ms } => encode(self.game(id)?.play()?.frame(ms)?),
            Request::Pause { id } => {
                self.game(id)?.play()?.pause();
                encode(())
            }
            Request::Resume { id } => {
                self.game(id)?.play()?.resume();
                encode(())
            }
            Request::Replay { id } => encode(self.game(id)?.play()?.replay()?),
            Request::VerifyReplay { id } => encode(self.game(id)?.play()?.verify()?),
            Request::Snapshot { id } => encode(self.game(id)?.play()?.world().snapshot()),
            Request::Step {
                id,
                dt,
                dx,
                dy,
                touch,
            } => {
                let game = self.game(id)?.play()?.legacy()?;
                match game {
                    World::Classic(g) => g.step(dt, dx, dy, touch.map(|p| (p.x, p.y))),
                    World::Scene(g) => g.step(dt),
                    _ => return Err(INVALID_INPUT.into()),
                }
                encode(game.snapshot())
            }
            Request::Tap { id, x, y } => {
                let game = self.game(id)?.play()?.legacy()?;
                match game {
                    World::Classic(g) => g.tap(x, y),
                    World::Scene(g) => g.tap(x, y),
                    _ => return Err(INVALID_INPUT.into()),
                }
                encode(game.snapshot())
            }
            Request::Free { id } => {
                self.games.remove(&id);
                if self.games.is_empty() {
                    self.frame = Frame::default();
                    self.binary = Vec::new();
                }
                encode(())
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::Value;

    fn run(bridge: &mut Bridge, value: Value) -> Value {
        serde_json::from_str(&bridge.call(value.to_string().as_bytes())).unwrap()
    }

    #[test]
    fn separate_handles_and_repeated_free() {
        let b = &mut Bridge::default();
        let cfg = run(b, json!({"op":"defaults"}));
        let spec = run(
            b,
            json!({"op":"decode","text":"森林里点击一只萤火虫","old":cfg}),
        );
        assert_eq!(spec["error"], "");
        let req = json!({"op":"newGame","cfg":spec["cfg"],"seed":77});
        let first = run(b, req.clone())["id"].clone();
        let second = run(b, req)["id"].clone();
        assert_ne!(first, second);
        let tap = run(b, json!({"op":"tap","id":first,"x":290,"y":280}));
        assert_eq!(tap["outcome"], "won");
        let state = run(b, json!({"op":"snapshot","id":second}));
        assert_eq!(state["count"], 0);
        assert_eq!(state["outcome"], "running");
        for _ in 0..2 {
            assert!(run(b, json!({"op":"free","id":first})).is_null());
        }
        let stale = run(b, json!({"op":"snapshot","id":first}));
        assert_eq!(stale["error"], GAME_MISSING);
        assert_eq!(b.games.len(), 1);
    }

    #[test]
    fn rejects_bad_requests_without_allocating_game() {
        let b = &mut Bridge::default();
        for (key, value) in [
            ("speed", json!(0)),
            ("time", json!(-1)),
            ("lives", json!(1.5)),
            ("theme", json!("unknown")),
            ("extra", json!(true)),
        ] {
            let mut cfg = json!(GameSpec::default());
            cfg[key] = value;
            for req in [
                json!({"op":"validate","cfg":cfg}),
                json!({"op":"newGame","cfg":cfg,"seed":0}),
            ] {
                assert!(!run(b, req)["error"].as_str().unwrap().is_empty());
            }
        }
        assert!(b.call(b"{").contains(INVALID_INPUT));
        assert!(b.call(&vec![0; MAX_INPUT + 1]).contains("过长"));
        assert!(b.games.is_empty());
    }
}
