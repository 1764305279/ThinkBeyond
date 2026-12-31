//! Bubble Island. Positions are tile centres on a 13 by 9 board. The host
//! supplies one direction and one press per player, never collision results.
use super::{EPS, Game, Outcome, Point, Random};
use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use weft_spec::{GameSpec, Theme};

const W: usize = 13;
const SIZE: usize = W * 9;
const FUSE: f64 = 1.95;
const SPRAY: f64 = 0.38;
const WALL: u8 = 1;
const BOX: u8 = 2;
const DIRECTIONS: [u8; 4] = [1, 2, 3, 4];

/// 0 idle, 1 east, 2 south, 3 west, 4 north. A missing second input means CPU.
#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Input {
    pub dir: u8,
    pub drop: bool,
}

fn neighbor(p: usize, dir: u8) -> Option<usize> {
    match dir {
        1 if p % W < W - 1 => Some(p + 1),
        2 if p + W < SIZE => Some(p + W),
        3 if !p.is_multiple_of(W) => Some(p - 1),
        4 if p >= W => Some(p - W),
        _ => None,
    }
}

fn distance(a: usize, b: usize) -> usize {
    (a % W).abs_diff(b % W) + (a / W).abs_diff(b / W)
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct Swimmer {
    pub x: f64,
    pub y: f64,
    pub dir: u8,
    pub hp: i32,
    pub capacity: u8,
    pub reach: u8,
    pub boots: u8,
    pub trap: f64,
    pub inv: f64,
    #[serde(skip)]
    dest: usize,
    #[serde(skip)]
    cooldown: f64,
}

impl Swimmer {
    fn new(tile: usize, hp: i32, dir: u8) -> Self {
        Self {
            x: (tile % W) as f64,
            y: (tile / W) as f64,
            dir,
            hp,
            capacity: 2,
            reach: 2,
            boots: 0,
            trap: 0.,
            inv: 0.,
            dest: tile,
            cooldown: 0.,
        }
    }
    fn tile(&self) -> usize {
        self.x.round() as usize + W * self.y.round() as usize
    }
    fn centered(&self) -> bool {
        self.x == (self.dest % W) as f64 && self.y == (self.dest / W) as f64
    }
    fn walk(&mut self, step: f64) {
        let dx = (self.dest % W) as f64 - self.x;
        let dy = (self.dest / W) as f64 - self.y;
        self.x += dx.clamp(-step, step);
        self.y += dy.clamp(-step, step);
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
pub struct Bubble {
    pub at: usize,
    pub owner: usize,
    pub reach: u8,
    pub fuse: f64,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Spray {
    pub at: usize,
    pub ttl: f64,
    pub broken: bool,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct Arena {
    /// 0 sand, 1 permanent reef, 2 wooden crate, 3 extra bubble, 4 longer spray, 5 boots.
    pub tiles: Vec<u8>,
    pub players: [Swimmer; 2],
    pub bubbles: Vec<Bubble>,
    pub spray: Vec<Spray>,
    #[serde(skip)]
    drops: [u8; SIZE],
    #[serde(skip)]
    think: f64,
}

impl Arena {
    pub(super) fn new(spec: GameSpec, rng: &mut Random) -> Self {
        let mut tiles = vec![0; SIZE];
        let mut drops = [0; SIZE];
        // Rotate the same half-map and loot by 180 degrees. All routes open
        // up after clearing crates. Keep both exits and the first turn free.
        for i in 0..=SIZE / 2 {
            let (x, y) = (i % W, i / W);
            let reef = match spec.theme {
                Theme::Sky | Theme::Hellas | Theme::Orbit => x % 2 == 1 && y % 2 == 1,
                Theme::Sea | Theme::Aurora | Theme::Egypt => {
                    y % 2 == 1 && (x % 4 == 1 || x % 4 == 3) && (x != 5 || y != 3)
                }
                Theme::Wood | Theme::Palace | Theme::Gothic => {
                    x % 2 == 1 && y % 2 == 1 && !(x == 3 && y == 1)
                }
                Theme::Neon | Theme::Modern | Theme::Ink => {
                    x % 2 == 1 && y % 2 == 1 && !(x == 9 && y == 3)
                }
            };
            let boxes: &[&str] = match spec.theme {
                Theme::Sky | Theme::Hellas | Theme::Orbit => &[
                    "...x.x.x..x..",
                    "....x...x....",
                    "..x..x.x..x.x",
                    "..x...x...x..",
                    "x.xx.....xx.x",
                ],
                Theme::Sea | Theme::Aurora | Theme::Egypt => &[
                    "..x.x...x.x..",
                    "..x...x...x..",
                    "....x..x.x...",
                    "x...x...x...x",
                    "..x..x.x..x..",
                ],
                Theme::Wood | Theme::Palace | Theme::Gothic => &[
                    "...x..x..x...",
                    "..xxx...x....",
                    "x...x..x..x.x",
                    "..x...x...x..",
                    "x..xx...xx..x",
                ],
                Theme::Neon | Theme::Modern | Theme::Ink => &[
                    "...x.x.x.x...",
                    "..x...x...x..",
                    ".x..x...xx..x",
                    "....x.....x..",
                    "x.x...x...x.x",
                ],
            };
            let tile = if reef {
                WALL
            } else if boxes[y].as_bytes()[x] == b'x' {
                BOX
            } else {
                0
            };
            let prize = if tile == BOX && rng.range(0., 1.) < 0.72 {
                rng.range(3., 6.) as u8
            } else {
                0
            };
            for at in [i, SIZE - 1 - i] {
                tiles[at] = tile;
                drops[at] = prize;
            }
        }
        Self {
            tiles,
            drops,
            players: [
                Swimmer::new(0, spec.lives, 1),
                Swimmer::new(SIZE - 1, spec.lives, 3),
            ],
            bubbles: vec![],
            spray: vec![],
            think: 0.75,
        }
    }

    fn open(&self, at: usize) -> bool {
        !matches!(self.tiles[at], WALL | BOX) && !self.bubbles.iter().any(|b| b.at == at)
    }

    fn trace(&self, at: usize, reach: u8, mut visit: impl FnMut(usize)) {
        visit(at);
        for dir in DIRECTIONS {
            let mut p = at;
            for _ in 0..reach {
                let Some(next) = neighbor(p, dir) else { break };
                if self.tiles[next] == WALL {
                    break;
                }
                visit(next);
                if self.tiles[next] == BOX {
                    break;
                }
                p = next;
            }
        }
    }

    fn place(&mut self, i: usize) {
        let actor = &self.players[i];
        let at = actor.tile();
        if !self.open(at)
            || actor.cooldown > 0.
            || self.bubbles.iter().filter(|b| b.owner == i).count() >= usize::from(actor.capacity)
        {
            return;
        }
        self.bubbles.push(Bubble {
            at,
            owner: i,
            reach: actor.reach,
            fuse: FUSE,
        });
        self.players[i].cooldown = 0.22;
    }

    fn burst(&mut self, dt: f64) {
        self.spray.retain_mut(|s| {
            s.ttl -= dt;
            s.ttl > EPS
        });
        for b in &mut self.bubbles {
            b.fuse -= dt;
        }
        // A chain sees a single consistent set of blockers, regardless of
        // which bubble was placed first. Loot appears after the whole chain.
        let mut wet = [false; SIZE];
        for s in &self.spray {
            wet[s.at] = true;
        }
        let mut fresh = [false; SIZE];
        while let Some(i) = self.bubbles.iter().position(|b| b.fuse <= EPS || wet[b.at]) {
            let b = self.bubbles.swap_remove(i);
            self.trace(b.at, b.reach, |p| {
                wet[p] = true;
                fresh[p] = true;
            });
        }
        self.spray.retain(|s| !fresh[s.at]);
        for (at, &hit) in fresh.iter().enumerate() {
            if hit {
                let broken = self.tiles[at] == BOX;
                if broken {
                    self.tiles[at] = self.drops[at];
                }
                self.spray.push(Spray {
                    at,
                    ttl: SPRAY,
                    broken,
                });
            }
        }
        for a in &mut self.players {
            if a.inv <= EPS && wet[a.tile()] {
                a.hp -= 1;
                a.inv = 2.35;
                a.trap = 1.1;
                a.dest = a.tile();
                a.x = (a.dest % W) as f64;
                a.y = (a.dest / W) as f64;
            }
        }
    }

    // Search walkable cells, crossing a future spray only when there's
    // enough time to leave it. Never walk through crates or active bubbles.
    fn routes(&self, start: usize, danger: &[f64; SIZE], pace: f64) -> Vec<(usize, u8, usize)> {
        let mut seen = [false; SIZE];
        let mut queue = VecDeque::from([(start, 0, 0)]);
        let mut paths = Vec::new();
        seen[start] = true;
        while let Some((p, first, n)) = queue.pop_front() {
            paths.push((p, first, n));
            for dir in DIRECTIONS {
                let Some(q) = neighbor(p, dir) else { continue };
                if seen[q] || !self.open(q) || danger[q] < (n + 2) as f64 / pace {
                    continue;
                }
                seen[q] = true;
                queue.push_back((q, if n == 0 { dir } else { first }, n + 1));
            }
        }
        paths
    }

    fn computer(&mut self, pace: f64, rng: &mut Random) -> Input {
        let me = &self.players[1];
        let p = me.tile();
        if !me.centered() || self.think > 0. || me.trap > 0. {
            return Input::default();
        }
        let rival = self.players[0].tile();
        let mut danger = [f64::INFINITY; SIZE];
        for s in &self.spray {
            danger[s.at] = 0.;
        }
        for b in &self.bubbles {
            self.trace(b.at, b.reach, |q| danger[q] = danger[q].min(b.fuse));
        }
        let paths = self.routes(p, &danger, pace);
        if danger[p].is_finite() {
            // Sometimes react late. The computer has the same fuse, speed
            // and collision rules as the human and can be boxed in.
            let escape = paths.iter().find(|(q, _, _)| danger[*q].is_infinite());
            let dir = escape.or_else(|| paths.get(1)).map_or(0, |v| v.1);
            return Input { dir, drop: false };
        }
        let mut aim = false;
        let mut crate_near = false;
        let mut after = danger;
        self.trace(p, me.reach, |q| {
            crate_near |= self.tiles[q] == BOX;
            aim |= q == rival;
            after[q] = FUSE;
        });
        let can_attack = aim && self.players[0].inv < 1.;
        if (can_attack || (crate_near && distance(p, rival) > 2))
            && !self.bubbles.iter().any(|b| b.owner == 1)
            && self
                .routes(p, &after, pace)
                .iter()
                .any(|(q, _, n)| after[*q].is_infinite() && (*n as f64) / pace < FUSE - 0.35)
        {
            self.think = rng.range(0.12, 0.35);
            return Input { drop: true, dir: 0 };
        }
        // Prefer nearby boosts, clear a path to the opponent, then pursue.
        let mut best = f64::INFINITY;
        let mut dir = 0;
        for (q, first, n) in paths {
            if !danger[q].is_infinite() {
                continue;
            }
            let pickup = if self.tiles[q] >= 3 && n <= 5 { 5. } else { 0. };
            let cost = distance(q, rival) as f64 + 0.32 * n as f64 - pickup + rng.range(0., 0.3);
            if cost < best {
                best = cost;
                dir = first;
            }
        }
        self.think = rng.range(0.18, 0.36);
        Input { dir, drop: false }
    }

    fn advance(&mut self, i: usize, command: Input, base: f64, dt: f64) {
        let a = &mut self.players[i];
        a.inv = (a.inv - dt).max(0.);
        a.cooldown = (a.cooldown - dt).max(0.);
        if a.trap > 0. {
            a.trap = (a.trap - dt - if command.drop { 0.32 } else { 0. }).max(0.);
            return;
        }
        if command.drop {
            self.place(i);
        }
        let a = &self.players[i];
        if a.centered()
            && let Some(q) = neighbor(a.tile(), command.dir)
            && self.open(q)
        {
            self.players[i].dest = q;
            self.players[i].dir = command.dir;
        }
        let a = &mut self.players[i];
        a.walk(dt * (base + f64::from(a.boots) * 0.65));
        let tile = a.tile();
        match self.tiles[tile] {
            3 => a.capacity = (a.capacity + 1).min(4),
            4 => a.reach = (a.reach + 1).min(6),
            5 => a.boots = (a.boots + 1).min(3),
            _ => return,
        }
        self.tiles[tile] = 0;
    }
}

impl Game {
    pub fn step_bubble(&mut self, dt: f64, first: Input, second: Option<Input>) {
        if self.arena.is_none() {
            return;
        }
        let Some(dt) = self.begin_step(dt) else {
            return;
        };
        let arena = self.arena.as_mut().unwrap();
        let pace = 3.3 + 0.7 * f64::from(self.spec.speed);
        arena.think -= dt;
        let other = second.unwrap_or_else(|| arena.computer(pace, &mut self.rng));
        arena.advance(0, first, pace, dt);
        arena.advance(1, other, pace, dt);
        arena.burst(dt);
        let [a, b] = &arena.players;
        self.hp = a.hp;
        self.inv = a.inv;
        self.count = self.spec.lives - b.hp;
        self.player = Point { x: a.x, y: a.y };
        let deadline = f64::from(self.spec.time);
        if self.time + EPS >= deadline {
            self.time = deadline;
        }
        if a.hp == 0 || b.hp == 0 || self.time >= deadline {
            self.outcome = match a.hp.cmp(&b.hp) {
                std::cmp::Ordering::Greater => Outcome::Won,
                std::cmp::Ordering::Less => Outcome::Lost,
                std::cmp::Ordering::Equal => Outcome::Draw,
            };
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::Mode;

    fn game() -> Game {
        Game::new(
            GameSpec {
                mode: Mode::Bubble,
                time: 90,
                ..GameSpec::default()
            },
            12,
        )
    }

    #[test]
    fn chain_reaction_stops_at_first_crate_and_does_not_cross_a_reef() {
        let mut g = game();
        let a = g.arena.as_mut().unwrap();
        a.tiles.fill(0);
        a.tiles[4] = BOX;
        a.tiles[W + 2] = WALL;
        a.drops[4] = 5;
        for (at, fuse) in [(0, 0.01), (2, FUSE), (5, FUSE)] {
            a.bubbles.push(Bubble {
                at,
                owner: 0,
                reach: 4,
                fuse,
            });
        }
        a.burst(0.02);
        assert_eq!(a.bubbles.len(), 1);
        assert_eq!(a.bubbles[0].at, 5);
        assert_eq!(a.tiles[4], 5);
        assert!(!a.spray.iter().any(|s| s.at == W + 2 || s.at == 2 * W + 2));
        assert_eq!(a.players[0].hp, 2);
        let trapped = a.players[0].trap;
        a.advance(0, Input { dir: 1, drop: true }, 5., 0.05);
        assert!(a.players[0].trap < trapped - 0.3);
        assert_eq!(a.players[0].x, 0.);
        a.burst(0.05);
        assert_eq!(a.players[0].hp, 2);
    }

    #[test]
    fn final_frame_and_simultaneous_elimination() {
        for (health, outcome) in [
            ([1, 1], Outcome::Draw),
            ([2, 1], Outcome::Won),
            ([1, 2], Outcome::Lost),
        ] {
            let mut g = game();
            let a = g.arena.as_mut().unwrap();
            for (i, hp) in health.into_iter().enumerate() {
                a.players[i].hp = hp;
                a.place(i);
                a.bubbles[i].fuse = 0.02;
            }
            g.time = 89.98;
            g.step_bubble(0.06, Input::default(), Some(Input::default()));
            assert_eq!(g.snapshot().outcome, outcome);
            assert_eq!(g.snapshot().time, 90.);
            let before = serde_json::to_string(&g.snapshot()).unwrap();
            g.step_bubble(0.01, Input { dir: 2, drop: true }, None);
            assert_eq!(before, serde_json::to_string(&g.snapshot()).unwrap());
        }
    }

    #[test]
    fn walk_off_but_not_back_onto_bubble_and_collect_prizes() {
        let mut g = game();
        let a = g.arena.as_mut().unwrap();
        a.tiles[1] = 3;
        a.tiles[2] = 4;
        a.tiles[3] = 5;
        a.advance(0, Input { dir: 1, drop: true }, 5., 0.2);
        a.advance(
            0,
            Input {
                dir: 3,
                drop: false,
            },
            5.,
            0.2,
        );
        assert_eq!(a.players[0].tile(), 1);
        assert_eq!(a.bubbles.len(), 1);
        for _ in 0..2 {
            a.advance(
                0,
                Input {
                    dir: 1,
                    drop: false,
                },
                5.,
                0.2,
            );
        }
        let p = &a.players[0];
        assert_eq!((p.capacity, p.reach, p.boots), (3, 3, 1));
        assert_eq!(&a.tiles[1..4], &[0, 0, 0]);
    }

    #[test]
    fn fair_maps_and_computer_can_reach_an_idle_player() {
        for theme in [Theme::Sky, Theme::Wood, Theme::Sea, Theme::Neon] {
            let mut victories = 0;
            for seed in 0..6 {
                let mut g = Game::new(
                    GameSpec {
                        mode: Mode::Bubble,
                        theme,
                        time: 90,
                        ..GameSpec::default()
                    },
                    seed,
                );
                let a = g.arena.as_ref().unwrap();
                for i in 0..SIZE {
                    assert_eq!(a.tiles[i], a.tiles[SIZE - 1 - i]);
                    assert_eq!(a.drops[i], a.drops[SIZE - 1 - i]);
                }
                assert!(a.open(1) && a.open(W));
                for _ in 0..1800 {
                    g.step_bubble(0.05, Input::default(), None);
                    if g.snapshot().outcome != Outcome::Running {
                        break;
                    }
                }
                if g.snapshot().outcome == Outcome::Lost {
                    victories += 1
                }
            }
            assert!(victories >= 5, "{theme:?} computer won {victories} of 6");
        }
    }
}
