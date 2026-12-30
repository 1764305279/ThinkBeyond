//! Slingshot defense in world coordinates. Resolve hits before fence crossings.
use crate::{MAX_STEP, Outcome};
use serde::{Deserialize, Serialize};

#[derive(Default, Clone, Copy, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Input {
    // Egg, scallion, pepper, choose topping, or frying pan.
    pub action: Option<u8>,
    pub dx: f64,
    pub dy: f64,
    pub charged: bool,
    pub choice: u8,
}

#[derive(Serialize)]
pub struct Enemy {
    pub id: u32,
    pub kind: usize,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub hp: i32,
    pub max: i32,
    pub cold: f64,
    pub stun: f64,
    pub age: f64,
    #[serde(skip)]
    home: f64,
}

#[derive(Serialize)]
pub struct Shot {
    kind: u8,
    x: f64,
    y: f64,
    vx: f64,
    vy: f64,
    charged: bool,
    #[serde(skip)]
    bounced: bool,
    #[serde(skip)]
    hits: Vec<u32>,
}

#[derive(Serialize)]
pub struct Effect {
    kind: &'static str,
    x: f64,
    y: f64,
    value: i32,
}

// Pigeon, duck, saucepan hamster, charging pig, emperor cat.
// Digits in each batch enter together, from distinct lanes.
const WAVES: [[&str; 3]; 3] = [
    ["00 0 00 1 00", "20 01 0 11 2 00 1", "10 2 00 11 02 4 00 1"],
    [
        "21 00 3 21 1 00 3",
        "11 20 30 2 000 11 33",
        "32 01 001 2 31 4 12 00 3",
    ],
    [
        "33 20 101 3 22 000 31",
        "121 33 000 22 313 2 111",
        "22 33 111 000 4 22 313 020 11 33",
    ],
];

#[derive(Serialize)]
pub struct Defense {
    pub stage: usize,
    pub wave: usize,
    pub hp: u8,
    pub score: i32,
    pub energy: u8,
    pub combo: u32,
    pub best: u32,
    pub cooldown: [f64; 3],
    pub delay: [f64; 3],
    pub perks: Vec<u8>,
    pub choices: Vec<u8>,
    pub enemies: Vec<Enemy>,
    pub shots: Vec<Shot>,
    pub effects: Vec<Effect>,
    pub outcome: Outcome,
    pub stars: u8,
    pub remaining: usize,
    pub total: usize,
    #[serde(skip)]
    timer: f64,
    #[serde(skip)]
    seed: u32,
    #[serde(skip)]
    serial: u32,
    #[serde(skip)]
    batch: usize,
    #[serde(skip)]
    streak: f64,
    #[serde(skip)]
    eggs: u32,
}

impl Defense {
    pub fn new(stage: usize, seed: u32) -> Self {
        let mut game = Self {
            stage: stage.min(2),
            wave: 0,
            hp: 5,
            score: 0,
            energy: 0,
            combo: 0,
            best: 0,
            cooldown: [0.; 3],
            delay: [0.32, 4.2, 5.8],
            perks: vec![],
            choices: vec![],
            enemies: vec![],
            shots: vec![],
            effects: vec![],
            outcome: Outcome::Running,
            stars: 0,
            remaining: 0,
            total: 0,
            timer: 0.,
            seed,
            serial: 0,
            batch: 0,
            streak: 0.,
            eggs: 0,
        };
        game.begin();
        game
    }

