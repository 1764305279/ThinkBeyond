use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::Game;
use weft_engine::bubble::Input;
use weft_engine::model::{self, Model};
use weft_engine::render::Frame;
use weft_engine::scene::{self, SceneGame};
use weft_engine::spatial::{self, Intent, SpatialGame};
use weft_spec::{GameSpec, Mode, ModelRef, ModelView, Scene3dSpec, SceneSpec};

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
    BubbleStep {
        id: u32,
        dt: f64,
        first: Input,
        second: Option<Input>,
    },
    PlatformStep {
        id: u32,
        dt: f64,
        dx: i32,
        jump: bool,
        dx2: i32,
        jump2: bool,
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
    Spatial(Box<SpatialGame>),
    View(ModelView, Option<Model>),
    Classic(Box<Game>),
    Scene(SceneGame),
}

impl Session {
    fn snapshot(&self) -> Reply {
        match self {
            Self::Spatial(game) => encode(game.snapshot()),
            Self::View(..) => Err("模型预览不支持游戏操作。".into()),
            Self::Classic(game) => encode(game.snapshot()),
            Self::Scene(game) => encode(game.snapshot()),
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

    fn handle(&mut self, req: Request) -> Reply {
        match req {
            Request::Decode3d { text, old } => {
                let cfg = weft_rules::spatial::decode(&text, old.as_ref())?;
                spatial::validate(&cfg)?;
                encode(json!({"cfg":cfg,"error":""}))
            }
            Request::Validate3d { cfg } => {
                spatial::validate(&cfg)?;
                encode(json!({"error":""}))
            }
            Request::New3d { cfg } => {
                self.insert(Session::Spatial(Box::new(SpatialGame::new(cfg)?)))
            }
            Request::Advance3d { id, dt, input } => {
                let Session::Spatial(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                game.advance(dt, input)?;
                encode(game.snapshot())
            }
            Request::Pause3d { id } => {
                let Session::Spatial(game) = self.game(id)? else {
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
                    Session::Spatial(game) => game.install(&key, asset)?,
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
                    Session::Spatial(game) => {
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
                    _ => return Err("此场景不支持三维绘制。".into()),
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
            Request::NewScene { cfg } => self.insert(Session::Scene(SceneGame::new(cfg)?)),
            Request::Decode { text, old, forced } => {
                let cfg = weft_rules::decode(&text, &old, forced)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewGame { cfg, seed } => {
                weft_rules::validate(&cfg)?;
                self.insert(Session::Classic(Box::new(Game::new(cfg, seed))))
            }
            Request::Snapshot { id } => self.game(id)?.snapshot(),
            Request::Step {
                id,
                dt,
                dx,
                dy,
                touch,
            } => {
                let game = self.game(id)?;
                match game {
                    Session::Classic(g) => g.step(dt, dx, dy, touch.map(|p| (p.x, p.y))),
                    Session::Scene(g) => g.step(dt),
                    _ => return Err(INVALID_INPUT.into()),
                }
                game.snapshot()
            }
            Request::BubbleStep {
                id,
                dt,
                first,
                second,
            } => {
                let Session::Classic(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                if game.snapshot().arena.is_none()
                    || first.dir > 4
                    || second.is_some_and(|p| p.dir > 4)
                {
                    return Err(INVALID_INPUT.into());
                }
                game.step_bubble(dt, first, second);
                encode(game.snapshot())
            }
            Request::PlatformStep {
                id,
                dt,
                dx,
                jump,
                dx2,
                jump2,
            } => {
                let Session::Classic(game) = self.game(id)? else {
                    return Err(INVALID_INPUT.into());
                };
                if game.snapshot().stage.is_none() {
                    return Err(INVALID_INPUT.into());
                }
                game.step_platform(dt, dx, jump, dx2, jump2);
                encode(game.snapshot())
            }
            Request::Tap { id, x, y } => {
                let game = self.game(id)?;
                match game {
                    Session::Classic(g) => g.tap(x, y),
                    Session::Scene(g) => g.tap(x, y),
                    _ => return Err(INVALID_INPUT.into()),
                }
                game.snapshot()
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
    fn platform_input_is_atomic_and_does_not_advance_old_sessions() {
        let b = &mut Bridge::default();
        let old = run(
            b,
            json!({"op":"newGame","cfg":GameSpec::default(),"seed":5}),
        );
        let mut input = json!({
            "op":"platformStep","id":old["id"],"dt":0.04,
            "dx":1,"jump":true,"dx2":-1,"jump2":true
        });
        assert_eq!(run(b, input.clone())["error"], INVALID_INPUT);
        let classic = run(b, json!({"op":"snapshot","id":old["id"]}));
        assert!(classic.get("stage").is_none());
        assert_eq!(classic["time"], 0.);

        let cfg = GameSpec {
            mode: Mode::Duo,
            target: 3,
            ..GameSpec::default()
        };
        let duo = run(b, json!({"op":"newGame","cfg":cfg,"seed":1}));
        input["id"] = duo["id"].clone();
        let mut invalid = input.clone();
        invalid["jump2"] = json!(1);
        assert_eq!(run(b, invalid)["error"], INVALID_INPUT);
        let frame = run(b, input.clone());
        assert_eq!(frame["time"], 0.04);
        let players = &frame["stage"]["actors"];
        assert_eq!(players.as_array().unwrap().len(), 2);
        for actor in players.as_array().unwrap() {
            assert!(actor["vy"].as_f64().unwrap() < 0.);
        }
        run(b, json!({"op":"free","id":duo["id"]}));
        assert_eq!(run(b, input)["error"], GAME_MISSING);
    }

    #[test]
    fn mode_specific_state_and_inputs_stay_isolated() {
        let b = &mut Bridge::default();
        for (mode, expected) in [
            ("collect", None),
            ("avoid", None),
            ("tap", None),
            ("jump", Some("stage")),
            ("traps", Some("stage")),
            ("duo", Some("stage")),
            ("snake", Some("arcade")),
            ("bricks", Some("arcade")),
            ("memory", Some("arcade")),
            ("mole", Some("arcade")),
            ("chop", Some("fish")),
            ("bubble", Some("arena")),
        ] {
            let mut cfg = json!(GameSpec::default());
            cfg["mode"] = json!(mode);
            cfg["target"] = json!(2);
            let session = run(b, json!({"op":"newGame","cfg":cfg,"seed":17}));
            let id = session["id"].as_u64().expect(mode);
            let snapshot = json!({"op":"snapshot","id":id});
            let initial = run(b, snapshot.clone());
            for key in ["stage", "arcade", "fish", "arena"] {
                assert_eq!(initial.get(key).is_some(), expected == Some(key), "{mode}");
            }
            if expected != Some("stage") {
                let request = json!({"op":"platformStep","id":id,"dt":0.04,
                    "dx":1,"jump":true,"dx2":-1,"jump2":true});
                assert_eq!(run(b, request)["error"], INVALID_INPUT, "{mode}");
            }
            if expected != Some("arena") {
                let request = json!({"op":"bubbleStep","id":id,"dt":0.04,
                    "first":{"dir":1,"drop":true},"second":{"dir":3,"drop":true}});
                assert_eq!(run(b, request)["error"], INVALID_INPUT, "{mode}");
            }
            assert_eq!(run(b, snapshot), initial, "{mode}");
            assert!(run(b, json!({"op":"free","id":id})).is_null());
        }
        assert!(b.games.is_empty());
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
