//! Fixed-step side scroller. Positions refer to the centre of the feet, y down.
use crate::starfall_maps::{Item, Object, Platform};
use serde::{Deserialize, Serialize};

const DT: f64 = 1. / 60.;
const LIFE: u8 = 6;
const BURST: u8 = 100;

#[derive(Default, Clone, Copy, Deserialize)]
#[serde(default, deny_unknown_fields)]
pub struct Keys {
    pub dx: i8,
    pub jump: bool,
    pub attack: bool,
    pub magic: bool,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Slime,
    Bat,
    Mage,
    Boss,
}

#[derive(Serialize)]
pub struct Enemy {
    pub kind: Kind,
    pub x: f64,
    pub y: f64,
    pub face: f64,
    pub hp: u8,
    pub max: u8,
    pub flash: u8,
    pub timer: u16,
    pub action: u16,
    #[serde(skip)]
    home: f64,
    #[serde(skip)]
    base: f64,
    #[serde(skip)]
    radius: f64,
    #[serde(skip)]
    vx: f64,
    #[serde(skip)]
    last_hit: u32,
}

impl Enemy {
    pub(super) fn new(x: f64, y: f64, kind: Kind, radius: f64, level: u8) -> Self {
        let max = match kind {
            Kind::Boss => 16 + level * 8,
            Kind::Slime => 2 + level / 3,
            Kind::Bat => 2,
            Kind::Mage => 3 + level / 4,
        };
        Self {
            kind,
            x,
            y,
            face: -1.,
            hp: max,
            max,
            flash: 0,
            timer: 90,
            action: 0,
            home: x,
            base: y,
            radius,
            vx: 0.,
            last_hit: 0,
        }
    }
    fn damage(&mut self, power: u8) {
        self.hp = self.hp.saturating_sub(power);
        self.flash = 8;
    }
}

#[derive(Serialize)]
pub struct Hero {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub face: f64,
    pub grounded: bool,
    pub hp: u8,
    pub energy: u8,
    pub immune: u8,
    pub slash: u8,
    pub combo: u8,
    pub cast: u8,
    #[serde(skip)]
    air_jump: bool,
    #[serde(skip)]
    grace: u8,
    #[serde(skip)]
    buffer: u8,
    #[serde(skip)]
    swing: u32,
    #[serde(skip)]
    recovery: u8,
}

impl Hero {
    fn at(x: f64) -> Self {
        Self {
            x,
            y: 420.,
            vx: 0.,
            vy: 0.,
            face: 1.,
            grounded: true,
            hp: LIFE,
            energy: 60,
            immune: 0,
            slash: 0,
            combo: 0,
            cast: 0,
            air_jump: true,
            grace: 6,
            buffer: 0,
            swing: 0,
            recovery: 0,
        }
    }
    fn hurt(&mut self, from: f64) {
        if self.immune == 0 {
            self.hp = self.hp.saturating_sub(1);
            self.immune = 90;
            self.vy = -276.;
            self.vx = if self.x < from { -226. } else { 226. };
            self.grounded = false;
        }
    }
}

#[derive(Serialize)]
pub struct Shot {
    pub x: f64,
    pub y: f64,
    pub vx: f64,
    pub vy: f64,
    pub friendly: bool,
    pub big: bool,
    #[serde(skip)]
    ttl: u8,
}

#[derive(Serialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Play,
    Dead,
    Won,
}

#[derive(Serialize)]
pub struct Starfall {
    pub level: u8,
    pub phase: Phase,
    pub ticks: u32,
    pub width: f64,
    pub checkpoint: f64,
    pub lit: bool,
    pub battle: bool,
    pub clear: bool,
    pub hero: Hero,
    pub gems: u8,
    pub coins: u16,
    pub kills: u16,
    pub platforms: Vec<Platform>,
    pub objects: Vec<Object>,
    pub enemies: Vec<Enemy>,
    pub shots: Vec<Shot>,
    #[serde(skip)]
    safe: (f64, f64),
    #[serde(skip)]
    lag: f64,
    #[serde(skip)]
    held: Keys,
    #[serde(skip)]
    queued: Keys,
}

