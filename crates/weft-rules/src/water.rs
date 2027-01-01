use super::{contains, text};
use weft_spec::{Theme, WaterSpec};

const WATER: &[&str] = &[
    "挖土",
    "挖沙",
    "引水",
    "导水",
    "把水引到",
    "小水獭",
    "水獭",
    "泡温泉",
    "泡澡",
    "洗澡",
    "小鳄鱼爱洗澡",
];
const PHRASING: &[&str] = &[
    "，",
    "。",
    "、",
    "；",
    ",",
    ";",
    "！",
    "!",
    "《",
    "》",
    "请",
    "帮我",
    "给我",
    "加入",
    "做",
    "设计",
    "制作",
    "生成",
    "创建",
    "一个",
    "一款",
    "小游戏",
    "游戏",
    "益智",
    "闯关",
    "帮",
    "让",
    "浴池",
    "温泉池",
    "到",
    "在",
    "中",
    "里",
    "的",
    "把",
    "将",
    "场景",
    "主题",
    "背景",
    "改成",
    "换成",
    "改为",
    "设为",
    "每关",
    "内",
    "开始",
    "从",
    "并",
];
const THEMES: &[(Theme, &[&str])] = &[
    (Theme::Wood, &["森林", "树林"]),
    (Theme::Neon, &["霓虹城市", "霓虹"]),
    (Theme::Sea, &["深海", "海底"]),
    (Theme::Sky, &["云海", "天空"]),
];
const HELP: &str = "部分要求无法识别，整条描述未应用。试试“挖土引水，从第 2 关开始，每关 60 秒，接满 30 滴水”或“换成森林”。";

fn take(q: &mut &str, words: &[&str]) -> bool {
    if let Some(rest) = words.iter().find_map(|word| q.strip_prefix(word)) {
        *q = rest;
        true
    } else {
        false
    }
}

fn number(q: &mut &str) -> Result<i32, String> {
    let rest = q.trim_start_matches(text::is_numeral);
    let digits = &q[..q.len() - rest.len()];
    *q = rest;
    if digits.is_empty() || digits.contains(|ch: char| ch.is_ascii_digit()) {
        return digits.parse().map_err(|_| HELP.into());
    }
    // Water levels allow a longer timer than the classic templates.
    let (base, tail) = digits
        .strip_prefix("一百")
        .map_or((0, digits), |s| (100, s));
    Ok(base + text::chinese_integer(tail.trim_start_matches('零')))
}

/// Return None only when the caller should continue with another template.
/// Consume the entire request before creating a revision, including on remix.
pub fn decode_water(
    prompt: &str,
    old: Option<&WaterSpec>,
    forced: bool,
) -> Result<Option<WaterSpec>, String> {
    decode_water_with_seed(prompt, old, forced, None)
}

/// The host supplies entropy only at creation/edit time. A saved spec never
/// needs the host seed again, even when jumping straight to another level.
pub fn decode_water_with_seed(
    prompt: &str,
    old: Option<&WaterSpec>,
    forced: bool,
    random_seed: Option<u32>,
) -> Result<Option<WaterSpec>, String> {
    let folded = text::fold(prompt);
    let mut q = folded.as_str();
    let requested = contains(q, WATER);
    if !requested && old.is_none() && !forced {
        return Ok(None);
    }
    let (mut theme, mut level, mut time, mut target) = (None, None, None, None);
    let (mut random, mut fixed, mut seed) = (false, false, None);
    while !q.is_empty() {
        if take(
            &mut q,
            &[
                "随机生成地形",
                "随机地形",
                "程序化地形",
                "换个地形",
                "换一张地形",
            ],
        ) {
            if fixed || random {
                return Err(HELP.into());
            }
            random = true;
            continue;
        }
        if take(
            &mut q,
            &["恢复固定地形", "恢复原版地形", "固定地形", "原版地形"],
        ) {
            if fixed || random || seed.is_some() {
                return Err(HELP.into());
            }
            fixed = true;
            continue;
        }
        if take(&mut q, &["地形种子", "种子"]) {
            if fixed || seed.is_some() {
                return Err(HELP.into());
            }
            take(&mut q, &["设为", "改为", "为"]);
            let rest = q.trim_start_matches(|c: char| c.is_ascii_digit());
            seed = Some(
                q[..q.len() - rest.len()]
                    .parse::<u32>()
                    .map_err(|_| "地形种子请填写 0 至 4294967295 的整数。")?,
            );
            q = rest;
            continue;
        }
        if take(&mut q, WATER) || take(&mut q, PHRASING) {
            continue;
        }
        if let Some(&(scene, _)) = THEMES.iter().find(|(_, words)| take(&mut q, words)) {
            if theme.replace(scene).is_some() {
                return Err(HELP.into());
            }
            continue;
        }
        if take(&mut q, &["第"]) {
            let start = number(&mut q)?;
            if !take(&mut q, &["关"]) || level.replace(start).is_some() {
                return Err(HELP.into());
            }
            continue;
        }

        let timer = take(&mut q, &["限时", "时间", "时长"]);
        let drops = !timer && take(&mut q, &["目标数量", "目标", "接满", "接住", "收集", "接"]);
        if timer || drops {
            take(&mut q, &["设为", "改为", "改成", "设置为", "调整为", "为"]);
        }
        let mut value = number(&mut q)?;
        let field = if !drops && take(&mut q, &["分钟"]) {
            value = value.saturating_mul(60);
            &mut time
        } else if !drops && (take(&mut q, &["秒", "s"]) || timer) {
            &mut time
        } else if !timer && (take(&mut q, &["滴水", "滴"]) || drops) {
            &mut target
        } else {
            return Err(HELP.into());
        };
        if field.replace(value).is_some() {
            return Err(HELP.into());
        }
    }
    if !requested
        && !fixed
        && !random
        && seed.is_none()
        && theme.is_none()
        && level.is_none()
        && time.is_none()
        && target.is_none()
    {
        return Err(HELP.into());
    }
    let base = old.copied().unwrap_or_default();
    base.validate()?;
    let terrain_seed = if fixed {
        None
    } else if seed.is_some() {
        seed
    } else if random {
        let value = random_seed.ok_or("请指定地形种子，例如「随机地形，种子 42」。")?;
        Some(if Some(value) == base.terrain_seed {
            value.wrapping_add(1)
        } else {
            value
        })
    } else {
        base.terrain_seed
    };
    let cfg = WaterSpec {
        version: if terrain_seed.is_some() { 2 } else { 1 },
        terrain_seed,
        theme: theme.unwrap_or(base.theme),
        level: level.unwrap_or(base.level),
        time: time.unwrap_or(base.time),
        target: target.unwrap_or(base.target),
        ..base
    };
    cfg.validate()?;
    Ok(Some(cfg))
}
