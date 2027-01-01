use super::game::*;
fn press(g: &mut Game, c: u32, i: usize) {
    g.action(c, i, [0., 0.])
}
fn buy(g: &mut Game, i: usize, k: usize) {
    press(g, 1, i);
    press(g, 2, k)
}
fn run(level: usize, choices: &[(usize, usize)]) -> Game {
    let mut g = Game::new(level);
    let mut queue = choices.iter().copied().peekable();
    for _ in 0..6 {
        while let Some(&(i, k)) = queue.peek() {
            let cost = if k == 4 {
                g.towers[i].unwrap().upgrade()
            } else {
                PRICE[k]
            };
            if cost > g.coins {
                break;
            }
            if k == 4 {
                press(&mut g, 1, i);
                press(&mut g, 3, 0);
                press(&mut g, 0, 0)
            } else {
                buy(&mut g, i, k)
            }
            queue.next();
        }
        press(&mut g, 5, 0);
        for _ in 0..4000 {
            g.step();
            if g.phase != Phase::Fight {
                break;
            }
        }
        assert_ne!(g.phase, Phase::Fight);
        if g.finished() {
            break;
        }
    }
    g
}
const PLAN: &[(usize, usize)] = &[
    (1, 0),
    (4, 2),
    (0, 3),
    (5, 1),
    (1, 4),
    (4, 4),
    (1, 4),
    (4, 4),
    (6, 0),
    (6, 4),
    (6, 4),
    (5, 4),
    (0, 4),
    (2, 2),
];
#[test]
fn benchmark_routes() {
    for stage in 0..3 {
        let g = run(stage, PLAN);
        println!(
            "stage {stage} wave {} {:?}, lives {}, kills {}, coins {}, steps {}",
            g.wave, g.phase, g.life, g.killed, g.coins, g.tick
        );
        assert_eq!(g.phase, Phase::Won);
        assert_eq!(g.stars(), 3);
        assert_eq!(format!("{g:?}"), format!("{:?}", run(stage, PLAN)));
    }
}
#[test]
fn loss_is_terminal_and_fresh_start_is_clean() {
    for level in 0..3 {
        let mut g = run(level, &[]);
        assert_eq!(g.phase, Phase::Lost);
        assert_eq!(g.life, 0);
        assert_eq!(g.stars(), 0);
        let end = format!("{g:?}");
        press(&mut g, 5, 0);
        buy(&mut g, 0, 1);
        g.step();
        assert_eq!(end, format!("{g:?}"));
        g = Game::new(level);
        assert_eq!(g.life, 10);
        assert!(g.enemies.is_empty());
    }
}
#[test]
fn sell_refund_pause_and_cooldown() {
    let mut g = Game::new(0);
    buy(&mut g, 0, 2);
    press(&mut g, 1, 0);
    press(&mut g, 3, 0);
    press(&mut g, 3, 0);
    assert_eq!(g.towers[0].unwrap().rank, 2);
    assert_eq!(g.coins, 15);
    press(&mut g, 4, 0);
    press(&mut g, 4, 0);
    assert_eq!(g.coins, 206);
    press(&mut g, 5, 0);
    press(&mut g, 5, 0);
    g.step();
    press(&mut g, 6, 1);
    assert_eq!(g.wave, 1);
    press(&mut g, 8, 0);
    let paused = format!("{g:?}");
    g.step();
    press(&mut g, 5, 0);
    buy(&mut g, 2, 1);
    assert_eq!(paused, format!("{g:?}"));
    press(&mut g, 8, 0);
    g.step();
    press(&mut g, 6, 1);
    assert_eq!(g.freeze, 105);
    assert_eq!(g.enemies[0].d, 64. / 30.);
    press(&mut g, 6, 0);
    g.action(7, 0, [f32::NAN, 50.]);
    assert_eq!(g.skills[0], 0);
    g.action(7, 0, [35., 236.]);
    assert!(g.enemies.is_empty());
    assert_eq!(g.killed, 1);
}
#[test]
fn strike_at_the_last_step_precedes_leak() {
    let mut g = Game::new(0);
    press(&mut g, 5, 0);
    g.step();
    g.pending = 0;
    let goal = g.road.at(g.road.length);
    g.enemies[0].pos = goal;
    g.enemies[0].d = g.road.length - 0.1;
    press(&mut g, 6, 0);
    g.action(7, 0, goal);
    g.step();
    assert_eq!(g.life, 10);
    assert_eq!(g.phase, Phase::Ready);
}
