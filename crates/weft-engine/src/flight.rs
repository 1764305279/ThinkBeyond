//! One shared flight with four interchangeable, first-person work stations.
//! The host sends one frame for all seats. Actions and transfers are pressed
//! edges, while the axes are held. The cabin coordinate increases aft, in m.
use super::{MAX_STEP, Outcome, Random};
use serde::{Deserialize, Serialize};

const GATES: [f64; 2] = [13., 30.];
const OUTAGE: f64 = 17.;
const APPROACH: f64 = 33.;
const RUNWAY: f64 = 41.;
const SEAT: f64 = 4.6;

#[derive(Clone, Copy, Debug, Default, Deserialize, PartialEq)]
#[serde(default, deny_unknown_fields)]
pub struct Control {
    pub x: i8,
    /// Positive pulls the nose up or pushes the trolley aft.
    pub y: i8,
    pub act: bool,
    pub next: bool,
    pub station: Option<u8>,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Station {
    Pilot,
    Cart,
    Service,
    Repair,
}
const STATIONS: [Station; 4] = [
    Station::Pilot,
    Station::Cart,
    Station::Service,
    Station::Repair,
];

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Phase {
    Ready,
    Takeoff,
    Cruise,
    Blackout,
    Approach,
    Runway,
    Landed,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Failure {
    Airframe,
    Power,
    Fuel,
}

#[derive(Clone, Copy, Debug, Serialize, PartialEq)]
pub struct Cart {
    pub z: f64,
    pub speed: f64,
    pub brake: bool,
    pub docked: bool,
    pub serving: bool,
    pub sway: f64,
    pub bounce: f64,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Flight {
    pub roles: Vec<Station>,
    pub phase: Phase,
    pub outcome: Outcome,
    pub failure: Option<Failure>,
    pub time: f64,
    pub route: f64,
    pub fuel: f64,
    pub reserve: f64,
    pub hp: u8,
    pub power: bool,
    pub repaired: bool,
    pub lane: f64,
    pub pitch: f64,
    pub bank: f64,
    pub height: f64,
    pub bump: f64,
    pub cart: Cart,
    pub persona: u8,
    pub order: Option<u8>,
    pub served: u8,
    pub wait: f64,
    pub gates: usize,
    pub avoided: u8,
    pub safe_side: f64,
    pub gate_in: Option<f64>,
    pub can_land: bool,
}

impl Flight {
    pub fn new(players: u8, seed: u32) -> Option<Self> {
        if !(1..=4).contains(&players) {
            return None;
        }
        let mut rng = Random(seed.into());
        Some(Self {
            roles: STATIONS[..players as usize].to_vec(),
            phase: Phase::Ready,
            outcome: Outcome::Running,
            failure: None,
            time: 0.,
            route: 0.,
            fuel: 85.,
            reserve: 35.,
            hp: 3,
            power: true,
            repaired: false,
            lane: 0.,
            pitch: 0.,
            bank: 0.,
            height: 0.,
            bump: 0.,
            cart: Cart {
                z: SEAT,
                speed: 0.,
                brake: true,
                docked: false,
                serving: true,
                sway: 0.,
                bounce: 0.,
            },
            persona: rng.range(0., 3.) as u8,
            order: None,
            served: 0,
            wait: 0.,
            gates: 0,
            avoided: 0,
            safe_side: if rng.range(0., 1.) < 0.5 { -1. } else { 1. },
            gate_in: None,
            can_land: false,
        })
    }

    /// Reject malformed frames atomically. Resolve transfers in seat order
    /// before assigning controls so no station receives two actions.
    pub fn step(&mut self, dt: f64, controls: &[Control]) -> bool {
        if controls.len() != self.roles.len()
            || !dt.is_finite()
            || dt < 0.
            || controls.iter().any(|c| {
                c.station.is_some_and(|s| s > 3)
                    || !(-1..=1).contains(&c.x)
                    || !(-1..=1).contains(&c.y)
            })
        {
            return false;
        }
        if self.outcome != Outcome::Running {
            return true;
        }
        for (i, c) in controls.iter().enumerate() {
            let target = if let Some(s) = c.station {
                STATIONS[s as usize]
            } else if c.next {
                STATIONS[(self.roles[i] as usize + 1) % 4]
            } else {
                continue;
            };
            if let Some(other) = self.roles.iter().position(|role| *role == target) {
                self.roles.swap(i, other);
            } else {
                self.roles[i] = target;
            }
        }
        let mut inputs = [Control::default(); 4];
        for (&role, &control) in self.roles.iter().zip(controls) {
            inputs[role as usize] = control;
        }
        let [pilot, cart, service, repair] = inputs;
        if self.phase == Phase::Ready {
            if !pilot.act {
                return true;
            }
            self.phase = Phase::Takeoff;
        } else if pilot.act && self.can_land {
            self.outcome = Outcome::Won;
            self.phase = Phase::Landed;
            self.height = 0.;
            self.pitch = 0.;
            self.bank = 0.;
            self.can_land = false;
            return true;
        }
        let dt = dt.min(MAX_STEP);
        self.time += dt;
        self.fuel = (self.fuel - dt).max(0.);
        self.bump = (self.bump - dt * 1.2).max(0.);
        if self.power {
            self.route += dt;
            if self.route >= OUTAGE && !self.repaired {
                self.route = OUTAGE;
                self.phase = Phase::Blackout;
                self.power = false;
                self.bump = 1.;
            } else if self.route >= RUNWAY {
                self.phase = Phase::Runway;
            } else if self.route >= APPROACH {
                self.phase = Phase::Approach;
            } else if self.route >= 4. {
                self.phase = Phase::Cruise;
            }
        } else {
            self.reserve = (self.reserve - dt).max(0.);
        }
        self.fly(dt, pilot);
        self.roll_cart(dt, cart);
        if self.hp == 0 {
            self.lose(Failure::Airframe);
        } else if self.reserve <= 0. {
            self.lose(Failure::Power);
        } else if self.fuel <= 0. {
            self.lose(Failure::Fuel);
        }
        if self.outcome == Outcome::Lost {
            return true;
        }

        if self.phase == Phase::Blackout && repair.act && self.cart.docked {
            self.repaired = true;
            self.power = true;
            self.phase = Phase::Cruise;
            self.bump = 0.5;
        }
        if self.order.is_none() && self.route >= 3. && self.served == 0 {
            self.order = Some(0); // Coffee first, even if the lights are out.
        } else if self.order.is_none() && self.served == 1 && self.route >= OUTAGE {
            self.order = Some(1 + self.persona);
        }
        if self.order.is_some() {
            self.wait += dt;
            if service.act && self.cart.serving {
                self.served += 1;
                self.wait = 0.;
                self.order = None;
            }
        }
        self.can_land = self.phase == Phase::Runway
            && self.height <= 90.
            && self.lane.abs() <= 0.24
            && self.bank.abs() <= 5.
            && self.pitch.abs() <= 6.;
        true
    }

    fn lose(&mut self, reason: Failure) {
        self.outcome = Outcome::Lost;
        self.failure = Some(reason);
        self.can_land = false;
    }

    fn fly(&mut self, dt: f64, input: Control) {
        let taking_off = self.phase == Phase::Takeoff;
        let approach = matches!(self.phase, Phase::Approach | Phase::Runway);
        let pitch = if taking_off {
            10.
        } else if !self.power {
            -5.
        } else {
            f64::from(input.y) * 14.
        };
        let bank = if self.power {
            f64::from(input.x) * 22.
        } else {
            0.
        };
        self.pitch += (pitch - self.pitch) * dt * 3.;
        self.bank += (bank - self.bank) * dt * 4.;
        self.lane = (self.lane + self.bank * 0.033 * dt).clamp(-1., 1.);
        if taking_off {
            self.height = 180. * self.route;
        } else if !self.power {
            self.height = (self.height - dt * 6.).max(100.);
        } else if approach {
            // Hold altitude when level. The pilot must initiate descent.
            self.height = (self.height + self.pitch * dt * 10.).clamp(45., 1100.);
        } else {
            self.height = (self.height + (self.pitch * 7. + (720. - self.height) * 0.4) * dt)
                .clamp(300., 1100.);
        }
        self.gate_in = GATES
            .get(self.gates)
            .map(|t| t - self.route)
            .filter(|&t| t <= 10. && self.power);
        if self.gate_in.is_some_and(|t| t <= 0.) {
            if self.lane * self.safe_side >= 0.45 {
                self.avoided += 1;
                self.bump = 0.35;
            } else {
                self.damage();
            }
            self.gates += 1;
            self.gate_in = None;
            self.safe_side *= -1.;
        }
    }

    fn damage(&mut self) {
        self.hp = self.hp.saturating_sub(1);
        self.bump = 1.;
    }

    fn roll_cart(&mut self, dt: f64, input: Control) {
        let c = &mut self.cart;
        if input.act {
            c.brake = !c.brake;
        }
        // Lateral guides constrain the wheels. Suspension and loose items
        // still respond to banking and vertical bumps when parked.
        let shake = self.bump * (self.time * 27.).sin();
        c.sway += (self.bank / 22. + shake * 0.5 - c.sway) * dt * 6.;
        c.bounce = shake.abs() * 0.09;
        let mut hit = false;
        if c.brake {
            c.speed = 0.;
        } else {
            let gravity = 9.81 * self.pitch.to_radians().sin();
            let push = 6. * f64::from(input.y);
            c.speed =
                (c.speed + dt * (gravity + push + shake * 3. - 1.25 * c.speed)).clamp(-4., 4.);
            c.z += dt * c.speed;
            if !(0.0..=8.0).contains(&c.z) {
                hit = c.speed.abs() > 3.2;
                c.z = c.z.clamp(0., 8.);
                c.speed = 0.;
                c.brake = true;
            }
        }
        c.docked = c.brake && c.z <= 0.75;
        c.serving = c.brake && (c.z - SEAT).abs() <= 0.85;
        if hit {
            self.damage();
        }
    }
}
