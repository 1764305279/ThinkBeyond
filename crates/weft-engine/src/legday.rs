//! A scrolling course in player-relative pixels. The bottom of the runner's
//! shoes is at (0, height); positive height points up. Only the host's clock,
//! the course seed and button events affect gameplay.
use serde::{Deserialize, Serialize};

const TICK: f64 = 1.0 / 120.0;
const GRAVITY: f64 = 1720.0;
const JUMP: f64 = 638.0;
const FULL: u32 = 32;
const METRE: f64 = 14.0;

#[derive(Default, Clone, Copy, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Buttons {
    // Jump is a press, slide is held. Duck latches even a very short tap.
    pub jump: bool,
    pub slide: bool,
    pub duck: bool,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
#[serde(rename_all = "lowercase")]
enum Kind {
    Grill,
    Sign,
    Stack,
    Gap,
    Egg,
    Shield,
    Magnet,
}

use Kind::*;

#[derive(Serialize, Debug, PartialEq)]
struct Object {
    id: u32,
    kind: Kind,
    x: f64,
    y: f64,
    half: f64,
    passed: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Run {
    bird: u8,
    health: u8,
    pub distance: f64,
    pub speed: f64,
    pub height: f64,
    velocity: f64,
    jumps: u8,
    sliding: bool,
    charge: u32,
    full: u32,
    boost: f64,
    shield: bool,
    magnet: f64,
    grace: f64,
    eggs: u32,
    streak: u32,
    score: u64,
    cleared: u32,
    last_hit: Option<Kind>,
    objects: Vec<Object>,
    #[serde(skip)]
    rng: u32,
    #[serde(skip)]
    serial: u32,
    #[serde(skip)]
    generated: u32,
    #[serde(skip)]
    next: f64,
    #[serde(skip)]
    last: Option<Kind>,
    #[serde(skip)]
    rest: f64,
    #[serde(skip)]
    buffer: f64,
    #[serde(skip)]
    duck: f64,
    #[serde(skip)]
    coyote: f64,
    #[serde(skip)]
    chain: f64,
    #[serde(skip)]
    bonus: u64,
}

impl Run {
    pub fn new(bird: u8, seed: u32) -> Option<Self> {
        if bird > 2 {
            return None;
        }
        let mut run = Self {
            bird,
            health: if bird == 0 { 3 } else { 2 },
            distance: 0.0,
            speed: 300.0,
            height: 0.0,
            velocity: 0.0,
            jumps: 0,
            sliding: false,
            charge: 0,
            full: FULL,
            boost: 0.0,
            shield: false,
            magnet: 0.0,
            grace: 0.0,
            eggs: 0,
            streak: 0,
            score: 0,
            cleared: 0,
            last_hit: None,
            objects: Vec::new(),
            rng: seed,
            serial: 0,
            generated: 0,
            next: 840.0,
            last: None,
            rest: 0.0,
            buffer: 0.0,
            duck: 0.0,
            coyote: 0.0,
            chain: 0.0,
            bonus: 0,
        };
        for i in 0..5 {
            run.add(Egg, 230.0 + 49.0 * i as f64, 36.0, 0.0);
        }
        run.extend();
        Some(run)
    }

    fn random(&mut self) -> u32 {
        self.rng = self.rng.wrapping_mul(1664525).wrapping_add(1013904223);
        self.rng >> 8
    }

    fn add(&mut self, kind: Kind, x: f64, y: f64, half: f64) {
        self.serial = self.serial.wrapping_add(1);
        self.objects.push(Object {
            id: self.serial,
            kind,
            x,
            y,
            half,
            passed: false,
        });
    }

    fn pace(pixels: f64) -> f64 {
        (300.0 + pixels * 0.006).min(486.0)
    }

