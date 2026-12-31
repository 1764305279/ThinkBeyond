//! Fixed 60 Hz arcade simulation. Distances are metres along the centreline,
//! with a positive lateral coordinate to the driver's right.
use serde::{Deserialize, Serialize};

const HZ: u32 = 60;
const DT: f32 = 1.0 / HZ as f32;
const GRID: u32 = HZ * 3;
const EDGE: f32 = 7.65; // 9 m half-width minus the body and a little yaw clearance.
const WIDTH: f32 = 2.15;
const GAS: u32 = 1;
const BRAKE: u32 = 2;
const LEFT: u32 = 4;
const RIGHT: u32 = 8;
const DRIFT: u32 = 16;
const NITRO: u32 = 32;

#[derive(Deserialize)]
pub struct Track {
    /// Equal arc-length samples, with no duplicate endpoint.
    pub points: Vec<[f32; 3]>,
    /// [fraction of circuit, lateral offset in metres].
    pub pads: Vec<[f32; 2]>,
}

#[derive(Serialize)]
pub struct Event {
    pub laps: usize,
    pub goal: usize,
    pub unlocked: bool,
    pub cleared: bool,
}

pub fn events(pvp: bool, completed: usize) -> [Event; 3] {
    std::array::from_fn(|stage| Event {
        laps: if !pvp && stage == 2 { 2 } else { 1 },
        goal: if pvp { 1 } else { 3 - stage },
        unlocked: pvp || stage <= completed,
        cleared: !pvp && stage < completed,
    })
}

#[derive(Serialize)]
pub struct Snapshot {
    pub countdown: f32,
    pub time: f32,
    pub laps: usize,
    pub goal: usize,
    pub done: bool,
    pub won: bool,
    pub winner: Option<usize>,
    pub cars: Vec<CarView>,
}

#[derive(Serialize)]
pub struct CarView {
    pub model: usize,
    pub pos: [f32; 3],
    pub yaw: f32,
    pub pitch: f32,
    pub road_yaw: f32,
    pub road_pitch: f32,
    pub speed: f32, // km/h
    pub lap: usize,
    pub rank: usize,
    pub progress: f32,
    pub drift: f32,
    pub nitro: f32,
    pub boost: f32,
    pub hit: f32,
    pub finish: Option<f32>,
}

struct Road {
    track: Track,
    length: f32,
}

impl Road {
    fn new(track: Track) -> Self {
        let p = &track.points;
        let length = p
            .iter()
            .zip(p.iter().cycle().skip(1))
            .map(|(a, b)| {
                ((a[0] - b[0]).powi(2) + (a[1] - b[1]).powi(2) + (a[2] - b[2]).powi(2)).sqrt()
            })
            .sum::<f32>();
        assert!(p.len() >= 3 && length.is_finite() && length > 0.);
        Self { track, length }
    }

    fn sample(&self, distance: f32) -> [f32; 3] {
        let p = &self.track.points;
        let index = (distance / self.length).rem_euclid(1.) * p.len() as f32;
        let a = p[index as usize % p.len()];
        let b = p[(index as usize + 1) % p.len()];
        std::array::from_fn(|i| a[i] + (b[i] - a[i]) * index.fract())
    }

    fn angles(&self, distance: f32, half_span: f32) -> (f32, f32) {
        let a = self.sample(distance - half_span);
        let b = self.sample(distance + half_span);
        let x = b[0] - a[0];
        let z = b[2] - a[2];
        ((-x).atan2(-z), (b[1] - a[1]).atan2((x * x + z * z).sqrt()))
    }

    fn curvature(&self, distance: f32) -> f32 {
        let (before, _) = self.angles(distance - 4., 4.);
        let (after, _) = self.angles(distance + 4., 4.);
        (after - before).sin() / 8.
    }
}

