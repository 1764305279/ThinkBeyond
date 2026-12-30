use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::scene::{self, SceneGame};
use weft_engine::{Game, bubble::Input};
use weft_spec::{GameSpec, Mode, SceneSpec};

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
    Classic(Box<Game>),
    Scene(SceneGame),
}

impl Session {
    fn snapshot(&self) -> Reply {
        match self {
            Self::Classic(game) => encode(game.snapshot()),
            Self::Scene(game) => encode(game.snapshot()),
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