    fn extend(&mut self) {
        // Place cues in seconds, so the same jump timing still works at full speed.
        while self.next < 1540.0 {
            let x = self.next;
            let v = Self::pace(self.distance + x);
            let kind = match self.generated {
                0 => Grill,
                1 => Sign,
                2 => Stack,
                3 => Gap,
                _ => {
                    let pick = [Grill, Sign, Stack, Gap][(self.random() % 4) as usize];
                    if self.last == Some(pick) {
                        if pick == Grill { Gap } else { Grill }
                    } else {
                        pick
                    }
                }
            };
            let (half, top) = match kind {
                Grill => (31.0, 54.0),
                Stack => (34.0, 138.0),
                Sign => (62.0, 43.0),
                Gap => (v * 0.27, 0.0),
                _ => unreachable!(),
            };
            self.add(kind, x, top, half);
            let rare = self.generated % 6;
            let (span, peak, count) = match kind {
                Sign => (0.46, 0.0, 7),
                Stack => (0.62, 207.0, 11),
                _ => (0.45, 113.0, 9),
            };
            for i in 0..count {
                let t = i as f64 * 2.0 / (count - 1) as f64 - 1.0;
                let y = if kind == Sign {
                    19.0
                } else {
                    30.0 + peak * (1.0 - t * t)
                };
                let prize = match (i == count / 2, rare) {
                    (true, 2) => Magnet,
                    (true, 5) => Shield,
                    _ => Egg,
                };
                self.add(prize, x + t * span * v, y, 0.0);
            }
            let spacing = if self.generated < 3 {
                2.32
            } else {
                let extra = if kind == Stack { 0.32 } else { 0.0 };
                1.46 + (486.0 - v) * 0.0018 + extra + f64::from(self.random() % 22) * 0.01
            };
            self.next += v * spacing;
            self.generated += 1;
            self.last = Some(kind);
        }
    }

    pub fn step(&mut self, dt: f64, input: Buttons) {
        if self.health == 0 || !dt.is_finite() || dt <= 0.0 {
            return;
        }
        if input.jump {
            self.buffer = 0.12;
        }
        if input.duck {
            self.duck = 0.86;
        }
        self.rest += dt.min(0.1);
        while self.rest + 1e-10 >= TICK && self.health > 0 {
            self.rest -= TICK;
            self.tick(input.slide);
        }
    }

    fn tick(&mut self, slide: bool) {
        for timer in [
            &mut self.grace,
            &mut self.magnet,
            &mut self.chain,
            &mut self.duck,
        ] {
            *timer = (*timer - TICK).max(0.0);
        }
        if self.chain == 0.0 {
            self.streak = 0;
        }
        if self.boost > 0.0 {
            self.boost = (self.boost - TICK).max(0.0);
            if self.boost == 0.0 {
                // A safe landing even if the dash ends right over a hole.
                self.grace = 1.2;
            }
        }
        let flying = self.boost > 0.0;
        self.speed = Self::pace(self.distance) * if flying { 1.62 } else { 1.0 };
        let dx = self.speed * TICK;
        self.distance += dx;
        self.next -= dx;
        for obj in &mut self.objects {
            obj.x -= dx;
        }
        let hole = self
            .objects
            .iter()
            .any(|o| o.kind == Gap && o.x.abs() < o.half - 9.0);
        self.move_bird(slide, hole);
        let mut hit = None;
        let body = if self.sliding { 29.0 } else { 66.0 };
        let reach = if flying {
            168.0
        } else if self.magnet > 0.0 {
            136.0
        } else if self.bird == 1 {
            68.0
        } else {
            32.0
        };
        for obj in &mut self.objects {
            if obj.passed {
                continue;
            }
            let x = obj.x;
            let overlap = x.abs() < obj.half + 14.0;
            let collision = match obj.kind {
                Gap => x.abs() < obj.half && self.height < -36.0,
                Grill | Stack => overlap && self.height < obj.y - 3.0,
                Sign => overlap && self.height + body > obj.y,
                prize => {
                    let dy = (self.height + body / 2.0 - obj.y).abs();
                    if x.abs() <= reach && (flying || dy < reach + body * 0.37) {
                        obj.passed = true;
                        match prize {
                            Shield => self.shield = true,
                            Magnet => self.magnet = 5.5,
                            _ => {
                                self.eggs += 1;
                                self.streak += 1;
                                self.chain = 2.1;
                                self.bonus += 10 * u64::from((1 + self.streak / 12).min(4));
                                if !flying {
                                    self.charge += 1;
                                }
                            }
                        }
                    }
                    continue;
                }
            };
            if (flying && x <= obj.half + 32.0) || collision || x < -obj.half - 14.0 {
                obj.passed = true;
                if collision && !flying {
                    hit = Some(obj.kind);
                } else {
                    self.cleared += 1;
                    self.bonus += if flying { 120 } else { 50 };
                }
            }
        }
        if let Some(kind) = hit {
            if self.grace == 0.0 {
                if self.shield {
                    self.shield = false;
                } else {
                    self.health -= 1;
                    self.last_hit = Some(kind);
                    self.streak = 0;
                }
                self.grace = 1.25;
            }
            if kind == Gap && self.health != 0 {
                self.height = 0.0;
                self.velocity = JUMP;
                self.jumps = 1;
            }
        }
        if self.charge >= FULL && self.health > 0 {
            self.charge = 0;
            self.boost = if self.bird == 2 { 4.0 } else { 2.8 };
        }
        self.score = self.bonus + (self.distance / METRE) as u64;
        self.objects
            .retain(|o| o.x > -460.0 && (!o.passed || o.half > 0.0));
        self.extend();
    }