impl Starfall {
    pub fn new(level: u8) -> Option<Self> {
        if !(1..=5).contains(&level) {
            return None;
        }
        let mut game = Self {
            level,
            phase: Phase::Play,
            ticks: 0,
            width: 0.,
            checkpoint: 0.,
            lit: false,
            battle: false,
            clear: false,
            hero: Hero::at(96.),
            gems: 0,
            coins: 0,
            kills: 0,
            platforms: vec![],
            objects: vec![],
            enemies: vec![],
            shots: vec![],
            safe: (96., 420.),
            lag: 0.,
            held: Keys::default(),
            queued: Keys::default(),
        };
        game.populate();
        Some(game)
    }

    pub fn revive(&mut self) -> bool {
        if self.phase != Phase::Dead {
            return false;
        }
        let x = if self.lit { self.checkpoint } else { 96. };
        self.hero = Hero::at(x);
        self.hero.immune = 90;
        self.safe = (x, 420.);
        self.shots.clear();
        self.held = Keys::default();
        self.queued = Keys::default();
        self.lag = 0.;
        self.phase = Phase::Play;
        self.battle = false;
        for mob in &mut self.enemies {
            mob.last_hit = 0;
            if mob.kind == Kind::Boss && mob.hp > 0 {
                *mob = Enemy::new(mob.home, mob.base, Kind::Boss, 0., self.level);
            }
        }
        true
    }

    pub fn step(&mut self, dt: f64, keys: Keys) {
        if !dt.is_finite() || dt <= 0. || self.phase != Phase::Play {
            return;
        }
        // Retain input edges even on screens refreshing faster than 60 Hz.
        self.queued.jump |= keys.jump && !self.held.jump;
        self.queued.magic |= keys.magic && !self.held.magic;
        self.queued.attack |= keys.attack;
        self.held = keys;
        self.lag += dt.min(0.06);
        while self.lag + 1e-10 >= DT && self.phase == Phase::Play {
            self.lag -= DT;
            self.tick();
            self.queued = Keys::default();
        }
    }

    fn travel(&mut self) {
        let h = &mut self.hero;
        let dx = f64::from(self.held.dx.clamp(-1, 1));
        h.immune = h.immune.saturating_sub(1);
        h.cast = h.cast.saturating_sub(1);
        h.grace = h.grace.saturating_sub(1);
        h.buffer = if self.queued.jump {
            7
        } else {
            h.buffer.saturating_sub(1)
        };
        if dx != 0. {
            h.face = dx
        }
        if h.immune < 84 || h.cast > 0 {
            h.vx += (dx * 318. - h.vx).clamp(-74., 74.);
        }
        if h.buffer > 0 && (h.grace > 0 || h.air_jump) {
            if h.grace == 0 {
                h.air_jump = false
            }
            h.grace = 0;
            h.buffer = 0;
            h.vy = -705.;
        }
        h.x = (h.x + h.vx * DT).clamp(24., self.width - 24.);
        let old = h.y;
        h.vy = (h.vy + 1820. * DT).min(890.);
        h.y += h.vy * DT;
        h.grounded = false;
        if h.vy >= 0. {
            for p in &self.platforms {
                if h.x >= p.x - 11. && h.x <= p.x + p.w + 11. && old <= p.y && h.y >= p.y {
                    h.y = p.y;
                    h.vy = 0.;
                    h.grounded = true;
                    h.air_jump = true;
                    h.grace = 7;
                    if !p.shelf
                        && h.x > p.x + 30.
                        && h.x < p.x + p.w - 30.
                        && !self
                            .objects
                            .iter()
                            .any(|o| o.kind == Item::Spikes && (o.x - h.x).abs() < 82.)
                    {
                        self.safe = (h.x, h.y);
                    }
                }
            }
        }
        if h.y > 595. {
            h.hp = h.hp.saturating_sub(1);
            (h.x, h.y) = self.safe;
            h.immune = 80;
            h.vx = 0.;
            h.vy = 0.;
            h.air_jump = true;
            h.grace = 7;
        }
        if h.hp == 0 {
            return;
        }
        if !self.lit && h.x >= self.checkpoint - 28. {
            self.lit = true;
            h.hp = (h.hp + 2).min(LIFE);
            h.energy = BURST;
        }
        self.objects.retain(|o| {
            let d = (o.x - h.x).abs();
            match o.kind {
                Item::Spikes if d < 49. && h.y > o.y - 19. && h.y < o.y + 18. => h.hurt(o.x),
                Item::Spring if d < 35. && h.grounded && h.y == o.y => {
                    h.vy = -980.;
                    h.grace = 0;
                    h.grounded = false;
                }
                Item::Coin | Item::Gem if d < 36. && (o.y - h.y + 34.).abs() < 50. => {
                    if o.kind == Item::Coin {
                        self.coins += 1;
                        h.energy = (h.energy + 4).min(BURST);
                        if self.coins.is_multiple_of(10) {
                            h.hp = (h.hp + 1).min(LIFE)
                        }
                    } else {
                        self.gems += 1;
                        h.energy = BURST;
                    }
                    return false;
                }
                _ => {}
            }
            true
        });
    }

