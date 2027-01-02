//! Studio-only lifecycle. The normal player still uses the original requests.
//! Re-enter the very same dispatcher with the replay handle substituted.
use super::{Bridge, GAME_MISSING, INVALID_INPUT, Reply, Request, Session, encode};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::rc::Rc;
use weft_engine::Outcome;
use weft_engine::playtest::{Playback, Recording, STEP};
use weft_engine::run::{Action, Run, World};

#[derive(serde::Deserialize)]
#[serde(untagged)]
enum Recorded {
    Tick(bool, Vec<Action>),
    Direct(Box<Request>),
}

#[derive(Default)]
pub(super) struct Playtests {
    live: BTreeMap<u32, (Value, Option<Recording>)>,
    saved: BTreeMap<u32, (Value, Rc<Recording>)>,
    playing: BTreeMap<u32, Playback>,
    settling: BTreeMap<u32, Box<Run>>,
}

impl Playtests {
    pub(super) fn free(&mut self, id: u32) {
        self.live.remove(&id);
        self.saved.remove(&id);
        self.playing.remove(&id);
        self.settling.remove(&id);
    }
}

impl Request {
    // Only these commands are replayable. Queries, model data, controls for
    // unrelated instances and rejected input never enter the recording.
    fn play_input(&mut self) -> Option<(&mut u32, Option<f64>)> {
        match self {
            Self::Advance3d { id, dt, .. }
            | Self::Step { id, dt, .. }
            | Self::StepDuo { id, dt, .. }
            | Self::BubbleStep { id, dt, .. }
            | Self::PlatformStep { id, dt, .. } => Some((id, Some(*dt))),
            Self::Duel { id, .. } | Self::Badminton { id, .. } => Some((id, Some(STEP))),
            Self::Pause3d { id }
            | Self::Tap { id, .. }
            | Self::Cast { id }
            | Self::Dig { id, .. }
            | Self::NextLevel { id } => Some((id, None)),
            _ => None,
        }
    }
}

impl Bridge {
    fn start_world(&mut self, start: &Value) -> Reply {
        let req = serde_json::from_value(start.clone()).map_err(|_| INVALID_INPUT)?;
        match req {
            Request::NewGame { .. }
            | Request::NewScene { .. }
            | Request::New3d { .. }
            | Request::NewDuo { .. }
            | Request::NewBadminton { .. }
            | Request::NewDuel { .. }
            | Request::NewWater { .. } => self.handle(req),
            _ => Err(INVALID_INPUT.into()),
        }
    }

    pub(super) fn start_playtest(&mut self, start: Value) -> Reply {
        let reply = self.start_world(&start)?;
        self.playtests
            .live
            .insert(self.serial, (start, Some(Recording::default())));
        Ok(reply)
    }

    pub(super) fn dispatch_input(&mut self, mut req: Request, bytes: &[u8]) -> Reply {
        // Timed scene recordings come from committed Rust ticks at seal time.
        if let Request::Input { id, .. }
        | Request::Frame { id, .. }
        | Request::Pause { id }
        | Request::Resume { id }
        | Request::Settle { id, .. } = &req
        {
            if self.playtests.playing.contains_key(id) {
                return Err("回放时不能操作游戏。".into());
            }
            if let Some((start, _)) = self.playtests.live.get(id)
                && !matches!(start["op"].as_str(), Some("newScene" | "new3d"))
            {
                return Err(INVALID_INPUT.into());
            }
        }
        let Some((id, dt)) = req.play_input() else {
            return self.handle(req);
        };
        let id = *id;
        if self.playtests.playing.contains_key(&id) {
            return Err("回放时不能操作游戏。".into());
        }
        if !self.playtests.live.contains_key(&id) {
            return self.handle(req);
        }
        if dt.is_some_and(|d| (d - STEP).abs() > 1e-12) {
            return Err("试玩每步应为 1/60 秒。".into());
        }
        let reply = self.handle(req)?;
        if let Some((_, log)) = self.playtests.live.get_mut(&id)
            && log.as_mut().is_some_and(|r| !r.record(dt.is_some(), bytes))
        {
            *log = None;
        }
        Ok(reply)
    }

