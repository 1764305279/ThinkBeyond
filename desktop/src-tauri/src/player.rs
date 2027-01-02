//! Native play sessions share the engine with the editor, with no web runtime.
use crate::project::Revision;
use weft_engine::{
    Game, Outcome,
    model::Model,
    render::Frame,
    scene::SceneGame,
    spatial::{Intent, SpatialGame},
};
use weft_spec::{Mode, SceneRule};

// Generated only from the verified Three.js catalogue and the studio artwork.
include!("../gen/native-assets/assets.rs");

pub enum Session {
    Classic(Box<Game>),
    Scene(Box<SceneGame>),
    Spatial(Box<SpatialGame>),
}

#[derive(Default)]
pub struct Input {
    pub dx: i32,
    pub dy: i32,
    pub interact: bool,
    pub drag: Option<(f64, f64)>,
}

pub struct Status {
    pub count: i32,
    pub target: i32,
    pub seconds: i32,
    pub outcome: Outcome,
    pub hp: Option<i32>,
    pub nearby: bool,
}

pub struct Player {
    pub cfg: Revision,
    pub session: Session,
    pub tested: bool,
    pub paused: bool,
    pub input: Input,
    seed: u32,
    remainder: f64,
    frame: Frame,
}

fn goal(rules: &[SceneRule]) -> i32 {
    rules
        .iter()
        .find_map(|r| match r {
            SceneRule::Count { value, .. } => Some(*value),
            _ => None,
        })
        .unwrap_or_default()
}

impl Player {
    pub fn new(cfg: Revision, seed: u32) -> Result<Self, String> {
        cfg.validate()?;
        let session = match &cfg {
            Revision::Legacy(c)
                if matches!(c.mode, Mode::Collect | Mode::Avoid | Mode::Tap)
                    && c.item != weft_spec::Item::Bullseye =>
            {
                Session::Classic(Box::new(Game::new(*c, seed)))
            }
            Revision::Scene(c) => Session::Scene(Box::new(SceneGame::new(c.clone())?)),
            Revision::Spatial(c) => {
                let mut game = SpatialGame::new(c.clone())?;
                let mut installed = std::collections::HashSet::new();
                for key in c.resources() {
                    if installed.insert((&key.id, key.version)) {
                        let data =
                            asset(&key.id, key.version).ok_or("游戏模型未安装，请更新思无界。")?;
                        game.install(key, Model::load(key, data)?)?;
                    }
                }
                Session::Spatial(Box::new(game))
            }
            _ => return Err("此玩法请在内嵌画面中游玩。".into()),
        };
        Ok(Self {
            cfg,
            session,
            seed,
            tested: false,
            paused: false,
            input: Input::default(),
            remainder: 0.,
            frame: Frame::default(),
        })
    }

    pub fn status(&self) -> Status {
        let (count, time, outcome, limit, target, hp, nearby) = match (&self.cfg, &self.session) {
            (Revision::Legacy(c), Session::Classic(g)) => {
                let s = g.snapshot();
                (
                    s.count,
                    s.time,
                    s.outcome,
                    c.time,
                    if c.mode == Mode::Avoid { 0 } else { c.target },
                    Some(s.hp),
                    false,
                )
            }
            (Revision::Scene(c), Session::Scene(g)) => {
                let s = g.snapshot();
                (
                    s.count,
                    s.time,
                    s.outcome,
                    c.time,
                    goal(&c.rules),
                    None,
                    false,
                )
            }
            (Revision::Spatial(c), Session::Spatial(g)) => {
                let s = g.snapshot();
                (
                    s.rules.count,
                    s.rules.time,
                    s.rules.outcome,
                    c.time,
                    goal(&c.rules),
                    None,
                    s.nearby.is_some(),
                )
            }
            _ => unreachable!(),
        };
        Status {
            count,
            target,
            seconds: limit - time.floor() as i32,
            outcome,
            hp,
            nearby,
        }
    }

    pub fn running(&self) -> bool {
        !self.paused && self.status().outcome == Outcome::Running
    }

    pub fn pause(&mut self) {
        self.paused = self.status().outcome == Outcome::Running;
        self.input = Input::default();
        if let Session::Spatial(game) = &mut self.session {
            game.pause()
        }
    }

    pub fn restart(&mut self) -> Result<(), String> {
        let mut next = Self::new(self.cfg.clone(), self.seed)?;
        next.tested = self.tested;
        *self = next;
        Ok(())
    }

    pub fn press(&mut self, x: f64, y: f64) {
        if !self.running() {
            return;
        }
        match &mut self.session {
            Session::Classic(g) if matches!(&self.cfg,Revision::Legacy(c) if c.mode==Mode::Tap) => {
                g.tap(x, y)
            }
            Session::Classic(_) => self.input.drag = Some((x, y)),
            Session::Scene(g) => g.tap(x, y),
            Session::Spatial(_) => self.input.interact = true,
        }
        self.tested |= self.status().count > 0;
    }

