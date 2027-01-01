use super::{FieldSource, FieldSources, platform};
use weft_spec::{GameSpec, MAX_STAGES, Mode};

fn starts(s: &str, words: &[&str]) -> bool {
    words.iter().any(|word| s.starts_with(word))
}

fn ends(s: &str, words: &[&str]) -> bool {
    words.iter().any(|word| s.ends_with(word))
}

fn labelled(before: &str, fields: &[&str], verbs: &[&str]) -> bool {
    ends(before, fields)
        || verbs
            .iter()
            .any(|word| before.strip_suffix(word).is_some_and(|s| ends(s, fields)))
}

pub(super) fn stage_label(before: &str) -> bool {
    labelled(
        before,
        &["关数", "关卡数", "关卡", "关卡数量"],
        &["改为", "改成", "设为", "调为", "变成", "为", "设成", "调到"],
    )
}

fn target_label(before: &str, mode: Mode) -> bool {
    // Accept the editor's own field names without changing another game's goal.
    let local: &[&str] = match mode {
        Mode::Mole => &["命中数", "鼹鼠数", "命中"],
        Mode::Memory => &["配对数", "对数"],
        Mode::Bricks => &["砖块数", "砖数"],
        _ => &[],
    };
    let verbs = &["改为", "改成", "设为", "变成", "为"];
    labelled(
        before,
        &["收集", "数量", "目标", "点击", "点中", "射中", "击中"],
        verbs,
    ) || labelled(before, local, verbs)
}

pub(super) const LINK_HINT: &str =
    "星图连线只需设置对数和时限，例如“12 对，限时 45 秒”。整条要求未应用。";
const PAIR_FIELDS: &[&str] = &["对数", "目标"];
const TIME_FIELDS: &[&str] = &["限时", "时间", "时长", "时限"];
const EDIT: &[&str] = &["调为", "设为", "改为", "改成", "改到", "为", "：", ":"];

pub(super) fn link_label(before: &str) -> bool {
    labelled(before, PAIR_FIELDS, EDIT) || labelled(before, TIME_FIELDS, EDIT)
}

// Do not silently apply the timer when the pair count is missing, or vice versa.
fn check_link_request(q: &str) -> Result<(), String> {
    for field in PAIR_FIELDS.iter().chain(TIME_FIELDS) {
        for tail in q.split(field).skip(1) {
            let value = EDIT
                .iter()
                .find_map(|verb| tail.strip_prefix(verb))
                .unwrap_or(tail);
            if !value.starts_with(|c: char| c.is_ascii_digit() || c == '-') {
                return Err(LINK_HINT.into());
            }
        }
    }
    Ok(())
}

pub(super) fn seconds(unit: &str) -> bool {
    unit.strip_prefix('s')
        .is_some_and(|tail| !tail.starts_with(|ch: char| ch.is_ascii_alphanumeric() || ch == '_'))
}

fn quantity(unit: &str) -> bool {
    starts(
        unit,
        &[
            "颗", "只", "枚", "封", "星", "宝石", "水晶", "对", "块", "组",
        ],
    ) || unit
        .strip_prefix('个')
        .is_some_and(|tail| !starts(tail, &["游戏", "玩法", "场景", "世界"]))
}

#[derive(Default)]
struct Amount {
    explicit: Option<i32>,
    label: Option<i32>,
    increase: bool,
    decrease: bool,
}

// A failed conversion must still reach field validation as an out-of-range value.
fn parse_number(raw: &str) -> i32 {
    raw.parse().unwrap_or(i32::MAX)
}

fn duration(n: i32, rest: &mut &str) -> i32 {
    let Some(tail) = rest.strip_prefix("分钟") else {
        return n;
    };
    let minutes = n.saturating_mul(60);
    // Only bind an adjacent seconds quantity. Leave corrections and scores
    // (e.g. “1分钟，30秒” and “1分钟30分”) for the normal quantity scan.
    let unit = tail.trim_start_matches(|ch: char| ch.is_ascii_digit());
    if unit.len() == tail.len() || !(unit.starts_with('秒') || seconds(unit)) {
        return minutes;
    }
    let extra = parse_number(&tail[..tail.len() - unit.len()]);
    *rest = unit;
    if n < 0 {
        minutes.saturating_sub(extra)
    } else {
        minutes.saturating_add(extra)
    }
}

