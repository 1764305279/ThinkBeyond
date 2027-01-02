//! The offline 3D vocabulary is intentionally small. Reject unconsumed text
//! before returning a candidate revision.
use crate::text::is_numeral;
use weft_spec::{
    CountAction, EntityKind, ModelRef, Scene3dSpec, SceneRule, SpatialEntity, SpatialMode,
    TapAction, Theme,
};

fn model(id: &str) -> ModelRef {
    ModelRef {
        id: id.into(),
        version: 1,
    }
}

pub fn default_effects(island: bool) -> weft_spec::SpatialEffects {
    use weft_spec::{SpatialEffect, SpatialEffects, SpatialStyle::*};
    let fx = |style, asset: &str| {
        Some(SpatialEffect {
            style,
            asset: asset.into(),
        })
    };
    let (interact, unlock) = if island {
        (
            fx(Helix, "fx-ps-level-up-pillar"),
            fx(Fountain, "fx-ps-water-splash"),
        )
    } else {
        (
            fx(Nova, "fx-ps-coin-pickup-glint"),
            fx(Orbit, "fx-ps-teleport-warp"),
        )
    };
    SpatialEffects {
        version: 1,
        interact,
        unlock,
    }
}

pub fn preset(island: bool) -> Scene3dSpec {
    let mut cfg = Scene3dSpec {
        fx3d: Some(Box::new(default_effects(island))),
        version: 3,
        mode: SpatialMode::Scene3d,
        theme: if island { Theme::Sea } else { Theme::Wood },
        time: 30,
        stage: model("stage"),
        actor: model("actor"),
        marker: model("marker"),
        wall: None,
        secondary: None,
        entities: vec![],
        rules: vec![],
        behaviors: None,
    };
    let (item, kind, action, exit, goal) = if island {
        (
            "beacon",
            EntityKind::Beacon,
            TapAction::Light,
            "boat",
            EntityKind::Boat,
        )
    } else {
        (
            "key",
            EntityKind::Key,
            TapAction::Take,
            "door",
            EntityKind::Door,
        )
    };
    let points: &[(i32, i32)] = if island {
        &[(-40, -20), (40, 25)]
    } else {
        &[(-40, -20), (0, -8), (40, 25)]
    };
    for (index, &(x, z)) in points.iter().enumerate() {
        let id = format!("{item}-{}", index + 1);
        cfg.rules.push(SceneRule::Tap {
            source: id.clone(),
            action,
        });
        cfg.entities.push(SpatialEntity {
            components: None,
            id,
            kind,
            model: model(item),
            x,
            z,
            visible: true,
            enabled: true,
        });
    }
    cfg.entities.push(SpatialEntity {
        components: None,
        id: exit.into(),
        kind: goal,
        model: model(exit),
        x: 40,
        z: -20,
        visible: !island,
        enabled: false,
    });
    cfg.rules.push(SceneRule::Count {
        value: points.len() as i32,
        target: exit.into(),
        action: CountAction::Activate,
    });
    cfg.rules.push(SceneRule::Tap {
        source: exit.into(),
        action: TapAction::Win,
    });
    cfg
}

const HELP: &str = "三维场景未应用这条描述。可输入「3D 密室」「3D 灯塔救援」，已有场景可用「目标改为 1 个，限时 45 秒」。";

fn digit(s: &str) -> Result<i32, &'static str> {
    match s {
        "一" => Ok(1),
        "二" | "两" => Ok(2),
        "三" => Ok(3),
        "四" => Ok(4),
        "五" => Ok(5),
        "六" => Ok(6),
        "七" => Ok(7),
        "八" => Ok(8),
        "九" => Ok(9),
        _ => Err(HELP),
    }
}

