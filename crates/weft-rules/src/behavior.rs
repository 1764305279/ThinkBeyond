//! Validation shared by the planar and spatial scene compilers. IDs are
//! scoped by type, so an entity and the variable describing it can share a name.
use std::collections::BTreeSet;
use weft_spec::{BehaviorAction as A, BehaviorCondition as C, BehaviorSpec, BehaviorTrigger as T};

pub const MAX_EVENTS_PER_TICK: usize = 64;
pub const MAX_ACTIONS_PER_TICK: usize = 256;
pub const MAX_DEPTH: usize = 16;
const MAX_EVENTS: usize = 64;
const MAX_NAMES: usize = 32;

pub fn valid_id(id: &str) -> bool {
    (1..=32).contains(&id.len())
        && id
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
}

fn names<'a>(
    kind: &str,
    ids: impl IntoIterator<Item = &'a str>,
    max: usize,
) -> Result<BTreeSet<&'a str>, String> {
    let mut set = BTreeSet::new();
    for id in ids {
        if !valid_id(id) {
            return Err(format!(
                "{kind}编号需由 1 到 32 位英文字母、数字、下划线或短横线组成。"
            ));
        }
        if !set.insert(id) {
            return Err(format!("{kind}编号 {id} 重复。"));
        }
        if set.len() > max {
            return Err(format!("{kind}数量超过上限 {max}。"));
        }
    }
    Ok(set)
}

pub fn validate<'a>(
    spec: &BehaviorSpec,
    entities: impl IntoIterator<Item = &'a str>,
) -> Result<(), String> {
    if spec.version != BehaviorSpec::VERSION {
        return Err(format!("暂不支持行为数据版本 {}。", spec.version));
    }
    if spec.events.len() > MAX_EVENTS {
        return Err(format!("行为事件数量超过上限 {MAX_EVENTS}。"));
    }
    let objects = names("对象", entities, 12)?;
    let counters = names(
        "计数器",
        spec.counters.iter().map(|c| c.id.as_str()),
        MAX_NAMES,
    )?;
    let variables = names(
        "变量",
        spec.variables.iter().map(|v| v.id.as_str()),
        MAX_NAMES,
    )?;
    let timers = names(
        "计时器",
        spec.timers.iter().map(|t| t.id.as_str()),
        MAX_NAMES,
    )?;
    names(
        "事件",
        spec.events.iter().map(|e| e.id.as_str()),
        MAX_EVENTS,
    )?;
    for c in &spec.counters {
        if c.value < 0 || c.value >= c.target {
            return Err(format!("计数器 {} 的初值应非负且小于目标。", c.id));
        }
    }
    for t in &spec.timers {
        if !(1..=120).contains(&t.duration) {
            return Err(format!("计时器 {} 的时长应在 1 到 120 秒之间。", t.id));
        }
    }

    let mut graph = vec![Vec::new(); spec.events.len()];
    let mut terminal = false;
    for (i, event) in spec.events.iter().enumerate() {
        let id = &event.id;
        let require = |set: &BTreeSet<&str>, kind: &str, key: &str| {
            if set.contains(key) {
                Ok(())
            } else {
                Err(format!("事件 {id} 引用的{kind} {key} 不存在。"))
            }
        };
        let entity = |key: &str| require(&objects, "对象", key);
        let counter = |key: &str| require(&counters, "计数器", key);
        let variable = |key: &str| require(&variables, "变量", key);
        let timer = |key: &str| require(&timers, "计时器", key);
        match &event.trigger {
            T::Start => {}
            T::Interact { entity: e } => entity(e)?,
            T::CounterReached { counter: c } => counter(c)?,
            T::VariableChanged { variable: v } => variable(v)?,
            T::TimerElapsed { timer: t } => timer(t)?,
        }
        if let Some(prev) = spec.events[..i].iter().find(|e| e.trigger == event.trigger) {
            return Err(format!("事件 {id} 和 {} 的触发器重复。", prev.id));
        }
        if event.conditions.len() > 16 || !(1..=32).contains(&event.actions.len()) {
            return Err(format!(
                "事件 {id} 最多支持 16 个条件，需有 1 到 32 个动作。"
            ));
        }
        for condition in &event.conditions {
            match condition {
                C::Always => {}
                C::CounterAtLeast { counter: c, value } => {
                    counter(c)?;
                    if *value < 0 {
                        return Err(format!("事件 {id} 的计数条件不能为负。"));
                    }
                }
                C::VariableEquals { variable: v, .. } => variable(v)?,
                C::EntityActive { entity: e } | C::EntityEnabled { entity: e } => entity(e)?,
                C::TimerRunning { timer: t } => timer(t)?,
            }
        }
        for (j, action) in event.actions.iter().enumerate() {
            let next = match action {
                A::SetEntityActive { entity: e, .. }
                | A::SetEntityVisible { entity: e, .. }
                | A::SetEntityEnabled { entity: e, .. } => {
                    entity(e)?;
                    continue;
                }
                A::IncrementCounter { counter: c, amount } => {
                    counter(c)?;
                    if *amount <= 0 {
                        return Err(format!("事件 {id} 的计数增量必须为正。"));
                    }
                    T::CounterReached { counter: c.clone() }
                }
                A::SetVariable { variable: v, .. } => {
                    variable(v)?;
                    T::VariableChanged {
                        variable: v.clone(),
                    }
                }
                A::StartTimer { timer: t } => {
                    timer(t)?;
                    T::TimerElapsed { timer: t.clone() }
                }
                A::StopTimer { timer: t } => {
                    timer(t)?;
                    continue;
                }
                A::Win | A::Lose => {
                    if j + 1 != event.actions.len() {
                        return Err(format!("事件 {id} 的胜负动作必须放在最后。"));
                    }
                    terminal = true;
                    continue;
                }
            };
            if let Some(target) = spec.events.iter().position(|e| e.trigger == next) {
                graph[i].push(target);
            }
        }
    }
    let mut costs = vec![None; spec.events.len()];
    let mut visiting = vec![false; spec.events.len()];
    for i in 0..spec.events.len() {
        cost(i, spec, &graph, &mut costs, &mut visiting)?;
    }
    if !terminal {
        return Err("行为事件缺少胜利或失败动作。".into());
    }
    Ok(())
}

