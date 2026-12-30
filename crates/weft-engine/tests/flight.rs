use weft_engine::{
    Outcome,
    flight::{Control, Failure, Flight, Phase, Station},
};

const ACT: Control = Control { act: true, ..IDLE };
const IDLE: Control = Control {
    x: 0,
    y: 0,
    act: false,
    next: false,
    station: None,
};

fn advance(f: &mut Flight, frames: usize, role: u8, control: Control) {
    let mut inputs = vec![IDLE; f.roles.len()];
    inputs[0] = Control {
        station: Some(role),
        ..control
    };
    for _ in 0..frames {
        assert!(f.step(0.05, &inputs));
    }
}

fn airborne() -> Flight {
    let mut f = Flight::new(1, 42).unwrap();
    advance(&mut f, 1, 0, ACT);
    advance(&mut f, 119, 0, IDLE);
    f
}

#[test]
fn braking_gravity_banking_and_cart_impact() {
    for dir in [-1, 1] {
        let mut f = airborne();
        let lean = Control {
            x: dir,
            y: dir,
            ..IDLE
        };
        advance(&mut f, 22, 0, lean);
        assert_eq!(f.cart.z, 4.6);
        assert!(f.cart.sway * f64::from(dir) > 0.5);
        advance(&mut f, 1, 1, ACT);
        advance(&mut f, 24, 0, lean);
        assert!((f.cart.z - 4.6) * f64::from(dir) > 0.7);
        advance(&mut f, 1, 1, ACT);
        let at = f.cart.z;
        advance(&mut f, 20, 0, lean);
        assert_eq!(f.cart.z, at);
        advance(&mut f, 1, 1, ACT);
        advance(&mut f, 60, 1, Control { y: -dir, ..IDLE });
        assert!(f.cart.brake);
        assert_eq!(f.hp, 2);
    }
}

#[test]
fn wrong_or_missing_seat_cannot_mutate_flight() {
    assert!(Flight::new(0, 0).is_none() && Flight::new(5, 0).is_none());
    let mut f = Flight::new(2, 91).unwrap();
    assert!(!f.step(0.01, &[ACT]));
    assert!(!f.step(
        0.01,
        &[
            ACT,
            Control {
                station: Some(4),
                ..IDLE
            }
        ]
    ));
    assert!(!f.step(f64::NAN, &[ACT, ACT]));
    assert_eq!(f, Flight::new(2, 91).unwrap());
    assert!(f.step(1., &[Control { next: true, ..IDLE }, ACT]));
    assert_eq!(f.roles, [Station::Cart, Station::Pilot]);
    assert_eq!(f.time, 0.06);
}

#[test]
fn emergency_needs_a_stopped_battery_and_a_manual_reset() {
    let mut f = airborne();
    advance(&mut f, 240, 0, ACT);
    assert_eq!(f.phase, Phase::Blackout);
    assert_eq!(f.order, Some(0));
    advance(&mut f, 1, 3, ACT);
    assert!(!f.power);
    advance(&mut f, 1, 2, ACT);
    assert_eq!(f.served, 1);
    advance(&mut f, 740, 3, ACT);
    assert_eq!(f.failure, Some(Failure::Power));
    let end = f.time;
    advance(&mut f, 100, 1, ACT);
    assert_eq!(f.time, end);
    assert_eq!(f.roles, [Station::Repair]);
}

fn landing(players: u8, seed: u32) -> Flight {
    let mut f = Flight::new(players, seed).unwrap();
    advance(&mut f, 1, 0, ACT);
    for _ in 0..1800 {
        if f.outcome != Outcome::Running {
            break;
        }
        let mut key = IDLE;
        let role = if f.order.is_some() && f.cart.serving {
            key.act = true;
            2
        } else if !f.power {
            if f.cart.docked {
                key.act = true;
                3
            } else {
                key.act = f.cart.brake || f.cart.z < 0.7;
                key.y = -1;
                1
            }
        } else {
            if f.gate_in.is_some() && f.lane * f.safe_side < 0.6 {
                key.x = f.safe_side as i8;
            }
            if matches!(f.phase, Phase::Runway | Phase::Approach) {
                if f.lane.abs() > 0.16 {
                    key.x = -f.lane.signum() as i8;
                }
                if f.height > 85. {
                    key.y = -1;
                }
                key.act = true;
            }
            0
        };
        advance(&mut f, 1, role, key);
    }
    assert_eq!(f.outcome, Outcome::Won, "{f:?}");
    assert_eq!((f.hp, f.avoided, f.served), (3, 2, 2));
    assert!(f.repaired);
    f
}

#[test]
fn every_crew_size_can_win_without_damage_with_deterministic_replays() {
    for players in 1..=4 {
        for seed in [0, 1, 41, 777, u32::MAX] {
            assert_eq!(landing(players, seed), landing(players, seed));
        }
    }
}

#[test]
fn runway_is_not_an_automatic_win() {
    let mut f = airborne();
    advance(&mut f, 230, 0, IDLE);
    advance(&mut f, 1, 1, ACT);
    advance(&mut f, 27, 1, Control { y: -1, ..IDLE });
    advance(&mut f, 1, 1, ACT);
    assert!(f.cart.docked);
    advance(&mut f, 1, 3, ACT);
    advance(&mut f, 580, 0, ACT);
    assert_eq!(f.phase, Phase::Runway);
    assert_eq!(f.hp, 1);
    assert!(!f.can_land);
    advance(&mut f, 900, 0, ACT);
    assert_eq!(f.failure, Some(Failure::Fuel));
}
