use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::Game;
use weft_engine::duo::{self, DuoGame};
use weft_engine::scene::{self, SceneGame};
use weft_spec::{DuoSpec, GameSpec, Mode, SceneSpec};

pub const MAX_INPUT: usize = 16 * 1024;
const INVALID_INPUT: &str = "请检查玩法、场景、目标物和参数是否有效，数值需为整数。";
const GAME_MISSING: &str = "本局游戏已结束，请重新开始。";
const WRONG_INPUT: &str = "操作方式与当前玩法不匹配。";

#[derive(Deserialize)]
struct Point {
    x: f64,
    y: f64,
}

#[derive(Deserialize)]
#[serde(tag = "op", rename_all = "camelCase", deny_unknown_fields)]
enum Request {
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
    ValidateDuo {
        cfg: DuoSpec,
    },
    NewDuo {
        cfg: DuoSpec,
    },
    StepDuo {
        id: u32,
        dt: f64,
        axes: [i32; 2],
        jumps: [bool; 2],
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
    Classic(Game),
    Scene(SceneGame),
    Duo(Box<DuoGame>),
}

impl Session {
    fn snapshot(&self) -> Reply {
        match self {
            Self::Classic(game) => encode(game.snapshot()),
            Self::Scene(game) => encode(game.snapshot()),
            Self::Duo(game) => encode(game.snapshot()),
        }
    }
}

#[derive(Default)]
pub struct Bridge {
    games: BTreeMap<u32, Session>,
    serial: u32,
}

type Reply = Result<String, String>;

fn encode(value: impl Serialize) -> Reply {
    serde_json::to_string(&value).map_err(|_| "游戏状态暂时无法读取。".into())
}

impl Bridge {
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
            Request::ValidateDuo { cfg } => {
                duo::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::NewDuo { cfg } => self.insert(Session::Duo(Box::new(DuoGame::new(cfg)?))),
            Request::StepDuo {
                id,
                dt,
                axes,
                jumps,
            } => {
                let Session::Duo(game) = self.game(id)? else {
                    return Err(WRONG_INPUT.into());
                };
                game.step(dt, axes, jumps);
                encode(game.snapshot())
            }
            Request::Decode { text, old, forced } => {
                let cfg = weft_rules::decode(&text, &old, forced)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewGame { cfg, seed } => {
                weft_rules::validate(&cfg)?;
                self.insert(Session::Classic(Game::new(cfg, seed)))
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
                    Session::Duo(_) => return Err(WRONG_INPUT.into()),
                }
                game.snapshot()
            }
            Request::Tap { id, x, y } => {
                let game = self.game(id)?;
                match game {
                    Session::Classic(g) => g.tap(x, y),
                    Session::Scene(g) => g.tap(x, y),
                    Session::Duo(_) => return Err(WRONG_INPUT.into()),
                }
                game.snapshot()
            }
            Request::Free { id } => {
                self.games.remove(&id);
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
    fn duo_checks_both_inputs_and_shares_snapshot_and_free() {
        let b = &mut Bridge::default();
        let mut cfg = json!({
            "version":3,"mode":"duo","theme":"wood","time":120,"lives":5,"level":1
        });
        assert_eq!(run(b, json!({"op":"validateDuo","cfg":cfg}))["error"], "");
        let id = run(b, json!({"op":"newDuo","cfg":cfg}))["id"].clone();
        let snapshot = json!({"op":"snapshot","id":id});
        let start = run(b, snapshot.clone());
        assert_eq!(start["target"], 4);
        let step = json!({"op":"stepDuo","id":id,"dt":0.02,"axes":[1,-1],"jumps":[true,false]});
        let moved = run(b, step.clone());
        let players = &moved["players"];
        assert_eq!(players[0]["x"], 62.4);
        assert_eq!(players[1]["x"], 897.6);
        assert_eq!(players[0]["grounded"], false);
        assert_eq!(players[1]["grounded"], true);
        for req in [
            json!({"op":"tap","id":id,"x":50,"y":50}),
            json!({"op":"step","id":id,"dt":0.02,"dx":1,"dy":0}),
            json!({"op":"stepDuo","id":id,"dt":0.02,"axes":[1],"jumps":[false,false]}),
        ] {
            assert!(run(b, req)["error"].is_string());
        }
        assert_eq!(run(b, snapshot), moved);
        assert!(run(b, json!({"op":"free","id":id})).is_null());
        assert_eq!(run(b, step)["error"], GAME_MISSING);
        cfg["level"] = json!(3);
        for op in ["validateDuo", "newDuo"] {
            assert!(run(b, json!({"op":op,"cfg":cfg}))["error"].is_string());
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