    // Transfer the final frame before seal frees the live game. The new ID can
    // only settle or be freed, even if the input log ran out of space.
    pub(super) fn take_feedback(&mut self, id: u32) -> Reply {
        if !self.playtests.live.contains_key(&id) {
            return Err(GAME_MISSING.into());
        }
        let World::Classic(game) = self.game(id)?.play()?.world() else {
            return Err(INVALID_INPUT.into());
        };
        if game.snapshot().outcome == Outcome::Running || !game.feedback().active() {
            return Err(INVALID_INPUT.into());
        }
        let next = self.serial.checked_add(1).ok_or(GAME_MISSING)?;
        let Some(Session::Play(run)) = self.games.remove(&id) else {
            return Err(GAME_MISSING.into());
        };
        self.serial = next;
        self.playtests.settling.insert(next, run);
        encode(json!({"id":next}))
    }

    pub(super) fn settle(&mut self, id: u32, dt: f64) -> Reply {
        let run = match self.playtests.settling.get_mut(&id) {
            Some(run) => run.as_mut(),
            None => self.game(id)?.play()?,
        };
        encode(run.settle(dt)?)
    }

    pub(super) fn seal(&mut self, id: u32) -> Reply {
        let (start, log) = self.playtests.live.remove(&id).ok_or(GAME_MISSING)?;
        let mut log = log;
        let mut inputs = log.as_ref().map_or(0, Recording::inputs);
        if matches!(start["op"].as_str(), Some("newScene" | "new3d"))
            && let Some(recording) = &mut log
            && let Ok(replay) = self.game(id)?.play()?.replay()
        {
            // Keep accepted device actions and pause boundaries, never rendered frames
            // or inputs still waiting for a future tick. Retain the studio size limit.
            for step in &replay.steps {
                let bytes =
                    serde_json::to_vec(&(step.reset, &step.actions)).map_err(|_| INVALID_INPUT)?;
                if !recording.record(true, &bytes) {
                    log = None;
                    break;
                }
                inputs += step.actions.len();
            }
        }
        self.handle(Request::Free { id })?;
        let Some(log) = log else {
            return Ok("null".into());
        };
        let info = json!({
            "engine": env!("CARGO_PKG_VERSION"), "seed": start["seed"],
            "steps": log.steps(), "inputs": inputs,
        });
        self.playtests.saved.insert(id, (start, Rc::new(log)));
        Ok(info.to_string())
    }

    pub(super) fn replay(&mut self, id: u32) -> Reply {
        let (start, log) = self.playtests.saved.get(&id).ok_or(GAME_MISSING)?.clone();
        let reply = self.start_world(&start)?;
        self.playtests.playing.insert(self.serial, log.playback());
        Ok(reply)
    }

    pub(super) fn replay_step(&mut self, id: u32) -> Reply {
        let mut player = self.playtests.playing.remove(&id).ok_or(GAME_MISSING)?;
        let result = self.play_tick(id, &mut player);
        self.playtests.playing.insert(id, player);
        result
    }