    fn sword(&mut self) {
        let h = &mut self.hero;
        h.recovery = h.recovery.saturating_sub(1);
        h.slash = h.slash.saturating_sub(1);
        if self.queued.magic && h.energy == BURST {
            h.energy = 0;
            h.immune = h.immune.max(54);
            h.cast = 23;
            for dir in [-1., 1.] {
                self.shots.push(Shot {
                    x: h.x,
                    y: h.y - 40.,
                    vx: dir * 568.,
                    vy: 0.,
                    friendly: true,
                    big: true,
                    ttl: 47,
                });
            }
        }
        if (self.held.attack || self.queued.attack) && h.recovery == 0 {
            h.combo = if h.slash == 0 { 1 } else { h.combo % 3 + 1 };
            h.swing += 1;
            h.recovery = if h.combo == 3 { 24 } else { 16 };
            h.slash = h.recovery + 12;
            if h.combo == 3 {
                self.shots.push(Shot {
                    x: h.x,
                    y: h.y - 36.,
                    vx: h.face * 540.,
                    vy: 0.,
                    friendly: true,
                    big: false,
                    ttl: 30,
                });
            }
        }
        if h.recovery >= 6 {
            for e in &mut self.enemies {
                let reach = if e.kind == Kind::Boss { 137. } else { 111. };
                if e.hp == 0 || h.swing == e.last_hit || (e.kind == Kind::Boss && !self.battle) {
                    continue;
                }
                if (-30.0..reach).contains(&((e.x - h.x) * h.face))
                    && (e.y - h.y - if e.kind == Kind::Boss { 18. } else { 0. }).abs() < 86.
                {
                    e.last_hit = h.swing;
                    e.damage(if h.combo == 3 { 3 } else { 2 });
                    h.energy = (h.energy + 14).min(BURST);
                }
            }
        }
    }

