//! Translate only editable desktop revisions and their controls. The Rust bridge
//! owns simulation, IDs and snapshots just as it does in the editor.
use super::tools::Reply;
use crate::project::Revision;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use weft_spec::Mode;
use weft_wasm::bridge::Bridge;

#[derive(Clone, Copy)]
enum Controls {
    Classic,
    Platform,
    Bubble,
    Scene,
    Water,
    Duo,
    Duel,
    Badminton,
    Spatial,
}

impl Controls {
    fn game(cfg: &Revision) -> (&'static str, Self) {
        match cfg {
            Revision::Legacy(spec) if spec.mode.is_platform() => ("newGame", Self::Platform),
            Revision::Legacy(spec) if spec.mode == Mode::Bubble => ("newGame", Self::Bubble),
            Revision::Legacy(_) => ("newGame", Self::Classic),
            Revision::Scene(_) => ("newScene", Self::Scene),
            Revision::Duo(_) => ("newDuo", Self::Duo),
            Revision::Water(_) => ("newWater", Self::Water),
            Revision::Duel(_) => ("newDuel", Self::Duel),
            Revision::Badminton(_) => ("newBadminton", Self::Badminton),
            Revision::Spatial(_) => ("new3d", Self::Spatial),
        }
    }

    // These are also the only keys a client may override. Neither op nor id
    // can enter a bridge request through the user-supplied input object.
    fn defaults(self) -> Value {
        match self {
            Self::Classic => json!({"dx":0,"dy":0,"touch":null}),
            Self::Platform => json!({"dx":0,"jump":false,"dx2":0,"jump2":false}),
            Self::Bubble => json!({"first":{"dir":0,"drop":false},"second":null}),
            Self::Scene | Self::Water => json!({}),
            Self::Duo => json!({"axes":[0,0],"jumps":[false,false]}),
            Self::Duel | Self::Badminton => json!({"inputs":[{},{}]}),
            Self::Spatial => json!({"dx":0,"dz":0,"interact":false}),
        }
    }

    fn frame(self, id: u32, args: &Value) -> Reply {
        let mut input = self.defaults();
        if let Some(fields) = args.get("input") {
            for (key, value) in fields.as_object().ok_or("input 需要是对象。")? {
                let slot = input
                    .get_mut(key)
                    .ok_or("此玩法不支持该输入，请参照 start 返回的 input。")?;
                *slot = value.clone();
            }
        }
        if let Some(touch) = input.get("touch").filter(|t| !t.is_null()) {
            point(touch, "x", "y")?;
            if touch.as_object().is_none_or(|obj| obj.len() != 2) {
                return Err("touch 只能包含 x 和 y。".into());
            }
        }
        for axis in ["dx", "dy", "dx2", "dz"]
            .iter()
            .filter_map(|k| input.get(k))
            .chain(input["axes"].as_array().into_iter().flatten())
            .chain(
                input["inputs"]
                    .as_array()
                    .into_iter()
                    .flatten()
                    .filter_map(|player| player.get("dx")),
            )
        {
            if !axis.as_f64().is_some_and(|x| (-1.0..=1.0).contains(&x)) {
                return Err("移动分量需在 -1 到 1 之间。".into());
            }
        }
        let op = match self {
            Self::Classic => "step",
            Self::Scene | Self::Water => {
                input = json!({"dx":0,"dy":0});
                "step"
            }
            Self::Platform => "platformStep",
            Self::Bubble => "bubbleStep",
            Self::Duo => "stepDuo",
            Self::Duel => "duel",
            Self::Badminton => "badminton",
            Self::Spatial => {
                input = json!({"input":input});
                "advance3d"
            }
        };
        if matches!(self, Self::Duel | Self::Badminton) {
            if args.get("dt").is_some() {
                return Err("此玩法按固定帧计时，请只指定 frames。".into());
            }
        } else {
            let dt = args
                .get("dt")
                .map_or(Some(1. / 60.), Value::as_f64)
                .filter(|v| *v > 0. && *v <= 0.06)
                .ok_or("每帧 dt 需大于 0 且不超过 0.06 秒。")?;
            input["dt"] = json!(dt);
        }
        input["op"] = json!(op);
        input["id"] = json!(id);
        Ok(input)
    }
}

fn point(args: &Value, x: &str, y: &str) -> Reply {
    let x = args[x]
        .as_f64()
        .filter(|v| (0.0..=960.0).contains(v))
        .ok_or("x 坐标应在 0 到 960 之间。")?;
    let y = args[y]
        .as_f64()
        .filter(|v| (0.0..=540.0).contains(v))
        .ok_or("y 坐标应在 0 到 540 之间。")?;
    Ok(json!({"x":x,"y":y}))
}