impl Amount {
    fn set_duration(&mut self, prefix: &str, n: i32, rest: &mut &str) {
        self.explicit = Some(duration(n, rest));
        self.increase |= ends(prefix, &["延长", "加"]);
        self.decrease |= ends(prefix, &["缩短", "减少", "减"]);
    }

    fn assign(self, field: &mut i32, source: &mut FieldSource) {
        if let Some(value) = self.explicit.or(self.label) {
            // Legacy descriptions select the last value, while an increase
            // anywhere in the phrase takes precedence over a decrease.
            *field = if self.increase {
                field.saturating_add(value)
            } else if self.decrease {
                field.saturating_sub(value)
            } else {
                value
            };
            *source = FieldSource::Explicit;
        }
    }
}

/// The last explicit quantity takes precedence over a unitless field label.
/// All deltas are relative to the original draft, never an intermediate edit.
pub(super) fn apply(
    q: &str,
    old_mode: Mode,
    next: &mut GameSpec,
    sources: &mut FieldSources,
) -> Result<(), String> {
    let mut lives = Amount::default();
    let mut time = Amount::default();
    let mut target = Amount::default();
    let noun_mode = super::arcade_mode(q).unwrap_or(next.mode);
    let garden = next.mode == Mode::Garden;
    let scoring = matches!(next.mode, Mode::Salvage | Mode::Garden);
    if next.mode == Mode::Link {
        check_link_request(q)?;
    }
    if garden {
        if old_mode != Mode::Garden {
            next.lives = weft_spec::GARDEN_DEFAULT_COLORS;
        }
        check_colors(q)?;
    } else if old_mode == Mode::Garden {
        next.lives = GameSpec::default().lives;
    } else if scoring && contains_colors(q) {
        return Err(COLOR_HINT.into());
    }
    if scoring {
        check_score_request(q)?;
    }
    let mut rest = q;
    while let Some(start) = rest.find(|ch: char| ch.is_ascii_digit()) {
        let number = &rest[start..];
        let prefix = &q[..q.len() - number.len()];
        let before = prefix.strip_suffix('-').unwrap_or(prefix);
        rest = number.trim_start_matches(|ch: char| ch.is_ascii_digit());
        let raw = &q[before.len()..q.len() - rest.len()];
        let n = parse_number(raw);
        if next.mode == Mode::Link {
            let pairs = labelled(before, PAIR_FIELDS, EDIT);
            let timer = labelled(before, TIME_FIELDS, EDIT);
            // A description may restate the two picks or the fixed bend
            // limit. Neither is a pair count or a customizable parameter.
            if !pairs
                && !timer
                && n == 2
                && (starts(
                    rest,
                    &[
                        "个同图案星标",
                        "个相同星标",
                        "个相同图案的星标",
                        "个同图案的星标",
                        "个图案相同的星标",
                        "次转弯",
                    ],
                ) || (before.ends_with('转') && rest.starts_with("次弯")))
            {
                continue;
            }
            if rest.starts_with('对') && !timer {
                target.explicit = Some(n);
            } else if (starts(rest, &["秒", "分钟"]) || seconds(rest)) && !pairs {
                time.set_duration(prefix, n, &mut rest);
            } else if (pairs || timer)
                && (rest.is_empty() || rest.starts_with(['，', ',', '。', '；', '、']))
            {
                if pairs {
                    target.label = Some(n);
                } else {
                    time.label = Some(n);
                }
            } else if !(n == 1 && starts(rest, &["局", "款", "个游戏"])) {
                return Err(LINK_HINT.into());
            }
            continue;
        }
        if starts(rest, &["关", "个关卡"]) || stage_label(before) {
            if !next.mode.is_platform() {
                return Err("请先选择横版跳跃、躲机关或双人闯关，再设置关数。".into());
            }
            if before.ends_with('第') {
                return Err("关卡从第一关开始，请用“只玩两关”设置连续关数。".into());
            }
            target.explicit = Some(n);
            target.increase = ends(before, &["加", "多玩"]);
            target.decrease = ends(before, &["减", "减少", "少玩"]);
            continue;
        }
        if (rest.starts_with('刀') && next.mode != Mode::Chop)
            || (rest.starts_with('对') && noun_mode != Mode::Memory)
            || (rest.starts_with("块砖") && noun_mode != Mode::Bricks)
        {
            return Err("目标单位与当前玩法不符，整条要求未应用。".into());
        }
        // Bind an explicit unit once. “收集 30s” sets the timer, not the target.
        if starts(rest, &["条命", "条生命", "点生命", "命", "次机会"]) {
            if next.mode == Mode::Duo && ends(before, &["各", "各自"]) {
                return Err("双人闯关共享生命，请写整局的总生命数。".into());
            }
            lives.explicit = Some(n);
            if !rest.starts_with("次机会") {
                lives.increase |= ends(prefix, &["加", "额外给", "多给", "再给"]);
                lives.decrease |= ends(prefix, &["减", "减少", "扣掉"]);
            }
        } else if starts(rest, &["秒", "分钟"]) {
            time.set_duration(prefix, n, &mut rest);
        } else if seconds(rest) {
            time.explicit = Some(n);
        } else if scoring {
            if garden
                && (starts(rest, &["种颜色", "种花色", "种色", "色", "个颜色", "种花"])
                    || color_label(before))
            {
                if starts(rest, &["分", "个目标"]) {
                    return Err(COLOR_HINT.into());
                }
                lives.explicit = Some(n);
            } else if rest.starts_with('分') || (score_label(before) && !quantity(rest)) {
                target.explicit = Some(n);
            } else if labelled(
                before,
                &["限时", "时间", "时长", "时限"],
                &["调为", "设为", "改为", "改成", "为"],
            ) {
                time.label = Some(n);
            } else if !starts(rest, &["局", "款", "人", "次出钩"]) {
                return Err(SCORE_HINT.into());
            }
        } else if !matches!(next.mode, Mode::Bubble | Mode::Chop)
            && !next.mode.is_platform()
            && (quantity(rest)
                || (next.mode == Mode::Fish
                    && rest.starts_with('条')
                    && !starts(rest, &["条命", "条生命"])))
        {
            super::coverage::check_object(rest, noun_mode)?;
            target.explicit = Some(n);
        } else if labelled(
            before,
            &["生命值", "生命", "血量", "命数"],
            &["增加到", "调为", "为", "改成", "改为", "设为", "设成", "到"],
        ) {
            lives.label.get_or_insert(n);
        } else if labelled(before, &["限时", "时间"], &["调为", "设为", "改为", "为"]) {
            time.label.get_or_insert(n);
        } else if next.mode == Mode::Bubble {
            if !(n == 2 && starts(rest, &["人", "个人", "位玩家", "d"])
                || n == 1 && rest.starts_with('人'))
            {
                return Err(
                    "泡泡对战只支持单人或同屏双人。请用秒数和每人生命数设置规则，整条要求未应用。"
                        .into(),
                );
            }
        } else if next.mode.is_platform() {
            if next.mode == Mode::Jump && quantity(rest) && super::items(rest).next().is_some() {
                super::coverage::check_object(rest, next.mode)?;
                if n != 3 {
                    return Err(platform::FIXED_ITEMS.into());
                }
            } else if !(n == 2
                && (rest.starts_with('d')
                    || next.mode == Mode::Duo
                        && starts(rest, &["人", "个人", "位玩家", "个开关", "个同色开关"])))
            {
                return Err(platform::FIXED_MAP.into());
            }
        } else if next.mode == Mode::Chop {
            // "一条鱼，点击一次剁一刀" describes the control, not the goal.
            let labelled_goal = labelled(
                before,
                &["命中", "剁中", "目标", "刀数", "击中"],
                &["改为", "改成", "设为", "变成", "为"],
            );
            if starts(rest, &["条鱼", "只鱼"]) {
                if n != 1 {
                    return Err("砧板上只有一条鱼，请用“命中 8 刀”设置目标。".into());
                }
            } else if quantity(rest) && (labelled_goal || n != 1 || !rest.starts_with('个')) {
                return Err(super::CHOP_OPTIONS.into());
            } else if (rest.starts_with('刀')
                && !(n == 1 && ends(before, &["剁", "砍", "切", "落"])))
                || labelled_goal
            {
                target.explicit = Some(n);
            }
        } else if !rest.starts_with(['秒', '条', '分']) && target_label(before, next.mode) {
            super::coverage::check_noun(rest, next.mode)?;
            target.label.get_or_insert(n);
        }
    }
    if next.mode == Mode::Bubble && old_mode != Mode::Bubble {
        next.time = 90;
    }
    if next.mode == Mode::Chop && old_mode != Mode::Chop {
        next.time = 30;
    }
    if next.mode == Mode::Chop && (lives.explicit.is_some() || lives.label.is_some()) {
        return Err(super::CHOP_OPTIONS.into());
    }
    lives.assign(&mut next.lives, &mut sources.lives);
    time.assign(&mut next.time, &mut sources.time);
    if next.mode.is_platform() && !old_mode.is_platform() {
        // A legacy target of 10 stars must not turn into 10 stages.
        next.target = (next.time / platform::MIN_STAGE_SECONDS).clamp(1, MAX_STAGES);
    } else if next.mode == Mode::Chop && old_mode != Mode::Chop {
        next.target = 12.min(super::collection_cap(next.mode, next.time));
    } else if next.mode == Mode::Link && old_mode != Mode::Link {
        next.target = weft_spec::LINK_DEFAULT_PAIRS;
    } else if scoring && old_mode != next.mode {
        next.target = if garden { 120 } else { 60 };
    } else if (old_mode.is_platform()
        || matches!(
            old_mode,
            Mode::Chop | Mode::Bubble | Mode::Salvage | Mode::Garden | Mode::Link
        ))
        && old_mode != next.mode
        && !next.mode.is_platform()
    {
        next.target = GameSpec::default()
            .target
            .min(super::collection_cap(next.mode, next.time));
    }
    target.assign(&mut next.target, &mut sources.target);
    Ok(())
}

