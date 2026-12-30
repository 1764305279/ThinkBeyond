//! A duel has one clock and the same starting health for both players.
use crate::text::{chinese_digit, fold, is_numeral};
use weft_spec::DuelSpec;

const HELP: &str = "整条要求未应用。当前支持原创同屏双人对战，可设置限时和双方血量。试试“双人对战，限时 60 秒，每人 100 点生命值”。";
const SEPARATORS: [char; 8] = ['，', '。', '、', '；', ',', ';', '！', '!'];

pub fn validate_duel(spec: &DuelSpec) -> Result<(), String> {
    if !(10..=120).contains(&spec.time) {
        return Err("对战时长需要在 10 到 120 秒之间。".into());
    }
    if !(10..=300).contains(&spec.hp) {
        return Err("每人生命值需要在 10 到 300 点之间。".into());
    }
    Ok(())
}

fn consume(input: &mut &str, prefixes: &[&str]) -> bool {
    if let Some(rest) = prefixes.iter().find_map(|word| input.strip_prefix(word)) {
        *input = rest;
        return true;
    }
    false
}

fn amount(raw: &str) -> Option<i32> {
    if raw.starts_with(|c: char| c.is_ascii_digit()) {
        return raw.parse().ok();
    }
    let Some((hundreds, rest)) = raw.split_once('百') else {
        return below_hundred(raw);
    };
    let hundreds = chinese_digit(hundreds)? * 100;
    if rest.is_empty() {
        return Some(hundreds);
    }
    if let Some(units) = rest.strip_prefix('零') {
        return Some(hundreds + chinese_digit(units)?);
    }
    let remainder = below_hundred(rest)?;
    (remainder >= 10).then_some(hundreds + remainder)
}

fn below_hundred(raw: &str) -> Option<i32> {
    let Some((tens, units)) = raw.split_once('十') else {
        return chinese_digit(raw);
    };
    let tens = if tens.is_empty() {
        1
    } else {
        chinese_digit(tens)?
    };
    let units = if units.is_empty() {
        0
    } else {
        chinese_digit(units)?
    };
    Some(tens * 10 + units)
}

#[derive(Clone, Copy, PartialEq)]
enum Field {
    Time,
    Health,
}

fn read_edit(input: &mut &str, spec: &mut DuelSpec) -> Option<Field> {
    consume(input, &["把", "将"]);
    consume(input, &["双方", "每位玩家", "每人", "每局", "每场"]);
    consume(input, &["的", "各", "有"]);
    let label = if consume(input, &["限时", "时长", "时间"]) {
        Some(Field::Time)
    } else if consume(input, &["生命值", "血量", "生命", "hp"]) {
        Some(Field::Health)
    } else {
        None
    };
    let delta = if consume(
        input,
        &[
            "调整为",
            "设置为",
            "增加到",
            "改为",
            "改成",
            "设为",
            "调为",
            "为",
            "到",
        ],
    ) {
        0
    } else if consume(input, &["延长", "增加", "加"]) {
        1
    } else if consume(input, &["缩短", "减少", "减"]) {
        -1
    } else {
        0
    };

    let rest = input.trim_start_matches(is_numeral);
    let mut value = amount(&input[..input.len() - rest.len()])?;
    *input = rest;
    let field = if consume(input, &["分钟"]) {
        value = value.checked_mul(60)?;
        Field::Time
    } else if consume(input, &["秒钟", "秒", "s"]) {
        Field::Time
    } else if label != Some(Field::Time)
        && consume(
            input,
            &[
                "点生命值",
                "点生命",
                "点血量",
                "点血",
                "点",
                "生命值",
                "血量",
                "血",
                "hp",
            ],
        )
    {
        Field::Health
    } else {
        label?
    };
    if label.is_some_and(|name| name != field) {
        return None;
    }
    let parameter = match field {
        Field::Time => &mut spec.time,
        Field::Health => &mut spec.hp,
    };
    *parameter = match delta {
        1 => parameter.checked_add(value)?,
        -1 => parameter.checked_sub(value)?,
        _ => value,
    };
    Some(field)
}

fn read_mode(input: &mut &str) -> bool {
    consume(input, &["请"]);
    consume(input, &["帮我", "我想要", "我想"]);
    consume(
        input,
        &[
            "制作", "设计", "生成", "创建", "加入", "来", "做", "玩", "改成", "改为",
        ],
    );
    consume(input, &["一个", "一款", "一局", "个"]);
    // A title reference selects the same original local duel template.
    let reference = consume(input, &["死神vs火影"]);
    if reference {
        *input = input.trim_start_matches(SEPARATORS);
    }
    consume(input, &["原创"]);
    consume(input, &["本地"]);
    consume(input, &["同屏"]);
    let players = consume(input, &["双人", "两人", "二人", "2人", "1v1"]);
    consume(input, &["同屏", "本地"]);
    let duel = consume(input, &["霓虹对决", "格斗", "对战", "对打", "对决", "打斗"]);
    let recognized = players || duel || reference;
    if recognized {
        consume(input, &["小游戏", "游戏", "模式"]);
    }
    recognized
}

/// Consume the complete request before returning a revision. A second value for
/// one field may describe an asymmetric matchup, which this template cannot do.
pub fn decode_duel(text: &str, old: &DuelSpec) -> Result<DuelSpec, String> {
    let folded = fold(text);
    let mut input = folded.as_str();
    let requested = read_mode(&mut input);
    let mut next = *old;
    let mut edited = Vec::new();
    loop {
        input = input.trim_start_matches(SEPARATORS);
        if input.is_empty() {
            break;
        }
        let field = read_edit(&mut input, &mut next).ok_or(HELP)?;
        if edited.contains(&field) {
            return Err(HELP.into());
        }
        edited.push(field);
    }
    if !requested && edited.is_empty() {
        return Err(HELP.into());
    }
    validate_duel(&next)?;
    Ok(next)
}