#[derive(Default)]
pub(super) struct Engine {
    bridge: Bridge,
    games: BTreeMap<u32, Controls>,
}

impl Engine {
    fn request(&mut self, request: Value) -> Reply {
        let reply: Value = serde_json::from_str(&self.bridge.call(request.to_string().as_bytes()))
            .map_err(|_| "无法读取引擎响应。")?;
        if let Some(reason) = reply["error"].as_str().filter(|s| !s.is_empty()) {
            return Err(reason.to_owned());
        }
        Ok(reply)
    }

    fn game(&self, args: &Value) -> Result<(u32, Controls), String> {
        let id = args["id"]
            .as_u64()
            .and_then(|v| u32::try_from(v).ok())
            .ok_or("请提供有效的游戏编号。")?;
        let controls = self.games.get(&id).ok_or("游戏已关闭或不属于当前连接。")?;
        Ok((id, *controls))
    }

    pub(super) fn start(
        &mut self,
        cfg: Revision,
        seed: Option<&Value>,
        effects: Option<weft_spec::effects::Effects>,
    ) -> Reply {
        if self.games.len() >= 8 {
            return Err("已有 8 局试玩，请先用 thinkbeyond_close 释放一局。".into());
        }
        let (op, controls) = Controls::game(&cfg);
        let mut request = json!({"op":op,"cfg":cfg});
        if let Some(effects) = effects {
            request["effects"] = json!(effects);
        }
        if matches!(cfg, Revision::Legacy(_)) {
            let seed = seed
                .map_or(Some(1), Value::as_u64)
                .and_then(|n| u32::try_from(n).ok())
                .ok_or("seed 应为 0 至 4294967295 的整数。")?;
            request["seed"] = json!(seed);
        } else if seed.is_some() {
            return Err("此玩法不使用随机种子，请省略 seed。".into());
        }
        let id = self.request(request)?["id"]
            .as_u64()
            .ok_or("未能创建试玩。")? as u32;
        self.games.insert(id, controls);
        let args = json!({"id":id});
        match self.snapshot(&args) {
            Ok(mut reply) => {
                reply["input"] = controls.defaults();
                Ok(reply)
            }
            Err(e) => {
                let _ = self.close(&args);
                Err(e)
            }
        }
    }

    fn state(&mut self, id: u32, request: Value) -> Reply {
        Ok(json!({"id":id,"snapshot":self.request(request)?}))
    }

    pub(super) fn snapshot(&mut self, args: &Value) -> Reply {
        let (id, _) = self.game(args)?;
        self.state(id, json!({"op":"snapshot","id":id}))
    }

    pub(super) fn step(&mut self, args: &Value) -> Reply {
        let (id, controls) = self.game(args)?;
        let frames = args
            .get("frames")
            .map_or(Some(1), Value::as_u64)
            .filter(|n| (1..=120).contains(n))
            .ok_or("frames 应为 1 到 120 的整数。")?;
        let frame = controls.frame(id, args)?;
        for _ in 1..frames {
            self.request(frame.clone())?;
        }
        self.state(id, frame)
    }

    pub(super) fn tap(&mut self, args: &Value) -> Reply {
        let (id, controls) = self.game(args)?;
        if !matches!(
            controls,
            Controls::Classic | Controls::Scene | Controls::Water
        ) {
            return Err("本局不支持点击，请用 thinkbeyond_step 传入控制指令。".into());
        }
        let mut request = point(args, "x", "y")?;
        request["op"] = json!("tap");
        request["id"] = json!(id);
        self.state(id, request)
    }

    pub(super) fn dig(&mut self, args: &Value) -> Reply {
        let (id, _) = self.game(args)?;
        self.state(
            id,
            json!({"op":"dig","id":id,"from":point(args,"x","y")?,"to":point(args,"toX","toY")?}),
        )
    }

    pub(super) fn next_level(&mut self, args: &Value) -> Reply {
        let (id, _) = self.game(args)?;
        self.state(id, json!({"op":"nextLevel","id":id}))
    }

    pub(super) fn close(&mut self, args: &Value) -> Reply {
        let (id, _) = self.game(args)?;
        self.request(json!({"op":"free","id":id}))?;
        self.games.remove(&id);
        Ok(json!({"id":id,"closed":true}))
    }
}
