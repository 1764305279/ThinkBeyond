//! Reject requests whose mechanics would otherwise be reduced to ordinary
//! parameters. Inspect the original clauses before removing replacement sources.
use super::{contains, items, mode, speed, text::is_numeral, theme};
use weft_spec::Mode;

const UNKNOWN_OBJECT: &str =
    "无法确认物品，整条要求未应用。请选择星星、宝石、萤火虫或信封，或直接写“目标改为 8”。";
const SEPARATORS: [char; 8] = ['，', '。', '；', '、', ',', ';', '！', '!'];
const ACTIONS: &[&str] = &[
    "收集", "搜集", "接住", "拾取", "吃到", "点击", "点亮", "点按", "点中",
];

fn has_trigger(clause: &str, selected: Mode) -> bool {
    // A duration per game is an initial setting. A duration per hit is a rule.
    clause.split('每').skip(1).any(|tail| {
        if selected == Mode::Bubble && tail.starts_with('人') {
            return false;
        }
        if selected == Mode::Jump
            && ["关收集", "关搜集", "关拾取"]
                .iter()
                .any(|s| tail.starts_with(s))
        {
            return false;
        }
        !tail.starts_with(['局', '场', '轮'])
            && !["次游戏", "个玩家", "位玩家"]
                .iter()
                .any(|s| tail.starts_with(s))
    }) || contains(
        clause,
        &[
            "漏",
            "错过",
            "点错",
            "如果",
            "一旦",
            "后加",
            "后增加",
            "后延长",
            "就加",
            "后扣",
            "就扣",
            "奖励",
            "惩罚",
        ],
    ) || (contains(clause, &["碰到", "撞到", "碰撞", "撞上"])
        && contains(clause, &["扣", "掉", "失去", "减", "损失", "获得", "加"]))
        || (contains(clause, ACTIONS)
            && clause.find(['加', '扣', '减']).is_some_and(|pos| {
                // “时间增加十秒” edits the timer, “点击星星增加十秒” asks for a rule.
                let before = clause[..pos].trim_end_matches('增');
                items(before).next().is_some()
                    && !before.ends_with(['时', '间', '命', '再', '并'])
                    && contains(&clause[pos..], &["秒", "分钟", "命", "血"])
            }))
}

