use weft_rules::{
    FieldSource::{Explicit, Recommended},
    FieldSources, analyze_creation, decode,
};
use weft_spec::{GameSpec, Item, Mode, Theme};

#[test]
fn same_forest_candidate_distinguishes_a_recommended_timer_from_an_explicit_one() {
    let forest = analyze_creation("森林", None).unwrap();
    let timed = analyze_creation("森林，45 秒", None).unwrap();
    let expected = GameSpec {
        theme: Theme::Wood,
        ..GameSpec::default()
    };
    assert_eq!(forest.candidate, expected);
    assert_eq!(timed.candidate, expected);
    assert_eq!(timed.candidate.time, 45);
    assert_eq!(
        forest.sources,
        FieldSources {
            theme: Explicit,
            mode: Recommended,
            time: Recommended,
            target: Recommended,
            lives: Recommended,
            speed: Recommended,
            item: Recommended,
        }
    );
    assert_eq!(
        timed.sources,
        FieldSources {
            time: Explicit,
            ..forest.sources
        }
    );
    for prompt in ["森林", "森林，45 秒"] {
        assert_eq!(
            decode(prompt, &GameSpec::default(), None).unwrap(),
            expected
        );
    }
}

#[test]
fn spelling_out_defaults_is_still_an_explicit_choice() {
    let full = analyze_creation("云海，四十五秒，收集１０颗星星，3 条命，标准速度", None).unwrap();
    assert_eq!(full.candidate, GameSpec::default());
    assert_eq!(
        full.sources,
        FieldSources {
            theme: Explicit,
            mode: Explicit,
            time: Explicit,
            target: Explicit,
            lives: Explicit,
            speed: Explicit,
            item: Explicit,
        }
    );
}

#[test]
fn parameter_edits_do_not_imply_a_game_mode() {
    let timed = analyze_creation("森林，限时 60", None).unwrap();
    assert_eq!(timed.candidate.time, 60);
    assert_eq!(timed.sources.time, Explicit);
    assert_eq!(timed.sources.mode, Recommended);
    assert_eq!(timed.sources.target, Recommended);
    let goal = analyze_creation(
        "我想做一个森林游戏，目标改为 10，生命值设为 3，速度慢一点",
        None,
    )
    .unwrap();
    assert_eq!(goal.sources.mode, Recommended);
    assert_eq!(goal.sources.time, Recommended);
    assert_eq!(goal.sources.target, Explicit);
    assert_eq!(goal.sources.lives, Explicit);
    assert_eq!(goal.sources.speed, Explicit);
    assert_eq!(goal.candidate.speed, 1);
}

#[test]
fn keep_requested_actions_and_parameters_independent_of_the_scenery() {
    let tap = analyze_creation("森林里点击 12 只萤火虫，限时 30 秒", None).unwrap();
    assert_eq!(
        tap.candidate,
        GameSpec {
            theme: Theme::Wood,
            mode: Mode::Tap,
            time: 30,
            target: 12,
            item: Item::Light,
            ..GameSpec::default()
        }
    );
    assert_eq!(tap.sources.mode, Explicit);
    assert_eq!(tap.sources.target, Explicit);
    assert_eq!(tap.sources.item, Explicit);
    assert_eq!(tap.sources.time, Explicit);
    assert_eq!(tap.sources.lives, Recommended);
    assert_eq!(tap.sources.speed, Recommended);

    let avoid = analyze_creation("森林，坚持 30 秒", None).unwrap();
    assert_eq!(avoid.candidate.mode, Mode::Avoid);
    assert_eq!(avoid.sources.mode, Explicit);
    assert_eq!(avoid.sources.time, Explicit);
    assert_eq!(avoid.sources.target, Recommended);
}

#[test]
fn an_item_can_suggest_but_never_override_a_scene() {
    let inferred = analyze_creation("点击萤火虫", None).unwrap();
    assert_eq!(inferred.candidate.theme, Theme::Wood);
    assert_eq!(inferred.sources.theme, Recommended);
    assert_eq!(inferred.sources.item, Explicit);
    let sky = analyze_creation("云海，点击萤火虫", None).unwrap();
    assert_eq!(sky.candidate.theme, Theme::Sky);
    assert_eq!(sky.sources.theme, Explicit);
}

#[test]
fn manual_selection_is_explicit_and_conflicts_do_not_silently_override_text() {
    for mode in [Mode::Collect, Mode::Avoid, Mode::Tap] {
        let result = analyze_creation("森林，45 秒", Some(mode)).unwrap();
        assert_eq!(result.candidate.mode, mode);
        assert_eq!(result.sources.mode, Explicit);
        assert_eq!(result.sources.time, Explicit);
    }
    let selected = analyze_creation("", Some(Mode::Tap)).unwrap();
    assert_eq!(selected.candidate.mode, Mode::Tap);
    assert_eq!(selected.sources.mode, Explicit);
    assert!(analyze_creation("🎬", Some(Mode::Tap)).is_err());
    assert!(analyze_creation("森林，目标 12", Some(Mode::Avoid)).is_err());
    let prompt = "森林，收集 12 颗星星";
    assert!(analyze_creation(prompt, Some(Mode::Avoid)).is_err());
    assert!(analyze_creation(prompt, Some(Mode::Collect)).is_ok());
    // The legacy selector still has priority for direct edits.
    let legacy = decode(prompt, &GameSpec::default(), Some(Mode::Avoid)).unwrap();
    assert_eq!(legacy.mode, Mode::Avoid);
    assert_eq!(legacy.target, 12);
}

#[test]
fn only_a_recommended_goal_can_shrink_to_fit_the_requested_time() {
    let short = analyze_creation("森林，10 秒，点击萤火虫", None).unwrap();
    let exact = analyze_creation("森林，10 秒点击 9 只萤火虫", None).unwrap();
    assert_eq!(short.candidate, exact.candidate);
    assert_eq!(short.candidate.time, 10);
    assert_eq!(short.candidate.target, 9);
    assert_eq!(short.sources.target, Recommended);
    assert_eq!(exact.sources.target, Explicit);
    assert!(decode("森林，10 秒，点击萤火虫", &GameSpec::default(), None).is_err());
}

#[test]
fn invalid_input_does_not_fall_back_to_a_recommendation() {
    for prompt in [
        "森林，10 秒点击 10 只萤火虫",
        "森林，10 秒点击 12 只萤火虫",
        "森林，9 秒",
        "森林，121 秒",
        "森林，0 条命",
        "森林，联网点击萤火虫",
        "森林，双人闯关",
        "   ",
    ] {
        assert!(analyze_creation(prompt, None).is_err(), "{prompt}");
    }
}
