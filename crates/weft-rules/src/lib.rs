//! Intent parsing for the local Chinese templates. No DOM, clock or network state.
mod badminton;
pub mod behavior;
mod coverage;
mod duel;
pub mod effect_library;
mod intent;
mod motif_catalog;
pub use intent::{IntentReport, analyze_intent};
mod numbers;
mod physics;
mod platform;
pub mod preview;
pub mod spatial;
mod text;
pub mod usage;
mod water;
pub use physics::{analyze_physics, decode_physics, mentions_physics, validate_physics};

pub use badminton::{decode_badminton, validate_badminton};
pub use duel::{decode_duel, validate_duel};
pub use water::{decode_water, decode_water_with_seed};
use weft_spec::{GameSpec, Item, Mode, Theme};

/// Where a field in a new creation candidate came from.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum FieldSource {
    Explicit,
    #[default]
    Recommended,
}

/// Session-only information, separate from the seven saved GameSpec fields.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub struct FieldSources {
    pub theme: FieldSource,
    pub mode: FieldSource,
    pub time: FieldSource,
    pub target: FieldSource,
    pub lives: FieldSource,
    pub speed: FieldSource,
    pub item: FieldSource,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct CreationAnalysis {
    pub candidate: GameSpec,
    pub sources: FieldSources,
}

const UNKNOWN: &str =
    "这条描述还无法用本地模板实现。试试“森林里点击 8 只萤火虫”或“改成霓虹城市，躲避 30 秒”。";
const UNSUPPORTED: &str =
    "描述中含有当前演示还不支持的玩法、素材或限制。请使用下方示例或直接调节参数。";
const CHOP_OPTIONS: &str = "剁鱼是单人限时挑战，可调整命中刀数、速度和时间。整条要求未应用。";

/// Analyze a new single-player template without creating or editing a draft.
/// A manual selection is an explicit choice, never a silent override of text.
pub fn analyze_creation(text: &str, selected: Option<Mode>) -> Result<CreationAnalysis, String> {
    let mut result = parse(text, None, selected)?;
    if selected.is_some() {
        result.sources.mode = FieldSource::Explicit;
    }
    let candidate = &mut result.candidate;
    match candidate.mode {
        Mode::Avoid => {
            if result.sources.target == FieldSource::Explicit {
                return Err("极限躲避只需坚持到时间结束，请确认是否要改为收集或点选。".into());
            }
        }
        Mode::Collect | Mode::Tap => {
            // Only a suggested count can be reduced to fit a short timer.
            if result.sources.target == FieldSource::Recommended {
                candidate.target = candidate
                    .target
                    .min(collection_cap(candidate.mode, candidate.time));
            }
        }
        _ => return Err("引导创作目前支持飞行收集、点选寻宝和极限躲避。".into()),
    }
    validate(candidate)?;
    Ok(result)
}

/// Apply one description atomically to a copy of the current revision.
/// A template selector can override the mode, but it cannot make an empty
/// description count as a recognized edit.
pub fn decode(text: &str, old: &GameSpec, forced: Option<Mode>) -> Result<GameSpec, String> {
    let next = parse(text, Some(old), forced)?.candidate;
    validate(&next)?;
    Ok(next)
}

// Record matches while parsing, even when a requested value equals the
// starting value. Direct edits consume only the candidate and keep old fields.
fn parse(
    text: &str,
    old: Option<&GameSpec>,
    forced: Option<Mode>,
) -> Result<CreationAnalysis, String> {
    let creating = old.is_none();
    let old = old.copied().unwrap_or_default();
    let folded = text::fold(text);
    let q = text::normalize(&folded);
    let mut next = old;
    let mut sources = FieldSources::default();
    let scene = theme(&q);
    if let Some(theme) = scene {
        next.theme = theme;
        sources.theme = FieldSource::Explicit;
    } else if old.item != Item::Light && q.contains("萤火") {
        // The item suggests a forest but is not an explicit choice of scenery.
        next.theme = Theme::Wood;
    }
    // In a chopping game it is the fish that jumps and dodges. "点击" in a
    // description of the controls must not turn it into a treasure hunt.
    let chop = contains(&q, &["剁鱼", "切鱼", "砍鱼", "这鱼会躲", "chop"])
        || (q.contains('鱼') && contains(&q, &["砧板", "菜刀", "躲刀"]));
    let platform_mode = platform::intent(&q);
    let bubble = contains(&q, &["泡泡", "水球对战", "水球大战", "bubble"]);
    let requested = bubble.then_some(Mode::Bubble).or_else(|| {
        chop.then_some(Mode::Chop).or(platform_mode).or_else(|| {
            // Generic pickups edit the current jump or snake game, e.g. “吃到两颗星星”.
            // Explicit flight and tap requests can still leave platform mode.
            mode(&q).filter(|m| {
                if old.mode == Mode::Chop
                    && matches!(m, Mode::Tap | Mode::Avoid | Mode::Collect)
                    && contains(&q, &["命中", "落刀", "剁中", "刀数", "击中"])
                {
                    return false;
                }
                !(matches!(old.mode, Mode::Jump | Mode::Snake)
                    && *m == Mode::Collect
                    && !contains(&q, &["飞行", "飞机", "collect"]))
            })
        })
    });
    if creating
        && let (Some(selected), Some(written)) = (forced, requested)
        && selected != written
    {
        return Err("手选玩法与描述不一致，请确认想用哪一种玩法。".into());
    }
    if requested.is_some() {
        sources.mode = FieldSource::Explicit;
    }
    next.mode = forced.or(requested).unwrap_or(old.mode);
    // The Link title and its board symbols do not request a star collectible.
    // Preserve the dormant item when switching games, but still detect explicit items.
    let item = if next.mode == Mode::Link {
        items(&q.replace("星图连线", "连线").replace("星标", "")).next()
    } else {
        items(&q).next()
    };
    if let Some(item) = item {
        next.item = item;
        sources.item = FieldSource::Explicit;
    }
    // A named replacement can mention the old mode, e.g. “把泡泡对战改成剁鱼”.
    // Keep checking the original text for unsupported mechanics and assets.
    let mode_query = if requested.is_some() { &q } else { &folded };
    coverage::check(&folded, mode_query, next.mode)?;
    if arcade_modes(&q).nth(1).is_some() {
        return Err("每局请选择一种街机玩法，整条要求未应用。".into());
    }
    if (chop && next.mode != Mode::Chop)
        || (matches!(next.mode, Mode::Chop | Mode::Bubble) && arcade_modes(&q).next().is_some())
    {
        return Err("请在剁鱼、泡泡对战和街机中选择一种玩法，整条要求未应用。".into());
    }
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
    if next.mode == Mode::Fish && old.mode != Mode::Fish && scene.is_none() {
        next.theme = Theme::Sea;
    }
    if let Some(speed) = speed(&q, old.speed) {
        next.speed = speed;
        sources.speed = FieldSource::Explicit;
    }
    numbers::apply(&q, old.mode, &mut next, &mut sources)?;
    let selector_only = creating && forced.is_some() && folded.is_empty();
    if sources == FieldSources::default() && !selector_only {
        return Err(UNKNOWN.into());
    }
    if (mode_query.contains("益智") && !matches!(next.mode, Mode::Memory | Mode::Link))
        || (mode_query.contains("消除") && next.mode != Mode::Link)
        || (mode_query.contains("对战") && next.mode != Mode::Bubble)
        || unsupported(&folded)
    {
        return Err(UNSUPPORTED.into());
    }
    Ok(CreationAnalysis {
        candidate: next,
        sources,
    })
}

