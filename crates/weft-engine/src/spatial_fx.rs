//! Visual-only responses to accepted interactions. World coordinates are resolved
//! from the same expanded transforms used by hit testing, never from the host.
use super::{Camera, Frame, RuleState, Scene3dSpec, SpatialEntity, SpatialGame, point};
use serde::Deserialize;
use std::{collections::BTreeMap, sync::OnceLock};
use weft_spec::{SceneRule, SpatialEffect};

pub const MAX_ATLAS_BYTES: usize = 5 * 1024 * 1024;
const LIFETIME: u32 = 60;

#[derive(Deserialize)]
struct Entry<'a> {
    id: &'a str,
    cols: usize,
    frames: usize,
}

fn catalog() -> &'static BTreeMap<&'static str, Entry<'static>> {
    static INDEX: OnceLock<BTreeMap<&str, Entry<'static>>> = OnceLock::new();
    INDEX.get_or_init(|| {
        let items: Vec<Entry<'static>> =
            serde_json::from_str(include_str!("../../../work/media/vfx/catalog.json"))
                .expect("bundled vfx catalog");
        items.into_iter().map(|e| (e.id, e)).collect()
    })
}

pub(super) fn validate(cfg: &Scene3dSpec) -> Result<(), String> {
    if let Some(fx) = &cfg.fx3d {
        if fx.version != 1 || cfg.behaviors.is_some() {
            return Err("此场景不支持该版本的三维特效。".into());
        }
        for layer in fx.interact.iter().chain(&fx.unlock) {
            if !catalog().contains_key(layer.asset.as_str()) {
                return Err("请从本地图集特效库选择三维特效。".into());
            }
        }
    }
    Ok(())
}

#[derive(Deserialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Cue {
    Interact,
    Unlock,
}

impl Cue {
    fn binding(self, cfg: &Scene3dSpec) -> Option<&SpatialEffect> {
        let fx = cfg.fx3d.as_ref()?;
        match self {
            Self::Interact => fx.interact.as_ref(),
            Self::Unlock => fx.unlock.as_ref(),
        }
    }
}

struct Atlas {
    rgba: Vec<u8>,
    width: usize,
    entry: &'static Entry<'static>,
}
struct Pulse {
    cue: Cue,
    index: usize,
    start: u32,
}

#[derive(Default)]
pub(super) struct Playback {
    exit: Option<usize>,
    atlases: BTreeMap<String, Atlas>,
    pulses: Vec<Pulse>,
    reduced: bool,
}

impl Playback {
    pub(super) fn new(cfg: &Scene3dSpec) -> Self {
        let exit = cfg.fx3d.as_ref().and_then(|_| {
            cfg.rules.iter().find_map(|rule| {
                if let SceneRule::Count { target, .. } = rule {
                    cfg.entities.iter().position(|e| e.id == *target)
                } else {
                    None
                }
            })
        });
        Self {
            exit,
            ..Self::default()
        }
    }
    pub(super) fn locked(&self, state: &RuleState) -> bool {
        self.exit
            .is_some_and(|i| !state.snapshot().entities[i].enabled)
    }
    pub(super) fn record(
        &mut self,
        cfg: &Scene3dSpec,
        state: &RuleState,
        tick: u32,
        locked: bool,
        ids: &[String],
    ) {
        let Some(exit) = self.exit else { return };
        self.pulses.retain(|p| tick - p.start < LIFETIME);
        if Cue::Interact.binding(cfg).is_some() {
            for id in ids {
                if let Some(index) = cfg.entities.iter().position(|e| e.id == *id)
                    && index != exit
                {
                    self.pulses.push(Pulse {
                        cue: Cue::Interact,
                        index,
                        start: tick,
                    });
                }
            }
        }
        if locked && !self.locked(state) && Cue::Unlock.binding(cfg).is_some() {
            self.pulses.push(Pulse {
                cue: Cue::Unlock,
                index: exit,
                start: tick,
            });
        }
    }
    pub(super) fn draw(&self, cfg: &Scene3dSpec, frame: &mut Frame, camera: Camera, tick: u32) {
        for pulse in &self.pulses {
            let t = (tick - pulse.start) as f32 / LIFETIME as f32;
            if let Some(binding) = pulse.cue.binding(cfg) {
                self.paint(
                    frame,
                    camera,
                    &cfg.entities[pulse.index],
                    binding,
                    t,
                    self.reduced,
                );
            }
        }
    }
    fn paint(
        &self,
        frame: &mut Frame,
        camera: Camera,
        e: &SpatialEntity,
        fx: &SpatialEffect,
        t: f32,
        reduced: bool,
    ) {
        let [x, z] = point(e);
        let y = match e.model.id.as_str() {
            "beacon" => 1.55,
            "door" => 1.2,
            _ => 0.82,
        };
        let scale = e
            .components
            .as_ref()
            .map_or(1., |c| super::collisions::pose(c).1);
        let atlas = self
            .atlases
            .get(&fx.asset)
            .map(|a| (a.rgba.as_slice(), a.width, a.entry.cols, a.entry.frames));
        frame.spatial_effect(camera, [x, y * scale, z], fx.style, t, reduced, atlas);
    }
}

