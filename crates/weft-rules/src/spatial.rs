//! The offline 3D vocabulary is intentionally small. Reject unconsumed text
//! before returning a candidate revision.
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

const HELP: &str =
    "三维场景未应用这条描述。可输入「3D 密室」「3D 灯塔救援」，或在已有场景中修改目标数量、限时。";
fn number(text: &str) -> Result<i32, String> {
    match text {
        "一" => Ok(1),
        "两" | "二" => Ok(2),
        "三" => Ok(3),
        "十" => Ok(10),
        "二十" => Ok(20),
        "三十" => Ok(30),
        "四十" => Ok(40),
        "六十" => Ok(60),
        "九十" => Ok(90),
        _ if !text.is_empty() && text.bytes().all(|c| c.is_ascii_digit()) => {
            text.parse().map_err(|_| HELP.into())
        }
        _ => Err(HELP.into()),
    }
}

pub fn decode(text: &str, base: Option<&Scene3dSpec>) -> Result<Scene3dSpec, String> {
    let mut q = text
        .replace([' ', '，', '。', ',', '！', '!', '、', '\n', '\t'], "")
        .replace("三维", "3D")
        .replace("3d", "3D");
    let mut time = None;
    if let Some(end) = q.find('秒') {
        let start = q[..end]
            .trim_end_matches(|c: char| c.is_ascii_digit() || "一二三四五六七八九十".contains(c))
            .len();
        time = Some(number(&q[start..end])?);
        let mut before = &q[..start];
        for prefix in ["限时改为", "时间改为", "限时改成", "限时", "时间", "时长"]
        {
            if let Some(s) = before.strip_suffix(prefix) {
                before = s;
                break;
            }
        }
        q = format!(
            "{}{}",
            before,
            q[end + '秒'.len_utf8()..].trim_start_matches('内')
        );
    }
    let mut cfg = if let Some(old) = base {
        let mut next = old.clone();
        if !q.is_empty() {
            let raw = [
                "目标改为",
                "目标改成",
                "目标数量改为",
                "目标设为",
                "改成",
                "改为",
            ]
            .iter()
            .find_map(|p| q.strip_prefix(p))
            .ok_or(HELP)?;
            let digits = raw.trim_end_matches(['个', '把', '座']);
            let amount = number(digits)?;
            if !matches!(&raw[digits.len()..], "" | "个" | "把" | "座") {
                return Err(HELP.into());
            }
            let Some(SceneRule::Count { value, .. }) = next
                .rules
                .iter_mut()
                .find(|r| matches!(r, SceneRule::Count { .. }))
            else {
                return Err(HELP.into());
            };
            *value = amount;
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
