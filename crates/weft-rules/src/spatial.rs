use crate::text;
use weft_spec::{Pack, Scene3dSpec};

const HELP: &str = "3D 模板支持钥匙密室或灯塔救援。可改限时和目标，例如“30 秒内找齐三把钥匙开门”。";

/// Parse only covered phrases. An unsupported clause must never partially overwrite a draft.
pub fn decode_spatial(input: &str, old: Option<&Scene3dSpec>) -> Result<Scene3dSpec, String> {
    let folded = text::fold(input).replace("3d", "").replace("三维", "");
    let mut rest = folded.as_str();
    let mut pack = None;
    let mut time = None;
    let mut target = None;
    while !rest.is_empty() {
        if let Some(after) = [
            "做一个",
            "制作一个",
            "创建一个",
            "开发一个",
            "生成一个",
            "我想要",
            "游戏",
            "场景",
            "冒险",
            "探索",
            "限时",
            "时间",
            "时长",
            "目标",
            "改成",
            "改为",
            "设为",
            "调整为",
            "把目标",
            "将目标",
            "数量",
            "倒计时",
            "需要",
            "只需",
            "在",
            "内",
            "就",
            "可以",
            "并",
            "后",
            "再",
            "，",
            ",",
            "。",
            "！",
            "、",
            "：",
            ":",
            "亮起",
            "出现",
            "获救",
            "获胜",
            "通关",
            "逃出去",
            "逃出",
            "离开",
            "做",
            "制作",
            "一个",
            "的",
            "把",
            "将",
            "为",
        ]
        .into_iter()
        .find_map(|w| rest.strip_prefix(w))
        {
            rest = after;
            continue;
        }
        let mut found = None;
        for (kind, words) in [
            (
                Pack::Ruins1,
                &[
                    "钥匙",
                    "密室",
                    "遗迹",
                    "打开大门",
                    "打开门",
                    "门就打开",
                    "开门",
                    "找齐",
                    "收集",
                    "拿到",
                    "寻找",
                    "找到",
                    "拾取",
                    "拿齐",
                    "拿",
                    "捡起",
                ][..],
            ),
            (
                Pack::Coast1,
                &[
                    "灯塔",
                    "救援船",
                    "救援",
                    "海岛",
                    "海岸",
                    "登船",
                    "登上",
                    "点亮",
                    "激活",
                ][..],
            ),
        ] {
            if let Some(after) = words.iter().find_map(|w| rest.strip_prefix(w)) {
                found = Some((kind, after));
                break;
            }
        }
        if let Some((kind, after)) = found {
            if pack.replace(kind).is_some_and(|p| p != kind) {
                return Err(HELP.into());
            }
            rest = after;
            continue;
        }
        let tail = rest.trim_start_matches(text::is_numeral);
        let raw = &rest[..rest.len() - tail.len()];
        if raw.is_empty() {
            return Err(HELP.into());
        }
        let n = if raw.chars().all(|c| c.is_ascii_digit()) {
            raw.parse::<i32>().map_err(|_| HELP)?
        } else if raw.chars().any(|c| c.is_ascii_digit()) {
            return Err(HELP.into());
        } else {
            text::chinese_integer(raw)
        };
        if let Some(after) = tail.strip_prefix("秒") {
            if time.replace(n).is_some() {
                return Err(HELP.into());
            }
            rest = after;
        } else if let Some(after) = tail.strip_prefix(['把', '座', '个']) {
            if target.replace(n).is_some() {
                return Err(HELP.into());
            }
            rest = after;
        } else {
            return Err(HELP.into());
        }
    }
    if pack.is_none() && time.is_none() && target.is_none() {
        return Err(HELP.into());
    }
    let kind = pack.or(old.map(|s| s.pack)).ok_or(HELP)?;
    if old.is_some_and(|s| s.pack != kind) {
        return Err("请从首页新建另一种 3D 关卡，当前草稿已保留。".into());
    }
    let mut cfg = old.cloned().unwrap_or_else(|| Scene3dSpec::preset(kind));
    if let Some(n) = time {
        cfg.time = n
    }
    if let Some(n) = target {
        cfg.target = n
    }
    if !(10..=120).contains(&cfg.time) {
        return Err("限时需要在 10 到 120 秒之间。".into());
    }
    if !(1..cfg.objects.len() as i32).contains(&cfg.target) {
        return Err(format!(
            "当前关卡的目标应在 1 到 {} 之间。",
            cfg.objects.len().saturating_sub(1)
        ));
    }
    Ok(cfg)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn explicit_prompt_and_atomic_edits() {
        let mut a =
            decode_spatial("做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去", None).unwrap();
        assert_eq!((a.pack, a.time, a.target), (Pack::Ruins1, 30, 3));
        a.objects[0].at.x = -3.25;
        let b = decode_spatial("把目标改成两把，限时四十秒", Some(&a)).unwrap();
        assert_eq!((b.time, b.target), (40, 2));
        assert_eq!(b.objects, a.objects);
        for bad in [
            "3D射击",
            "30秒和怪物战斗",
            "两座灯塔",
            "加一个敌人",
            "拿四把钥匙",
            "0秒",
            "-1把",
            "目标",
            "30秒改为40秒",
            "只需两把钥匙并联网",
        ] {
            assert!(decode_spatial(bad, Some(&a)).is_err(), "{bad}");
        }
        assert_eq!(
            decode_spatial("3D 两座灯塔亮起后出现救援船", None).unwrap(),
            Scene3dSpec::preset(Pack::Coast1)
        );
    }
}