#[derive(Clone, Copy, Default)]
struct Car {
    model: usize,
    distance: f32,
    lane: f32,
    speed: f32,
    lateral: f32,
    slip: f32,
    drift: f32,
    drifting_ticks: u32,
    nitro: f32,
    nitro_held: bool,
    boost: u32,
    hit: u32,
    last_pad: Option<usize>,
    finish: Option<f32>,
}

impl Car {
    fn drive(&mut self, road: &Road, input: u32, bot: Option<(usize, usize)>) {
        let (mut top, accel, steering): (f32, f32, f32) =
            [(58., 19., 12.8), (54., 23., 14.5), (62., 16., 11.5)][self.model];
        self.boost = self.boost.saturating_sub(1);
        self.hit = self.hit.saturating_sub(1);
        let bend = road.curvature(self.distance);
        let outward = (bend * self.speed.powi(2) * 0.12).clamp(-11., 11.);
        let mut turn = ((input & RIGHT != 0) as i32 - (input & LEFT != 0) as i32) as f32;
        if let Some((stage, id)) = bot {
            // Each rival favours a lane but can cross onto a neighbouring pad.
            let mut target =
                [0., 3.9, -4.4, 0.][id] + 1.4 * (self.distance * 0.027 + id as f32 * 2.).sin();
            for [progress, lane] in &road.track.pads {
                let ahead = (progress * road.length - self.distance).rem_euclid(road.length);
                if ahead < 45. && (target - lane).abs() < 4. {
                    target = *lane;
                }
            }
            turn = (((target - self.lane) * 3. - outward) / steering).clamp(-1., 1.);
            top = top.min([51., 54., 57.][stage] - [0., 0., 3., 7.][id]);
        }

        let gas = input & GAS != 0;
        let brake = input & BRAKE != 0;
        let nitro = input & NITRO != 0;
        if nitro && !self.nitro_held && self.nitro >= 1. && (gas || self.speed > 0.) && !brake {
            self.nitro = 0.;
            self.boost += 96;
        }
        self.nitro_held = nitro;
        let fraction = self.distance / road.length;
        let pad = road
            .track
            .pads
            .iter()
            .enumerate()
            .find_map(|(i, [p, lane])| {
                let d = ((fraction - p + 0.5).rem_euclid(1.) - 0.5) * road.length;
                (d.abs() <= 4. && (self.lane - lane).abs() <= 2.5)
                    .then_some(fraction.floor() as usize * road.track.pads.len() + i)
            });
        if pad.is_some() && pad != self.last_pad {
            self.last_pad = pad;
            self.boost = self.boost.max(48);
        }
        let sliding = input & DRIFT != 0 && turn != 0. && self.speed >= 15. && self.hit == 0;
        if sliding {
            self.drifting_ticks += 1;
            self.nitro = (self.nitro + DT / 2.2).min(1.);
        } else {
            if self.drifting_ticks >= 30 && self.hit == 0 && !brake {
                self.boost = self.boost.max(24);
            }
            self.drifting_ticks = 0;
        }
        self.drift += ((if sliding { turn } else { 0. }) - self.drift) * 0.17;
        if self.drift.abs() < 0.001 {
            self.drift = 0.;
        }

        let turbo = self.boost > 0;
        let limit = if turbo {
            top + 19.
        } else if sliding {
            top * 0.95
        } else {
            top
        };
        if brake || !(gas || turbo) {
            self.speed = (self.speed - DT * if brake { 36. } else { 9. }).max(0.);
        } else if self.speed > limit {
            self.speed = (self.speed - DT * 17.).max(limit);
        } else {
            self.speed = (self.speed + DT * if turbo { 43. } else { accel }).min(limit);
        }

        let grip = (self.speed / 22.).min(1.);
        let desired = outward + turn * steering * grip * if sliding { 1.15 } else { 1. };
        self.lateral += (desired - self.lateral) * if sliding { 0.10 } else { 0.16 };
        self.lane += self.lateral * DT;
        if self.lane.abs() > EDGE {
            let side = self.lane.signum();
            self.lane = side * EDGE;
            self.lateral = -side * 10. * grip;
            if self.hit == 0 {
                self.speed *= 0.73;
                self.hit = 30;
                self.boost = 0;
                self.drifting_ticks = 0;
            }
        }
        self.slip += (self.lateral / self.speed.max(26.) - self.slip) * 0.14;
        // Wider lines take longer. The lane term also rewards cutting the apex.
        self.distance += self.speed * DT / (1. + self.lane * bend).clamp(0.82, 1.18);
    }

