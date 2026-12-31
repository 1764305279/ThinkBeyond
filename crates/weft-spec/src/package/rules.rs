//! The manifest checker and the engine share the same bounded expression
//! compiler and checked arithmetic. This module never executes actions.
use super::{Error, Fields, Logic, Result, Rule, id, unique};
use serde_json::Value;
use std::collections::BTreeMap;

type Values = BTreeMap<String, Value>;

#[derive(Debug)]
enum Instruction {
    Constant(Value),
    Param(String),
    State(String),
    Le,
    Ge,
    Sub,
    Mul,
    DivFloor,
}

/// A postfix expression. Only the compiler can construct the instruction list.
#[derive(Debug)]
pub struct Expression(Vec<Instruction>);

fn integer(v: &Value) -> Result<i64> {
    v.as_i64().ok_or(Error::new("EXPR_TYPE"))
}

impl Expression {
    pub fn compile(value: &Value) -> Result<Self> {
        use Instruction::*;
        // Postorder traversal with explicit pending operators, no call stack
        // growth and no control-flow instructions.
        let mut pending = vec![(value, 1, None)];
        let mut code = Vec::new();
        let mut nodes = 0;
        while let Some((v, depth, emit)) = pending.pop() {
            if let Some(op) = emit {
                code.push(op);
                continue;
            }
            nodes += 1;
            if depth > 8 || nodes > 64 {
                return Err(Error::new("EXPR_LIMIT"));
            }
            let instruction = match v {
                Value::Array(parts) => {
                    let [op, left, right] = parts.as_slice() else {
                        return Err(Error::new("EXPR_ARITY"));
                    };
                    let op = match op.as_str() {
                        Some("le") => Le,
                        Some("ge") => Ge,
                        Some("sub") => Sub,
                        Some("mul") => Mul,
                        Some("divFloor") => DivFloor,
                        _ => return Err(Error::new("UNKNOWN_OPERATOR")),
                    };
                    pending.push((v, depth, Some(op)));
                    pending.push((right, depth + 1, None));
                    pending.push((left, depth + 1, None));
                    continue;
                }
                Value::String(s) if s.starts_with('$') => Param(s[1..].into()),
                Value::String(s) if s.starts_with('@') => State(s[1..].into()),
                Value::Number(n) if n.as_i64().is_none() => {
                    return Err(Error::new("EXPR_OVERFLOW"));
                }
                Value::Bool(_) | Value::Number(_) | Value::String(_) => Constant(v.clone()),
                _ => return Err(Error::new("EXPR_TYPE")),
            };
            code.push(instruction);
        }
        Ok(Self(code))
    }

    pub fn instruction_count(&self) -> usize {
        self.0.len()
    }

    pub fn evaluate(&self, params: &Values, state: &Values) -> Result<Value> {
        use Instruction::*;
        let mut stack = Vec::with_capacity(8);
        for instruction in &self.0 {
            let value = match instruction {
                Constant(v) => v.clone(),
                Param(key) => params
                    .get(key)
                    .ok_or(Error::new("UNKNOWN_VARIABLE"))?
                    .clone(),
                State(key) => state
                    .get(key)
                    .ok_or(Error::new("UNKNOWN_VARIABLE"))?
                    .clone(),
                op => {
                    let b = integer(&stack.pop().ok_or(Error::new("EXPR_ARITY"))?)?;
                    let a = integer(&stack.pop().ok_or(Error::new("EXPR_ARITY"))?)?;
                    let overflow = Error::new("EXPR_OVERFLOW");
                    match op {
                        Le => (a <= b).into(),
                        Ge => (a >= b).into(),
                        Sub => a.checked_sub(b).ok_or(overflow)?.into(),
                        Mul => a.checked_mul(b).ok_or(overflow)?.into(),
                        DivFloor if b > 0 => a.div_euclid(b).into(),
                        DivFloor => return Err(Error::new("INVALID_DIVISOR")),
                        _ => unreachable!(),
                    }
                }
            };
            stack.push(value);
        }
        stack.pop().ok_or(Error::new("EXPR_ARITY"))
    }
}

struct Context<'a> {
    params: &'a Values,
    initial: Values,
}

