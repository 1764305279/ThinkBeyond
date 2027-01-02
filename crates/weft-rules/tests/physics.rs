use weft_rules::{analyze_physics, decode_physics};
use weft_spec::{PhysicsDifficulty, PhysicsParameters, PhysicsPresetRef};

#[test]
fn accepts_short_requests_and_explicit_values_even_when_they_match_defaults() {
    let hoops = PhysicsPresetRef::basketball_default();
    assert_eq!(analyze_physics("打篮球").unwrap(), hoops);
    assert_eq!(
        analyze_physics("做一个30秒的投篮游戏，投进8球过关").unwrap(),
        hoops
    );
    assert_eq!(
        analyze_physics("打台球").unwrap(),
        PhysicsPresetRef::billiards_default()
    );
    let pool = analyze_physics("台球，６０秒内打进３个球").unwrap();
    let PhysicsParameters::Billiards(p) = pool.parameters else {
        panic!()
    };
    assert_eq!((p.time_seconds, p.target_potted), (60, 3));
}

#[test]
fn applies_typed_edits_without_resetting_other_fields() {
    let original = analyze_physics("篮球，限时两分钟，投进十二个球，简单").unwrap();
    let saved = original.clone();
    let next = decode_physics("目标改为８球", &original).unwrap();
    let PhysicsParameters::Basketball(p) = next.parameters else {
        panic!()
    };
    assert_eq!(
        (p.time_seconds, p.shot_count, p.difficulty),
        (120, 8, PhysicsDifficulty::Easy)
    );
    for request in [
        "",
        "目标加2球",
        "改为台球",
        "限时9秒",
        "投进100球",
        "投进5球，增加旋转",
    ] {
        assert!(decode_physics(request, &original).is_err(), "{request}");
    }
    assert_eq!(saved, original);
}

#[test]
fn fails_closed_on_unconsumed_or_conflicting_parameters() {
    for request in [
        "投篮，30秒限时2分钟",
        "台球，进3球目标入袋4球",
        "台球，最多20杆，杆数30",
        "篮球，简单困难",
        "篮球，球数6",
        "台球，投进3球",
        "篮球，目标",
        "台球，困难",
        "篮球，300",
        "打台球，1.5分钟",
        "投篮，限时9999999999999999秒",
        "篮球，进2杆",
        "台球，球数2进3球",
        "篮球，真实重力",
        "做一个森林投篮游戏",
        "羽毛球和台球",
    ] {
        assert!(analyze_physics(request).is_err(), "{request}");
    }
}

#[test]
fn billiards_limits_are_checked_on_the_final_candidate() {
    let old = analyze_physics("台球，球数16，目标入袋15个球，最多击球300杆，限时30分钟").unwrap();
    assert!(decode_physics("目标入袋16个球", &old).is_err());
    assert!(decode_physics("球数15", &old).is_err());
    assert!(decode_physics("球数1，进1球", &old).is_err());
    let next = decode_physics("球数2，进1球，最多1杆，30秒", &old).unwrap();
    let PhysicsParameters::Billiards(p) = next.parameters else {
        panic!()
    };
    assert_eq!(
        (p.ball_count, p.target_potted, p.max_strokes, p.time_seconds),
        (2, 1, 1, 30)
    );
    assert!(decode_physics("球数17", &old).is_err());
}
