//! rules.v1 — straight-line event tables for a single fixed60.v1 session.
//! Only a checked Manifest can provide instructions. Inputs are already ordered.
use crate::{
    Hit, Outcome, Point,
    field2d::{Field2d, Spawn},
};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use weft_spec::package::{Error, Expression, Logic, Manifest, Result, sha256};

pub const MAX_ACTIONS: usize = 4096;
pub const MAX_INIT_UNITS: usize = 2_000_000;
pub const MAX_EVENTS: usize = 64;
pub type Values = BTreeMap<String, Value>;

#[derive(Default, Debug)]
pub struct Step {
    pub hits: Vec<Hit>,
    pub cues: Vec<&'static str>,
    pub actions: usize,
}

#[derive(Clone, Copy)]
enum Event {
    Good,
    Bad,
    AfterHit,
    Timeout,
}

struct Rule {
    condition: Option<Expression>,
    actions: Vec<Action>,
}

enum Action {
    Add(String, Expression),
    Pickup,
    End(Outcome),
}

// This is the trusted data path, not guest instruction fuel. Account for
// canonical input bytes, compiled instructions and expanded string bytes.
// A short $reference can otherwise materialize a large string many times.
struct InitBudget(usize);

impl InitBudget {
    fn charge(&mut self, units: usize) -> Result<()> {
        self.0 = self
            .0
            .checked_sub(units)
            .ok_or(Error::new("INIT_BUDGET_EXCEEDED"))?;
        Ok(())
    }

    fn compile(&mut self, value: &Value) -> Result<Expression> {
        let expr = Expression::compile(value)?;
        self.charge(expr.instruction_count())?;
        Ok(expr)
    }

    fn initial(&mut self, value: &Value, params: &Values) -> Result<Value> {
        let scalar = self.compile(value)?.evaluate(params, &Values::new())?;
        if let Some(text) = scalar.as_str() {
            self.charge(text.len())?;
        }
        Ok(scalar)
    }

    fn rule(&mut self, rule: &weft_spec::package::Rule) -> Result<Rule> {
        let condition = rule
            .condition
            .as_ref()
            .map(|v| self.compile(v))
            .transpose()?;
        self.charge(rule.actions.len())?;
        let mut actions = Vec::with_capacity(rule.actions.len());
        for action in &rule.actions {
            let parts = action.as_array().ok_or(Error::new("INVALID_ACTION"))?;
            let instruction = match parts.as_slice() {
                [op, name, delta] if op == "add" => Action::Add(
                    name.as_str().ok_or(Error::new("EXPR_TYPE"))?.into(),
                    self.compile(delta)?,
                ),
                [op, id] if op == "cue" && id == "pickup" => Action::Pickup,
                [op, status] if op == "end" => Action::End(match status.as_str() {
                    Some("won") => Outcome::Won,
                    Some("lost") => Outcome::Lost,
                    Some("draw") => Outcome::Draw,
                    _ => return Err(Error::new("INVALID_ACTION")),
                }),
                _ => return Err(Error::new("INVALID_ACTION")),
            };
            actions.push(instruction);
        }
        Ok(Rule { condition, actions })
    }
}

pub struct RulesGame {
    manifest_hash: String,
    params: Values,
    table: [Vec<Rule>; 4],
    state: Values,
    field: Field2d,
    tick: u64,
    status: Outcome,
    accepts_down: bool,
    timed_out: bool,
    failed: bool,
}

fn integer(value: &Value) -> Result<i64> {
    value.as_i64().ok_or(Error::new("EXPR_TYPE"))
}

impl RulesGame {
    pub fn new(manifest: &Manifest, params: Values, seed: u32) -> Result<Self> {
        let Logic::Rules {
            scene,
            initial,
            rules,
            input,
        } = &manifest.logic
        else {
            return Err(Error::new("UNSUPPORTED_LOGIC"));
        };
        if manifest.requires.simulation != "fixed60.v1" {
            return Err(Error::new("SIMULATION_UNSUPPORTED"));
        }
        if input.iter().any(|event| event != "pointer.down") {
            return Err(Error::new("INVALID_INPUT"));
        }
        manifest.validate_values(&params)?;
        let mut budget = InitBudget(MAX_INIT_UNITS);
        budget.charge(manifest.canonical_json().len())?;
        let mut state = Values::new();
        for (key, value) in initial {
            state.insert(key.clone(), budget.initial(value, &params)?);
        }
        let mut table: [Vec<Rule>; 4] = Default::default();
        for rule in rules {
            let event = match rule.on.as_str() {
                "hit.good" => Event::Good,
                "hit.bad" => Event::Bad,
                "afterHit" => Event::AfterHit,
                "timeout" => Event::Timeout,
                _ => return Err(Error::new("UNKNOWN_EVENT")),
            };
            table[event as usize].push(budget.rule(rule)?);
        }
        let theme = budget.initial(&scene.theme, &params)?;
        let sprite = budget.initial(&scene.sprite, &params)?;
        let speed = integer(&budget.initial(&scene.speed, &params)?)?;
        let field = Field2d::new(
            seed,
            scene.space,
            theme.as_str().ok_or(Error::new("EXPR_TYPE"))?.into(),
            sprite.as_str().ok_or(Error::new("EXPR_TYPE"))?.into(),
            speed.try_into().map_err(|_| Error::new("INVALID_SCENE"))?,
            Spawn::default(),
        )?;
        let game = Self {
            manifest_hash: manifest.manifest_hash().into(),
            params,
            table,
            state,
            field,
            tick: 0,
            status: Outcome::Running,
            accepts_down: input.iter().any(|event| event == "pointer.down"),
            timed_out: false,
            failed: false,
        };
        if game.deadline()?.is_none() && !game.table[Event::Timeout as usize].is_empty() {
            return Err(Error::new("INVALID_DEADLINE"));
        }
        Ok(game)
    }