// Parse the entire quantity. Bounds depend on the scene and are checked by the engine.
fn number(s: &str) -> Result<i32, &'static str> {
    if s.bytes().all(|c| c.is_ascii_digit()) {
        return s.parse().map_err(|_| HELP);
    }
    let (hundred, rest) = match s.strip_prefix("一百") {
        Some("") => return Ok(100),
        Some(rest) if rest.starts_with('零') => return Ok(100 + digit(&rest['零'.len_utf8()..])?),
        Some(rest) if rest.starts_with(['一', '二']) && rest.contains('十') => (100, rest),
        Some(_) => return Err(HELP),
        None => (0, s),
    };
    let Some((tens, ones)) = rest.split_once('十') else {
        return digit(rest);
    };
    let tens = if tens.is_empty() { 1 } else { digit(tens)? };
    let ones = if ones.is_empty() { 0 } else { digit(ones)? };
    Ok(hundred + tens * 10 + ones)
}

fn edit_count(cfg: &mut Scene3dSpec, text: &str) -> Result<(), &'static str> {
    let text = text.strip_prefix(['把', '将']).unwrap_or(text);
    let rest = ["目标数量", "达标数量", "目标"]
        .iter()
        .find_map(|label| text.strip_prefix(label))
        .unwrap_or(text);
    let raw = ["改成", "改为", "设为", "调整为", "设置为"]
        .iter()
        .find_map(|verb| rest.strip_prefix(verb))
        .ok_or(HELP)?;
    let suffix = raw.trim_start_matches(is_numeral);
    let amount = number(&raw[..raw.len() - suffix.len()])?;
    let kind = match suffix {
        "" | "个" => None,
        "把" | "把钥匙" => Some(EntityKind::Key),
        "座" | "座灯塔" => Some(EntityKind::Beacon),
        _ => return Err(HELP),
    };
    let Some(SceneRule::Count { value, target, .. }) = cfg
        .rules
        .iter_mut()
        .find(|r| matches!(r, SceneRule::Count { .. }))
    else {
        return Err(HELP);
    };
    // A replacement mesh never changes what an object represents.
    if let Some(kind) = kind
        && cfg
            .entities
            .iter()
            .any(|e| e.id != *target && e.kind != kind)
    {
        return Err(
            "量词与场景目标不符，整条描述未应用。钥匙用「把」，灯塔用「座」，也可用「个」。",
        );
    }
    *value = amount;
    Ok(())
}

fn normalize(text: &str) -> Result<String, &'static str> {
    let mut q = String::with_capacity(text.len());
    let mut separated = false;
    for c in text.chars() {
        if c.is_whitespace() || "，。,！!、；;".contains(c) {
            separated = true;
            continue;
        }
        if separated && is_numeral(c) && q.ends_with(is_numeral) {
            return Err(HELP);
        }
        separated = false;
        q.push(c);
    }
    Ok(q.replace("三维", "3D").replace("3d", "3D"))
}

