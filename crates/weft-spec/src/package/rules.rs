//! Straight-line type checking and folding of parameter expressions. No dispatch
//! or state mutation: actions are checked, never executed.
use super::{Error, Fields, Logic, Result, Rule, id, unique};
use serde_json::Value;
use std::collections::BTreeMap;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Scalar {
    Int(i64),
    Bool(bool),
    Text,
}

impl Scalar {
    fn literal(v: &Value) -> Result<Self> {
        match v {
            Value::Bool(b) => Ok(Self::Bool(*b)),
            Value::Number(n) => n.as_i64().map(Self::Int).ok_or(Error::new("EXPR_OVERFLOW")),
            Value::String(_) => Ok(Self::Text),
            _ => Err(Error::new("EXPR_TYPE")),
        }
    }

    fn integer(self) -> Result<i64> {
        match self {
            Self::Int(i) => Ok(i),
            _ => Err(Error::new("EXPR_TYPE")),
        }
    }
}

struct Context<'a> {
    params: &'a BTreeMap<String, Value>,
    initial: BTreeMap<&'a str, Scalar>,
}

impl Context<'_> {
    fn expression(&self, value: &Value) -> Result<Scalar> {
        self.node(value, 1, &mut 64)
    }

    fn predicate(&self, value: &Value) -> Result<bool> {
        if value.is_array()
            && let Scalar::Bool(result) = self.expression(value)?
        {
            return Ok(result);
        }
        Err(Error::new("EXPR_TYPE"))
    }

    fn node(&self, value: &Value, depth: u8, remaining: &mut u8) -> Result<Scalar> {
        if depth > 8 || *remaining == 0 {
            return Err(Error::new("EXPR_LIMIT"));
        }
        *remaining -= 1;
        if let Some(text) = value.as_str() {
            if let Some(key) = text.strip_prefix('$') {
                return Scalar::literal(
                    self.params.get(key).ok_or(Error::new("UNKNOWN_VARIABLE"))?,
                );
            }
            if let Some(key) = text.strip_prefix('@') {
                return self
                    .initial
                    .get(key)
                    .copied()
                    .ok_or(Error::new("UNKNOWN_VARIABLE"));
            }
        }
        let Some(parts) = value.as_array() else {
            return Scalar::literal(value);
        };
        let [op, left, right] = parts.as_slice() else {
            return Err(Error::new("EXPR_ARITY"));
        };
        let op = op.as_str().ok_or(Error::new("UNKNOWN_OPERATOR"))?;
        if !matches!(op, "le" | "ge" | "sub" | "mul" | "divFloor") {
            return Err(Error::new("UNKNOWN_OPERATOR"));
        }
        let a = self.node(left, depth + 1, remaining)?.integer()?;
        let b = self.node(right, depth + 1, remaining)?.integer()?;
        let int = match op {
            "le" => return Ok(Scalar::Bool(a <= b)),
            "ge" => return Ok(Scalar::Bool(a >= b)),
            "sub" => a.checked_sub(b),
            "mul" => a.checked_mul(b),
            "divFloor" if b > 0 => Some(a.div_euclid(b)),
            "divFloor" => return Err(Error::new("INVALID_DIVISOR")),
            _ => return Err(Error::new("UNKNOWN_OPERATOR")),
        };
        int.map(Scalar::Int).ok_or(Error::new("EXPR_OVERFLOW"))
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
                    self.initial
                        .get(name)
                        .ok_or(Error::new("UNKNOWN_VARIABLE"))?
                        .integer()?;
                    self.expression(delta)?.integer()?;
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
    pub(super) fn validate_logic(&self) -> Result<()> {
        let mut ctx = Context {
            params: &self.params.values,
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
                if ctx.expression(&scene.theme)? != Scalar::Text
                    || ctx.expression(&scene.sprite)? != Scalar::Text
                {
                    return Err(Error::new("EXPR_TYPE"));
                }
                ctx.expression(&scene.speed)?.integer()?;
                // Resolve every initializer against parameters alone, so a state
                // cannot reference itself or rely on object member order.
                let mut states = BTreeMap::new();
                for (key, value) in initial {
                    if !id(key) {
                        return Err(Error::new("INVALID_STATE"));
                    }
                    states.insert(key.as_str(), ctx.expression(value)?);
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
