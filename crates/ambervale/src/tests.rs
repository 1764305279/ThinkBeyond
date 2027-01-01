use super::*;
fn walk_to(g: &mut Game, p: P, t: Option<Target>) {
    g.fx.started = true;
    g.travel(p, t);
    for _ in 0..1600 {
        if g.fx.route.is_empty() && g.fx.arrive.is_none() {
            break;
        }
        g.tick(P::default(), false)
    }
    assert!(g.p.d(p) < 44., "stopped at {:?}, expected {:?}", g.p, p)
}
#[test]
fn destinations_and_save() {
    let mut g = Game::new();
    g.peaceful = true;
    for p in DEST {
        walk_to(&mut g, p, None)
    }
    let json = serde_json::to_string(&g).unwrap();
    let restored: Game = serde_json::from_str(&json).unwrap();
    assert!(restored.ok());
    assert_eq!(restored.p, g.p);
    assert_eq!(restored.day, g.day);
    let mut bad = restored;
    bad.plots[0].seed = Some(99);
    assert!(!bad.ok());
}
#[test]
fn garden_rain_and_orders() {
    let mut g = Game::new();
    for i in [0, 5, 9] {
        walk_to(&mut g, g_plot(i), Some(Target::Farm(i)))
    }
    assert_eq!((g.quests, g.harvest, g.bag[3]), (1, 3, 3));
    g.use_target(Target::Farm(9));
    g.use_target(Target::Farm(9));
    g.advance(GROW[0]);
    assert!(g.plots[9].ripe());
    walk_to(&mut g, SHOP, Some(Target::Object(1)));
    let gold = g.gold;
    g.command(73);
    g.command(73);
    assert_eq!(g.gold, gold + 75);
    g.command(0);
    g.advance(DAY - g.time);
    g.advance(DAY);
    assert!(g.rain() && !g.sold);
    assert!(g.plots[3].wet);
}
fn g_plot(i: usize) -> P {
    Game::new().plots[i].p
}
#[test]
fn campaign_and_postgame() {
    let mut g = Game::new();
    g.peaceful = true;
    for i in [0, 5, 9] {
        walk_to(&mut g, g_plot(i), Some(Target::Farm(i)))
    }
    let rock = g
        .objs
        .iter()
        .position(|o| o.kind == Kind::Rock && o.p.zone() == 3 && o.p.0 < 535.)
        .unwrap();
    let p = g.objs[rock].p;
    walk_to(&mut g, p, Some(Target::Object(rock)));
    assert!(g.bag[7] >= 3);
    for i in [0, 1, 2] {
        let p = g.mobs[i].p;
        walk_to(&mut g, p, None);
        for _ in 0..100 {
            g.tick(P::default(), true);
            if !g.mobs[i].alive() {
                break;
            }
        }
    }
    assert!(g.level > 1);
    assert_eq!(g.quests, 2);
    walk_to(&mut g, BEACON, Some(Target::Object(2)));
    assert_eq!(g.quests, 3);
    walk_to(&mut g, DEN, None);
    for _ in 0..520 {
        if g.hp < 60 {
            g.eat(11)
        }
        g.tick(P::default(), true);
        if g.quests == 4 {
            break;
        }
    }
    assert_eq!(g.quests, 4);
    walk_to(&mut g, HOME, Some(Target::Object(0)));
    assert_eq!(g.quests, 5);
    assert_eq!(g.fx.menu, 8);
    g.command(0);
    let p = g.p;
    g.tick(P(0., 1.), false);
    assert_ne!(p, g.p);
}
#[test]
fn fishing_and_revival() {
    let mut g = Game::new();
    g.fx.started = true;
    g.p = P(160., 0.);
    g.tool = 5;
    g.use_tool();
    assert!(g.fx.fishing > 0);
    for _ in 0..91 {
        g.tick(P::default(), false)
    }
    g.reel();
    assert_eq!(g.bag[10], 1);
    g.hp = 1;
    g.p = g.mobs[0].p;
    for _ in 0..16 {
        g.tick(P::default(), false)
    }
    assert_eq!(g.p, SPAWN);
    assert_eq!(g.bag[10], 1);
    g.fx.menu = 1;
    let time = g.time;
    g.tick(P(1., 0.), true);
    assert_eq!(g.time, time);
}
