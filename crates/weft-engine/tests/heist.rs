use weft_engine::Outcome;
use weft_engine::heist::{Command, Heist, Kind, Kind::*, LEVELS};

fn use_at(g: &mut Heist, kind: Kind, x: i32) {
    let index = g
        .spots
        .iter()
        .position(|s| s.kind == kind && s.x == x)
        .unwrap();
    g.command(Command::Use { index });
}

fn visit(g: &mut Heist, kind: Kind, x: i32) {
    use_at(g, kind, x);
    for _ in 0..550 {
        if g.goal.is_none() {
            return;
        }
        g.step(1);
    }
    panic!(
        "Level {} stuck at {} heading to {kind:?} {x} at tick {}",
        g.level, g.x, g.tick
    )
}

fn replay(level: u8) -> String {
    let g = &mut Heist::new(level).unwrap();
    match level {
        1 => {
            visit(g, Ladder, 300);
            visit(g, Bell, 1170);
            visit(g, Food, 995);
            visit(g, Duck, 730);
            visit(g, Exit, 1155);
        }
        2 => {
            visit(g, Key, 110);
            visit(g, Duck, 1150);
            visit(g, Bell, 770);
            visit(g, Food, 1150);
            visit(g, Exit, 85);
        }
        3 => {
            visit(g, Bell, 210);
            visit(g, Crank, 740);
            visit(g, Duck, 816);
            visit(g, Food, 145);
            visit(g, Exit, 1180);
        }
        4 => {
            visit(g, Bell, 1160);
            visit(g, Key, 765);
            visit(g, Duck, 112);
            visit(g, Food, 1100);
            g.step(220);
            visit(g, Bell, 1160);
            visit(g, Exit, 980);
        }
        5 => {
            visit(g, Basket, 390);
            g.step(230);
            g.step(145);
            visit(g, Duck, 586);
            visit(g, Basket, 756);
            g.step(151);
            visit(g, Crank, 1155);
            visit(g, Key, 1150);
            visit(g, Food, 134);
            visit(g, Exit, 396);
        }
        6 => {
            visit(g, Bell, 254);
            visit(g, Key, 646);
            visit(g, Ladder, 1060);
            visit(g, Bell, 1200);
            visit(g, Duck, 908);
            visit(g, Food, 215);
            visit(g, Ladder, 1060);
            visit(g, Bell, 254);
            visit(g, Exit, 83);
        }
        _ => unreachable!(),
    }
    assert_eq!(g.outcome, Outcome::Won, "level {level}, {g:?}");
    assert_eq!(g.stars, 3, "level {level}, {g:?}");
    let tick = g.tick;
    g.step(120);
    assert_eq!(g.tick, tick);
    serde_json::to_string(g).unwrap()
}

#[test]
fn all_six_can_be_completed_unseen_with_the_bonus() {
    assert!(Heist::new(0).is_none() && Heist::new(7).is_none());
    for level in 1..=LEVELS {
        assert_eq!(replay(level), replay(level));
    }
}

#[test]
fn guards_catch_a_stationary_mouse_and_stop_the_clock() {
    let g = &mut Heist::new(1).unwrap();
    visit(g, Ladder, 300);
    g.command(Command::Walk { x: 716, lane: 1 });
    g.step(255);
    g.step(255);
    assert_eq!(g.outcome, Outcome::Lost);
    let tick = g.tick;
    use_at(g, Bell, 1170);
    g.step(1);
    assert_eq!(g.event, "caught");
    assert_eq!(g.tick, tick);
}

#[test]
fn requirements_apply_to_walking_and_auto_routes() {
    let g = &mut Heist::new(3).unwrap();
    use_at(g, Food, 145);
    assert_eq!(g.event, "gap");
    assert!(g.goal.is_none());
    let g = &mut Heist::new(2).unwrap();
    visit(g, Exit, 85);
    assert_eq!(g.event, "hungry");
    visit(g, Bell, 770);
    visit(g, Food, 1150);
    assert_eq!(g.event, "locked");
    assert!(!g.food);
    let g = &mut Heist::new(4).unwrap();
    use_at(g, Bell, 1160);
    assert!(!g.open);
    g.step(120);
    assert!(g.open);
}

#[test]
fn hidden_is_safe_and_commands_can_queue_during_a_climb() {
    let g = &mut Heist::new(1).unwrap();
    g.command(Command::Use { index: usize::MAX });
    g.command(Command::Walk {
        x: i32::MIN,
        lane: 3,
    });
    assert!(g.goal.is_none());
    use_at(g, Ladder, 300);
    g.step(65);
    assert!(g.climb > 0);
    visit(g, Basket, 495);
    g.step(255);
    g.step(255);
    assert!(g.hidden && g.clean);
    use_at(g, Basket, 495);
    assert!(!g.hidden);
    g.step(0);
    let tick = g.tick;
    g.step(0);
    assert_eq!(tick, g.tick);
}
