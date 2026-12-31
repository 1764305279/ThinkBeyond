//! Intent parsing for the local Chinese templates. No DOM, clock or network state.
mod coverage;
mod numbers;
mod platform;
pub mod spatial;
mod text;

use weft_spec::{GameSpec, Item, Mode, Theme};

const UNKNOWN: &str =
    "这条描述还无法用本地模板实现。试试“森林里点击 8 只萤火虫”或“改成霓虹城市，躲避 30 秒”。";
const UNSUPPORTED: &str =
    "描述中含有当前演示还不支持的玩法、素材或限制。请使用下方示例或直接调节参数。";

/// Apply one description atomically to a copy of the current revision.
/// A template selector can override the mode, but it cannot make an empty
/// description count as a recognized edit.
pub fn decode(text: &str, old: &GameSpec, forced: Option<Mode>) -> Result<GameSpec, String> {
    let folded = text::fold(text);
    let q = text::normalize(&folded);
    let mut next = *old;
    let mut recognized = false;
    let scene = theme(&q);
    if let Some(theme) = scene {
        next.theme = theme;
        recognized = true;
    }
    if let Some(item) = items(&q).next() {
        next.item = item;
        recognized = true;
    }
    // In a chopping game it is the fish that jumps and dodges. "点击" in a
    // description of the controls must not turn it into a treasure hunt.
    let chop = contains(&q, &["剁鱼", "切鱼", "砍鱼", "这鱼会躲", "chop"])
        || (q.contains('鱼') && contains(&q, &["砧板", "菜刀", "躲刀"]));
    let platform_mode = platform::intent(&q);
    let requested = chop.then_some(Mode::Chop).or(platform_mode).or_else(|| {
        // An edit such as “收集三封信” changes the jump collectible.
        // Explicit flight and tap requests can still leave platform mode.
        mode(&q).filter(|m| {
            if old.mode == Mode::Chop && contains(&q, &["命中", "落刀", "剁中", "刀数"]) {
                return false;
            }
            !(old.mode == Mode::Jump
                && *m == Mode::Collect
                && !contains(&q, &["飞行", "飞机", "collect"]))
        })
    });
    recognized |= requested.is_some();
    next.mode = forced.or(requested).unwrap_or(old.mode);
    coverage::check(&folded, next.mode)?;
    if next.mode == Mode::Link {
        if old.mode != Mode::Link && scene.is_none() {
            next.theme = Theme::Neon;
        }
        if speed(&q, old.speed).is_some()
            || contains(&q, &["命", "机会", "血量", "速度", "颜色数", "目标分"])
        {
            return Err(numbers::LINK_HINT.into());
        }
    }
    if matches!(next.mode, Mode::Garden | Mode::Salvage)
        && contains(&q, &["条命", "生命", "次机会", "血量", "命数"])
    {
        return Err("计分玩法没有生命值，请调整时限和目标分。整条要求未应用。".into());
    }
    if next.mode == Mode::Garden {
        if old.mode != Mode::Garden && scene.is_none() {
            next.theme = Theme::Wood;
        }
        if speed(&q, old.speed).is_some() {
            return Err("花圃按点选操作，没有速度设置。整条要求未应用。".into());
        }
    }
    if next.mode == Mode::Chop {
        if items(&q).next().is_some()
            || contains(
                &q,
                &[
                    "双人",
                    "机关",
                    "生命",
                    "条命",
                    "次机会",
                    "闯关",
                    "收集",
                    "寻宝",
                ],
            )
        {
            return Err("剁鱼是单人限时挑战，可调整命中刀数、速度和时间。整条要求未应用。".into());
        }
    } else if next.mode.is_platform() || platform_mode.is_some() {
        if arcade_mode(&q).is_some() {
            return Err("请在横版闯关和街机游戏中选择一种玩法，整条要求未应用。".into());
        }
        platform::check(&q, next.mode, platform_mode)?;
    } else if contains(&q, &["闯关", "关卡", "关数"]) {
        return Err("请先选择横版跳跃、躲机关或双人闯关，再设置关数。".into());
    }
    if next.mode == Mode::Fish && old.mode != Mode::Fish && scene.is_none() {
        next.theme = Theme::Sea;
    }
    if let Some(speed) = speed(&q, old.speed) {
        next.speed = speed;
        recognized = true;
    }
    recognized |= numbers::apply(&q, old.mode, &mut next)?;
    if !recognized {
        return Err(UNKNOWN.into());
    }
    if unsupported(&folded, next.mode) {
        return Err(UNSUPPORTED.into());
    }
    validate(&next)?;
    Ok(next)
}

