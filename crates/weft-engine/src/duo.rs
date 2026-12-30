//! Two independent inputs share a clock, a life pool and a pair of light bridges.
//! Coordinates use the players' feet and the upper surface of each ledge.
use crate::{EPS, Hit, MAX_STEP, Outcome};
use serde::Serialize;
use weft_spec::DuoSpec;

const FLOOR: f64 = 438.;
const STEP: f64 = 357.;
const BRIDGE: f64 = 276.;
const CROWN: f64 = 195.;
const GRAVITY: f64 = 1300.;

pub fn validate(spec: &DuoSpec) -> Result<(), String> {
    if spec.version != 3 {
        return Err("暂不支持此双人闯关版本。".into());
    }
    if !(1..=2).contains(&spec.level) {
        return Err("请选择第 1 关或第 2 关。".into());
    }
    if !(30..=300).contains(&spec.time) {
        return Err("双人闯关限时需在 30 到 300 秒之间。".into());
    }
    if !(1..=9).contains(&spec.lives) {
        return Err("共享生命需在 1 到 9 条之间。".into());
    }
    Ok(())
}

#[derive(Serialize)]
struct Surface {
    x: f64,
    y: f64,
    w: f64,
}

impl Surface {
    fn contains(&self, x: f64) -> bool {
        (self.x..=self.x + self.w).contains(&x)
    }
}

#[derive(Serialize)]
struct Pool {
    #[serde(flatten)]
    surface: Surface,
    owner: usize,
}

#[derive(Serialize)]
struct Bridge {
    #[serde(flatten)]
    surface: Surface,
    owner: usize,
    active: bool,
}

#[derive(Serialize)]
struct Plate {
    x: f64,
    y: f64,
    owner: usize,
    pressed: bool,
}

#[derive(Serialize)]
struct Seed {
    x: f64,
    y: f64,
    owner: usize,
    taken: bool,
}

#[derive(Serialize)]
struct Exit {
    x: f64,
    y: f64,
    open: bool,
}

#[derive(Serialize)]
struct Stage {
    platforms: Vec<Surface>,
    pools: Vec<Pool>,
    plates: [Plate; 2],
    bridges: [Bridge; 2],
    locked: bool,
    seeds: Vec<Seed>,
    exit: Exit,
}

// Each route is mirrored across the tree. The opposite plate powers its bridge.
fn mirror(side: usize, x: f64, w: f64) -> f64 {
    if side == 0 { x } else { 960. - x - w }
}

impl Stage {
    fn new(level: i32) -> Self {
        let (step, plate, bridge, crown) = if level == 1 {
            ((260., 140.), 328., (294., 122.), 377.)
        } else {
            ((30., 115.), 92., (160., 132.), 270.)
        };
        let mut platforms = vec![
            Surface {
                x: 0.,
                y: FLOOR,
                w: 960.,
            },
            Surface {
                x: crown,
                y: CROWN,
                w: 960. - 2. * crown,
            },
        ];
        let mut pools = Vec::new();
        let mut seeds = Vec::new();
        let plates = [0, 1].map(|owner| Plate {
            x: mirror(owner, plate, 0.),
            y: STEP,
            owner,
            pressed: false,
        });
        let bridges = [0, 1].map(|side| Bridge {
            surface: Surface {
                x: mirror(side, bridge.0, bridge.1),
                y: BRIDGE,
                w: bridge.1,
            },
            owner: 1 - side,
            active: false,
        });
        for side in 0..2 {
            let surface = |x, y, w| Surface {
                x: mirror(side, x, w),
                y,
                w,
            };
            let mut pool = |x, y, w, owner| {
                pools.push(Pool {
                    surface: surface(x, y, w),
                    owner,
                })
            };
            let mut seed = |x, y| {
                seeds.push(Seed {
                    x: mirror(side, x, 0.),
                    y: y - 24.,
                    owner: side,
                    taken: false,
                })
            };
            platforms.push(surface(step.0, STEP, step.1));
            if level == 1 {
                pool(105., FLOOR, 70., side);
                pool(218., FLOOR, 65., 1 - side);
                seed(140., FLOOR);
                seed(367., BRIDGE);
            } else {
                pool(120., FLOOR, 75., side);
                pool(306., FLOOR, 64., 1 - side);
                pool(350., CROWN, 48., 1 - side);
                seed(155., FLOOR);
                seed(225., BRIDGE);
                seed(300., CROWN);
            }
        }
        Self {
            platforms,
            pools,
            plates,
            bridges,
            locked: false,
            seeds,
            exit: Exit {
                x: 480.,
                y: CROWN,
                open: false,
            },
        }
    }