#[derive(Clone, Copy)]
struct Cost {
    events: usize,
    actions: usize,
    depth: usize,
}

// Count every path (including repeated writes), not just distinct nodes.
// Timers take part in cycle detection but fire in a later tick. Shared costs
// are memoized so validation itself cannot expand an exponential cascade.
fn cost(
    i: usize,
    spec: &BehaviorSpec,
    graph: &[Vec<usize>],
    costs: &mut [Option<Cost>],
    visiting: &mut [bool],
) -> Result<Cost, String> {
    if let Some(cost) = costs[i] {
        return Ok(cost);
    }
    let event = &spec.events[i];
    if std::mem::replace(&mut visiting[i], true) {
        return Err(format!("事件 {} 存在循环触发。", event.id));
    }
    let mut total = Cost {
        events: 1,
        actions: event.actions.len(),
        depth: 1,
    };
    for &child in &graph[i] {
        let extra = cost(child, spec, graph, costs, visiting)?;
        if matches!(spec.events[child].trigger, T::TimerElapsed { .. }) {
            continue;
        }
        total.events += extra.events;
        total.actions += extra.actions;
        total.depth = total.depth.max(1 + extra.depth);
    }
    visiting[i] = false;
    for (what, amount, limit) in [
        ("触发深度", total.depth, MAX_DEPTH),
        ("事件数", total.events, MAX_EVENTS_PER_TICK),
        ("动作数", total.actions, MAX_ACTIONS_PER_TICK),
    ] {
        if amount > limit {
            return Err(format!("事件 {} 的单步{what}超过上限 {limit}。", event.id));
        }
    }
    costs[i] = Some(total);
    Ok(total)
}