    fn move_bird(&mut self, slide: bool, hole: bool) {
        self.sliding = false;
        if self.boost > 0.0 {
            self.height += (78.0 - self.height) * 0.1;
            self.velocity = 0.0;
            self.jumps = 0;
            self.buffer = 0.0;
            return;
        }
        let floor = !hole || self.grace > 0.0;
        if floor && self.height <= 0.0 && self.velocity <= 0.0 {
            self.coyote = 0.085;
            self.jumps = 0;
        } else {
            self.coyote = (self.coyote - TICK).max(0.0);
            if self.coyote == 0.0 && self.jumps == 0 {
                self.jumps = 1;
            }
        }
        if self.buffer > 0.0 && self.jumps < 2 {
            self.height = self.height.max(0.0);
            self.velocity = JUMP;
            self.jumps += 1;
            self.buffer = 0.0;
            self.duck = 0.0;
            self.coyote = 0.0;
        } else if self.duck > 0.0 && self.height > 0.0 {
            self.velocity = self.velocity.min(-900.0);
        }
        self.buffer = (self.buffer - TICK).max(0.0);
        self.velocity -= GRAVITY * TICK;
        self.height += self.velocity * TICK;
        if floor && self.height <= 0.0 {
            self.height = 0.0;
            self.velocity = 0.0;
            self.jumps = 0;
            self.sliding = slide || self.duck > 0.0;
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    fn play(g: &mut Run, frames: usize) {
        for _ in 0..frames {
            g.step(1.0 / 60.0, Buttons::default());
        }
    }

    fn jump(g: &mut Run) {
        g.step(
            1.0 / 60.0,
            Buttons {
                jump: true,
                ..Buttons::default()
            },
        );
    }

    #[test]
    fn button_buffer_double_jump_dive_and_landing() {
        let g = &mut Run::new(0, 7).unwrap();
        g.step(
            0.003,
            Buttons {
                jump: true,
                ..Buttons::default()
            },
        );
        assert_eq!(g.height, 0.0);
        play(g, 18);
        assert_eq!(g.jumps, 1);
        assert!(g.height > 100.0);
        jump(g);
        play(g, 20);
        jump(g);
        assert_eq!(g.jumps, 2);
        assert!(g.height > 210.0 && g.velocity < 50.0);
        g.step(
            0.05,
            Buttons {
                duck: true,
                ..Buttons::default()
            },
        );
        play(g, 15);
        assert!(g.sliding && g.jumps == 0);
        jump(g);
        assert!(g.height > 0.0 && !g.sliding);
    }

    #[test]
    fn clock_is_bounded_replayable_and_frame_rate_independent() {
        let mut a = Run::new(1, 33).unwrap();
        let mut b = Run::new(1, 33).unwrap();
        for dt in [-1.0, f64::NAN, 0.0, f64::INFINITY] {
            a.step(dt, Buttons::default());
        }
        a.step(900.0, Buttons::default());
        play(&mut a, 132);
        for _ in 0..69 {
            b.step(1.0 / 30.0, Buttons::default());
        }
        assert_eq!(
            serde_json::to_value(&a).unwrap(),
            serde_json::to_value(&b).unwrap()
        );
        // Five flat pickups and the two nearest on the first arc.
        assert_eq!(a.eggs, 7);
        assert!(a.health == 2 && a.distance < 700.0);
    }

    #[test]
    fn missed_obstacles_end_run_once_and_fall_recovers() {
        assert!(Run::new(3, 0).is_none());
        let g = &mut Run::new(0, 8).unwrap();
        play(g, 600);
        assert_eq!(g.health, 0);
        assert_eq!(g.last_hit, Some(Stack));
        let frozen = serde_json::to_value(&*g).unwrap();
        jump(g);
        play(g, 2);
        assert_eq!(serde_json::to_value(&*g).unwrap(), frozen);
        let g = &mut Run::new(1, 3).unwrap();
        g.objects.clear();
        g.add(Gap, 75.0, 0.0, 93.0);
        play(g, 55);
        assert_eq!(g.last_hit, Some(Gap));
        assert!(g.health == 1 && g.height > 0.0 && g.grace > 0.0);
    }

    #[test]
    fn shield_breaks_once_and_dash_bridges_a_gap() {
        let g = &mut Run::new(2, 4).unwrap();
        g.objects.clear();
        g.add(Shield, 6.0, 32.0, 0.0);
        g.add(Grill, 68.0, 54.0, 31.0);
        play(g, 1);
        assert!(g.shield);
        play(g, 14);
        assert!(!g.shield && g.health == 2);
        g.charge = FULL - 1;
        g.add(Egg, 0.0, 37.0, 0.0);
        play(g, 1);
        assert!(g.boost > 3.9 && g.charge == 0);
        g.boost = 0.12;
        g.add(Gap, 112.0, 0.0, 85.0);
        play(g, 55);
        assert!(g.height == 0.0 && g.grace > 0.0 && g.health == 2);
    }

    #[test]
    fn readable_cues_clear_all_patterns_at_top_speed() {
        for bird in 0..3 {
            for seed in [0, 12, 4956, u32::MAX] {
                let mut g = Run::new(bird, seed).unwrap();
                let mut acted = 0;
                let mut dashes = 0;
                for _ in 0..7200 {
                    let mut buttons = Buttons::default();
                    if let Some(o) = g.objects.iter().find(|o| o.half > 0.0 && !o.passed) {
                        let t = o.x / g.speed;
                        if o.kind == Sign {
                            buttons.slide = t < 0.5;
                        } else if o.kind == Stack {
                            buttons.jump =
                                (t < 0.63 && acted != o.id) || (t < 0.31 && g.jumps == 1);
                        } else {
                            buttons.jump = t < 0.365 && acted != o.id;
                        }
                        if buttons.jump {
                            acted = o.id;
                        }
                    }
                    let flying = g.boost > 0.0;
                    g.step(1.0 / 60.0, buttons);
                    if !flying && g.boost > 0.0 {
                        dashes += 1;
                    }
                    assert!(
                        g.last_hit.is_none(),
                        "hit {:?} at {}",
                        g.last_hit,
                        g.distance
                    );
                    assert!(g.objects.len() < 80);
                }
                assert!(dashes >= 8 && g.eggs > 400 && g.cleared > 60);
                assert_eq!(Run::pace(g.distance), 486.0);
            }
        }
    }
}
