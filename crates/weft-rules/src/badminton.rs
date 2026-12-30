//! A local match ends as soon as either side reaches the chosen score.
use crate::text::{SEPARATORS, consume, fold, read_amount};
use weft_spec::BadmintonSpec;

const HELP: &str = "整条要求未应用。羽毛球支持单人对电脑或双人同屏，可设置目标分。试试“双人羽毛球，先得 7 分获胜”。";
const CHANGE: &[&str] = &[
    "调整为",
    "修改为",
    "设置为",
    "切换到",
    "切换为",
    "改为",
    "改成",
    "换成",
    "设为",
    "调到",
    "为",
];

pub fn validate_badminton(spec: &BadmintonSpec) -> Result<(), String> {
    if !(1..=2).contains(&spec.players) {
        return Err("羽毛球支持单人对电脑或双人同屏。".into());
    }
    if !(1..=21).contains(&spec.target) {
        return Err("羽毛球目标分请设为 1 到 21 分。".into());
    }
    Ok(())
}

fn players(input: &mut &str) -> Option<u32> {
    if consume(input, &["单人", "一人", "1人"]) {
        consume(input, &["对战电脑", "对电脑", "人机对战", "人机"]);
        Some(1)
    } else if consume(
        input,
        &["人机对战", "人机", "对战电脑", "对电脑", "和电脑", "跟电脑"],
    ) {
        Some(1)
    } else if consume(input, &["同屏双人", "双人", "两人", "二人", "2人"]) {
        consume(input, &["同屏"]);
        Some(2)
    } else {
        None
    }
}

fn score(input: &mut &str) -> Option<u32> {
    let labelled = consume(input, &["目标分数", "目标分", "目标", "获胜分数", "分数"]);
    if labelled {
        consume(input, CHANGE);
    }
    let race = consume(
        input,
        &[
            "谁先拿到",
            "谁先得",
            "先拿到",
            "先得到",
            "先得",
            "先到",
            "先拿",
            "抢",
        ],
    );
    let value = read_amount(input)?;
    if !consume(input, &["分制", "分"]) && !labelled && !race {
        return None;
    }
    consume(
        input,
        &[
            "就获胜",
            "者获胜",
            "即可获胜",
            "获胜",
            "就赢",
            "为胜",
            "胜出",
            "赢",
            "胜",
        ],
    );
    value.try_into().ok()
}

/// Reject unconsumed clauses and repeated settings before applying any edit.
pub fn decode_badminton(text: &str, old: &BadmintonSpec) -> Result<BadmintonSpec, String> {
    let folded = fold(text);
    let mut input = folded.trim_matches(SEPARATORS);
    consume(&mut input, &["请"]);
    consume(&mut input, &["帮我", "我想要", "我想"]);
    consume(
        &mut input,
        &[
            "制作", "设计", "生成", "创建", "加入", "添加", "开发", "来", "做", "玩",
        ],
    );
    consume(&mut input, &["一个", "一款", "一局", "一场", "个"]);
    consume(&mut input, &["本地"]);
    let mut requested = false;
    let mut count = None;
    let mut target = None;
    while !input.is_empty() {
        consume(&mut input, &["把", "将"]);
        consume(&mut input, CHANGE);
        if !requested
            && consume(
                &mut input,
                &[
                    "海滨羽毛球",
                    "打羽毛球",
                    "羽毛球",
                    "打羽球",
                    "羽球",
                    "badminton",
                ],
            )
        {
            requested = true;
            if !input.starts_with("对战电脑") {
                consume(&mut input, &["比赛", "对战", "对决", "对打", "单打"]);
            }
            consume(&mut input, &["小游戏", "游戏", "模式"]);
        } else if let Some(n) = players(&mut input) {
            if count.replace(n).is_some() {
                return Err(HELP.into());
            }
            consume(&mut input, &["对战", "对打", "模式", "的"]);
        } else {
            let value = score(&mut input).ok_or(HELP)?;
            if target.replace(value).is_some() {
                return Err(HELP.into());
            }
        }
        input = input.trim_start_matches(SEPARATORS);
    }
    if !requested && count.is_none() && target.is_none() {
        return Err(HELP.into());
    }
    let next = BadmintonSpec {
        target: target.unwrap_or(old.target),
        players: count.unwrap_or(old.players),
        ..*old
    };
    validate_badminton(&next)?;
    Ok(next)
}
