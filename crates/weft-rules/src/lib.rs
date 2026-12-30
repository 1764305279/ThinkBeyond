//! Intent parsing for the local Chinese templates. No DOM, clock or network state.
mod numbers;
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
    let q = text::normalize(text);
    let mut next = *old;
    let mut recognized = false;
    let scene = theme(&q);
    if let Some(theme) = scene {
        next.theme = theme;
        recognized = true;
    }
    if let Some(item) = item(&q) {
        next.item = item;
        recognized = true;
    }
    let requested = mode(&q);
    recognized |= requested.is_some();
    next.mode = forced.or(requested).unwrap_or(old.mode);
    if next.mode == Mode::Fish && old.mode != Mode::Fish && scene.is_none() {
        next.theme = Theme::Sea;
    }
    if let Some(speed) = speed(&q, old.speed) {
        next.speed = speed;
        recognized = true;
    }
    recognized |= numbers::apply(&q, &mut next);
    if !recognized {
        return Err(UNKNOWN.into());
    }
    if unsupported(&q, next.mode) {
        return Err(UNSUPPORTED.into());
    }
    validate(&next)?;
    Ok(next)
}

/// Check the draft before play and publication. Survival has no collection
/// target; retain its dormant target for later mode changes.
pub fn validate(c: &GameSpec) -> Result<(), String> {
    if !(10..=120).contains(&c.time) {
        return Err("游戏时长需要在 10 到 120 秒之间。".into());
    }
    if !(1..=9).contains(&c.lives) {
        return Err("生命数请设为 1 到 9 条。".into());
    }
    if !(1..=3).contains(&c.speed) {
        return Err("速度请设为 1 到 3。".into());
    }
    let cap = match c.mode {
        Mode::Avoid => return Ok(()),
        Mode::Tap => (c.time - 3) * 13 / 10,
        Mode::Collect => (c.time - 3) * 3 / 4,
        Mode::Snake | Mode::Memory => c.time / 2,
        Mode::Bricks | Mode::Fish => c.time * 3 / 4,
        Mode::Mole => c.time,
    };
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
    } else if contains(q, &["云", "天空", "天际", "飞岛", "灯塔", "白天", "sky"]) {
        Some(Theme::Sky)
    } else {
        None
    }
}

fn item(q: &str) -> Option<Item> {
    if contains(q, &["萤火", "萤光"]) {
        Some(Item::Light)
    } else if contains(q, &["钻石", "宝石", "水晶"]) {
        Some(Item::Gem)
    } else if contains(q, &["信封", "封信", "邮件", "信件"]) {
        Some(Item::Mail)
    } else if contains(q, &["星", "star"]) {
        Some(Item::Star)
    } else {
        None
    }
}

fn mode(q: &str) -> Option<Mode> {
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
    } else if contains(
        q,
        &["翻牌", "翻卡", "记忆配对", "配对游戏", "潮汐图鉴", "memory"],
    ) {
        Some(Mode::Memory)
    } else if contains(q, &["打地鼠", "敲地鼠", "打鼹鼠", "云田鼹鼠", "mole"]) {
        Some(Mode::Mole)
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
    (q.contains("益智") && mode != Mode::Memory)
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
                "消除",
                "跳跃",
                "跳台",
                "闯关",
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
                "关卡",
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