impl Context<'_> {
    fn expression(&self, value: &Value) -> Result<Value> {
        Expression::compile(value)?.evaluate(self.params, &self.initial)
    }

    fn predicate(&self, value: &Value) -> Result<bool> {
        if value.is_array()
            && let Some(result) = self.expression(value)?.as_bool()
        {
            return Ok(result);
        }
        Err(Error::new("EXPR_TYPE"))
    }

    fn rule(&self, rule: &Rule, audio: bool) -> Result<()> {
        if !matches!(
            rule.on.as_str(),
            "hit.good" | "hit.bad" | "afterHit" | "timeout"
        ) {
            return Err(Error::new("UNKNOWN_EVENT"));
        }
        if let Some(condition) = &rule.condition {
            self.predicate(condition)?;
        }
        for action in &rule.actions {
            let parts = action.as_array().ok_or(Error::new("INVALID_ACTION"))?;
            match parts.as_slice() {
                [op, key, delta] if op == "add" => {
                    let name = key.as_str().ok_or(Error::new("EXPR_TYPE"))?;
                    integer(
                        self.initial
                            .get(name)
                            .ok_or(Error::new("UNKNOWN_VARIABLE"))?,
                    )?;
                    integer(&self.expression(delta)?)?;
                }
                [op, cue] if op == "cue" => {
                    // pickup is the only built-in cue specified for this profile.
                    if !audio || cue != "pickup" {
                        return Err(Error::new("UNKNOWN_CUE"));
                    }
                }
                [op, status]
                    if op == "end" && matches!(status.as_str(), Some("won" | "lost" | "draw")) => {}
                _ => return Err(Error::new("INVALID_ACTION")),
            }
        }
        Ok(())
    }
}

impl Fields {
    pub(super) fn validate_logic(&self, values: &Values) -> Result<()> {
        let mut ctx = Context {
            params: values,
            initial: BTreeMap::new(),
        };
        for constraint in &self.params.constraints {
            if !ctx.predicate(constraint)? {
                let field = constraint[1].as_str().and_then(|s| s.strip_prefix('$'));
                return Err(Error {
                    code: "CONSTRAINT_FAILED",
                    field: field.map(str::to_owned),
                });
            }
        }
        let requires = |feature: &str| self.requires.features.iter().any(|s| s == feature);
        let input = match &self.logic {
            Logic::Rules { input, .. } | Logic::Guest { input, .. } => input,
        };
        if !unique(input)
            || input.iter().any(|s| match s.as_str() {
                "pointer.down" | "pointer.move" | "pointer.up" | "pointer.cancel" => {
                    !requires("input.pointer.v1")
                }
                "action" => !requires("input.action.v1"),
                _ => true,
            })
        {
            return Err(Error::new("INVALID_INPUT"));
        }
        match &self.logic {
            Logic::Guest {
                module,
                memory_pages,
                fuel_per_tick,
                ..
            } => {
                if !requires("guest.wasm.v1")
                    || !(1..=256).contains(memory_pages)
                    || *fuel_per_tick == 0
                    || !self.files.iter().any(|f| {
                        &f.id == module
                            && f.path == "logic/game.wasm"
                            && f.mime == "application/wasm"
                    })
                {
                    return Err(Error::new("INVALID_MODULE"));
                }
            }
            Logic::Rules {
                scene,
                initial,
                rules,
                ..
            } => {
                if !requires("rules.v1")
                    || !requires("field2d.v1")
                    || !requires("draw2d.v1")
                    || scene.field != "field2d.v1"
                    || scene.space != [960, 540]
                {
                    return Err(Error::new("INVALID_SCENE"));
                }
                if !ctx.expression(&scene.theme)?.is_string()
                    || !ctx.expression(&scene.sprite)?.is_string()
                {
                    return Err(Error::new("EXPR_TYPE"));
                }
                integer(&ctx.expression(&scene.speed)?)?;
                // Resolve every initializer against parameters alone, so a state
                // cannot reference itself or rely on object member order.
                let mut states = BTreeMap::new();
                for (key, value) in initial {
                    if !id(key) {
                        return Err(Error::new("INVALID_STATE"));
                    }
                    let mut scalar = ctx.expression(value)?;
                    // Type checking only needs the type of a string. Avoid
                    // multiplying a large parameter by its reference count.
                    if scalar.is_string() {
                        scalar = Value::String(String::new());
                    }
                    states.insert(key.clone(), scalar);
                }
                ctx.initial = states;
                let audio = requires("audio.cue.v1")
                    || self.requires.optional.iter().any(|s| s == "audio.cue.v1");
                for rule in rules {
                    ctx.rule(rule, audio)?;
                }
            }
        }
        Ok(())
    }
}
