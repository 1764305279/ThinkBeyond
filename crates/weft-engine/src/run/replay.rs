//! Evidence contains only gameplay inputs and fingerprints of public state.
//! No project text, account data, DOM events, model bytes or chat history.
use super::{Action, Project, Run, State};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use weft_spec::{
    ModelRef,
    input::{INPUT_VERSION, TICKS_PER_SECOND},
};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Header {
    pub version: u8,
    pub hz: u32,
    pub revision: String,
    pub resources: Vec<ModelRef>,
    pub engine: String,
    pub seed: u32,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Step {
    pub tick: u32,
    pub reset: bool,
    pub actions: Vec<Action>,
    pub objects: Vec<String>,
    pub state: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Replay {
    pub header: Header,
    pub steps: Vec<Step>,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Divergence {
    pub tick: u32,
    pub object: Option<String>,
}

fn fingerprint(value: impl Serialize) -> String {
    let bytes = serde_json::to_vec(&value).expect("serializable game state");
    let hash = Sha256::digest(bytes);
    let mut result = String::with_capacity(32);
    for byte in &hash[..16] {
        use std::fmt::Write;
        write!(&mut result, "{byte:02x}").unwrap();
    }
    result
}

impl Replay {
    pub(super) fn new(project: &Project, seed: u32) -> Self {
        let mut resources = Vec::new();
        if let Project::Spatial(cfg) = project {
            for key in cfg.resources() {
                if !resources.contains(key) {
                    resources.push(key.clone());
                }
            }
        }
        Self {
            header: Header {
                version: INPUT_VERSION,
                hz: TICKS_PER_SECOND,
                revision: fingerprint(project),
                resources,
                engine: concat!(env!("CARGO_PKG_VERSION"), "+fixed.1").into(),
                seed,
            },
            steps: Vec::new(),
        }
    }

    pub(super) fn tick(&self) -> u32 {
        self.steps.len() as u32
    }

    pub(super) fn record(
        &mut self,
        actions: Vec<Action>,
        reset: bool,
        objects: Vec<String>,
        state: State<'_>,
    ) {
        self.steps.push(Step {
            tick: self.tick() + 1,
            reset,
            actions,
            objects,
            state: fingerprint(state),
        });
    }

    /// Replay against a fresh world. Recorded IDs are expected results only.
    /// Tick zero identifies a version, resource or revision mismatch.
    pub fn verify(&self, project: &Project) -> Result<Option<Divergence>, String> {
        let mut run = Run::new(project.clone(), self.header.seed)?;
        if self.header != run.replay.header {
            return Ok(Some(Divergence {
                tick: 0,
                object: None,
            }));
        }
        let mut seq = 0;
        for step in &self.steps {
            let tick = run.replay.tick() + 1;
            let invalid = step.actions.len() > 1024
                || step.actions.iter().any(|action| {
                    let previous = seq;
                    seq = action.seq;
                    seq <= previous || !run.valid(action)
                });
            if invalid || !run.world.running() || step.tick != tick {
                return Ok(Some(Divergence {
                    tick,
                    object: step.objects.first().cloned(),
                }));
            }
            run.commit(step.actions.clone(), step.reset, &mut Vec::new());
            let actual = run.replay.steps.last().unwrap();
            if actual != step {
                let index = step
                    .objects
                    .iter()
                    .zip(&actual.objects)
                    .take_while(|(x, y)| x == y)
                    .count();
                let object = step
                    .objects
                    .get(index)
                    .or_else(|| actual.objects.get(index))
                    .or_else(|| step.objects.first())
                    .cloned();
                return Ok(Some(Divergence { tick, object }));
            }
        }
        Ok(None)
    }
}