    fn play_tick(&mut self, id: u32, player: &mut Playback) -> Reply {
        let (tick, entries) = player.next_tick().ok_or("回放已结束。")?;
        for (_, bytes) in entries {
            match serde_json::from_slice(bytes).map_err(|_| INVALID_INPUT)? {
                Recorded::Tick(reset, actions) => {
                    self.game(id)?.play()?.play_recorded_tick(reset, actions)?;
                }
                Recorded::Direct(mut req) => {
                    *req.play_input().ok_or(INVALID_INPUT)?.0 = id;
                    self.handle(*req)?;
                }
            }
        }
        let state = self.game(id)?.snapshot()?;
        let done = player.done();
        Ok(format!(
            r#"{{"tick":{tick},"done":{done},"state":{state}}}"#
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn run(b: &mut Bridge, req: Value) -> Value {
        serde_json::from_str(&b.call(req.to_string().as_bytes())).unwrap()
    }

    #[test]
    fn salvage_cast_is_recorded_and_replayed_without_live_input() {
        let b = &mut Bridge::default();
        let mut cfg = run(b, json!({"op":"defaults"}));
        cfg["mode"] = json!("salvage");
        let start = json!({"op":"newGame","cfg":cfg,"seed":42});
        let id = run(b, json!({"op":"playtest","start":start}))["id"].clone();
        let cast = run(b, json!({"op":"cast","id":id}));
        assert_eq!(cast["arcade"]["phase"], "extend");
        assert_eq!(run(b, json!({"op":"seal","id":id}))["inputs"], 1);
        let copy = run(b, json!({"op":"replay","id":id}))["id"].clone();
        assert!(run(b, json!({"op":"cast","id":copy}))["error"].is_string());
        assert_eq!(run(b, json!({"op":"replayStep","id":copy}))["state"], cast);
        run(b, json!({"op":"free","id":copy}));
        run(b, json!({"op":"free","id":id}));
    }

    #[test]
    fn finished_feedback_survives_an_overflowed_recording_but_rejects_inputs() {
        let b = &mut Bridge::default();
        let mut cfg = run(b, json!({"op":"defaults"}));
        cfg["mode"] = json!("tap");
        cfg["lives"] = json!(1);
        let start = json!({"op":"newGame","cfg":cfg,"seed":42});
        let id = run(b, json!({"op":"playtest","start":start}))["id"]
            .as_u64()
            .unwrap() as u32;
        b.playtests.live.get_mut(&id).unwrap().1 = None;
        let hit = run(b, json!({"op":"tap","id":id,"x":456,"y":368}));
        assert_eq!(hit["outcome"], "lost");
        let tail = run(b, json!({"op":"takeFeedback","id":id}))["id"].clone();
        assert!(tail.is_number());
        assert!(run(b, json!({"op":"seal","id":id})).is_null());
        assert!(b.games.is_empty());
        for req in [
            json!({"op":"tap","id":tail,"x":290,"y":280}),
            json!({"op":"snapshot","id":tail}),
            json!({"op":"replay","id":tail}),
            json!({"op":"takeFeedback","id":tail}),
        ] {
            assert!(run(b, req)["error"].is_string());
        }
        let frame = json!({"op":"settle","id":tail,"dt":0.05});
        assert!(run(b, frame.clone())["layers"].is_array());
        run(b, json!({"op":"free","id":tail}));
        assert!(run(b, frame)["error"].is_string());
        assert!(b.playtests.settling.is_empty());
    }

    #[test]
    fn only_accepted_inputs_enter_the_record_and_playback_is_read_only() {
        let b = &mut Bridge::default();
        let mut cfg = run(b, json!({"op":"defaults"}));
        cfg["mode"] = json!("tap");
        let start = json!({"op":"newGame","cfg":cfg,"seed":42});
        assert!(run(b, json!({"op":"playtest","start":{"op":"defaults"}}))["error"].is_string());
        let id = run(b, json!({"op":"playtest","start":start}))["id"]
            .as_u64()
            .unwrap();
        let tap = json!({"op":"tap","id":id,"x":290,"y":280});
        let hit = run(b, tap.clone());
        assert_eq!(hit["count"], 1);
        assert!(run(b, json!({"op":"step","id":id,"dt":0.1,"dx":0,"dy":0}))["error"].is_string());
        assert!(run(b, json!({"op":"nextLevel","id":id}))["error"].is_string());
        let info = run(b, json!({"op":"seal","id":id}));
        assert_eq!(info["seed"], 42);
        assert_eq!(info["inputs"], 1);
        assert!(b.games.is_empty());
        assert!(run(b, tap)["error"].is_string());
        let copy = run(b, json!({"op":"replay","id":id}))["id"]
            .as_u64()
            .unwrap();
        run(b, json!({"op":"free","id":id}));
        assert!(run(b, json!({"op":"tap","id":copy,"x":720,"y":177}))["error"].is_string());
        let read = json!({"op":"replayStep","id":copy});
        assert_eq!(
            run(b, read.clone()),
            json!({"tick":0,"done":true,"state":hit})
        );
        assert!(run(b, read)["error"].is_string());
        run(b, json!({"op":"free","id":copy}));
        assert!(
            b.games.is_empty() && b.playtests.saved.is_empty() && b.playtests.playing.is_empty()
        );
    }
}