    fn monsters(&mut self) {
        let h = &mut self.hero;
        for e in &mut self.enemies {
            if e.hp == 0 {
                continue;
            }
            e.flash = e.flash.saturating_sub(1);
            let boss = e.kind == Kind::Boss;
            let dist = e.x - h.x;
            if dist.abs() > 655. || (boss && !self.battle) {
                continue;
            }
            e.timer = e.timer.saturating_sub(1);
            let t = self.ticks as f64 * DT + e.home;
            let facing = if dist > 0. { -1. } else { 1. };
            let mut fire = |x, y, vx, vy, big| {
                self.shots.push(Shot {
                    x,
                    y,
                    vx,
                    vy,
                    friendly: false,
                    big,
                    ttl: 196,
                })
            };
            match e.kind {
                Kind::Slime | Kind::Bat => {
                    let flying = e.kind == Kind::Bat;
                    let speed = if flying { 2.05 } else { 1.1 };
                    let a = t * speed;
                    e.x = e.home + e.radius * a.sin();
                    e.face = a.cos().signum();
                    e.y = e.base
                        - if flying {
                            34. * (t * 3.).sin()
                        } else {
                            42. * (t * 4.).sin().max(0.)
                        };
                }
                Kind::Mage => {
                    e.face = facing;
                    if e.timer == 0 {
                        let angle = (h.y - e.y + 7.).atan2(-dist);
                        fire(
                            e.x,
                            e.y - 42.,
                            angle.cos() * 242.,
                            angle.sin() * 242.,
                            false,
                        );
                        e.timer = 139 - u16::from(self.level) * 9;
                    }
                }
                Kind::Boss => {
                    // Wind up, then alternate a rush with fans of magic. Each
                    // guardian has a different speed, fan and jump cadence.
                    if e.timer > 26 {
                        e.face = facing
                    }
                    if e.timer == 0 {
                        e.action += 1;
                        let rage = e.hp * 2 <= e.max;
                        let level = f64::from(self.level);
                        if e.action % 2 == 1 {
                            e.vx = e.face * (7. + level * 0.82);
                        } else {
                            let angle = (h.y - e.y + 20.).atan2(-dist);
                            let spread = if self.level >= 4 && rage {
                                2
                            } else if self.level >= 2 || rage {
                                1
                            } else {
                                0
                            };
                            for i in -spread..=spread {
                                let a = angle + f64::from(i) * 0.31;
                                let speed = 235. + level * 20.;
                                fire(e.x, e.y - 55., a.cos() * speed, a.sin() * speed, true);
                            }
                        }
                        e.timer = 107 - u16::from(self.level) * 6 - if rage { 20 } else { 0 };
                    }
                    if e.vx != 0. {
                        e.x = (e.x + e.vx).clamp(self.width - 846., self.width - 160.);
                        e.vx *= 0.983;
                        if self.level == 2 || self.level == 4 {
                            e.y = (420. - ((e.vx.abs() - 5.) * 0.59).sin().max(0.) * 90.).min(420.);
                        }
                        if e.vx.abs() < 5. || e.x <= self.width - 846. || e.x >= self.width - 160. {
                            e.vx = 0.;
                            e.y = 420.;
                        }
                    }
                }
            }
            let (rx, ry) = if boss { (58., 78.) } else { (32., 45.) };
            if (h.x - e.x).abs() < rx && (h.y - e.y).abs() < ry && (boss || e.flash == 0) {
                h.hurt(e.x);
            }
        }
    }

    fn projectiles(&mut self) {
        let h = &mut self.hero;
        self.shots.retain_mut(|s| {
            // A star burst damages each foe only on the frame its wave crosses
            // their centre. A regular sword wave ends on its first impact.
            let old = s.x;
            s.x += s.vx * DT;
            s.y += s.vy * DT;
            s.ttl -= 1;
            if s.friendly {
                for e in &mut self.enemies {
                    if e.hp == 0 || (e.kind == Kind::Boss && !self.battle) {
                        continue;
                    }
                    if s.big {
                        if (old - e.x) * s.vx <= 0.
                            && (s.x - e.x) * s.vx > 0.
                            && (s.y - e.y + 34.).abs() < 145.
                        {
                            e.damage(9);
                        }
                    } else if (s.x - e.x).abs() < 34. && (s.y - e.y + 36.).abs() < 58. {
                        e.damage(2);
                        return false;
                    }
                }
            } else if (h.x - s.x).abs() < if s.big { 32. } else { 25. }
                && (h.y - 33. - s.y).abs() < 39.
            {
                h.hurt(s.x);
                return false;
            }
            s.ttl > 0 && s.y < 570. && s.y > 0.
        });
    }

    fn tick(&mut self) {
        self.ticks += 1;
        self.travel();
        if self.hero.hp > 0 {
            if self.hero.x > self.width - 844. && !self.clear {
                self.battle = true
            }
            self.sword();
            self.monsters();
            self.projectiles();
        }
        if !self.clear && self.enemies.last().is_some_and(|e| e.hp == 0) {
            self.clear = true;
            self.battle = false;
            self.shots.retain(|s| s.friendly);
        }
        self.kills = self.enemies.iter().filter(|m| m.hp == 0).count() as u16;
        if self.hero.hp == 0 {
            self.phase = Phase::Dead
        } else if self.clear && self.hero.x > self.width - 105. {
            self.phase = Phase::Won
        }
    }
}

#[cfg(test)]
#[path = "starfall_tests.rs"]
mod tests;