    pub fn advance(&mut self, elapsed: f64) -> Result<(), String> {
        if !(0.0..=0.5).contains(&elapsed) {
            self.pause()
        }
        if !self.running() {
            return Ok(());
        }
        let input = &mut self.input;
        let (dx, dy) = (input.dx, input.dy);
        if let Session::Spatial(game) = &mut self.session {
            game.advance(
                elapsed,
                Intent {
                    dx: dx as f32,
                    dz: dy as f32,
                    interact: std::mem::take(&mut input.interact),
                },
            )?;
            self.tested |= game.snapshot().rules.count > 0;
        } else {
            self.remainder += elapsed * 60.;
            while self.remainder >= 1. - 1e-9 {
                self.remainder -= 1.;
                match &mut self.session {
                    Session::Classic(g) => {
                        let start = g.snapshot().player;
                        g.step(1. / 60., dx, dy, input.drag);
                        self.tested |= g.snapshot().player != start;
                    }
                    Session::Scene(g) => g.step(1. / 60.),
                    Session::Spatial(_) => unreachable!(),
                }
            }
        }
        Ok(())
    }

    // Win32 presents top-down BGRX pixels. Conversion never mutates cached engine frames.
    pub fn background(&mut self, pixels: &mut [u8]) -> Result<(), String> {
        match &self.cfg {
            Revision::Legacy(c) => pixels.copy_from_slice(backdrop(c.theme)),
            Revision::Scene(c) => pixels.copy_from_slice(backdrop(c.theme)),
            Revision::Spatial(_) => {
                let Session::Spatial(g) = &self.session else {
                    unreachable!()
                };
                self.frame.begin(960, 540)?;
                g.draw(&mut self.frame)?;
                pixels.copy_from_slice(self.frame.pixels());
                for p in pixels.as_chunks_mut::<4>().0 {
                    p.swap(0, 2)
                }
            }
            _ => return Err("此玩法请在内嵌画面中游玩。".into()),
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::GameSpec;

    #[test]
    fn native_tap_and_flight_require_real_input_and_pause_safely() {
        let mut p = Player::new(
            Revision::Legacy(GameSpec {
                mode: Mode::Tap,
                target: 1,
                ..GameSpec::default()
            }),
            7,
        )
        .unwrap();
        p.press(0., 0.);
        p.input.dx = 1;
        p.advance(0.05).unwrap();
        assert!(!p.tested);
        p.pause();
        p.press(290., 280.);
        assert!(!p.tested);
        p.paused = false;
        p.press(290., 280.);
        assert_eq!(p.status().outcome, Outcome::Won);
        p.restart().unwrap();
        assert!(p.tested && p.running());
        assert_eq!(p.status().count, 0);
        for mode in [Mode::Collect, Mode::Avoid] {
            let mut p = Player::new(
                Revision::Legacy(GameSpec {
                    mode,
                    ..GameSpec::default()
                }),
                7,
            )
            .unwrap();
            p.input.dx = 1;
            p.advance(0.05).unwrap();
            assert!(p.tested);
            p.advance(2.).unwrap();
            assert!(p.paused);
            assert_eq!(p.input.dx, 0);
        }
    }

    #[test]
    fn native_scene_uses_the_same_click_rules_as_an_editor_project() {
        let cfg = serde_json::from_value(serde_json::json!({
            "version":2,"mode":"scene","theme":"wood","time":30,
            "entities":[
                {"id":"first","kind":"key","x":210,"y":175,"visible":true,"enabled":true},
                {"id":"end","kind":"door","x":640,"y":305,"visible":true,"enabled":false}
            ],
            "rules":[
                {"event":"tap","source":"first","action":"take"},
                {"event":"count","value":1,"target":"end","action":"activate"},
                {"event":"tap","source":"end","action":"win"}
            ]
        }))
        .unwrap();
        let mut p = Player::new(cfg, 7).unwrap();
        p.press(640., 305.);
        assert!(!p.tested);
        p.press(210., 175.);
        assert!(p.tested);
        p.press(640., 305.);
        assert_eq!(p.status().outcome, Outcome::Won);
    }

    #[test]
    fn replacement_mesh_changes_pixels_but_keeps_the_same_object_and_action() {
        let mut cfg = weft_rules::spatial::preset(false);
        let mut original = Player::new(Revision::Spatial(cfg.clone()), 1).unwrap();
        cfg.entities[0].model.id = "starlight".into();
        let mut edited = Player::new(Revision::Spatial(cfg), 1).unwrap();
        let mut first = vec![0; 960 * 540 * 4];
        let mut second = first.clone();
        original.background(&mut first).unwrap();
        edited.background(&mut second).unwrap();
        assert!(first != second);
        for p in [&mut original, &mut edited] {
            p.input.dy = -1;
            for dt in [0.5, 0.5, 0.1] {
                p.advance(dt).unwrap()
            }
            p.input.interact = true;
            p.advance(1. / 60.).unwrap();
            assert_eq!(p.status().count, 1);
        }
    }

    #[test]
    fn native_rooms_load_only_their_models_and_replay_the_first_interaction() {
        for island in [false, true] {
            let mut p =
                Player::new(Revision::Spatial(weft_rules::spatial::preset(island)), 42).unwrap();
            let mut pixels = vec![0; 960 * 540 * 4];
            p.background(&mut pixels).unwrap();
            let initial = pixels.clone();
            p.input.dy = -1;
            p.advance(0.25).unwrap();
            p.background(&mut pixels).unwrap();
            assert!(initial != pixels);
            assert!(!p.tested);
            p.advance(0.5).unwrap();
            p.advance(0.35).unwrap();
            assert!(p.status().nearby);
            p.input.interact = true;
            p.advance(1. / 60.).unwrap();
            assert!(p.tested);
            assert_eq!(p.status().count, 1);
            p.input.interact = true;
            p.pause();
            assert!(!p.input.interact);
            p.restart().unwrap();
            p.background(&mut pixels).unwrap();
            assert!(initial == pixels);
        }
    }
}