    fn contact(&mut self, other: &mut Car, length: f32) {
        let gap =
            ((self.distance - other.distance + length / 2.).rem_euclid(length) - length / 2.).abs();
        let delta = self.lane - other.lane;
        if gap >= 4. || delta.abs() >= WIDTH || self.finish.is_some() || other.finish.is_some() {
            return;
        }
        // Resolve side by side so that a stopped car cannot block the road.
        let mid = ((self.lane + other.lane) / 2.).clamp(-EDGE + WIDTH / 2., EDGE - WIDTH / 2.);
        let side = delta.signum();
        self.lane = mid + side * WIDTH / 2.;
        other.lane = mid - side * WIDTH / 2.;
        self.lateral = side * 4.;
        other.lateral = -side * 4.;
        if self.hit == 0 && other.hit == 0 {
            let exchange = (self.speed - other.speed) * 0.10;
            self.speed -= exchange;
            other.speed += exchange;
            self.hit = 12;
            other.hit = 12;
        }
    }

    fn ahead_of(self, other: Self) -> bool {
        match (self.finish, other.finish) {
            (Some(a), Some(b)) => a < b,
            (Some(_), None) => true,
            (None, Some(_)) => false,
            (None, None) => self.distance > other.distance,
        }
    }
}

pub struct Race {
    road: Road,
    stage: usize,
    pvp: bool,
    laps: usize,
    ticks: u32,
    cars: Vec<Car>,
}

impl Race {
    pub fn new(track: Track, stage: usize, pvp: bool, cars: [usize; 2]) -> Self {
        let mut lineup = vec![cars[0], cars[1]];
        if !pvp {
            lineup = vec![cars[0], (cars[0] + 1) % 3, (cars[0] + 2) % 3, cars[0]];
        }
        Self {
            road: Road::new(track),
            stage,
            pvp,
            laps: events(pvp, 0)[stage].laps,
            ticks: 0,
            cars: lineup
                .into_iter()
                .enumerate()
                .map(|(i, model)| Car {
                    model,
                    lane: if pvp {
                        [-2.3, 2.3][i]
                    } else {
                        [-2., 2., -5., 5.][i]
                    },
                    distance: if !pvp && i >= 2 { 6. } else { 0. },
                    nitro: 1.,
                    ..Car::default()
                })
                .collect(),
        }
    }

    pub fn track(&self) -> &Track {
        &self.road.track
    }

    fn done(&self) -> bool {
        self.cars[0].finish.is_some() || (self.pvp && self.cars[1].finish.is_some())
    }

    pub fn step(&mut self, input: [u32; 2]) {
        if self.done() {
            return;
        }
        self.ticks += 1;
        if self.ticks <= GRID {
            return;
        }
        let line = self.road.length * self.laps as f32;
        for (i, car) in self.cars.iter_mut().enumerate() {
            let start = car.distance;
            if i == 0 || self.pvp {
                car.drive(&self.road, input[i], None);
            } else {
                car.drive(&self.road, GAS, Some((self.stage, i)));
            }
            if car.finish.is_none() && car.distance >= line {
                // Both players can cross in one tick. Resolve the order within the tick.
                let fraction = (line - start) / (car.distance - start);
                car.finish = Some(((self.ticks - GRID - 1) as f32 + fraction) * DT);
            }
        }
        for i in 1..self.cars.len() {
            let (others, current) = self.cars.split_at_mut(i);
            for other in others {
                current[0].contact(other, self.road.length);
            }
        }
    }

