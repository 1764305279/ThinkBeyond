//! The behavior interpreter receives only engine-resolved interactions.
//! One FIFO cascade runs to completion before the next input of the same tick.
use super::{EntityIds, EntityState};
use crate::Outcome;
use serde::Serialize;
use std::collections::{BTreeMap, VecDeque};
use weft_rules::behavior::{MAX_ACTIONS_PER_TICK, MAX_DEPTH, MAX_EVENTS_PER_TICK};
use weft_spec::{
    BehaviorAction as A, BehaviorCondition as C, BehaviorSpec, BehaviorTrigger as T,
    input::TICKS_PER_SECOND,
};

#[derive(Debug, PartialEq, Serialize)]
pub struct BehaviorSnapshot {
    pub counters: BTreeMap<String, i32>,
    pub variables: BTreeMap<String, i32>,
    /// Remaining whole ticks. Zero denotes a stopped or expired timer.
    pub timers: BTreeMap<String, u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
}

#[derive(Default)]
struct Budget {
    events: usize,
    actions: usize,
}

pub(super) struct Runtime {
    spec: BehaviorSpec,
    pub state: BehaviorSnapshot,
    pub ticks: u32,
    budget: Budget,
}

impl Runtime {
    pub fn new(spec: &BehaviorSpec) -> Self {
        Self {
            spec: spec.clone(),
            state: BehaviorSnapshot {
                counters: spec
                    .counters
                    .iter()
                    .map(|c| (c.id.clone(), c.value))
                    .collect(),
                variables: spec
                    .variables
                    .iter()
                    .map(|v| (v.id.clone(), v.value))
                    .collect(),
                timers: spec.timers.iter().map(|t| (t.id.clone(), 0)).collect(),
                error: None,
            },
            ticks: 0,
            budget: Budget::default(),
        }
    }

    pub fn count(&self) -> i32 {
        self.spec
            .counters
            .first()
            .map_or(0, |c| self.state.counters[&c.id])
    }

    pub fn start(&mut self, mut world: World<'_>) {
        self.dispatch(T::Start, &mut world);
        // Initialization precedes the first player input tick.
        self.budget = Budget::default();
    }

    pub fn tick(&mut self, mut world: World<'_>) {
        self.ticks += 1;
        // Advance all clocks together. New timers started by an expiry
        // handler must not lose a tick based on declaration order.
        let mut expired = Vec::new();
        for t in &self.spec.timers {
            let left = self.state.timers.get_mut(&t.id).unwrap();
            if *left > 0 {
                *left -= 1;
                if *left == 0 {
                    expired.push(t.id.clone());
                }
            }
        }
        for timer in expired {
            if *world.outcome != Outcome::Running {
                break;
            }
            self.dispatch(T::TimerElapsed { timer }, &mut world);
        }
        self.budget = Budget::default();
    }

    pub fn dispatch(&mut self, trigger: T, world: &mut World<'_>) -> bool {
        let Some(root) = self.spec.events.iter().position(|e| e.trigger == trigger) else {
            return false;
        };
        let mut pending = VecDeque::from([(root, 1)]);
        let mut fired = false;
        while let Some((index, depth)) = pending.pop_front() {
            let event = &self.spec.events[index];
            let error = if depth > MAX_DEPTH {
                Some("触发深度")
            } else if self.budget.events >= MAX_EVENTS_PER_TICK {
                Some("事件数")
            } else {
                self.budget.events += 1;
                if !event
                    .conditions
                    .iter()
                    .all(|c| self.state.matches(c, world))
                {
                    continue;
                }
                (self.budget.actions + event.actions.len() > MAX_ACTIONS_PER_TICK)
                    .then_some("动作数")
            };
            if let Some(reason) = error {
                self.state.error = Some(format!(
                    "事件 {} 的单步{reason}超过上限，已停止。",
                    event.id
                ));
                *world.outcome = Outcome::Lost;
                return fired;
            }
            self.budget.actions += event.actions.len();
            fired = true;
            for action in &event.actions {
                if let Some(next) = self.state.apply(action, &self.spec, world)
                    && let Some(i) = self.spec.events.iter().position(|e| e.trigger == next)
                {
                    pending.push_back((i, depth + 1));
                }
                if *world.outcome != Outcome::Running {
                    return true;
                }
            }
        }
        fired
    }
}

pub(super) struct World<'a> {
    pub ids: &'a EntityIds,
    pub entities: &'a mut [EntityState],
    pub outcome: &'a mut Outcome,
}

impl BehaviorSnapshot {
    fn matches(&self, condition: &C, world: &World<'_>) -> bool {
        match condition {
            C::Always => true,
            C::CounterAtLeast { counter, value } => self.counters[counter] >= *value,
            C::VariableEquals { variable, value } => self.variables[variable] == *value,
            C::EntityActive { entity } => world.entities[world.ids.0[entity]].active,
            C::EntityEnabled { entity } => world.entities[world.ids.0[entity]].enabled,
            C::TimerRunning { timer } => self.timers[timer] > 0,
        }
    }

    // Validation resolved the ID domains, ranges and possible edges. Enqueue
    // transitions only on actual changes or an upward threshold crossing.
    fn apply(&mut self, action: &A, spec: &BehaviorSpec, world: &mut World<'_>) -> Option<T> {
        match action {
            A::SetEntityEnabled { entity, enabled } => {
                world.entities[world.ids.0[entity]].enabled = *enabled
            }
            A::SetEntityVisible { entity, visible } => {
                world.entities[world.ids.0[entity]].visible = *visible
            }
            A::SetEntityActive { entity, active } => {
                world.entities[world.ids.0[entity]].active = *active
            }
            A::IncrementCounter { counter, amount } => {
                let target = spec
                    .counters
                    .iter()
                    .find(|c| c.id == *counter)
                    .unwrap()
                    .target;
                let value = self.counters.get_mut(counter).unwrap();
                let old = *value;
                *value = value.saturating_add(*amount);
                if old < target && *value >= target {
                    return Some(T::CounterReached {
                        counter: counter.clone(),
                    });
                }
            }
            A::SetVariable { variable, value } => {
                let current = self.variables.get_mut(variable).unwrap();
                if *current != *value {
                    *current = *value;
                    return Some(T::VariableChanged {
                        variable: variable.clone(),
                    });
                }
            }
            A::StartTimer { timer } => {
                let duration = spec
                    .timers
                    .iter()
                    .find(|t| t.id == *timer)
                    .unwrap()
                    .duration;
                *self.timers.get_mut(timer).unwrap() = duration as u32 * TICKS_PER_SECOND;
            }
            A::StopTimer { timer } => *self.timers.get_mut(timer).unwrap() = 0,
            A::Win => *world.outcome = Outcome::Won,
            A::Lose => *world.outcome = Outcome::Lost,
        }
        None
    }
}
