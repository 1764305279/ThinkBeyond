//! Chinese intent decoding for the versioned physics preset catalog.
//!
//! This decoder deliberately returns a preset reference instead of executable
//! physics.  Anything outside the registered parameters stays an error so an
//! incomplete sentence cannot silently create a broken game.

use crate::text::{fold, is_numeral, read_amount};
use weft_spec::{PhysicsDifficulty, PhysicsParameters, PhysicsPresetId, PhysicsPresetRef};

const HELP: &str =
    "整条要求未应用。当前支持篮球投篮和台球，可设置目标、限时或杆数。请只选择一种物理玩法。";

const HOOPS: &[&str] = &["篮球", "投篮", "投球"];
const POOL: &[&str] = &["台球", "桌球", "打球台"];

/// Route even conflicting requests to the preset decoder for clarification.
pub fn mentions_physics(text: &str) -> bool {
    let folded = fold(text);
    contains_any(&folded, HOOPS) || contains_any(&folded, POOL)
}

pub fn validate_physics(spec: &PhysicsPresetRef) -> Result<(), String> {
    spec.validate()
}

/// Create a new physics preset from one complete Chinese sentence.
pub fn analyze_physics(text: &str) -> Result<PhysicsPresetRef, String> {
    decode_physics_inner(text, None)
}

/// Apply a sentence atomically to an existing preset.  Changing from one
/// physical sport to another requires creating a new draft so the old draft
/// cannot be partially rewritten.
pub fn decode_physics(text: &str, old: &PhysicsPresetRef) -> Result<PhysicsPresetRef, String> {
    decode_physics_inner(text, Some(old))
}

fn decode_physics_inner(
    text: &str,
    old: Option<&PhysicsPresetRef>,
) -> Result<PhysicsPresetRef, String> {
    let folded = fold(text);
    let basketball = contains_any(&folded, HOOPS);
    let billiards = contains_any(&folded, POOL);
    if basketball && billiards {
        return Err(HELP.into());
    }
    if contains_any(&folded, &["自定义公式", "任意脚本", "自由物理"]) {
        return Err("物理公式和脚本不能由模型直接写入，请选择已验证的物理预设。".into());
    }

    let requested = if basketball {
        Some(PhysicsPresetId::Basketball)
    } else if billiards {
        Some(PhysicsPresetId::Billiards)
    } else {
        None
    };
    let preset = requested
        .or_else(|| old.map(|spec| spec.preset))
        .ok_or(HELP)?;
    if let Some(previous) = old
        && previous.preset != preset
    {
        return Err("不能在同一草稿中切换物理预设，请创建新的物理草稿。".into());
    }

    let mut spec = old.cloned().unwrap_or_else(|| match preset {
        PhysicsPresetId::Basketball => PhysicsPresetRef::basketball_default(),
        PhysicsPresetId::Billiards => PhysicsPresetRef::billiards_default(),
    });
    spec.validate()?;
    let changes = parse_changes(&folded, preset)?;
    match &mut spec.parameters {
        PhysicsParameters::Basketball(p) => {
            p.shot_count = changes.target.unwrap_or(p.shot_count);
            p.time_seconds = changes.time.unwrap_or(p.time_seconds);
            p.difficulty = changes.difficulty.unwrap_or(p.difficulty);
        }
        PhysicsParameters::Billiards(p) => {
            if let Some(target) = changes.target {
                p.target_potted = target.try_into().map_err(|_| HELP)?;
            }
            p.ball_count = changes.balls.unwrap_or(p.ball_count);
            p.max_strokes = changes.strokes.unwrap_or(p.max_strokes);
            p.time_seconds = changes.time.unwrap_or(p.time_seconds);
        }
    }
    spec.validate()?;
    Ok(spec)
}

fn contains_any(input: &str, words: &[&str]) -> bool {
    words.iter().any(|word| input.contains(word))
}

#[derive(Default)]
struct Changes {
    time: Option<u16>,
    difficulty: Option<PhysicsDifficulty>,
    balls: Option<u8>,
    target: Option<u16>,
    strokes: Option<u16>,
}

fn take(input: &mut &str, words: &[&str]) -> bool {
    for word in words {
        if let Some(rest) = input.strip_prefix(word) {
            *input = rest;
            return true;
        }
    }
    false
}

fn set_once<T>(slot: &mut Option<T>, value: T) -> Result<(), String> {
    if slot.replace(value).is_some() {
        return Err("整条要求未应用。请为每个参数只设置一个值。".into());
    }
    Ok(())
}