    fn hint(&self) -> &'static str {
        if self.exit.open {
            "光种集齐，一起站到树洞前"
        } else if self.locked {
            "光桥已固定，集齐同色光种"
        } else if self.plates.iter().any(|p| p.pressed) {
            "一人踩住，伙伴跳上光桥"
        } else {
            "跳过异色池，踩住同色踏板"
        }
    }
}

#[derive(Default, Serialize)]
struct Player {
    x: f64,
    y: f64,
    facing: i32,
    moving: bool,
    grounded: bool,
    inv: f64,
    #[serde(skip)]
    vy: f64,
    #[serde(skip)]
    held: bool,
    #[serde(skip)]
    buffer: f64,
    #[serde(skip)]
    grace: f64,
    #[serde(skip)]
    blocked_axis: i32,
}

impl Player {
    fn spawn(side: usize, level: i32) -> Self {
        let (x, facing) = if level == 1 { (58., 1) } else { (440., -1) };
        Self {
            x: mirror(side, x, 0.),
            y: FLOOR,
            facing: if side == 0 { facing } else { -facing },
            grounded: true,
            ..Self::default()
        }
    }

    fn stands_at(&self, x: f64, y: f64, radius: f64) -> bool {
        self.grounded && self.y == y && (self.x - x).abs() <= radius
    }

    fn advance(&mut self, dt: f64, axis: i32, jump: bool, stage: &Stage) {
        self.inv = (self.inv - dt).max(0.);
        // A held direction must be released or reversed after a reset.
        if axis != self.blocked_axis {
            self.blocked_axis = 0;
        }
        self.moving = axis != self.blocked_axis;
        if self.moving {
            self.facing = axis;
            self.x = (self.x + f64::from(axis) * 220. * dt).clamp(16., 944.);
        }
        // Accept a jump just before landing or just after leaving a ledge.
        if jump && !self.held {
            self.buffer = 0.12;
        }
        self.held = jump;
        if self.grounded {
            self.grace = 0.08;
        }
        if self.buffer > 0. && self.grace > 0. {
            self.vy = -516.;
            self.buffer = 0.;
            self.grace = 0.;
        }
        self.grace -= dt;
        self.buffer -= dt;
        let previous = self.y;
        self.y += (self.vy + 0.5 * GRAVITY * dt) * dt;
        self.vy += GRAVITY * dt;
        if self.y < 128. {
            self.y = 128.;
            self.vy = 0.;
        }
        self.grounded = false;
        let active = stage
            .bridges
            .iter()
            .filter(|b| b.active)
            .map(|b| &b.surface);
        for surface in stage.platforms.iter().chain(active) {
            if previous <= surface.y && self.y >= surface.y && surface.contains(self.x) {
                self.y = surface.y;
                self.vy = 0.;
                self.grounded = true;
            }
        }
    }
}

pub struct DuoGame {
    spec: DuoSpec,
    stage: Stage,
    players: [Player; 2],
    time: f64,
    hp: i32,
    outcome: Outcome,
    events: Vec<Hit>,
}

#[derive(Serialize)]
pub struct DuoSnapshot<'a> {
    #[serde(flatten)]
    stage: &'a Stage,
    players: &'a [Player; 2],
    pub time: f64,
    pub count: usize,
    pub target: usize,
    pub hp: i32,
    pub outcome: Outcome,
    pub events: &'a [Hit],
    pub hint: &'static str,
}

