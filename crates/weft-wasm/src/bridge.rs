use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::BTreeMap;
use weft_engine::{
    Game,
    capy::{Capy, aim},
    chick::{Chick, Pilot},
    flight::{Control, Flight},
    overtime::{Input, Overtime},
    starfall::{Keys, Starfall},
};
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
    NewFlight {
        players: u8,
        seed: u32,
    },
    NewOvertime {
        hero: u8,
        seed: u32,
    },
    NewChick {
        hull: u8,
        seed: u32,
    },
    ChickStep {
        id: u32,
        dt: f64,
        input: Pilot,
    },
    ChickSnapshot {
        id: u32,
    },
    ChickRevive {
        id: u32,
    },
    NewStarfall {
        level: u8,
    },
    StarfallStep {
        id: u32,
        dt: f64,
        input: Keys,
    },
    StarfallRevive {
        id: u32,
    },
    StarfallSnapshot {
        id: u32,
    },
    NewCapy {
        level: u8,
    },
    CapyAim {
        x: f64,
        y: f64,
    },
    CapyLaunch {
        id: u32,
        x: f64,
        y: f64,
    },
    CapyStep {
        id: u32,
        dt: f64,
        skill: bool,
    },
    CapySnapshot {
        id: u32,
    },
    OvertimeStep {
        id: u32,
        dt: f64,
        input: Input,
    },
    OvertimePick {
        id: u32,
        perk: usize,
    },
    OvertimeSnapshot {
        id: u32,
    },
    FlightStep {
        id: u32,
        dt: f64,
        controls: Vec<Control>,
    },
    FlightSnapshot {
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

#[derive(Default)]
pub struct Bridge {
    games: BTreeMap<u32, Game>,
    flights: BTreeMap<u32, Flight>,
    overtime: BTreeMap<u32, Overtime>,
    capy: BTreeMap<u32, Capy>,
    starfall: BTreeMap<u32, Starfall>,
    chicks: BTreeMap<u32, Chick>,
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

    fn game(&mut self, id: u32) -> Result<&mut Game, String> {
        self.games
            .get_mut(&id)
            .ok_or_else(|| GAME_MISSING.to_owned())
    }

    fn handle(&mut self, req: Request) -> Reply {
        match req {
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
            Request::NewChick { hull, seed } => {
                let game = Chick::new(hull, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.chicks.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::ChickStep { id, dt, input } => {
                let game = self.chicks.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::ChickSnapshot { id } => encode(self.chicks.get(&id).ok_or(GAME_MISSING)?),
            Request::ChickRevive { id } => {
                let game = self.chicks.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.revive() {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::NewStarfall { level } => {
                let game = Starfall::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.starfall.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::StarfallStep { id, dt, input } => {
                let game = self.starfall.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::StarfallRevive { id } => {
                let game = self.starfall.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.revive() {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::StarfallSnapshot { id } => encode(self.starfall.get(&id).ok_or(GAME_MISSING)?),
            Request::NewCapy { level } => {
                let game = Capy::new(level).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.capy.insert(self.serial, game);
                encode(json!({"id":self.serial}))
            }
            Request::CapyAim { x, y } => encode(aim(x, y)),
            Request::CapyLaunch { id, x, y } => {
                let game = self.capy.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.launch(x, y) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::CapyStep { id, dt, skill } => {
                let game = self.capy.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, skill);
                encode(game)
            }
            Request::CapySnapshot { id } => encode(self.capy.get(&id).ok_or(GAME_MISSING)?),
            Request::NewOvertime { hero, seed } => {
                let game = Overtime::new(hero, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.overtime.insert(self.serial, game);
                encode(json!({ "id": self.serial }))
            }
            Request::OvertimeStep { id, dt, input } => {
                let game = self.overtime.get_mut(&id).ok_or(GAME_MISSING)?;
                game.step(dt, input);
                encode(game)
            }
            Request::OvertimePick { id, perk } => {
                let game = self.overtime.get_mut(&id).ok_or(GAME_MISSING)?;
                if !game.pick(perk) {
                    return Err(INVALID_INPUT.into());
                }
                encode(game)
            }
            Request::OvertimeSnapshot { id } => encode(self.overtime.get(&id).ok_or(GAME_MISSING)?),
            Request::NewFlight { players, seed } => {
                let flight = Flight::new(players, seed).ok_or(INVALID_INPUT)?;
                self.serial = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
                self.flights.insert(self.serial, flight);
                encode(json!({ "id": self.serial }))
            }
            Request::FlightStep { id, dt, controls } => {
                let flight = self.flights.get_mut(&id).ok_or(GAME_MISSING)?;
                if !flight.step(dt, &controls) {
                    return Err(INVALID_INPUT.into());
                }
                encode(flight)
            }
            Request::FlightSnapshot { id } => encode(self.flights.get(&id).ok_or(GAME_MISSING)?),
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
            Request::PlatformStep {
                id,
                dt,
                dx,
                jump,
                dx2,
                jump2,
            } => {
                let game = self.game(id)?;
                if game.snapshot().stage.is_none() {
                    return Err(INVALID_INPUT.into());
                }
                game.step_platform(dt, dx, jump, dx2, jump2);
                encode(game.snapshot())
            }
            Request::Tap { id, x, y } => {
                let game = self.game(id)?;
                game.tap(x, y);
                encode(game.snapshot())
            }
            Request::Free { id } => {
                self.games.remove(&id);
                self.flights.remove(&id);
                self.overtime.remove(&id);
                self.capy.remove(&id);
                self.starfall.remove(&id);
                self.chicks.remove(&id);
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
