use super::*;

fn tick(g: &mut Chick, input: Pilot) {
    g.step(1. / 60., input)
}

#[test]
fn fixed_step_caps_stalls_and_replays_all_three_aircraft() {
    assert!(Chick::new(3, 1).is_none());
    for hull in 0..3 {
        let mut game = Chick::new(hull, 10).unwrap();
        let mut replay = Chick::new(hull, 10).unwrap();
        let forward = Pilot {
            dx: 1.,
            dy: -1.,
            ..Pilot::default()
        };
        for _ in 0..120 {
            tick(&mut game, forward);
            for _ in 0..2 {
                replay.step(1. / 120., forward)
            }
        }
        assert_eq!(game.tick, 120);
        assert_eq!(game.plane.x, 453.);
        assert_eq!(
            serde_json::to_value(&game).unwrap(),
            serde_json::to_value(&replay).unwrap()
        );
        game.step(f64::NAN, forward);
        game.step(-1., forward);
        game.step(9., forward);
        assert_eq!(game.tick, 123);
    }
}

#[test]
fn shield_absorbs_a_volley_then_grants_immunity() {
    let mut g = Chick::new(0, 1).unwrap();
    g.prizes.push(Prize {
        x: 240.,
        y: 663.,
        kind: 2,
        age: 0,
    });
    tick(&mut g, Pilot::default());
    assert!(g.plane.shield);
    for i in 0..3 {
        g.bullets.push(Shot {
            x: 240.,
            y: 664.,
            vx: 0.,
            vy: 0.,
            kind: 0,
            damage: 1,
        });
        tick(&mut g, Pilot::default());
        assert!(!g.plane.shield);
        assert_eq!(g.plane.hp, 5, "hit {i}");
    }
    for _ in 0..102 {
        tick(&mut g, Pilot::default())
    }
    assert_eq!(g.plane.hp, 4);
}

#[test]
fn a_short_press_between_ticks_triggers_just_one_blast() {
    let mut game = Chick::new(0, 2).unwrap();
    game.plane.charge = 100;
    game.step(
        0.005,
        Pilot {
            boom: true,
            ..Pilot::default()
        },
    );
    assert_eq!(game.tick, 0);
    tick(&mut game, Pilot::default());
    assert_eq!(game.plane.charge, 0);
    assert_eq!(game.plane.blast, 82);
    assert_eq!(game.effects[0].kind, "boom");
    assert!(game.bullets.is_empty());
}

#[test]
fn idle_player_loses_and_may_resume_once() {
    let mut g = Chick::new(0, 1).unwrap();
    assert!(!g.revive());
    for _ in 0..2 {
        for _ in 0..12000 {
            if g.phase == Phase::Lost {
                break;
            }
            tick(&mut g, Pilot::default());
        }
        assert_eq!(g.phase, Phase::Lost);
        let before = g.tick;
        tick(&mut g, Pilot::default());
        assert_eq!(g.tick, before);
        if !g.revived {
            assert!(g.revive());
            assert_eq!(g.plane.hp, 3);
            assert_eq!(g.plane.charge, 100);
            assert!(g.bullets.is_empty());
        }
    }
    assert!(!g.revive());
}

#[test]
fn complete_campaign_with_normal_pilot_input() {
    for hull in 0..3 {
        let mut g = Chick::new(hull, 32).unwrap();
        let mut battles = [false; 3];
        let mut deaths = 0;
        for _ in 0..15000 {
            if g.phase == Phase::Won {
                break;
            }
            if g.phase == Phase::Lost {
                deaths += 1;
                if !g.revive() {
                    break;
                }
            }
            let mut x = 240.;
            if let Some(e) = g
                .enemies
                .iter()
                .filter(|e| e.y < 625.)
                .max_by_key(|e| e.y as i32)
            {
                x = e.x;
                if e.kind >= 4 {
                    battles[e.kind as usize - 4] = true;
                    x += (e.age as f64 / 54.).cos() * 53.;
                }
            }
            if let Some(p) = g.prizes.iter().find(|p| p.y > 420. && p.y < 710.) {
                x = p.x
            }
            // Dodge nearby bullets at the player's altitude, steering toward a clear lane.
            let safe_x = (30..455)
                .step_by(12)
                .min_by_key(|v| {
                    let d = *v as f64;
                    let danger = g.bullets.iter().any(|b| {
                        (0..8).any(|t| {
                            near(b.x + b.vx * t as f64 - d, b.y + b.vy * t as f64 - 664., 24.)
                        })
                    });
                    (d - x).abs() as i32
                        + ((d - g.plane.x).abs() * 0.45) as i32
                        + if danger { 300 } else { 0 }
                })
                .unwrap();
            let input = Pilot {
                goal: Some([safe_x as f64, 664.]),
                boom: g.plane.charge == 100,
                ..Pilot::default()
            };
            tick(&mut g, input);
        }
        assert_eq!(
            g.phase,
            Phase::Won,
            "hull {hull}, stage {}, {} deaths, {} kills",
            g.stage,
            deaths,
            g.kills
        );
        assert!(battles.iter().all(|b| *b));
        assert!(g.score >= 30000);
        let t = g.tick;
        tick(&mut g, Pilot::default());
        assert_eq!(t, g.tick);
    }
}
