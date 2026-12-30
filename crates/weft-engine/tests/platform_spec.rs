use serde_json::json;
use weft_spec::{GameSpec, MAX_STAGES, Mode};

#[test]
fn seven_fields_survive_old_and_new_releases() {
    for (key, mode) in [
        ("collect", Mode::Collect),
        ("avoid", Mode::Avoid),
        ("tap", Mode::Tap),
        ("jump", Mode::Jump),
        ("traps", Mode::Traps),
        ("duo", Mode::Duo),
    ] {
        let target = if mode.is_platform() { MAX_STAGES } else { 10 };
        let saved = json!({
            "theme":"sky","mode":key,"time":45,"target":target,"lives":3,"speed":2,"item":"star"
        });
        let spec: GameSpec = serde_json::from_value(saved.clone()).unwrap();
        assert_eq!(spec.mode, mode);
        assert_eq!(json!(spec), saved);
        if mode == Mode::Collect {
            assert_eq!(spec, GameSpec::default());
        }
    }
}
