use super::*;
use crate::starfall_maps::Item;

fn play(level: u8) -> Starfall {
    Starfall::new(level).unwrap()
}

#[test]
fn fixed_step_short_press_and_air_jump() {
    let mut a = play(1);
    let mut b = play(1);
    let run = Keys {
        dx: 1,
        attack: true,
        ..Keys::default()
    };
    for _ in 0..24 {
        a.step(0.05, run);
        for _ in 0..3 {
            b.step(DT, run)
        }
    }
    assert_eq!(
        serde_json::to_string(&a).unwrap(),
        serde_json::to_string(&b).unwrap()
    );
    let jump = Keys {
        jump: true,
        ..Keys::default()
    };
    a.step(DT / 2., jump);
    a.step(DT / 2., Keys::default());
    assert!(a.hero.vy < 0.);
    for _ in 0..19 {
        a.step(DT, Keys::default())
    }
    a.step(DT, jump);
    assert!(a.hero.vy < -650.);
    a.step(DT, Keys::default());
    a.step(DT, jump);
    assert!(a.hero.vy > -650.);
    for _ in 0..60 {
        a.step(DT, jump)
    }
    assert!(a.hero.grounded);
}

#[test]
fn falling_costs_one_life_and_revive_preserves_checkpoint() {
    let mut g = play(2);
    g.hero.x = g.checkpoint;
    g.step(DT, Keys::default());
    assert!(g.lit);
    let x = g.hero.x;
    for hp in (0..LIFE).rev() {
        g.hero.y = 600.;
        g.step(DT, Keys::default());
        assert_eq!(g.hero.hp, hp);
    }
    assert_eq!(g.phase, Phase::Dead);
    let frozen = g.ticks;
    g.step(0.06, Keys::default());
    assert_eq!(frozen, g.ticks);
    assert!(g.revive());
    assert_eq!(g.hero.x, x);
    assert_eq!(g.hero.hp, LIFE);
    assert!(!g.revive());
}

#[test]
fn exit_is_sealed_and_star_burst_consumes_charge_once() {
    let mut g = play(1);
    g.hero.x = g.width - 64.;
    g.hero.energy = 100;
    let input = Keys {
        magic: true,
        ..Keys::default()
    };
    g.step(DT, input);
    assert_eq!(g.phase, Phase::Play);
    assert_eq!(g.hero.energy, 0);
    let boss = g.enemies.last().unwrap().max;
    for _ in 0..40 {
        g.step(DT, input)
    }
    assert_eq!(g.enemies.last().unwrap().hp, boss - 9);
    assert!(g.battle);
}

#[test]
fn five_three_gem_runs_from_inputs_alone() {
    for level in 1..=5 {
        let mut g = play(level);
        let mut next_jump = 0;
        for i in 0..3600 {
            let h = &g.hero;
            let mut dx = 1;
            let mut jump = false;
            let mut magic = false;
            if g.battle {
                let d = g.enemies.last().unwrap().x - h.x;
                dx = if d.abs() > 85. || d * h.face < 0. {
                    d.signum() as i8
                } else {
                    0
                };
                magic = h.energy == 100 && d.abs() < 275. && !g.held.magic;
            } else if !g.clear {
                let gem = g.objects.iter().find(|o| o.kind == Item::Gem);
                let floor = g
                    .platforms
                    .iter()
                    .any(|p| p.x <= h.x + 60. && p.x + p.w >= h.x + 60. && !p.shelf);
                let spikes = g
                    .objects
                    .iter()
                    .any(|o| o.kind == Item::Spikes && (0.0..114.).contains(&(o.x - h.x)));
                if let Some(o) = gem.filter(|o| o.x - h.x < 218.) {
                    if (o.x - h.x).abs() <= 14. {
                        dx = 0
                    } else if h.x > o.x {
                        dx = -1
                    }
                    jump = h.y > o.y + 76. && (h.grounded || h.vy > -174.);
                } else if (!floor || spikes) && h.grounded || !floor && h.vy > 104. {
                    jump = true;
                }
                magic = h.energy == 100
                    && !g.held.magic
                    && g.enemies.iter().any(|e| {
                        e.hp > 0 && e.kind != Kind::Boss && (0.0..280.).contains(&(e.x - h.x))
                    });
            }
            jump &= i >= next_jump;
            if jump {
                next_jump = i + 8
            }
            g.step(
                DT,
                Keys {
                    dx,
                    jump,
                    attack: true,
                    magic,
                },
            );
            if g.phase != Phase::Play {
                break;
            }
        }
        assert_eq!(
            g.phase,
            Phase::Won,
            "level {} x={} y={} hp={} gems={} boss hp={} ticks={}",
            level,
            g.hero.x,
            g.hero.y,
            g.hero.hp,
            g.gems,
            g.enemies.last().unwrap().hp,
            g.ticks
        );
        assert_eq!(g.gems, 3);
        let end = g.ticks;
        g.step(DT, Keys::default());
        assert_eq!(g.ticks, end);
    }
}
