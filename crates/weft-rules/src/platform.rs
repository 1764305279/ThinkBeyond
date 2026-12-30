//! A platform target counts whole stages. Objects and switches per stage are fixed.
use super::{contains, items};
use weft_spec::{GameSpec, MAX_STAGES, Mode};

pub(super) const MIN_STAGE_SECONDS: i32 = 10;
pub(super) const FIXED_MAP: &str =
    "每关的机关、平台和开关数量固定，整条要求未应用。可以修改关数、总时长、生命或速度。";
pub(super) const FIXED_ITEMS: &str =
    "横版跳跃每关收集 3 个目标物，整条要求未应用。可选星星、宝石、萤火虫或信封。";
const MIXED: &str = "每局请选择一种玩法，整条要求未应用。可以选择横版跳跃、躲机关或同屏双人闯关。";
const TRAPS: &[&str] = &["机关", "躲陷阱", "躲避陷阱", "陷阱闯关", "锯轮", "traps"];

pub(super) fn intent(q: &str) -> Option<Mode> {
    // Both trap courses and local co-op involve jumping.
    if contains(
        q,
        &[
            "双人",
            "2人",
            "2个人",
            "2位玩家",
            "两位玩家",
            "同屏合作",
            "合作闯关",
            "duo",
        ],
    ) {
        Some(Mode::Duo)
    } else if contains(q, TRAPS) {
        Some(Mode::Traps)
    } else if contains(
        q,
        &["跳跃", "跳台", "平台跳", "横版闯关", "横板闯关", "jump"],
    ) {
        Some(Mode::Jump)
    } else {
        None
    }
}

pub(super) fn check(q: &str, mode: Mode, requested: Option<Mode>) -> Result<(), String> {
    if !mode.is_platform()
        || requested.is_some_and(|requested| requested != mode)
        || contains(
            q,
            &[
                "飞行",
                "飞机",
                "寻宝",
                "躲避游戏",
                "点击",
                "点选",
                "极限躲避",
                "生存",
            ],
        )
        || (mode == Mode::Duo && (contains(q, TRAPS) || contains(q, &["尖刺", "躲避", "闪避"])))
    {
        return Err(MIXED.into());
    }
    if contains(
        q,
        &[
            "联机",
            "联网",
            "连机",
            "在线",
            "远程",
            "多人",
            "网络",
            "每人",
            "各自有",
            "各有",
            "每个玩家",
            "每位玩家",
        ],
    ) {
        return Err("双人闯关仅支持两人同屏、共享生命，整条要求未应用。".into());
    }
    if contains(q, &["照搬", "复刻", "照抄", "原版", "原作", "一模一样"]) {
        return Err("这里只能用原创地图和角色创作，整条要求未应用。".into());
    }
    if contains(
        q,
        &[
            "敌人",
            "怪物",
            "怪兽",
            "钥匙",
            "二段跳",
            "两段跳",
            "连跳",
            "加时",
            "奖励",
            "随机生成",
            "自定义地图",
            "下一关",
            "排行榜",
        ],
    ) || (mode != Mode::Duo && q.contains("开关"))
    {
        return Err(FIXED_MAP.into());
    }
    const COLLECT: &[&str] = &["收集", "搜集", "拾取"];
    if mode != Mode::Jump && (items(q).next().is_some() || contains(q, COLLECT)) {
        return Err("双人闯关和躲机关没有收集目标。请选择横版跳跃，整条要求未应用。".into());
    }
    if items(q).count() > 1 {
        return Err("横版跳跃每次只可选择一种目标物，整条要求未应用。".into());
    }
    for clause in q.split(['，', ',', '。', '；', ';']) {
        if clause.split_once("每关").is_some_and(|(_, tail)| {
            contains(
                tail,
                &["秒", "分钟", "命", "次机会", "血量", "限时", "时间"],
            ) || tail
                .split(|c: char| c.is_ascii_digit())
                .skip(1)
                .any(super::numbers::seconds)
        }) || (contains(clause, &["碰到", "撞到", "掉落", "每次", "受伤", "触发"])
            && contains(clause, &["扣", "损失", "增加", "减少", "失去"]))
        {
            return Err("时限和生命由整局共用，整条要求未应用。请写整局的总时长和生命数。".into());
        }
        if mode == Mode::Jump && contains(clause, COLLECT) && items(clause).next().is_none() {
            return Err(FIXED_ITEMS.into());
        }
    }
    Ok(())
}

pub(super) fn validate(c: &GameSpec) -> Result<(), String> {
    if !(1..=MAX_STAGES).contains(&c.target) {
        return Err(format!("关数请设为 1 到 {MAX_STAGES} 关。"));
    }
    let minimum = c.target * MIN_STAGE_SECONDS;
    if c.time < minimum {
        return Err(format!(
            "时间太短。{} 关至少需要 {minimum} 秒，请增加总时长或减少关数。",
            c.target
        ));
    }
    Ok(())
}
