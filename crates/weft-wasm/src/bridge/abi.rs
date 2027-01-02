//! ABI 1 for a trusted host. There is no package code, implicit default
//! manifest, or dependency on the legacy multi-game dispatcher.
use serde::{Deserialize, de::DeserializeOwned};
use serde_json::{Value, json};
use std::collections::BTreeSet;
use weft_engine::{
    Outcome, Point,
    rules::{MAX_EVENTS, RulesGame, Values},
};
use weft_spec::package::{Error, Logic, Manifest, Result};

pub const ABI_VERSION: u32 = 1;
pub const MAX_REQUEST: usize = 65536;
pub const MAX_RESPONSE: usize = 262144;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    v: u32,
    session: String,
    seq: u64,
    op: String,
    body: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Validate {
    values: Values,
    schema_version: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
struct Init {
    release_id: String,
    manifest_hash: String,
    values: Values,
    seed: u32,
    simulation: String,
    assets: Vec<Asset>,
    grants: Vec<String>,
    save: Value,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Asset {
    id: String,
    #[serde(rename = "type")]
    mime: String,
    width: u32,
    height: u32,
    handle: u32,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Reason {
    reason: String,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Empty {}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Tick {
    tick: u64,
    events: Vec<Value>,
    replies: Vec<Value>,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Pointer {
    #[serde(rename = "type")]
    kind: String,
    player: u32,
    id: u32,
    x: f64,
    y: f64,
    sub: u16,
    order: u32,
}

fn body<T: DeserializeOwned>(value: Value) -> Result<T> {
    if !value.is_object() {
        return Err(Error::new("INVALID_BODY"));
    }
    serde_json::from_value(value).map_err(|_| Error::new("INVALID_BODY"))
}

fn issue(e: &Error) -> Value {
    json!({"code":e.code,"field":e.field,"retryable":false})
}

fn pointers(events: Vec<Value>) -> Result<Vec<Point>> {
    if events.len() > MAX_EVENTS {
        return Err(Error::new("EVENT_LIMIT"));
    }
    let mut touches = BTreeSet::new();
    let mut sorted = Vec::with_capacity(events.len());
    for event in events {
        let p: Pointer = body(event).map_err(|_| Error::new("INVALID_INPUT"))?;
        if p.kind != "pointer.down" || !(0.0..=960.).contains(&p.x) || !(0.0..=540.).contains(&p.y)
        {
            return Err(Error::new("INVALID_INPUT"));
        }
        // Down-only input has no persistent contacts between steps.
        touches.insert((p.player, p.id));
        if touches.len() > 4 {
            return Err(Error::new("TOUCH_LIMIT"));
        }
        sorted.push(p);
    }
    sorted.sort_by_key(|p| (p.sub, p.order));
    Ok(sorted
        .into_iter()
        .map(|p| Point { x: p.x, y: p.y })
        .collect())
}

#[derive(PartialEq, Eq)]
enum Phase {
    Fresh,
    Ready,
    Running,
    Paused,
    Finished,
    Failed,
    Stopped,
}

/// One manifest and one opaque host session ID per instance. Sequence numbers
/// count accepted request envelopes (including operation failures), not ticks.
pub struct SessionBridge {
    manifest: Manifest,
    session: Option<String>,
    seq: u64,
    phase: Phase,
    game: Option<RulesGame>,
    audio: bool,
}

impl SessionBridge {
    pub fn new(manifest: Manifest) -> Result<Self> {
        if !matches!(manifest.logic, Logic::Rules { .. }) {
            return Err(Error::new("UNSUPPORTED_LOGIC"));
        }
        if manifest.requires.features.iter().any(|f| {
            !matches!(
                f.as_str(),
                "rules.v1" | "field2d.v1" | "input.pointer.v1" | "draw2d.v1" | "audio.cue.v1"
            )
        }) {
            return Err(Error::new("FEATURE_UNSUPPORTED"));
        }
        Ok(Self {
            manifest,
            session: None,
            seq: 0,
            phase: Phase::Fresh,
            game: None,
            audio: false,
        })
    }

    /// Both native callers and tb_call use this exact UTF-8 boundary.
    pub fn call(&mut self, bytes: &[u8]) -> Vec<u8> {
        let decoded = if bytes.is_empty() || bytes.len() > MAX_REQUEST {
            Err(Error::new("REQUEST_SIZE"))
        } else if bytes.iter().find(|b| !b.is_ascii_whitespace()) != Some(&b'{') {
            // Serde would also accept a positional array for a named struct.
            Err(Error::new("INVALID_REQUEST"))
        } else {
            serde_json::from_slice::<Request>(bytes).map_err(|_| Error::new("INVALID_REQUEST"))
        };
        let (session, seq, result) = match decoded {
            Ok(request) => {
                let Request {
                    v,
                    session,
                    seq,
                    op,
                    body,
                } = request;
                let result = self
                    .accept(v, &session, seq)
                    .and_then(|_| self.dispatch(&op, body));
                (session, seq, result)
            }
            Err(error) => (String::new(), 0, Err(error)),
        };
        let envelope = |result: Result<Value>| {
            let mut response =
                json!({"v":ABI_VERSION,"session":session,"seq":seq,"ok":result.is_ok()});
            match result {
                Ok(value) => response["body"] = value,
                Err(e) => response["error"] = issue(&e),
            }
            serde_json::to_vec(&response).expect("serializable ABI response")
        };
        let output = envelope(result);
        if output.len() > MAX_RESPONSE {
            self.close(Phase::Failed);
            return envelope(Err(Error::new("RESPONSE_SIZE")));
        }
        output
    }

    fn accept(&mut self, v: u32, session: &str, seq: u64) -> Result<()> {
        if v != ABI_VERSION {
            return Err(Error::new("ABI_UNSUPPORTED"));
        }
        if session.is_empty() || self.session.as_deref().is_some_and(|s| s != session) {
            return Err(Error::new("SESSION_MISMATCH"));
        }
        if self.seq.checked_add(1) != Some(seq) {
            return Err(Error::new("INVALID_SEQUENCE"));
        }
        self.session.get_or_insert_with(|| session.to_owned());
        self.seq = seq;
        Ok(())
    }

    fn close(&mut self, phase: Phase) {
        self.phase = phase;
        self.audio = false;
        self.game = None;
    }

    fn dispatch(&mut self, op: &str, value: Value) -> Result<Value> {
        use Phase::*;
        match op {
            "validate" if self.phase == Fresh => {
                let request: Validate = body(value)?;
                let result = if request.schema_version != self.manifest.params.version {
                    Err(Error::new("SCHEMA_VERSION"))
                } else {
                    RulesGame::new(&self.manifest, request.values, 0).map(|_| ())
                };
                let issues: Vec<_> = result.err().map(|e| issue(&e)).into_iter().collect();
                Ok(json!({"valid":issues.is_empty(),"issues":issues}))
            }
            "init" if self.phase == Fresh => {
                let result = self.init(body(value)?);
                if let Err(e) = &result
                    && matches!(
                        e.code,
                        "INIT_BUDGET_EXCEEDED" | "INVALID_FRAME" | "CAP_DENIED"
                    )
                {
                    self.close(Failed);
                }
                result
            }
            "start" if self.phase == Ready => {
                let _: Empty = body(value)?;
                self.phase = Running;
                Ok(json!({"tick":0}))
            }
            "tick" if self.phase == Running => self.tick(body(value)?),
            "pause" | "resume" | "stop" => {
                let reason: Reason = body(value)?;
                if reason.reason.is_empty() {
                    return Err(Error::new("INVALID_BODY"));
                }
                self.phase = match (op, &self.phase) {
                    ("pause", Running) => Paused,
                    ("resume", Paused) => Running,
                    ("stop", _) => {
                        self.close(Stopped);
                        return Ok(json!({"stopped":true}));
                    }
                    _ => return Err(Error::new("INVALID_STATE")),
                };
                Ok(json!({"tick":self.game()?.tick()}))
            }
            "snapshot" => {
                let _: Empty = body(value)?;
                let game = self.game()?;
                Ok(json!({"tick":game.tick(),"stateHash":game.state_hash(),
                    "frame":game.frame(),"status":game.status()}))
            }
            "validate" | "init" | "start" | "tick" => Err(Error::new("INVALID_STATE")),
            _ => Err(Error::new("UNKNOWN_OP")),
        }
    }

    fn game(&self) -> Result<&RulesGame> {
        self.game.as_ref().ok_or(Error::new("INVALID_STATE"))
    }

    fn init(&mut self, request: Init) -> Result<Value> {
        if request.manifest_hash != self.manifest.manifest_hash() {
            return Err(Error::new("MANIFEST_MISMATCH"));
        }
        if request.release_id.is_empty() {
            return Err(Error::new("INVALID_RELEASE"));
        }
        if request.simulation != self.manifest.requires.simulation {
            return Err(Error::new("SIMULATION_UNSUPPORTED"));
        }
        let requires = &self.manifest.requires;
        if request
            .grants
            .iter()
            .any(|g| !requires.features.contains(g) && !requires.optional.contains(g))
            || requires.features.iter().any(|g| {
                !matches!(g.as_str(), "field2d.v1" | "rules.v1") && !request.grants.contains(g)
            })
            || !request.save.is_null()
        {
            return Err(Error::new("CAP_DENIED"));
        }
        let mut ids = BTreeSet::new();
        let mut handles = BTreeSet::new();
        for asset in &request.assets {
            if asset.width == 0
                || asset.height == 0
                || !ids.insert(&asset.id)
                || !handles.insert(asset.handle)
                || !self.manifest.files.iter().any(|f| {
                    f.id == asset.id && f.mime == asset.mime && f.mime.starts_with("image/")
                })
            {
                return Err(Error::new("INVALID_ASSET"));
            }
        }
        let game = RulesGame::new(&self.manifest, request.values, request.seed)?;
        let frame = game.frame();
        for command in &frame {
            if command[0] == "sprite" {
                let id = command[1].as_str().ok_or(Error::new("INVALID_FRAME"))?;
                if !matches!(id, "star" | "gem" | "mail" | "light" | "bad")
                    && !ids.iter().any(|s| *s == id)
                {
                    return Err(Error::new("INVALID_FRAME"));
                }
            }
        }
        self.audio = request.grants.iter().any(|g| g == "audio.cue.v1");
        self.game = Some(game);
        self.phase = Phase::Ready;
        Ok(json!({"ready":true,"frame":frame}))
    }

    fn tick(&mut self, request: Tick) -> Result<Value> {
        if self.game()?.tick().checked_add(1) != Some(request.tick) {
            return Err(Error::new("INVALID_TICK"));
        }
        if !request.replies.is_empty() {
            return Err(Error::new("UNEXPECTED_REPLY"));
        }
        let downs = pointers(request.events)?;
        let game = self.game.as_mut().ok_or(Error::new("INVALID_STATE"))?;
        let step = match game.step(&downs) {
            Ok(step) => step,
            Err(e) => {
                self.close(Phase::Failed);
                return Err(e);
            }
        };
        let mut effects = Vec::new();
        if self.audio {
            for id in step.cues.into_iter().take(8) {
                effects.push(json!({"op":"audio.cue","id":id}));
            }
        }
        if game.status() != Outcome::Running {
            self.phase = Phase::Finished;
        }
        Ok(
            json!({"tick":game.tick(),"frame":game.frame(),"effects":effects,"status":game.status()}),
        )
    }
}