    pub fn snapshot(&self) -> Snapshot {
        let cars: Vec<_> = self
            .cars
            .iter()
            .map(|car| {
                let road = &self.road;
                let (yaw, pitch) = road.angles(car.distance, 2.);
                let (road_yaw, road_pitch) = road.angles(car.distance, 6.);
                let mut pos = road.sample(car.distance);
                pos[0] += car.lane * yaw.cos();
                pos[2] -= car.lane * yaw.sin();
                let fraction = car.distance / road.length;
                CarView {
                    model: car.model,
                    pos,
                    yaw: yaw - car.slip - 0.37 * car.drift,
                    pitch,
                    road_yaw,
                    road_pitch,
                    speed: car.speed * 3.6,
                    lap: (fraction as usize + 1).min(self.laps),
                    rank: 1 + self
                        .cars
                        .iter()
                        .filter(|rival| rival.ahead_of(*car))
                        .count(),
                    progress: if car.finish.is_some() {
                        1.
                    } else {
                        fraction.fract()
                    },
                    drift: car.drift,
                    nitro: car.nitro,
                    boost: car.boost as f32 * DT,
                    hit: car.hit as f32 * DT,
                    finish: car.finish,
                }
            })
            .collect();
        let mut leaders = cars
            .iter()
            .enumerate()
            .filter(|(_, c)| c.rank == 1 && c.finish.is_some());
        let winner = leaders
            .next()
            .map(|(i, _)| i)
            .filter(|_| leaders.next().is_none());
        let goal = events(self.pvp, 0)[self.stage].goal;
        let done = self.done();
        Snapshot {
            countdown: GRID.saturating_sub(self.ticks) as f32 / HZ as f32,
            time: if done && self.pvp {
                cars[winner.unwrap_or(0)].finish.unwrap()
            } else {
                cars[0]
                    .finish
                    .unwrap_or(self.ticks.saturating_sub(GRID) as f32 * DT)
            },
            laps: self.laps,
            goal,
            done,
            won: done
                && if self.pvp {
                    winner == Some(0)
                } else {
                    cars[0].rank <= goal
                },
            winner,
            cars,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn circuit() -> Track {
        Track {
            points: (0..400)
                .map(|i| {
                    let angle = std::f32::consts::TAU * i as f32 / 400.;
                    [160. * (angle.cos() - 1.), 0., -160. * angle.sin()]
                })
                .collect(),
            pads: vec![],
        }
    }

    fn run(race: &mut Race, ticks: u32, input: [u32; 2]) {
        for _ in 0..ticks {
            race.step(input);
        }
    }

    #[test]
    fn only_solo_events_require_prior_wins() {
        let menu = events(false, 1);
        assert!(menu[0].cleared && menu[1].unlocked && !menu[1].cleared);
        assert!(!menu[2].unlocked);
        assert!(
            events(true, 0)
                .iter()
                .all(|e| e.unlocked && e.laps == 1 && e.goal == 1)
        );
    }

    #[test]
    fn countdown_models_and_independent_inputs() {
        let mut race = Race::new(circuit(), 2, true, [1, 2]);
        let start = race.snapshot();
        assert_eq!((start.countdown, start.laps, start.cars.len()), (3., 1, 2));
        assert!(start.cars[0].pos[0] < 0. && start.cars[1].pos[0] > 0.);
        assert!(start.cars[0].yaw.abs() < 0.001);
        run(&mut race, GRID, [GAS | NITRO, GAS]);
        let go = race.snapshot();
        assert_eq!(
            (go.countdown, go.time, go.cars[0].speed, go.cars[0].nitro),
            (0., 0., 0., 1.)
        );
        run(&mut race, HZ, [GAS, GAS]);
        assert!(race.cars[0].speed > race.cars[1].speed);
        run(&mut race, HZ, [BRAKE, GAS | RIGHT]);
        let view = race.snapshot();
        assert_eq!((view.cars[0].speed, view.cars[1].rank), (0., 1));
        assert!(race.cars[1].lane > 3.);
        assert!(view.cars[1].hit > 0.);
        assert!(race.cars[1].lane <= EDGE);
    }

    #[test]
    fn drift_charges_and_release_gives_a_kick() {
        let mut race = Race::new(circuit(), 0, true, [0, 0]);
        run(&mut race, GRID + 100, [GAS | NITRO, 0]);
        assert_eq!((race.cars[0].boost, race.cars[0].nitro), (0, 0.));
        run(&mut race, 30, [GAS | LEFT | DRIFT, 0]);
        let car = race.cars[0];
        assert!(car.drift < -0.9 && car.nitro > 0.2);
        race.step([GAS, 0]);
        assert!(race.cars[0].speed > car.speed && race.cars[0].boost > 0);
        race.step([GAS | NITRO, 0]);
        assert_eq!(race.cars[0].nitro, car.nitro);
    }

    #[test]
    fn pad_triggers_once_per_pass_and_contact_separates_cars_at_seam() {
        let mut track = circuit();
        track.pads.push([0.5, -2.3]);
        let mut race = Race::new(track, 0, true, [0, 1]);
        race.ticks = GRID;
        race.cars[0].distance = race.road.length / 2.;
        run(&mut race, 2, [GAS, GAS]);
        assert_eq!((race.cars[0].boost, race.cars[1].boost), (47, 0));
        race.cars[0].distance = race.road.length - 1.;
        race.cars[0].lane = race.cars[1].lane;
        race.step([GAS, GAS]);
        assert!((race.cars[0].lane - race.cars[1].lane).abs() >= WIDTH - 0.01);
        assert!(race.cars.iter().all(|car| car.hit > 0));
    }

    #[test]
    fn pvp_resolves_same_tick_by_finish_time_then_freezes() {
        for tie in [false, true] {
            let mut race = Race::new(circuit(), 0, true, [0, 0]);
            race.ticks = GRID;
            for car in &mut race.cars {
                car.distance = race.road.length - 0.5;
                car.lane = 0.;
                car.speed = 40.;
            }
            if !tie {
                race.cars[1].distance += 0.3;
            }
            race.step([GAS, GAS]);
            let view = race.snapshot();
            assert!(view.done && !view.won && view.time < DT);
            assert_eq!(view.winner, (!tie).then_some(1));
            assert_eq!(view.cars[1].finish, Some(view.time));
            run(&mut race, HZ, [GAS, GAS]);
            assert_eq!(race.ticks, GRID + 1);
        }
    }

    #[test]
    fn career_checks_laps_and_qualification_at_the_players_finish() {
        for stage in 0..3 {
            for rank in 1..=4 {
                let mut race = Race::new(circuit(), stage, false, [2, 0]);
                race.ticks = GRID + HZ;
                let laps = [1, 1, 2][stage];
                let player = &mut race.cars[0];
                player.speed = 42.;
                player.distance = race.road.length * laps as f32 - 0.25;
                for rival in &mut race.cars[1..rank] {
                    rival.finish = Some(0.9);
                }
                assert!(!race.snapshot().done);
                race.step([GAS, 0]);
                let view = race.snapshot();
                assert!(view.done);
                assert_eq!(
                    (view.laps, view.goal, view.cars[0].rank),
                    (laps, 3 - stage, rank)
                );
                assert_eq!(view.won, rank <= 3 - stage);
            }
        }
    }

    #[test]
    fn same_inputs_replay_to_the_same_result_at_different_render_rates() {
        let replay = |interval| {
            let mut race = Race::new(circuit(), 0, false, [0, 0]);
            for tick in 0..HZ * 50 {
                let input = if tick % 100 < 20 { GAS | LEFT } else { GAS };
                race.step([input, 0]);
                if tick % interval == 0 {
                    let _ = race.snapshot();
                }
            }
            let view = race.snapshot();
            assert!(view.done && view.won);
            serde_json::to_string(&view).unwrap()
        };
        let expected = replay(1);
        assert_eq!(expected, replay(2));
        assert_eq!(expected, replay(6));
    }
}