const SCORE_HINT: &str = "请写完整的时间或目标分，例如“限时 45 秒，目标 60 分”。整条要求未应用。";

const COLOR_HINT: &str = "请在花圃连片中写明颜色数，例如“4 种颜色，目标 120 分”。整条要求未应用。";

fn contains_colors(q: &str) -> bool {
    ["颜色", "花色", "色数"].iter().any(|word| q.contains(word))
}
pub(super) fn color_label(before: &str) -> bool {
    labelled(
        before,
        &["颜色数", "颜色", "花色数", "花色", "色数"],
        &[
            "改为", "改成", "设为", "调为", "改到", "为", "是", "：", ":",
        ],
    )
}
fn check_colors(q: &str) -> Result<(), String> {
    for clause in q.split(['，', ',', '。', '；', ';', '、']) {
        for label in ["颜色", "花色", "色数"] {
            for (pos, _) in clause.match_indices(label) {
                if clause[..pos]
                    .trim_end_matches(['种', '个'])
                    .ends_with(|c: char| c.is_ascii_digit())
                {
                    continue;
                }
                let tail = clause[pos + label.len()..].trim_start_matches([
                    '数', '改', '为', '成', '到', '调', '设', '是', '：', ':',
                ]);
                if !tail.starts_with(|c: char| c.is_ascii_digit() || c == '-') {
                    return Err(COLOR_HINT.into());
                }
            }
        }
    }
    Ok(())
}

