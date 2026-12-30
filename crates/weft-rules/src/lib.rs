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
const CHOP_OPTIONS: &str = "剁鱼是单人限时挑战，可调整命中刀数、速度和时间。整条要求未应用。";

/// Apply one description atomically to a copy of the current revision.
/// A template selector can override the mode, but it cannot make an empty
/// description count as a recognized edit.
pub fn decode(text: &str, old: &GameSpec, forced: Option<Mode>) -> Result<GameSpec, String> {
    let folded = text::fold(text);
    let q = text::normalize(&folded);
    let mut next = *old;
    let mut recognized = false;
    if let Some(theme) = theme(&q) {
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
    let bubble = contains(&q, &["泡泡", "水球对战", "水球大战", "bubble"]);
    let requested = bubble.then_some(Mode::Bubble).or_else(|| {
        chop.then_some(Mode::Chop).or(platform_mode).or_else(|| {
            // An edit such as “收集三封信” changes the jump collectible.
            // Explicit flight and tap requests can still leave platform mode.
            mode(&q).filter(|m| {
                if old.mode == Mode::Chop
                    && matches!(m, Mode::Tap | Mode::Avoid | Mode::Collect)
                    && contains(&q, &["命中", "落刀", "剁中", "刀数"])
                {
                    return false;
                }
                !(old.mode == Mode::Jump
                    && *m == Mode::Collect
                    && !contains(&q, &["飞行", "飞机", "collect"]))
            })
        })
    });
    recognized |= requested.is_some();
    next.mode = forced.or(requested).unwrap_or(old.mode);
    // A named replacement can mention the old mode, e.g. “把泡泡对战改成剁鱼”.
    // Keep checking the original text for unsupported mechanics and assets.
    let mode_query = if requested.is_some() { &q } else { &folded };
    coverage::check(&folded, mode_query, next.mode)?;
    if arcade_modes(&q).nth(1).is_some() {
        return Err("每局请选择一种街机玩法，整条要求未应用。".into());
    }
    if (chop && next.mode != Mode::Chop)
        || (matches!(next.mode, Mode::Chop | Mode::Bubble) && arcade_mode(&q).is_some())
    {
        return Err("请在剁鱼、泡泡对战和街机中选择一种玩法，整条要求未应用。".into());
    }
    if next.mode == Mode::Bubble {
        if items(&q).next().is_some()
            || contains(
                &q,
                &[
                    "收集",
                    "寻宝",
                    "飞行",
                    "闯关",
                    "关卡",
                    "合作",
                    "机关",
                    "跳跃",
                    "联网",
                    "联机",
                    "在线",
                    "复刻",
                    "照搬",
                    "原版",
                    "一模一样",
                    "自定义地图",
                    "初始威力",
                    "无限",
                    "射程",
                    "消除",
                ],
            )
        {
            return Err("泡泡对战使用原创地图，可在开局时选择单人或同屏双人。请调整场景、时长、每人生命或速度，整条要求未应用。".into());
        }
    } else if bubble {
        return Err("请切换到泡泡对战或自动玩法，整条要求未应用。".into());
    } else if next.mode == Mode::Chop {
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
            return Err(CHOP_OPTIONS.into());
        }
    } else if next.mode.is_platform() || platform_mode.is_some() {
        if arcade_mode(&q).is_some() {
            return Err("请在横版闯关和街机游戏中选择一种玩法，整条要求未应用。".into());
        }
        platform::check(&q, next.mode, platform_mode)?;
    } else if contains(&q, &["闯关", "关卡", "关数"]) {
        return Err("请先选择横版跳跃、躲机关或双人闯关，再设置关数。".into());
    }
    if let Some(speed) = speed(&q, old.speed) {
        next.speed = speed;
        recognized = true;
    }
    recognized |= numbers::apply(&q, old.mode, &mut next)?;
    if !recognized {
        return Err(UNKNOWN.into());
    }
    if (mode_query.contains("益智") && next.mode != Mode::Memory)
        || (mode_query.contains("对战") && next.mode != Mode::Bubble)
        || unsupported(&folded)
    {
        return Err(UNSUPPORTED.into());
    }
    validate(&next)?;
    Ok(next)
}

// This limit is used both to validate explicit goals and to select a playable
// starting quantity when the previous target measured stages instead.
fn collection_cap(mode: Mode, time: i32) -> i32 {
    let time = time.clamp(10, 120);
    let available = time - 3;
    match mode {
        Mode::Tap => available * 13 / 10,
        Mode::Collect => available * 3 / 4,
        Mode::Chop => time.min(50),
        Mode::Snake | Mode::Memory => time / 2,
        Mode::Bricks => time * 3 / 4,
        Mode::Mole => time,
        _ => 50,
    }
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
    if matches!(c.mode, Mode::Avoid | Mode::Bubble) {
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
    if !(1..=50).contains(&c.target) {
        return Err("收集数量请设为 1 到 50。".into());
    }
    let cap = collection_cap(c.mode, c.time);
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
    arcade_modes(q).next()
}

fn arcade_modes(q: &str) -> impl Iterator<Item = Mode> + '_ {
    // Aliases of a single game count once, even when several are present.
    [
        (Mode::Snake, &["贪吃蛇", "青芽巡游", "snake"][..]),
        (
            Mode::Bricks,
            &["打砖块", "打砖", "弹球", "霓光碎阵", "bricks"],
        ),
        (
            Mode::Memory,
            &["翻牌", "翻卡", "记忆配对", "配对游戏", "潮汐图鉴", "memory"],
        ),
        (
            Mode::Mole,
            &["打地鼠", "敲地鼠", "打鼹鼠", "云田鼹鼠", "mole"],
        ),
    ]
    .into_iter()
    .filter_map(move |(mode, aliases)| contains(q, aliases).then_some(mode))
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

fn unsupported(q: &str) -> bool {
    contains(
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
            "太空",
            "赛车",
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
    ) || q
        .split_once("保持")
        .is_some_and(|(_, tail)| tail.contains("不变"))
        || q.as_bytes()
            .windows(3)
            .any(|w| w[1] == b'.' && w[0].is_ascii_digit() && w[2].is_ascii_digit())
}