    fn random(&mut self, n: u32) -> u32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        (self.seed >> 8) % n
    }
    fn pattern(&self) -> &'static str {
        WAVES[self.stage][self.wave]
    }
    fn begin(&mut self) {
        self.batch = 0;
        self.total = self.pattern().bytes().filter(u8::is_ascii_digit).count();
        self.remaining = self.total;
        self.cooldown = [0.; 3];
        self.combo = 0;
        self.spawn();
    }
    fn spawn(&mut self) {
        let Some(batch) = self.pattern().split_whitespace().nth(self.batch) else {
            self.timer = f64::INFINITY;
            return;
        };
        let mut lanes = [0, 1, 2, 3, 4, 5, 6];
        for (i, code) in batch.bytes().enumerate() {
            let slot = self.random(7 - i as u32) as usize;
            lanes.swap(slot, 6 - i);
            let kind = usize::from(code - b'0');
            let home = if kind == 4 {
                480.
            } else {
                480. + 94. * (lanes[6 - i] as f64 - 3.) + f64::from(self.random(25)) - 12.
            };
            let hp = [1, 2, 4, 3, 18 + self.stage as i32 * 9][kind];
            self.serial += 1;
            self.enemies.push(Enemy {
                id: self.serial,
                kind,
                hp,
                max: hp,
                home,
                x: home,
                y: if self.batch == 0 {
                    122. + 32. * i as f64
                } else {
                    77.
                },
                r: [23., 21., 27., 25., 46.][kind],
                cold: 0.,
                stun: 0.,
                age: 0.,
            });
        }
        self.batch += 1;
        self.timer = if batch == "4" {
            2.4
        } else {
            1.82 - 0.23 * self.stage as f64 - 0.1 * self.wave as f64
        };
    }

    fn effect(&mut self, kind: &'static str, x: f64, y: f64, value: i32) {
        self.effects.push(Effect { kind, x, y, value });
    }

    fn choose(&mut self, choice: u8) {
        if !self.choices.contains(&choice) {
            return;
        }
        match choice {
            1 => self.delay[0] *= 0.67,
            2 => {
                self.delay[1] *= 0.56;
                self.delay[2] *= 0.56;
            }
            3 => {
                self.hp = 5;
                self.energy = 100;
            }
            _ => {}
        }
        self.perks.push(choice);
        self.choices.clear();
        self.wave += 1;
        self.begin();
    }

    fn fire(&mut self, kind: u8, input: Input) {
        let i = usize::from(kind);
        if i >= 3
            || self.cooldown[i] > 0.
            || input.dy >= 0.
            || !input.dy.is_finite()
            || !input.dx.is_finite()
        {
            return;
        }
        let angle = input.dx.atan2(-input.dy).clamp(-1.42, 1.42);
        let speed = if input.charged { 1250. } else { 920. };
        self.cooldown[i] = self.delay[i];
        self.effect("fire", 480., 429., i as i32);
        if i == 0 {
            self.eggs += 1;
        }
        let fan = i == 0 && self.perks.contains(&0) && self.eggs.is_multiple_of(2);
        for offset in if fan {
            &[-0.15, 0., 0.15][..]
        } else {
            &[0.][..]
        } {
            let a = (angle + offset).clamp(-1.42, 1.42);
            self.shots.push(Shot {
                kind,
                x: 480.,
                y: 429.,
                vx: a.sin() * speed,
                vy: -a.cos() * speed,
                charged: input.charged,
                bounced: false,
                hits: vec![],
            });
        }
    }

    fn damage(&mut self, i: usize, amount: i32, source: u8) {
        let e = &mut self.enemies[i];
        if e.hp <= 0 {
            return;
        }
        if source == 1 {
            e.cold = 3.2;
        }
        if source == 4 {
            e.stun = 0.86;
            e.y = (e.y - if e.kind == 4 { 15. } else { 70. }).max(82.);
        }
        e.hp -= amount;
        let (x, y, kind, dead) = (e.x, e.y, e.kind, e.hp <= 0);
        self.effect("hit", x, y, amount);
        if source != 4 {
            self.energy = (self.energy + if self.perks.contains(&5) { 15 } else { 9 }).min(100);
        }
        if dead {
            self.combo += 1;
            self.best = self.best.max(self.combo);
            self.streak = 2.25;
            self.remaining -= 1;
            self.score += [100, 150, 230, 200, 1200][kind] + (self.combo.min(11) as i32 - 1) * 15;
            self.effect("pop", x, y, kind as i32);
        }
    }

    fn pan(&mut self) {
        if self.energy != 100 || self.enemies.is_empty() {
            return;
        }
        self.energy = 0;
        self.effect("pan", 480., 260., 0);
        for i in 0..self.enemies.len() {
            self.damage(i, 5, 4);
        }
    }

    fn fly(&mut self, mut shot: Shot, dt: f64) -> Option<Shot> {
        shot.x += dt * shot.vx;
        shot.y += dt * shot.vy;
        if (shot.x - 480.).abs() > 352. {
            if shot.bounced {
                return None;
            }
            let wall = 480. + (shot.x - 480.).signum() * 352.;
            shot.x = 2. * wall - shot.x;
            shot.vx *= -1.;
            shot.bounced = true;
            self.effect("bounce", wall, shot.y, 0);
        }
        for i in 0..self.enemies.len() {
            let e = &self.enemies[i];
            if e.hp <= 0
                || shot.hits.contains(&e.id)
                || (shot.x - e.x).hypot(shot.y - e.y) > e.r + 12.
            {
                continue;
            }
            shot.hits.push(e.id);
            let bonus = i32::from(shot.charged) + i32::from(self.perks.contains(&4));
            if shot.kind == 2 {
                let (x, y) = (e.x, e.y);
                let radius = if shot.charged { 140 } else { 105 };
                self.effect("blast", x, y, radius);
                for j in 0..self.enemies.len() {
                    let foe = &self.enemies[j];
                    if (x - foe.x).hypot(y - foe.y) <= radius as f64 + foe.r {
                        self.damage(j, 4 + bonus, 2);
                    }
                }
                return None;
            }
            self.damage(i, 1 + i32::from(shot.kind) + bonus, shot.kind);
            if shot.kind == 0 && (!shot.charged || shot.hits.len() >= 3) {
                return None;
            }
        }
        (shot.y > 30.).then_some(shot)
    }

    fn tick(&mut self, dt: f64) {
        self.timer -= dt;
        if self.timer <= 0. {
            self.spawn();
        }
        self.streak -= dt;
        if self.streak <= 0. {
            self.combo = 0;
        }
        for cd in &mut self.cooldown {
            *cd = (*cd - dt).max(0.);
        }
        for e in &mut self.enemies {
            e.cold = (e.cold - dt).max(0.);
            e.stun = (e.stun - dt).max(0.);
            if e.stun > 0. {
                continue;
            }
            let elapsed = dt * if e.cold > 0. { 0.38 } else { 1. };
            e.age += elapsed;
            let mut speed = [30., 41., 24., 22., 15.][e.kind];
            match e.kind {
                1 => e.x = e.home + 39. * (2.7 * e.age).sin(),
                3 => match e.age % 3.4 {
                    t if t > 2.76 => speed = 110.,
                    t if t > 2.1 => speed = 0.,
                    _ => {}
                },
                4 => {
                    e.x = e.home + 153. * (e.age * 0.85).sin();
                    if e.hp * 2 <= e.max {
                        speed *= 1.35;
                    }
                }
                _ => {}
            }
            e.y += speed * elapsed * (1. + 0.13 * self.stage as f64 + 0.045 * self.wave as f64);
        }
        for s in std::mem::take(&mut self.shots) {
            if let Some(next) = self.fly(s, dt) {
                self.shots.push(next);
            }
        }
        for e in &mut self.enemies {
            if e.hp > 0 && e.y >= 364. {
                self.hp = self.hp.saturating_sub(if e.kind == 4 { 5 } else { 1 });
                self.remaining -= 1;
                self.combo = 0;
                self.effects.push(Effect {
                    kind: "leak",
                    x: e.x,
                    y: e.y,
                    value: e.kind as i32,
                });
                e.hp = 0;
            }
        }
        self.enemies.retain(|e| e.hp > 0);
        if self.hp == 0 {
            self.outcome = Outcome::Lost;
        } else if self.remaining == 0 {
            self.shots.clear();
            if self.wave == 2 {
                self.stars = match self.hp {
                    5 => 3,
                    3..=4 => 2,
                    _ => 1,
                };
                self.outcome = Outcome::Won;
            } else {
                let mut pool: Vec<_> = (0..6).filter(|p| !self.perks.contains(p)).collect();
                for _ in 0..3 {
                    let index = self.random(pool.len() as u32) as usize;
                    self.choices.push(pool.swap_remove(index));
                }
            }
        }
    }

    pub fn step(&mut self, dt: f64, input: Input) {
        self.effects.clear();
        if self.outcome != Outcome::Running {
            return;
        }
        if !self.choices.is_empty() {
            if input.action == Some(3) {
                self.choose(input.choice);
            }
            return;
        }
        match input.action {
            Some(4) => self.pan(),
            Some(k) => self.fire(k, input),
            None => {}
        }
        // Even the fastest shot travels less than a hit radius per substep.
        let mut left = dt.min(MAX_STEP);
        while left > 0. && self.choices.is_empty() && self.outcome == Outcome::Running {
            let sub = left.min(1. / 120.);
            self.tick(sub);
            left -= sub;
        }
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    fn aim(action: u8, dx: f64, dy: f64) -> Input {
        Input {
            action: Some(action),
            dx,
            dy,
            ..Input::default()
        }
    }

    #[test]
    fn idle_loses_and_stays_lost() {
        for stage in 0..3 {
            let mut g = Defense::new(stage, 123);
            for _ in 0..500 {
                g.step(0.06, Input::default());
            }
            assert_eq!(g.outcome, Outcome::Lost);
            assert_eq!(g.hp, 0);
            let end = serde_json::to_string(&g).unwrap();
            g.step(0.06, aim(1, 0., -1.));
            assert_eq!(serde_json::to_string(&g).unwrap(), end);
        }
    }

    #[test]
    fn impact_just_at_fence_beats_a_leak() {
        let mut g = Defense::new(0, 13);
        g.enemies[0].x = 480.;
        g.step(0.03, aim(0, 0., -1.));
        g.enemies[0].y = 363.99;
        g.step(0.01, Input::default());
        assert_eq!(g.hp, 5);
        assert_eq!(g.combo, 1);
        assert_eq!(g.remaining, g.total - 1);
    }

    #[test]
    fn special_shots_hit_once_and_cannot_be_spammed() {
        for kind in 0..=2 {
            let mut g = Defense::new(0, 12);
            for e in &mut g.enemies {
                e.x = 480.;
                e.hp = 8;
            }
            g.step(
                0.01,
                Input {
                    charged: true,
                    ..aim(kind, 0., -1.)
                },
            );
            g.step(0.01, aim(kind, 0., -1.));
            assert_eq!(g.shots.len(), 1);
            for _ in 0..9 {
                g.step(0.04, Input::default());
            }
            assert_eq!(g.energy, 18);
            for e in &g.enemies {
                assert_eq!(e.hp, [6, 5, 3][kind as usize]);
                assert_eq!(e.cold > 0., kind == 1);
            }
            g.energy = 100;
            g.step(0.01, aim(4, 0., 0.));
            assert_eq!(g.energy, 0);
        }
    }

    #[test]
    fn wall_bounce_and_invalid_input() {
        let mut g = Defense::new(0, 8);
        g.step(0.01, aim(2, 0., 1.));
        assert!(g.shots.is_empty());
        g.step(0.01, aim(0, 1., -0.2));
        for _ in 0..8 {
            g.step(0.06, Input::default());
        }
        assert!(g.shots[0].vx < 0.);
        assert!(g.shots[0].bounced);
    }

    fn play(stage: usize, seed: u32) -> (i32, u32, Vec<u8>) {
        let mut g = Defense::new(stage, seed);
        for _ in 0..2400 {
            if g.outcome != Outcome::Running {
                break;
            }
            let mut input = Input::default();
            if let Some(&choice) = g.choices.first() {
                let hp = g.hp;
                g.step(
                    0.06,
                    Input {
                        choice: 99,
                        ..aim(3, 0., 0.)
                    },
                );
                assert_eq!(g.hp, hp);
                assert!(g.enemies.is_empty());
                input = Input {
                    choice,
                    ..aim(3, 0., 0.)
                };
            } else if let Some(e) = g.enemies.iter().max_by(|a, b| a.y.total_cmp(&b.y)) {
                let k = if g.energy == 100 {
                    4
                } else if e.hp >= 3 && g.cooldown[2] == 0. {
                    2
                } else if e.hp >= 2 && g.cooldown[1] == 0. {
                    1
                } else {
                    0
                };
                input = Input {
                    charged: true,
                    ..aim(k, e.x - 480., e.y - 429. + 5.)
                };
            }
            g.step(0.05, input);
        }
        assert_eq!(g.outcome, Outcome::Won, "stage {stage} seed {seed}");
        assert_eq!(g.stars, 3);
        assert_eq!(g.perks.len(), 2);
        assert_ne!(g.perks[0], g.perks[1]);
        (g.score, g.best, g.perks)
    }

    #[test]
    fn all_stages_replay_to_three_stars() {
        for stage in 0..3 {
            for seed in [0, 17, 77, 130, u32::MAX] {
                assert_eq!(play(stage, seed), play(stage, seed));
            }
        }
    }
}