pub fn decode(text: &str, base: Option<&Scene3dSpec>) -> Result<Scene3dSpec, String> {
    let mut q = normalize(text)?;
    let mut time = None;
    if let Some(end) = q.find('秒') {
        let start = q[..end].trim_end_matches(is_numeral).len();
        time = Some(number(&q[start..end])?);
        let mut before = &q[..start];
        for prefix in [
            "限时改为",
            "时间改为",
            "限时改成",
            "时间改成",
            "限时",
            "时间",
            "时长",
        ] {
            if let Some(s) = before.strip_suffix(prefix) {
                before = s;
                break;
            }
        }
        let after = &q[end + '秒'.len_utf8()..];
        let after = after.strip_prefix('内').unwrap_or(after);
        if base.is_some() && !before.is_empty() && !after.is_empty() {
            return Err(HELP.into());
        }
        q = format!("{before}{after}");
    }
    let mut cfg = if let Some(old) = base {
        let mut next = old.clone();
        if !q.is_empty() {
            edit_count(&mut next, &q)?;
        } else if time.is_none() {
            return Err(HELP.into());
        }
        next
    } else {
        let phrase = ["做一个", "创建一个", "生成一个", "做个", "制作一个"]
            .iter()
            .find_map(|p| q.strip_prefix(p))
            .unwrap_or(&q);
        let phrase = phrase.strip_suffix("游戏").unwrap_or(phrase);
        match phrase {
            "3D密室"
            | "3D钥匙密室"
            | "3D密室逃脱"
            | "3D密室找齐三把钥匙开门逃出去"
            | "3D密室集齐三把钥匙开门"
            | "3D密室收集三把钥匙开门"
            | "3D集齐三把钥匙开门" => preset(false),
            "3D灯塔救援"
            | "3D海岛救援"
            | "3D点亮两座灯塔后出现救援船"
            | "3D灯塔救援点亮两座灯塔后出现救援船" => preset(true),
            _ => return Err(HELP.into()),
        }
    };
    if let Some(t) = time {
        cfg.time = t;
    }
    Ok(cfg)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn count_units_must_describe_the_existing_tasks() {
        let room = preset(false);
        let island = preset(true);
        for (cfg, bad) in [
            (&room, "目标改为两座"),
            (&island, "限时60秒，目标改为一把"),
            (&room, "目标改为一座灯塔"),
            (&island, "目标改为一把钥匙"),
            (&room, "目标改为两把钥匙并添加怪物"),
            (&room, "限时1，5秒"),
            (&room, "限时十十秒"),
            (&room, "限时二十三十秒"),
            (&room, "限时三十秒，限时四十秒"),
            (&room, "目标改为1个，目标改为2个"),
        ] {
            assert!(decode(bad, Some(cfg)).is_err(), "{bad}");
        }
        assert_eq!(room, preset(false));
        assert_eq!(island, preset(true));
    }

    #[test]
    fn natural_remix_keeps_placement_models_and_original_rules() {
        let mut room = preset(false);
        room.entities[0].model = model("starlight");
        room.entities[0].x = -39;
        let mut expected = room.clone();
        expected.time = 45;
        let SceneRule::Count { value, .. } = &mut expected.rules[3] else {
            unreachable!()
        };
        *value = 2;
        for prompt in [
            "把目标改成两把钥匙，限时四十五秒",
            "限时45秒，目标改为2把",
            "将达标数量设为两个，时间改为45秒",
        ] {
            assert_eq!(decode(prompt, Some(&room)).unwrap(), expected);
        }
        assert_eq!(room.time, 30);
        assert_eq!(room.rules, preset(false).rules);
        let island = preset(true);
        let edited = decode("限时一百二十秒，目标改为一座灯塔", Some(&island)).unwrap();
        assert_eq!(edited.time, 120);
        assert!(matches!(edited.rules[2], SceneRule::Count { value: 1, .. }));
        assert_eq!(decode("3D密室，限时十五秒", None).unwrap().time, 15);
    }

    #[test]
    fn edits_preserve_legacy_and_partly_disabled_effects() {
        let mut room = preset(false);
        room.fx3d = None;
        assert_eq!(decode("目标改为两把", Some(&room)).unwrap().fx3d, None);
        let mut island = preset(true);
        island.fx3d.as_mut().unwrap().interact = None;
        assert_eq!(
            decode("限时 45 秒", Some(&island)).unwrap().fx3d,
            island.fx3d
        );
        assert!(decode("限时 45 秒再加怪物", Some(&island)).is_err());
        assert_eq!(island.time, 30);
    }

    #[test]
    fn chinese_creation_and_non_destructive_edits() {
        let room = decode("做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去", None).unwrap();
        assert_eq!(room, preset(false));
        assert_eq!(
            decode("三维点亮两座灯塔后出现救援船，限时三十秒", None).unwrap(),
            preset(true)
        );
        let child = decode("限时 60 秒，目标改为两把", Some(&room)).unwrap();
        assert_eq!(child.time, 60);
        assert!(matches!(child.rules[3], SceneRule::Count { value: 2, .. }));
        for bad in [
            "上帝视角3D探索",
            "3D密室加怪物",
            "3D密室1.5秒",
            "联机3D密室",
            "3D密室20秒30秒",
        ] {
            assert!(decode(bad, None).is_err());
        }
        for bad in [
            "目标改成两把并加怪物",
            "目标改为1.5个",
            "时间改为30秒双人",
            "目标改成两把钥匙再加时",
        ] {
            assert!(decode(bad, Some(&room)).is_err());
        }
        assert_eq!(room, preset(false));
    }
}