// This limit is used both to validate explicit goals and to select a playable
// starting quantity when the previous target measured stages instead.
fn collection_cap(mode: Mode, time: i32) -> i32 {
    let time = time.clamp(10, 120);
    let available = time - 3;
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
    for (name, theme) in [
        ("古希腊", Theme::Hellas),
        ("后现代", Theme::Modern),
        ("宫廷", Theme::Palace),
        ("水墨", Theme::Ink),
        ("深空", Theme::Orbit),
        ("古埃及", Theme::Egypt),
        ("极光", Theme::Aurora),
        ("哥特", Theme::Gothic),
        ("云海", Theme::Sky),
    ] {
        if q.contains(name) {
            return Some(theme);
        }
    }
    if contains(
        q,
        &[
            "赛博", "霓虹", "城市", "都市", "夜晚", "夜景", "夜空", "neon",
        ],
    ) {
        Some(Theme::Neon)
    } else if contains(
        q,
        &[
            "海底", "深海", "水下", "海洋", "潜水", "鲸", "大海", "海中", "ocean",
        ],
    ) {
        Some(Theme::Sea)
    } else if contains(q, &["森林", "树林", "林间", "丛林", "草地", "forest"]) {
        Some(Theme::Wood)
    } else if contains(q, &["云", "天空", "天际", "飞岛", "白天", "sky"]) {
        Some(Theme::Sky)
    } else {
        None
    }
}

fn items(q: &str) -> impl Iterator<Item = Item> + '_ {
    [
        (Item::Bullseye, &["标靶", "靶心", "打靶"][..]),
        (Item::Light, &["萤火", "萤光"][..]),
        (Item::Gem, &["钻石", "宝石", "水晶"]),
        (Item::Mail, &["信封", "封信", "邮件", "信件"]),
        (Item::Star, &["星", "star"]),
    ]
    .into_iter()
    .filter_map(move |(kind, words)| contains(q, words).then_some(kind))
}

fn arcade_mode(q: &str) -> Option<Mode> {
    arcade_modes(q)
        .next()
        .or_else(|| q.contains("条鱼").then_some(Mode::Fish))
}

fn arcade_modes(q: &str) -> impl Iterator<Item = Mode> + '_ {
    // Aliases of a single game count once, even when several are present.
    [
        (
            Mode::Fish,
            &[
                "大鱼吃小鱼",
                "大鱼吞小鱼",
                "吃小鱼",
                "吞小鱼",
                "珊瑚湾",
                "条小鱼",
                "fish",
            ][..],
        ),
        (Mode::Link, &["星图连线", "连连看", "连线"]),
        (Mode::Snake, &["贪吃蛇", "青芽巡游", "snake"]),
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
        (Mode::Salvage, &["云港打捞", "打捞", "黄金矿工", "salvage"]),
        (Mode::Garden, &["花圃连片", "花圃", "连片摘花", "garden"]),
    ]
    .into_iter()
    .filter_map(move |(mode, aliases)| {
        (contains(q, aliases)
            || (mode == Mode::Link
                && q.split(|ch: char| !ch.is_ascii_alphabetic())
                    .any(|word| word == "link")))
        .then_some(mode)
    })
}

fn mode(q: &str) -> Option<Mode> {
    if let Some(arcade) = arcade_mode(q) {
        Some(arcade)
    } else if contains(
        q,
        &[
            "点选", "点击", "点亮", "点按", "点中", "寻宝", "打靶", "射中", "击中", "tap",
        ],
    ) {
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
