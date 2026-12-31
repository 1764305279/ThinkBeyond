//! Bind each GLB to its own game handle. No host-supplied transform, role,
//! outcome or selected entity crosses the input boundary.
use weft_engine::spatial::World;
use weft_model::{
    Model,
    perspective::{Instance, Perspective},
};
use weft_spec::{GroundPoint as P, Scene3dSpec, TapAction};

pub struct Level {
    pub world: World,
    model: Option<Model>,
    frame: Perspective,
}

fn at(p: P, y: f32) -> [f32; 3] {
    [p.x, y, p.z]
}

impl Level {
    pub fn new(spec: Scene3dSpec) -> Result<Self, String> {
        Ok(Self {
            world: World::new(spec)?,
            model: None,
            frame: Perspective::default(),
        })
    }

    pub fn load(&mut self, bytes: &[u8]) -> Result<(), String> {
        let pack = self.world.spec.pack.id();
        let model = Model::from_glb(bytes).map_err(|e| format!("{pack} · {e}"))?;
        let names = model.node_names();
        for node in ["ground", pack, "wall", "item", "exit", "pad", "saved"] {
            if !names.iter().any(|n| n == node) {
                return Err(format!("{pack} · 缺少模型 {node}"));
            }
        }
        for object in &self.world.spec.objects {
            let extra = match object.action {
                TapAction::Light => Some("lit"),
                TapAction::Win if object.visible => Some("locked"),
                _ => None,
            };
            if let Some(node) = extra
                && !names.iter().any(|n| n == node)
            {
                return Err(format!("{pack} · {} 缺少模型 {node}", object.id));
            }
        }
        self.model = Some(model);
        Ok(())
    }

    pub fn draw(&mut self, size: [usize; 2], overview: bool) -> Result<&[u8], String> {
        let spec = &self.world.spec;
        let pack = spec.pack.id();
        let model = self
            .model
            .as_ref()
            .ok_or_else(|| format!("{pack} · 请先加载关卡模型"))?;
        let state = self.world.snapshot();
        let mut list = vec![Instance::new("ground", [0.; 3], 0.)];
        list.push(Instance::new(
            if state.checkpoint { "saved" } else { "pad" },
            at(spec.checkpoint, 0.),
            0.,
        ));
        for &wall in &spec.walls {
            list.push(Instance::new("wall", at(wall, 0.), 0.))
        }
        let time = state.tick as f32 / 60.;
        for (e, current) in spec.objects.iter().zip(state.rules.entities) {
            if !current.visible {
                continue;
            }
            let (node, y, rotation) = match e.action {
                TapAction::Take => ("item", 0.1 + 0.09 * (time * 2.8).sin(), time * 1.78),
                TapAction::Light => (if current.active { "lit" } else { "item" }, 0., 0.),
                TapAction::Win => (if current.active { "exit" } else { "locked" }, 0., 0.),
            };
            let mut instance = Instance::new(node, at(e.at, y), rotation);
            instance.highlight = state.focus == Some(e.id.as_str());
            list.push(instance);
        }
        // When the arm retracts against a wall, don't let the head fill the screen.
        if overview
            || (state.eye[0] - state.position.x).hypot(state.eye[2] - state.position.z) > 1.05
        {
            let rise = state.stride.sin().abs() * 0.082;
            let facing = if overview {
                0.
            } else {
                state.facing + state.stride.sin() * 0.075
            };
            list.push(Instance::new(
                pack,
                at(state.position, state.height + rise),
                facing,
            ));
        }
        let (eye, aim) = if overview {
            ([3.7, 12.4, 13.8], [0., 0.25, 0.8])
        } else {
            (state.eye, state.aim)
        };
        self.frame.render(model, size, eye, aim, &list)
    }
}
