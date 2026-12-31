//! Normalize the template grammar without loading a regex engine in WASM.

pub(super) const SEPARATORS: [char; 8] = ['，', '。', '、', '；', ',', ';', '！', '!'];

pub(super) fn consume(input: &mut &str, prefixes: &[&str]) -> bool {
    if let Some(rest) = prefixes.iter().find_map(|word| input.strip_prefix(word)) {
        *input = rest;
        return true;
    }
    false
}

/// Read one complete Arabic or Chinese number, rejecting malformed mixtures.
pub(super) fn read_amount(input: &mut &str) -> Option<i32> {
    let rest = input.trim_start_matches(is_numeral);
    let value = amount(&input[..input.len() - rest.len()])?;
    *input = rest;
    Some(value)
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

pub(super) fn fold(text: &str) -> String {
    let folded: String = text
        .chars()
        .filter(|ch| !ch.is_whitespace() && *ch != '\u{feff}')
        .map(|ch| match ch {
            '０'..='９' => (b'0' + (ch as u32 - '０' as u32) as u8) as char,
            _ => ch.to_ascii_lowercase(),
        })
        .collect();
    // Only a shot at a named target is a tap. Use the same trigger and
    // quantity checks as “射中” before removing any part of the request.
    if folded.contains("射击") && folded.split("射击").skip(1).all(aims_at_target) {
        folded.replace("射击", "射中")
    } else {
        folded
    }
}

fn aims_at_target(tail: &str) -> bool {
    let after_count = tail.trim_start_matches(is_numeral);
    let noun = after_count.strip_prefix('个').unwrap_or(after_count);
    noun.starts_with("标靶") || noun.starts_with("靶心")
}

pub(super) fn normalize(mut q: &str) -> String {
    let mut out = String::with_capacity(q.len());
    while let Some(ch) = q.chars().next() {
        if let Some(tail) = after_creation(q) {
            // "做一个森林游戏" describes a single game, not a target of 1.
            q = tail;
        } else if let Some((field, tail)) = replacement(q) {
            // Drop the old value in "把霓虹换成云海", but preserve the field
            // name in "把目标从8个改成12".
            out.push_str(field);
            q = tail;
        } else {
            out.push(ch);
            q = &q[ch.len_utf8()..];
        }
    }
    normalize_quantities(&out)
}

fn after_creation(q: &str) -> Option<&str> {
    [
        "做", "制作", "生成", "来", "想要", "设计", "创建", "新建", "开发", "弄", "打造", "玩",
        "要",
    ]
    .iter()
    .find_map(|word| q.strip_prefix(word))
    .and_then(|s| s.strip_prefix("一个").or_else(|| s.strip_prefix("1个")))
    .filter(|tail| !tail.starts_with("关卡"))
}

fn replacement(q: &str) -> Option<(&'static str, &str)> {
    let rest = q.strip_prefix(['从', '把', '将'])?;
    // Match the shortest source phrase, within one clause and 16 characters.
    for (index, ch) in rest.char_indices().take(16) {
        if "，。；、,".contains(ch) {
            break;
        }
        let end = index + ch.len_utf8();
        if let Some(tail) = [
            "替换成",
            "换为",
            "换成",
            "改成",
            "改为",
            "变成",
            "调到",
            "修改为",
            "改到",
        ]
        .iter()
        .find_map(|verb| rest[end..].strip_prefix(verb))
        {
            let field = [
                "目标",
                "时间",
                "时长",
                "时限",
                "对数",
                "配对数",
                "生命",
                "数量",
                "限时",
                "速度",
                "关卡数",
                "关数",
                "关卡",
            ]
            .into_iter()
            .find(|field| rest[..end].starts_with(field))
            .unwrap_or_default();
            return Some((field, tail));
        }
    }
    None
}

const DIGITS: &str = "零一二两三四五六七八九十百";

pub(super) fn is_numeral(ch: char) -> bool {
    ch.is_ascii_digit() || DIGITS.contains(ch)
}

fn normalize_quantities(mut q: &str) -> String {
    let digit = |ch: char| DIGITS.contains(ch);
    let mut out = String::with_capacity(q.len());
    while let Some(start) = q.find(digit) {
        out.push_str(&q[..start]);
        let part = &q[start..];
        q = part.trim_start_matches(digit);
        let digits = &part[..part.len() - q.len()];
        if q.starts_with([
            '秒', '个', '只', '封', '颗', '条', '次', '命', '枚', '关', '人', '对', '块', '组',
            '刀', '分', '色', '种',
        ]) || q.starts_with("分钟")
            || q.starts_with("点生命")
            || q.starts_with("标靶")
            || q.starts_with("靶心")
            || (q.is_empty() || q.starts_with(['，', '。', ',', '；']))
                && (super::numbers::stage_label(&out)
                    || super::numbers::color_label(&out)
                    || super::numbers::link_label(&out)
                    || super::numbers::score_label(&out))
        {
            out.push_str(&chinese_integer(digits).to_string());
        } else {
            out.push_str(digits);
        }
    }
    out.push_str(q);
    out
}

pub(super) fn chinese_digit(s: &str) -> Option<i32> {
    match s {
        "零" => Some(0),
        "一" => Some(1),
        "二" | "两" => Some(2),
        "三" => Some(3),
        "四" => Some(4),
        "五" => Some(5),
        "六" => Some(6),
        "七" => Some(7),
        "八" => Some(8),
        "九" => Some(9),
        _ => None,
    }
}

pub(super) fn chinese_integer(s: &str) -> i32 {
    // The original templates accept Chinese values below 100. An out-of-range
    // sentinel goes through the ordinary field-specific validation feedback.
    if s.contains('百') || s.chars().count() > 3 {
        return 999;
    }
    let digit = |v: &str| chinese_digit(v).unwrap_or(0);
    match s.split_once('十') {
        Some((left, right)) => (if left.is_empty() { 1 } else { digit(left) }) * 10 + digit(right),
        None => digit(s),
    }
}