pub(super) fn score_label(before: &str) -> bool {
    labelled(
        before,
        &[
            "目标",
            "目标分",
            "目标分数",
            "分数",
            "收够",
            "得到",
            "达到",
            "得分",
        ],
        &["改为", "改成", "设为", "调为", "改到", "为"],
    )
}

// A valid timer must not hide a missing goal (and vice versa).
fn check_score_request(q: &str) -> Result<(), String> {
    for clause in q.split(['，', ',', '。', '；', ';', '、']) {
        for label in [
            "目标", "收够", "达到", "限时", "时限", "时间", "时长", "分数",
        ] {
            for tail in clause.split(label).skip(1) {
                let value = tail.trim_start_matches([
                    '分', '数', '改', '为', '成', '到', '设', '调', '是', '：', ':', '得', '收',
                    '够', '达',
                ]);
                if !value.starts_with(|ch: char| ch.is_ascii_digit() || ch == '-') {
                    return Err(SCORE_HINT.into());
                }
            }
        }
        for (index, unit) in clause.char_indices() {
            if (unit == '秒'
                || (unit == '分'
                    && !clause[..index].ends_with("目标")
                    && !clause[..index].ends_with('得')
                    && !clause[index..].starts_with("分数")))
                && !clause[..index].ends_with(|ch: char| ch.is_ascii_digit())
            {
                return Err(SCORE_HINT.into());
            }
        }
    }
    Ok(())
}