// This limit is used both to validate explicit goals and to select a playable
// starting quantity when the previous target measured stages instead.
fn collection_cap(mode: Mode, time: i32) -> i32 {
    let available = time.clamp(10, 120) - 3;
    match mode {
        Mode::Tap => available * 13 / 10,
        Mode::Collect => available * 3 / 4,
        Mode::Memory | Mode::Snake => time / 2,
        Mode::Mole => time,
        Mode::Bricks | Mode::Fish => time * 3 / 4,
        Mode::Chop => time.clamp(10, 120).min(50),
        _ => 50,
    }
}

/// Check the draft before play and publication. Survival has no collection
/// target; retain its dormant target for later mode changes.
pub fn validate(c: &GameSpec) -> Result<(), String> {
    if !(10..=120).contains(&c.time) {
        return Err("游戏时长需要在 10 到 120 秒之间。".into());
    }
    if c.mode == Mode::Garden && !weft_spec::GARDEN_COLORS.contains(&c.lives) {
        return Err("花圃颜色数请设为 2 至 6 种。".into());
    }
    if !(1..=9).contains(&c.lives) {
        return Err("生命数请设为 1 到 9 条。".into());
    }
    if !(1..=3).contains(&c.speed) {
        return Err("速度请设为 1 到 3。".into());
    }
    if c.mode == Mode::Link {
        if !(1..=weft_spec::LINK_MAX_PAIRS).contains(&c.target) {
            return Err(format!(
                "星图连线请设为 1 至 {} 对。",
                weft_spec::LINK_MAX_PAIRS
            ));
        }
        return Ok(());
    }
    if c.mode == Mode::Garden {
        if !(1..=weft_spec::GARDEN_MAX).contains(&c.target) {
            return Err(format!(
                "花圃目标请设为 1 至 {} 分。",
                weft_spec::GARDEN_MAX
            ));
        }
        return Ok(());
    }
    if c.mode == Mode::Salvage {
        let max = weft_spec::salvage_total();
        if !(1..=max).contains(&c.target) {
            return Err(format!(
                "云港打捞全关共 {max} 分，请将目标设为 1 到 {max} 分。"
            ));
        }
        return Ok(());
    }
    if c.mode == Mode::Avoid {
        return Ok(());
    }
    if c.mode.is_platform() {
        return platform::validate(c);
    }
    if c.mode == Mode::Chop {
        let cap = collection_cap(c.mode, c.time);
        if !(1..=cap).contains(&c.target) {
            return Err(format!(
                "当前时限请设置为命中 1 到 {cap} 刀，或增加游戏时间。"
            ));
        }
        return Ok(());
    }
    let cap = collection_cap(c.mode, c.time);
    if !(1..=50).contains(&c.target) {
        return Err("收集数量请设为 1 到 50。".into());
    }
    if c.target > cap {
        return Err(format!("时间太短。请增加时长，或将目标降至 {cap} 个以内。"));
    }
    Ok(())
}

fn contains(q: &str, words: &[&str]) -> bool {
    words.iter().any(|w| q.contains(w))
}

fn theme(q: &str) -> Option<Theme> {
    if contains(
        q,
        &[
            "赛博", "霓虹", "城市", "都市", "夜晚", "夜景", "夜空", "neon",
        ],
    ) {
        Some(Theme::Neon)
    } else if !q.contains("云海")
        && contains(
            q,
            &[
                "海底", "深海", "水下", "海洋", "潜水", "鲸", "大海", "海中", "ocean",
            ],
        )
    {
        Some(Theme::Sea)
    } else if contains(
        q,
        &["森林", "树林", "林间", "丛林", "草地", "萤火", "forest"],
    ) {
        Some(Theme::Wood)
    } else if contains(q, &["云", "天空", "天际", "飞岛", "白天", "sky"]) {
        Some(Theme::Sky)
    } else {
        None
    }
}

fn items(q: &str) -> impl Iterator<Item = Item> + '_ {
    [
        (Item::Light, &["萤火", "萤光"][..]),
        (Item::Gem, &["钻石", "宝石", "水晶"]),
        (Item::Mail, &["信封", "封信", "邮件", "信件"]),
        (Item::Star, &["星", "star"]),
    ]
    .into_iter()
    .filter_map(move |(kind, words)| contains(q, words).then_some(kind))
}

