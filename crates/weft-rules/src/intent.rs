//! Coverage is diagnostic only. Never assemble a candidate from successful clauses.
use super::{
    CreationAnalysis, FieldSource, FieldSources, UNKNOWN, analyze_creation, coverage, parse, text,
    validate,
};
use weft_spec::{GameSpec, Mode};

#[derive(Debug, Default, PartialEq, Eq)]
pub struct IntentReport {
    /// Explicit intentions, including ones which already have the requested value.
    pub covered: Vec<&'static str>,
    pub ignored: Vec<String>,
    pub unsupported: Vec<String>,
}

impl FieldSources {
    fn explicit(self) -> impl Iterator<Item = &'static str> {
        [
            ("theme", self.theme),
            ("mode", self.mode),
            ("time", self.time),
            ("target", self.target),
            ("lives", self.lives),
            ("speed", self.speed),
            ("item", self.item),
        ]
        .into_iter()
        .filter_map(|(key, source)| (source == FieldSource::Explicit).then_some(key))
    }
}

fn active(field: &str, mode: Mode) -> bool {
    match field {
        "target" => mode != Mode::Avoid,
        "lives" => mode != Mode::Chop,
        "item" => matches!(mode, Mode::Collect | Mode::Tap | Mode::Jump | Mode::Snake),
        _ => true,
    }
}

fn same(field: &str, a: GameSpec, b: GameSpec) -> bool {
    match field {
        "theme" => a.theme == b.theme,
        "mode" => a.mode == b.mode,
        "target" => a.target == b.target,
        "item" => a.item == b.item,
        "time" => a.time == b.time,
        "speed" => a.speed == b.speed,
        "lives" => a.lives == b.lives,
        _ => false,
    }
}

// These clauses describe the chopping template itself. Re-parsing "点击"
// or "躲避" without that context would report a conflicting game mode.
fn chop_description(mut part: &str) -> bool {
    // Consume the whole clause. A familiar action followed by an unknown
    // feature must still be reported to the editor.
    let mut recognized = false;
    while !part.is_empty() {
        if let Some(rest) = ["砧板", "鱼", "剁", "翻滚", "翘尾", "翘头", "蹦跳", "躲刀"]
            .iter()
            .find_map(|term| part.strip_prefix(term))
        {
            recognized = true;
            part = rest;
        } else if let Some(rest) = [
            "用户", "玩家", "屏幕", "上面", "上", "出现", "一个", "一条", "一次", "点击", "视为",
            "一刀", "刀", "通过", "躲避", "来", "有", "的", "会", "和", "或",
        ]
        .iter()
        .find_map(|term| part.strip_prefix(term))
        {
            part = rest;
        } else {
            return false;
        }
    }
    recognized
}

/// Pass None for guided creation, Some for the legacy template editor.
/// Diagnostics refer to the entire request, even if it failed atomically.
pub fn analyze_intent(
    prompt: &str,
    old: Option<&GameSpec>,
    forced: Option<Mode>,
) -> (Result<CreationAnalysis, String>, IntentReport) {
    let result = if old.is_some() {
        parse(prompt, old, forced).and_then(|a| {
            validate(&a.candidate)?;
            Ok(a)
        })
    } else {
        analyze_creation(prompt, forced)
    };
    let mut report = IntentReport::default();
    let resolved = result.as_ref().ok().map(|a| a.candidate);
    if let Ok(analysis) = &result {
        report.covered.extend(
            analysis
                .sources
                .explicit()
                .filter(|k| active(k, analysis.candidate.mode)),
        );
    }

    // Split additions for diagnostics, not for numeric parsing. In particular
    // "每收集一颗星，延长十秒" must never become a standalone timer edit.
    let folded = text::fold(prompt);
    // A rejected arcade request can still name the game that gives its units
    // meaning, so fall back to detecting the mode from the whole prompt when no
    // candidate resolved. This lets standalone clauses such as “连成8对星标”
    // retry-parse with the right game context instead of landing in unsupported.
    let inferred = old.and_then(|_| super::arcade_mode(&folded));
    let diagnostic = [
        "并且",
        "以及",
        "同时",
        "并加入",
        "并添加",
        "还要",
        "再加一个",
    ]
    .iter()
    .fold(folded, |s, word| s.replace(word, &format!("，{word}")));
    let mut conditional = false;
    for part in diagnostic
        .split(coverage::SEPARATORS)
        .filter(|s| !s.is_empty())
    {
        if conditional && super::contains(part, &["加", "减", "扣", "延长", "缩短", "奖励"])
        {
            report.unsupported.push(part.into());
            conditional = false;
            continue;
        }
        conditional = part.contains('每')
            && !super::contains(
                part,
                &["每局", "每场", "每轮", "每次游戏", "每位玩家", "每关"],
            );
        let context = resolved.map(|c| c.mode).or(forced).or(inferred);
        if context == Some(Mode::Chop) && chop_description(part) {
            continue;
        }
        let clause = parse(part, old, None).or_else(|e| {
            // Counts can depend on the game named in a different clause.
            if context.is_some_and(|m| {
                m.is_platform()
                    || matches!(
                        m,
                        Mode::Chop
                            | Mode::Link
                            | Mode::Garden
                            | Mode::Mole
                            | Mode::Memory
                            | Mode::Bricks
                            | Mode::Salvage
                            | Mode::Snake
                            | Mode::Fish
                    )
            }) {
                parse(part, old, context)
            } else {
                Err(e)
            }
        });
        match clause {
            Err(e) if e == UNKNOWN && !super::unsupported(part) => {
                if !matches!(
                    part,
                    "做一个游戏" | "做一款游戏" | "做个游戏" | "请" | "游戏"
                ) {
                    report.ignored.push(part.into());
                }
            }
            Err(_) => report.unsupported.push(part.into()),
            Ok(a) => {
                if let Some(candidate) = resolved {
                    if a.sources.explicit().any(|key| {
                        // 星 in the game's name and board markers isn't a request
                        // to change the collectible. Keep reporting any other item.
                        if key == "item" && candidate.mode == Mode::Link {
                            let rest = part.replace("星图连线", "").replace("星标", "");
                            if super::items(&rest).next().is_none() {
                                return false;
                            }
                        }
                        !active(key, candidate.mode) || !same(key, a.candidate, candidate)
                    }) {
                        report.ignored.push(part.into());
                    }
                } else if (old.is_none()
                    && !matches!(a.candidate.mode, Mode::Collect | Mode::Tap | Mode::Avoid))
                    || (a.candidate.mode == Mode::Duo
                        && super::contains(&diagnostic, &["寻宝", "点击", "飞行", "收集", "躲避"]))
                    || validate(&a.candidate).is_err()
                {
                    report.unsupported.push(part.into());
                } else {
                    for field in a.sources.explicit() {
                        if !report.covered.contains(&field) && active(field, a.candidate.mode) {
                            report.covered.push(field);
                        }
                    }
                }
            }
        }
    }
    if let Err(error) = &result
        && report.unsupported.is_empty()
        && error != UNKNOWN
    {
        report.unsupported.push(error.clone());
    }
    (result, report)
}