pub(super) fn check(q: &str, selected: Mode) -> Result<(), String> {
    let mut missing = Vec::new();
    for (terms, reason) in [
        (&["钥匙", "开门", "扇门", "大门", "密室"][..], "钥匙与开门"),
        (&["灯塔", "救援船", "救生船"], "点亮灯塔或召唤救援船"),
        (
            if selected == Mode::Bubble
                || selected == Mode::Duo
                    && !contains(
                        q,
                        &[
                            "收集", "拾取", "搜集", "躲避", "寻宝", "飞行", "点击", "点选",
                        ],
                    )
            {
                &["组队", "多人"][..]
            } else {
                &["双人", "两人", "二人", "2人", "合作", "组队", "多人"][..]
            },
            "双人或多人玩法",
        ),
        (
            &[
                "怪物",
                "怪兽",
                "小怪",
                "敌人",
                "敌机",
                "追击",
                "追踪",
                "追赶",
                "追玩家",
                "巡逻",
            ],
            "怪物或敌人行为",
        ),
        (
            &[
                "下一关",
                "下一个关卡",
                "第二关",
                "第2关",
                "换关",
                "多关",
                "下一场景",
            ],
            "切换到下一关",
        ),
        (
            &[
                "连击",
                "连续收集",
                "连续点击",
                "连续点中",
                "连续点亮",
                "连续拾取",
                "连着收集",
            ],
            "连续命中或收集",
        ),
    ] {
        if contains(q, terms) {
            missing.push(reason);
        }
    }

    // The template only sets the initial time and lives. Event amounts must
    // never become the duration, starting lives or target of the whole game.
    if q.split(SEPARATORS)
        .any(|clause| has_trigger(clause, selected))
    {
        if contains(q, &["加时", "减时", "延长", "缩短", "时间奖励"])
            || q.split(SEPARATORS).any(|clause| {
                contains(clause, &["秒", "分钟"])
                    && contains(clause, &["奖励", "加", "延时", "扣", "减"])
            })
        {
            missing.push("触发加时或减时");
        }
        if contains(q, &["命", "血", "机会"]) {
            missing.push("按条件扣命或增加生命");
        }
        if missing.is_empty() {
            missing.push("自定义触发条件");
        }
    }
    if !missing.is_empty() {
        return Err(format!(
            "当前模板不支持{}，整条要求未应用。请移除这些要求后重试。",
            missing.join("、")
        ));
    }

    let noun_mode = super::arcade_mode(q).unwrap_or(selected);
    for clause in q.split(SEPARATORS) {
        // A recognized subject ("森林里") cannot satisfy an unrelated feature
        // request ("加入天气系统"). Numeric edits are checked below by unit.
        for verb in ["加入", "添加", "新增", "支持", "开启", "启用", "加上"] {
            if let Some((_, request)) = clause.split_once(verb)
                && !request.is_empty()
                && !request.contains(is_numeral)
                && theme(request).is_none()
                && items(request).next().is_none()
                && mode(request).is_none()
                && super::platform::intent(request).is_none()
                && speed(request, 2).is_none()
            {
                return Err(
                    "无法识别附加要求，整条要求未应用。请单独描述要修改的场景、玩法、物品或参数。"
                        .into(),
                );
            }
        }
        // Unsupported object classifiers must not disappear during quantity
        // normalization, even if another clause contains a valid duration.
        if clause
            .match_indices(['棵', '件', '辆', '间', '架', '座', '把', '扇', '朵', '条'])
            .any(|(pos, _)| {
                clause[..pos].ends_with(is_numeral)
                    && !clause[pos..].starts_with("条命")
                    && !clause[pos..].starts_with("条生命")
                    && !clause[pos..]
                        .strip_prefix('条')
                        .is_some_and(|noun| match selected {
                            Mode::Chop => noun.starts_with('鱼'),
                            Mode::Fish => {
                                (noun.is_empty()
                                    || noun.starts_with('鱼')
                                    || noun.starts_with("小鱼"))
                                    && !contains(
                                        &clause[..pos],
                                        &["接住", "收集", "搜集", "拾取", "点击"],
                                    )
                            }
                            _ => false,
                        })
            })
        {
            return Err(UNKNOWN_OBJECT.into());
        }
        // An action without a number still needs a supported collectible.
        for verb in ACTIONS {
            for noun in clause.split(verb).skip(1) {
                if !noun.starts_with(is_numeral)
                    && !noun.starts_with([
                        '游', '玩', '挑', '模', '物', '数', '改', '换', '到', '完', '为', '类',
                    ])
                    && !noun.starts_with("躲避")
                    && !noun.starts_with("屏幕")
                {
                    check_noun(noun, noun_mode)?;
                }
            }
        }
        // "把星星换成苹果" must not drop the source and accept an unrelated edit.
        for verb in ["换成", "换为", "改成", "改为", "变成"] {
            if let Some((from, to)) = clause.split_once(verb)
                && items(from).next().is_some()
                && !contains(from, &["目标", "时间", "数量", "速度", "难度"])
                && items(to).next().is_none()
                && theme(to).is_none()
                && mode(to).is_none()
                && super::platform::intent(to).is_none()
                && !to.starts_with(is_numeral)
            {
                return Err(UNKNOWN_OBJECT.into());
            }
        }
    }
    Ok(())
}

/// A bare classifier can edit the current target, but a new object's quantity
/// ("加一个背包") cannot. Look only at the nearby noun, not a later clause.
pub(super) fn check_object(unit: &str, selected: Mode) -> Result<(), String> {
    let Some(after) = unit.strip_prefix(['个', '颗', '枚', '只', '封']) else {
        return Ok(());
    };
    if unit.starts_with("封信") {
        return Ok(());
    }
    check_noun(after, selected)
}

pub(super) fn check_noun(after: &str, selected: Mode) -> Result<(), String> {
    let supported = match selected {
        Mode::Fish => after.starts_with("鱼") || after.starts_with("小鱼"),
        Mode::Mole => after.starts_with("地鼠") || after.starts_with("鼹鼠"),
        Mode::Memory => after.starts_with("配对") || after.starts_with("翻牌"),
        Mode::Duo => after.starts_with("开关") || after.starts_with("同色开关"),
        _ => false,
    };
    if supported
        || !after.starts_with(char::is_alphabetic)
        || ["目标", "速度", "时间", "限时", "生命", "难度"]
            .iter()
            .any(|word| after.starts_with(word))
        || after.starts_with([
            '就', '即', '便', '来', '能', '吧', '了', '为', '和', '再', '并', '给', '在', '有',
        ])
    {
        return Ok(());
    }
    let noun = after
        .split(|ch: char| !ch.is_alphabetic() || ch == '和')
        .next()
        .unwrap_or_default();
    if items(noun).next().is_none() {
        return Err(UNKNOWN_OBJECT.into());
    }
    Ok(())
}