fn arcade_mode(q: &str) -> Option<Mode> {
    // Explicit game names take priority over general verbs such as 点击 and 收集.
    if contains(
        q,
        &[
            "大鱼吃小鱼",
            "大鱼吞小鱼",
            "吃小鱼",
            "吞小鱼",
            "珊瑚湾",
            "条小鱼",
            "条鱼",
            "fish",
        ],
    ) {
        Some(Mode::Fish)
    } else if contains(q, &["贪吃蛇", "青芽巡游", "snake"]) {
        Some(Mode::Snake)
    } else if contains(q, &["打砖块", "打砖", "弹球", "霓光碎阵", "bricks"]) {
        Some(Mode::Bricks)
    } else if contains(q, &["星图连线", "连连看", "连线"])
        || q.split(|ch: char| !ch.is_ascii_alphabetic())
            .any(|word| word == "link")
    {
        Some(Mode::Link)
    } else if contains(
        q,
        &["翻牌", "翻卡", "记忆配对", "配对游戏", "潮汐图鉴", "memory"],
    ) {
        Some(Mode::Memory)
    } else if contains(q, &["打地鼠", "敲地鼠", "打鼹鼠", "云田鼹鼠", "mole"]) {
        Some(Mode::Mole)
    } else if contains(q, &["云港打捞", "打捞", "黄金矿工", "salvage"]) {
        Some(Mode::Salvage)
    } else if contains(q, &["花圃连片", "花圃", "连片摘花", "garden"]) {
        Some(Mode::Garden)
    } else {
        None
    }
}

fn mode(q: &str) -> Option<Mode> {
    if let Some(arcade) = arcade_mode(q) {
        Some(arcade)
    } else if contains(q, &["点选", "点击", "点亮", "点按", "寻宝", "tap"]) {
        Some(Mode::Tap)
    } else if contains(
        q,
        &[
            "躲避挑战",
            "躲避游戏",
            "生存",
            "坚持",
            "存活",
            "只躲",
            "活过",
            "撑过",
            "avoid",
        ],
    ) && !contains(q, &["收集", "搜集"])
    {
        Some(Mode::Avoid)
    } else if contains(
        q,
        &[
            "收集", "搜集", "接住", "拾取", "吃到", "飞行", "飞机", "collect",
        ],
    ) {
        Some(Mode::Collect)
    } else if contains(q, &["躲", "避开", "闪避"]) {
        Some(Mode::Avoid)
    } else {
        None
    }
}

fn speed(q: &str, previous: i32) -> Option<i32> {
    if contains(q, &["慢一点", "减速", "减慢", "速度降低", "慢点"]) {
        Some(previous.saturating_sub(1).max(1))
    } else if contains(q, &["快一点", "加速", "加快", "速度提高", "快点"]) {
        Some(previous.saturating_add(1).min(3))
    } else if contains(
        q,
        &["简单", "舒缓", "慢", "轻松", "容易", "休闲", "降低难度"],
    ) {
        Some(1)
    } else if contains(q, &["快速", "困难", "快", "极速", "高难", "更难"]) {
        Some(3)
    } else if contains(q, &["中等", "标准", "正常"]) {
        Some(2)
    } else {
        None
    }
}

fn unsupported(q: &str, mode: Mode) -> bool {
    (q.contains("益智") && !matches!(mode, Mode::Memory | Mode::Link))
        || (q.contains("消除") && mode != Mode::Link)
        || contains(
            q,
            &[
                "多人",
                "联网",
                "联机",
                "3d",
                "射击",
                "建造",
                "跑酷",
                "回合制",
                "角色扮演",
                "太空",
                "赛车",
                "对战",
                "攻击",
                "打怪",
                "音效",
                "配乐",
                "音乐",
                "主角换",
                "换成猫",
                "小猫",
                "小狗",
                "皮肤",
                "boss",
                "鼠标速度",
                "无敌",
                "无限",
                "不要",
                "取消",
                "移除",
                "禁止",
                "没有",
                "去掉",
                "删掉",
                "别改",
            ],
        )
        || q.split_once("保持")
            .is_some_and(|(_, tail)| tail.contains("不变"))
        || q.as_bytes()
            .windows(3)
            .any(|w| w[1] == b'.' && w[0].is_ascii_digit() && w[2].is_ascii_digit())
}