    fn deadline(&self) -> Result<Option<u64>> {
        self.state
            .get("deadlineSeconds")
            .map(|v| {
                v.as_u64()
                    .filter(|n| *n > 0)
                    .and_then(|n| n.checked_mul(60))
                    .ok_or(Error::new("INVALID_DEADLINE"))
            })
            .transpose()
    }

    pub fn tick(&self) -> u64 {
        self.tick
    }
    pub fn status(&self) -> Outcome {
        self.status
    }
    pub fn state(&self) -> &Values {
        &self.state
    }
    pub fn field(&self) -> &Field2d {
        &self.field
    }

    pub fn frame(&self) -> Vec<Value> {
        let mut commands = self.field.frame();
        if let (Some(score), Some(target)) = (
            self.state.get("score").and_then(Value::as_i64),
            self.params.get("target").and_then(Value::as_i64),
        ) {
            commands.push(json!(["text", format!("{score} / {target}"), 24, 32]));
        }
        commands
    }

    /// Ordered keys, integer clock, exact legacy float bits. Excludes the
    /// protocol sequence, audio permission and read-only presentation state.
    pub fn state_hash(&self) -> String {
        let state = (
            &self.manifest_hash,
            &self.params,
            self.tick,
            self.status,
            self.timed_out,
            &self.state,
            self.field.replay_state(),
        );
        sha256(&serde_json::to_vec(&state).expect("serializable simulation state"))
    }

    /// One input step is one budget, shared by every hit, afterHit and timeout.
    /// On a runtime fault no effects are returned and the instance is retired.
    pub fn step(&mut self, downs: &[Point]) -> Result<Step> {
        if self.failed || self.status != Outcome::Running {
            return Err(Error::new("SESSION_ENDED"));
        }
        if downs.len() > MAX_EVENTS
            || (!downs.is_empty() && !self.accepts_down)
            || downs.iter().any(|p| !p.x.is_finite() || !p.y.is_finite())
        {
            return Err(Error::new("INVALID_INPUT"));
        }
        let result = self.advance(downs);
        self.failed = result.is_err();
        result
    }

    fn advance(&mut self, downs: &[Point]) -> Result<Step> {
        let mut step = Step::default();
        self.tick = self
            .tick
            .checked_add(1)
            .ok_or(Error::new("TICK_OVERFLOW"))?;
        // Inputs refer to the last published frame, before expiry or spawning.
        for point in downs {
            let Some(hit) = self.field.pointer_down(point.x, point.y) else {
                continue;
            };
            step.hits.push(hit);
            self.run(if hit.bad { Event::Bad } else { Event::Good }, &mut step)?;
            if self.status == Outcome::Running {
                self.run(Event::AfterHit, &mut step)?;
            }
            if self.status != Outcome::Running {
                return Ok(step);
            }
        }
        let deadline = self.deadline()?;
        // Match Game's final fractional rounding without using a float clock for rules.
        let mut dt: f64 = 1. / 60.;
        if let Some(limit) = deadline
            && self.tick == limit
        {
            dt = dt.min((limit / 60) as f64 - self.field.elapsed());
        }
        self.field.advance(dt);
        if !self.timed_out && deadline.is_some_and(|limit| self.tick >= limit) {
            self.timed_out = true;
            self.run(Event::Timeout, &mut step)?;
        }
        Ok(step)
    }

    fn run(&mut self, event: Event, step: &mut Step) -> Result<()> {
        for rule in &self.table[event as usize] {
            if let Some(condition) = &rule.condition
                && !condition
                    .evaluate(&self.params, &self.state)?
                    .as_bool()
                    .ok_or(Error::new("EXPR_TYPE"))?
            {
                continue;
            }
            for action in &rule.actions {
                if step.actions >= MAX_ACTIONS {
                    return Err(Error::new("ACTION_BUDGET_EXCEEDED"));
                }
                step.actions += 1;
                match action {
                    Action::Add(name, expr) => {
                        let delta = integer(&expr.evaluate(&self.params, &self.state)?)?;
                        let slot = self
                            .state
                            .get_mut(name)
                            .ok_or(Error::new("UNKNOWN_VARIABLE"))?;
                        *slot = integer(slot)?
                            .checked_add(delta)
                            .ok_or(Error::new("EXPR_OVERFLOW"))?
                            .into();
                    }
                    Action::Pickup => step.cues.push("pickup"),
                    Action::End(outcome) => {
                        self.status = *outcome;
                        return Ok(());
                    }
                }
            }
        }
        Ok(())
    }
}