impl DuoGame {
    pub fn new(spec: DuoSpec) -> Result<Self, String> {
        validate(&spec)?;
        Ok(Self {
            stage: Stage::new(spec.level),
            players: [0, 1].map(|i| Player::spawn(i, spec.level)),
            time: 0.,
            hp: spec.lives,
            outcome: Outcome::Running,
            events: Vec::new(),
            spec,
        })
    }

    pub fn snapshot(&self) -> DuoSnapshot<'_> {
        DuoSnapshot {
            stage: &self.stage,
            players: &self.players,
            time: self.time,
            count: self.stage.seeds.iter().filter(|s| s.taken).count(),
            target: self.stage.seeds.len(),
            hp: self.hp,
            outcome: self.outcome,
            events: &self.events,
            hint: self.stage.hint(),
        }
    }

    pub fn step(&mut self, dt: f64, axes: [i32; 2], jumps: [bool; 2]) {
        self.events.clear();
        if self.outcome != Outcome::Running || !dt.is_finite() || dt <= 0. {
            return;
        }
        let deadline = f64::from(self.spec.time);
        let dt = dt.min(MAX_STEP).min(deadline - self.time);
        self.time += dt;
        let stage = &mut self.stage;
        // Both players move against the same bridge state for this tick.
        for (side, p) in self.players.iter_mut().enumerate() {
            let axis = axes[side].signum();
            p.advance(dt, axis, jumps[side], stage);
            if p.grounded
                && stage.pools.iter().any(|pool| {
                    pool.owner != side && pool.surface.y == p.y && pool.surface.contains(p.x)
                })
            {
                if p.inv <= 0. && self.hp > 0 {
                    self.hp -= 1;
                    self.events.push(Hit {
                        x: p.x,
                        y: p.y,
                        bad: true,
                    });
                }
                *p = Player {
                    inv: 0.8,
                    held: jumps[side],
                    blocked_axis: axis,
                    ..Player::spawn(side, self.spec.level)
                };
            }
        }
        for seed in &mut stage.seeds {
            let p = &self.players[seed.owner];
            if !seed.taken && (p.x - seed.x).abs() <= 22. && (p.y - 18. - seed.y).abs() <= 24. {
                seed.taken = true;
                self.events.push(Hit {
                    x: seed.x,
                    y: seed.y,
                    bad: false,
                });
            }
        }
        for plate in &mut stage.plates {
            plate.pressed = self.players[plate.owner].stands_at(plate.x, plate.y, 32.);
        }
        // Only a landing on a powered bridge latches both paths. A lone player
        // cannot reach the crown in one jump from the lower ledge.
        stage.locked |= self.players.iter().any(|p| p.grounded && p.y == BRIDGE);
        for bridge in &mut stage.bridges {
            bridge.active = stage.locked || stage.plates[bridge.owner].pressed;
        }
        let exit = &mut stage.exit;
        exit.open = stage.locked && stage.seeds.iter().all(|s| s.taken);
        if self.hp == 0 {
            self.outcome = Outcome::Lost;
        } else if exit.open
            && self
                .players
                .iter()
                .all(|p| p.stands_at(exit.x, exit.y, 44.))
        {
            self.outcome = Outcome::Won;
        }
        if self.time + EPS >= deadline {
            self.time = deadline;
            if self.outcome == Outcome::Running {
                self.outcome = Outcome::Lost;
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::{DuoMode, Theme};

    fn game(level: i32) -> DuoGame {
        DuoGame::new(DuoSpec {
            version: 3,
            mode: DuoMode::Duo,
            theme: Theme::Wood,
            time: 30,
            lives: 5,
            level,
        })
        .unwrap()
    }

    // One player at a time, using the same inputs and tick rate as the browser.
    // Keep running for the requested duration, then allow any jump to land.
    fn travel(g: &mut DuoGame, side: usize, direction: i32, ticks: usize, jump: bool) {
        let mut axes = [0; 2];
        let mut jumps = [false; 2];
        for frame in 0..ticks.max(if jump { 48 } else { 0 }) {
            axes[side] = if frame < ticks { direction } else { 0 };
            jumps[side] = jump && frame == 0;
            g.step(1. / 60., axes, jumps);
        }
    }

    fn solve(level: i32, idle_ticks: usize) -> DuoGame {
        let mut g = game(level);
        travel(&mut g, 0, 0, idle_ticks, false);
        for (side, inward) in [(0, 1), (1, -1)] {
            if level == 1 {
                travel(&mut g, side, inward, 38, false);
                travel(&mut g, side, inward, 35, true);
            } else {
                travel(&mut g, side, -inward, 78, true);
                travel(&mut g, side, -inward, 16, true);
            }
            assert!(g.stage.plates[side].pressed);
            assert!(g.stage.bridges[1 - side].active);
            assert!(!g.stage.locked);
        }
        for (side, inward) in [(0, 1), (1, -1)] {
            assert_eq!(g.outcome, Outcome::Running);
            if level == 1 {
                travel(&mut g, side, inward, 10, true);
                travel(&mut g, side, inward, 26, true);
            } else {
                travel(&mut g, side, inward, 35, true);
                travel(&mut g, side, inward, 22, true);
                travel(&mut g, side, inward, 42, true);
            }
            assert!(g.stage.locked);
            assert!(g.stage.bridges.iter().all(|b| b.active));
            assert!(g.players[side].stands_at(480., CROWN, 44.));
        }
        assert_eq!(g.hp, 5);
        assert_eq!(g.outcome, Outcome::Won);
        assert_eq!(g.snapshot().count, g.snapshot().target);
        g
    }

    #[test]
    fn both_courses_are_solvable_and_replayable() {
        for level in [1, 2] {
            let result = || serde_json::to_value(solve(level, 0).snapshot()).unwrap();
            assert_eq!(result(), result());
        }
    }

    #[test]
    fn landing_at_the_exit_on_the_last_tick_counts_as_a_win() {
        let ticks = (solve(1, 0).time * 60.).round() as usize;
        let g = solve(1, 1800 - ticks);
        assert_eq!(g.time, 30.);
        assert_eq!(g.outcome, Outcome::Won);
    }

    #[test]
    fn lone_player_cannot_jump_past_the_unpowered_bridge() {
        let mut g = game(1);
        travel(&mut g, 0, 1, 38, false);
        travel(&mut g, 0, 1, 35, true);
        assert!(g.stage.bridges[1].active);
        travel(&mut g, 0, 1, 15, true);
        assert!(!g.stage.locked);
        assert!(g.stage.bridges.iter().all(|b| !b.active));
        assert_eq!(g.players[0].y, STEP);
    }

    #[test]
    fn wrong_color_costs_shared_lives_once_per_held_direction() {
        let mut g = game(1);
        for _ in 0..180 {
            g.step(1. / 60., [1, -1], [false; 2]);
        }
        assert_eq!(g.hp, 3);
        assert_eq!(g.snapshot().count, 2);
        for _ in 0..2 {
            g.step(1. / 60., [0; 2], [false; 2]);
            for _ in 0..120 {
                g.step(1. / 60., [1, -1], [false; 2]);
            }
        }
        assert_eq!(g.hp, 0);
        assert_eq!(g.outcome, Outcome::Lost);
    }

    #[test]
    fn idle_timeout_and_terminal_state_are_exact() {
        let mut g = game(1);
        travel(&mut g, 0, 0, 1800, false);
        assert_eq!(g.outcome, Outcome::Lost);
        assert_eq!(g.time, 30.);
        let before = serde_json::to_string(&g.snapshot()).unwrap();
        g.step(0.02, [1, -1], [true; 2]);
        assert_eq!(serde_json::to_string(&g.snapshot()).unwrap(), before);
    }
}
