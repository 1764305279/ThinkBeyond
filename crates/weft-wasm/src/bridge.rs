use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::Game;
use weft_engine::dive::{Controls, Dive, PRICES, Phase, Profile};
use weft_spec::{GameSpec, Mode};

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
    NewDive {
        seed: u32,
        profile: Profile,
    },
    Swim {
        id: u32,
        steps: u8,
        controls: Controls,
    },
    Serve {
        id: u32,
    },
    Buy {
        id: u32,
        index: usize,
    },
    Defaults,
    Validate {
        cfg: GameSpec,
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

#[derive(Default)]
pub struct Bridge {
    dives: BTreeMap<u32, Dive>,
    games: BTreeMap<u32, Game>,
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

    fn dive(&mut self, id: u32) -> Result<&mut Dive, String> {
        self.dives
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn game(&mut self, id: u32) -> Result<&mut Game, String> {
        self.games
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn handle(&mut self, req: Request) -> Reply {
        match req {
            Request::NewDive { seed, profile } => {
                if !profile.valid() {
                    return Err(INVALID_INPUT.into());
                }
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.dives.insert(self.serial, Dive::new(seed, profile));
                encode(json!({"id":self.serial,"prices":PRICES,"costs":weft_engine::dive::COSTS}))
            }
            Request::Swim {
                id,
                steps,
                controls,
            } => {
                let d = self.dive(id)?;
                d.advance(steps, controls);
                encode(d)
            }
            Request::Serve { id } => {
                let d = self.dive(id)?;
                d.serve();
                encode(d)
            }
            Request::Buy { id, index } => {
                let d = self.dive(id)?;
                if d.phase == Phase::Dock {
                    d.profile.buy(index);
                }
                encode(d)
            }
            Request::Defaults => encode(GameSpec::default()),
            Request::Validate { cfg } => {
                weft_rules::validate(&cfg)?;
                encode(json!({ "error": "" }))
            }
            Request::Decode { text, old, forced } => {
                let cfg = weft_rules::decode(&text, &old, forced)?;
                encode(json!({ "cfg": cfg, "error": "" }))
            }
            Request::NewGame { cfg, seed } => {
                weft_rules::validate(&cfg)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.games.insert(self.serial, Game::new(cfg, seed));
                encode(json!({ "id": self.serial }))
            }
            Request::Snapshot { id } => encode(self.game(id)?.snapshot()),
            Request::Step {
                id,
                dt,
                dx,
                dy,
                touch,
            } => {
                let game = self.game(id)?;
                game.step(dt, dx, dy, touch.map(|p| (p.x, p.y)));
                encode(game.snapshot())
            }
            Request::Tap { id, x, y } => {
                let game = self.game(id)?;
                game.tap(x, y);
                encode(game.snapshot())
            }
            Request::Free { id } => {
                self.dives.remove(&id);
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
    fn dive_rejects_bad_saves_and_releases_handle() {
        let b = &mut Bridge::default();
        let invalid = run(
            b,
            json!({"op":"newDive","seed":9,"profile":{"gear":[4,0,0]}}),
        );
        assert_eq!(invalid["error"], INVALID_INPUT);
        let id = run(b, json!({"op":"newDive","seed":9,"profile":{}}))["id"].clone();
        let swim = json!({"op":"swim","id":id,"steps":6,"controls":{"dy":1}});
        assert_eq!(run(b, swim.clone())["tick"], 6);
        run(b, json!({"op":"free","id":id}));
        assert_eq!(run(b, swim)["error"], GAME_MISSING);
        assert!(b.dives.is_empty());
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