impl SpatialGame {
    pub fn set_reduced_motion(&mut self, reduced: bool) {
        self.fx.reduced = reduced;
    }

    pub fn install_effect(
        &mut self,
        asset: String,
        width: usize,
        rgba: Vec<u8>,
    ) -> Result<(), String> {
        if ![Cue::Interact, Cue::Unlock]
            .iter()
            .any(|cue| cue.binding(&self.cfg).is_some_and(|b| b.asset == asset))
        {
            return Err("场景未使用该特效图集。".into());
        }
        let entry = &catalog()[asset.as_str()];
        if !(1..=2048).contains(&width)
            || !width.is_multiple_of(entry.cols)
            || rgba.len() > MAX_ATLAS_BYTES
            || rgba.len() != 4 * width * (width / entry.cols) * entry.frames.div_ceil(entry.cols)
        {
            return Err("三维特效图集尺寸不匹配。".into());
        }
        self.fx.atlases.insert(asset, Atlas { rgba, width, entry });
        Ok(())
    }

    pub fn preview_effect(
        &self,
        frame: &mut Frame,
        cue: Cue,
        progress: f32,
        reduced: bool,
    ) -> Result<(), String> {
        if !(0.0..=1.0).contains(&progress) {
            return Err("特效进度无效。".into());
        }
        let Some(fx) = cue.binding(&self.cfg) else {
            return self.draw(frame);
        };
        let exit = self.fx.exit.ok_or("不存在可预览对象。")?;
        // Exercise the real rules on a copy so a picked key disappears, a
        // lighthouse glows, and an arriving boat can occlude its own spray.
        let mut preview = super::compile_rules(&self.cfg)?;
        let mut anchor = &self.cfg.entities[exit];
        for (i, entity) in self.cfg.entities.iter().enumerate() {
            if i == exit {
                continue;
            }
            preview.interact(&entity.id);
            if cue == Cue::Interact {
                anchor = entity;
                break;
            }
            if !self.fx.locked(&preview) {
                break;
            }
        }
        self.draw_scene(frame, &preview)?;
        self.fx.paint(
            frame,
            self.orbit.camera(self.player),
            anchor,
            fx,
            progress,
            reduced,
        );
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::{
        model::Model,
        run::{Project, Run},
    };
    use weft_rules::spatial::{decode, preset};
    use weft_spec::input::{Device, Key, TimedInput};

    #[test]
    fn only_valid_bound_sheets_replace_an_installed_atlas() {
        let mut cfg = preset(false);
        let asset = Cue::Interact.binding(&cfg).unwrap().asset.clone();
        let mut game = SpatialGame::new(cfg.clone()).unwrap();
        let entry = &catalog()[asset.as_str()];
        let bytes = vec![125; entry.cols * entry.frames.div_ceil(entry.cols) * 4];
        game.install_effect(asset.clone(), entry.cols, bytes.clone())
            .unwrap();
        for width in [0, entry.cols + 1, usize::MAX] {
            assert!(game.install_effect(asset.clone(), width, vec![]).is_err());
        }
        for len in [bytes.len() - 1, bytes.len() + 1, MAX_ATLAS_BYTES + 1] {
            assert!(
                game.install_effect(asset.clone(), entry.cols, vec![0; len])
                    .is_err()
            );
        }
        let unused = Cue::Unlock.binding(&preset(true)).unwrap().asset.clone();
        assert!(
            game.install_effect(unused, entry.cols, bytes.clone())
                .is_err()
        );
        assert_eq!(game.fx.atlases.len(), 1);
        assert_eq!(game.fx.atlases[&asset].rgba, bytes);
        cfg.fx3d.as_mut().unwrap().version = 2;
        assert!(SpatialGame::new(cfg.clone()).is_err());
        cfg.fx3d.as_mut().unwrap().version = 1;
        cfg.fx3d.as_mut().unwrap().interact.as_mut().unwrap().asset = "not-a-vfx".into();
        assert!(SpatialGame::new(cfg).is_err());
    }

    #[test]
    fn pulses_follow_accepted_ids_and_exit_transition_once() {
        for island in [false, true] {
            let mut cfg = decode("目标改为一", Some(&preset(island))).unwrap();
            cfg.entities.reverse();
            let mut game = SpatialGame::new(cfg.clone()).unwrap();
            cfg.fx3d = None;
            let mut legacy = SpatialGame::new(cfg).unwrap();
            let mut ids = Vec::new();
            for tick in 1..=151 {
                // Miss at spawn, use twice at the first item, retry the next tick.
                let dz = if tick <= 90 { -1. } else { 0. };
                let uses = if matches!(tick, 1 | 91 | 92) { 2 } else { 0 };
                game.fixed_step(0., dz, uses, &mut ids);
                legacy.fixed_step(0., dz, uses, &mut Vec::new());
                assert_eq!(game.snapshot(), legacy.snapshot());
                assert!(legacy.fx.pulses.is_empty());
                let active = &game.fx.pulses;
                if (91..151).contains(&tick) {
                    assert_eq!(active.len(), 2);
                    assert_eq!(active[0].cue, Cue::Interact);
                    assert_eq!(game.cfg.entities[active[0].index].id, ids[0]);
                    assert_eq!(active[1].cue, Cue::Unlock);
                    assert_eq!(active[1].index, 0);
                    assert!(active.iter().all(|p| p.start == 91));
                } else {
                    assert!(active.is_empty());
                }
            }
            assert_eq!(ids.len(), 1);
        }
    }

    #[test]
    fn paused_particles_replay_at_the_same_age_and_clear_on_restart() {
        let new_run = || Run::new(Project::Spatial(preset(false)), 7).unwrap();
        let draw = |run: &mut Run| {
            let game = run.spatial().unwrap();
            let mut frame = Frame::default();
            frame.begin(320, 180).unwrap();
            game.fx.draw(
                &game.cfg,
                &mut frame,
                game.orbit.camera(game.player),
                game.tick,
            );
            frame.pixels().to_vec()
        };
        let mut run = new_run();
        let blank = draw(&mut run);
        let key = |ms, seq, code| TimedInput {
            ms,
            seq,
            player: 1,
            device: Device::Key { code, down: true },
        };
        run.input(key(0., 1, Key::KeyW)).unwrap();
        run.frame(500.).unwrap();
        run.frame(1000.).unwrap();
        run.input(key(1100., 2, Key::KeyE)).unwrap();
        run.frame(1300.).unwrap();
        let live = draw(&mut run);
        assert_ne!(live, blank);
        run.pause();
        assert!(run.frame(6000.).unwrap().paused);
        assert_eq!(draw(&mut run), live);
        let mut replay = new_run();
        assert_eq!(draw(&mut replay), blank);
        for step in &run.replay().unwrap().steps {
            replay
                .play_recorded_tick(step.reset, step.actions.clone())
                .unwrap();
        }
        assert_eq!(draw(&mut replay), live);
        run.resume();
        run.spatial().unwrap().set_reduced_motion(true);
        let still = draw(&mut run);
        assert_ne!(still, blank);
        run.frame(500.).unwrap();
        assert_eq!(draw(&mut run), still);
        run.frame(1000.).unwrap();
        assert_eq!(draw(&mut run), blank);
        assert_eq!(run.verify().unwrap(), None);
    }

    #[test]
    fn preview_shows_the_post_interaction_scene_without_advancing_play() {
        for island in [false, true] {
            let cfg = preset(island);
            let mut game = SpatialGame::new(cfg.clone()).unwrap();
            for key in cfg.resources() {
                let file = format!(
                    "../../work/models/generated/{}-v{}.glb",
                    key.id, key.version
                );
                game.install(
                    key,
                    Model::load(key, &std::fs::read(file).unwrap()).unwrap(),
                )
                .unwrap();
            }
            let mut preview = Frame::default();
            let mut actual = Frame::default();
            let cue = if island { Cue::Unlock } else { Cue::Interact };
            preview.begin(320, 180).unwrap();
            game.preview_effect(&mut preview, cue, 1., false).unwrap();
            assert_eq!(game.snapshot().rules.count, 0);
            assert_eq!(game.tick, 0);
            assert!(game.fx.pulses.is_empty());
            for e in cfg.entities.iter().take(if island { 2 } else { 1 }) {
                assert!(game.state.interact(&e.id));
            }
            actual.begin(320, 180).unwrap();
            game.draw(&mut actual).unwrap();
            assert!(
                actual.pixels() == preview.pixels(),
                "preview must hide a taken key or reveal the rescue boat"
            );
        }
    }
}