fn number(input: &mut &str) -> Result<u16, String> {
    take(
        input,
        &[
            "改为",
            "改成",
            "改到",
            "设为",
            "设置为",
            "为",
            "到",
            "是",
            "有",
            "共",
        ],
    );
    read_amount(input)
        .and_then(|n| u16::try_from(n).ok())
        .ok_or_else(|| HELP.into())
}

// Consume every value together with its label and unit. Unknown fragments
// must never disappear just because a different parameter was recognized.
fn parse_changes(mut input: &str, preset: PhysicsPresetId) -> Result<Changes, String> {
    let mut changes = Changes::default();
    let mut recognized = false;
    let hoops = preset == PhysicsPresetId::Basketball;
    while !input.is_empty() {
        if take(
            &mut input,
            &[
                "请",
                "帮我",
                "我想要",
                "我想",
                "制作",
                "设计",
                "生成",
                "创建",
                "做",
                "玩",
                "一个",
                "一款",
                "一局",
                "个",
                "游戏",
                "模式",
                "的",
                "过关",
                "通关",
                "，",
                "。",
                "、",
                "；",
                ",",
                ";",
                "！",
                "!",
            ],
        ) {
            continue;
        }
        recognized = true;
        if hoops && take(&mut input, &["打篮球", "篮球", "投篮", "投球"])
            || !hoops && take(&mut input, &["打台球", "打桌球", "台球", "桌球", "打球台"])
        {
            continue;
        }
        if hoops && take(&mut input, &["半场"]) {
            continue;
        }
        if hoops && take(&mut input, &["简单", "容易"]) {
            set_once(&mut changes.difficulty, PhysicsDifficulty::Easy)?;
        } else if hoops && take(&mut input, &["困难", "挑战"]) {
            set_once(&mut changes.difficulty, PhysicsDifficulty::Hard)?;
        } else if hoops && take(&mut input, &["普通", "标准"]) {
            set_once(&mut changes.difficulty, PhysicsDifficulty::Normal)?;
        } else if !hoops && take(&mut input, &["球数", "球的数量"]) {
            set_once(
                &mut changes.balls,
                number(&mut input)?.try_into().map_err(|_| HELP)?,
            )?;
            take(&mut input, &["个球", "颗球", "球", "个", "颗"]);
        } else if !hoops && take(&mut input, &["杆数", "最多击球", "最多打", "最多"]) {
            set_once(&mut changes.strokes, number(&mut input)?)?;
            take(&mut input, &["杆", "次"]);
        } else if take(&mut input, &["限时", "时长", "时间"]) || input.starts_with(is_numeral)
        {
            let value = number(&mut input)?;
            let seconds = if take(&mut input, &["分钟"]) {
                value.checked_mul(60).ok_or(HELP)?
            } else if take(&mut input, &["秒钟", "秒"]) {
                value
            } else {
                return Err(HELP.into());
            };
            take(&mut input, &["内"]);
            set_once(&mut changes.time, seconds)?;
        } else {
            let labels: &[&str] = if hoops {
                &["目标进球", "目标投进", "投进", "进球", "目标", "进"]
            } else {
                &["目标入袋", "目标打进", "打进", "入袋", "进球", "目标", "进"]
            };
            if !take(&mut input, labels) {
                return Err(HELP.into());
            }
            set_once(&mut changes.target, number(&mut input)?)?;
            take(&mut input, &["个球", "颗球", "球", "个", "颗"]);
        }
    }
    if !recognized {
        return Err(HELP.into());
    }
    Ok(changes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use weft_spec::{BasketballParameters, BilliardsParameters};

    #[test]
    fn creates_a_complete_basketball_preset_from_one_sentence() {
        let spec = analyze_physics("做一个篮球游戏，30秒投进8球，困难").unwrap();
        assert_eq!(spec.preset, PhysicsPresetId::Basketball);
        assert_eq!(
            spec.parameters,
            PhysicsParameters::Basketball(BasketballParameters {
                shot_count: 8,
                time_seconds: 30,
                difficulty: PhysicsDifficulty::Hard,
            })
        );
    }

    #[test]
    fn edits_billiards_without_changing_the_preset() {
        let old = PhysicsPresetRef::billiards_default();
        let next = decode_physics("台球，球数8，进4球，最多打30杆，限时600秒", &old).unwrap();
        assert_eq!(next.preset, PhysicsPresetId::Billiards);
        assert_eq!(
            next.parameters,
            PhysicsParameters::Billiards(BilliardsParameters {
                ball_count: 8,
                target_potted: 4,
                max_strokes: 30,
                time_seconds: 600,
            })
        );
    }

    #[test]
    fn mixed_sports_and_arbitrary_physics_are_rejected() {
        assert!(analyze_physics("篮球和台球混在一起").is_err());
        assert!(analyze_physics("做个篮球游戏，使用自定义公式").is_err());
    }
}
