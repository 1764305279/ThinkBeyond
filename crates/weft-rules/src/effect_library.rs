//! Versioned, editor-only combinations. The player receives flat v1 layers,
//! never an instruction, lookup key, asset URL or dependency on this catalog.
use crate::text::{consume, fold, read_amount};
use serde::{Deserialize, Serialize};
use weft_spec::effects::{Burst, Confetti, Effects, Event, Glow, Layer, Ring, Shake, Shape};
use weft_spec::{GameSpec, Mode, Theme};

#[derive(Clone, Copy, PartialEq, Eq, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Anchor {
    HitPoint,
    Screen,
}

pub(crate) fn anchor(event: Event) -> Anchor {
    match event {
        Event::Pickup | Event::Damage => Anchor::HitPoint,
        Event::Win | Event::Loss => Anchor::Screen,
    }
}

#[derive(Debug, Serialize)]
pub struct Preset {
    pub id: &'static str,
    pub version: u8,
    pub name: &'static str,
    pub description: &'static str,
    /// Gallery graphics are reusable across all events supported by the mode.
    /// Other recipes remain tied to the single event and anchor they declare.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub group: Option<&'static str>,
    pub event: Event,
    pub anchor: Anchor,
    pub recommended: bool,
    pub layers: Vec<Layer>,
}

fn ring(color: &str, radius: u16, delay: u16, duration: u16) -> Layer {
    Layer::Ring {
        id: format!("halo-{delay}"),
        version: 1,
        delay_ms: delay,
        params: Ring {
            color: color.into(),
            radius_px: radius,
            line_width_px: 3,
            duration_ms: duration,
        },
    }
}

fn glow(color: &str, radius: u16, intensity: u8, duration: u16) -> Layer {
    Layer::Glow {
        id: "light".into(),
        version: 1,
        delay_ms: 0,
        params: Glow {
            color: color.into(),
            radius_px: radius,
            intensity,
            duration_ms: duration,
        },
    }
}

fn burst(shape: Shape, color: &str, count: u8, speed: u16, delay: u16, duration: u16) -> Layer {
    Layer::Burst {
        id: if shape == Shape::Star {
            "stars"
        } else {
            "chips"
        }
        .into(),
        version: 1,
        delay_ms: delay,
        params: Burst {
            shape,
            color: color.into(),
            count,
            speed_px_per_sec: speed,
            duration_ms: duration,
        },
    }
}

fn confetti(colors: &[&str], count: u8) -> Layer {
    Layer::Confetti {
        id: "ribbons".into(),
        version: 1,
        delay_ms: 60,
        params: Confetti {
            colors: colors.iter().map(|s| s.to_string()).collect(),
            count,
            speed_px_per_sec: 295,
            duration_ms: 1550,
        },
    }
}

/// Each event has one suggested recipe. Use only modes that emit the corresponding
/// hit and outcome events in the classic editor.
pub fn catalog(cfg: &GameSpec) -> Result<Vec<Preset>, String> {
    use Event::*;
    use Shape::*;
    use Theme::*;
    if !matches!(cfg.mode, Mode::Tap | Mode::Avoid | Mode::Collect) {
        return Err("预设特效适用于飞行收集、点选寻宝和极限躲避。".into());
    }
    crate::validate(cfg)?;
    let (pickup, damage, win, loss) = match cfg.theme {
        Sea | Sky | Aurora => ("ripple", "shield", "tide", "mist"),
        Neon | Orbit | Modern => ("pulse", "impact", "prism", "eclipse"),
        Ink | Gothic => ("moon", "warning", "stars", "mist"),
        Wood | Hellas | Palace | Egypt => ("firefly", "warning", "festival", "dusk"),
    };
    let mut entries = Vec::new();
    let mut add = |event, id, name, description, layers| {
        entries.push(Preset {
            id,
            version: 1,
            name,
            description,
            group: None,
            event,
            anchor: anchor(event),
            recommended: [pickup, damage, win, loss].contains(&id),
            layers,
        });
    };
    if cfg.mode != Mode::Avoid {
        add(
            Pickup,
            "firefly",
            "萤火绽放",
            "金色光圈先亮，星屑随后散开",
            vec![
                ring("#ffd45a", 48, 0, 320),
                burst(Star, "#fff2a6", 8, 150, 80, 500),
            ],
        );
        add(
            Pickup,
            "ripple",
            "水波涟漪",
            "两道蓝色涟漪从落点荡开",
            vec![ring("#83faff", 57, 0, 390), ring("#64baff", 41, 95, 355)],
        );
        add(
            Pickup,
            "pulse",
            "霓虹脉冲",
            "青色闪光中飞出紫色碎片",
            vec![
                glow("#39f6ff", 54, 58, 245),
                burst(Square, "#de95ff", 10, 210, 20, 340),
            ],
        );
        add(
            Pickup,
            "moon",
            "月白微光",
            "一抹月白柔光，无飞散粒子",
            vec![glow("#e5f5ff", 54, 68, 430)],
        );
    }
    add(
        Damage,
        "warning",
        "红色警示",
        "暖红光环闪过，不震屏",
        vec![glow("#ff526e", 66, 44, 245), ring("#ff776b", 56, 0, 295)],
    );
    add(
        Damage,
        "impact",
        "轻微受伤",
        "红色碎片伴随短促轻震",
        vec![
            burst(Square, "#ff526b", 9, 186, 0, 370),
            Layer::Shake {
                id: "jolt".into(),
                version: 1,
                delay_ms: 0,
                params: Shake {
                    amplitude_px: 3,
                    duration_ms: 125,
                },
            },
        ],
    );
    add(
        Damage,
        "shield",
        "护盾破裂",
        "橙色护盾碎成亮片，不震屏",
        vec![
            ring("#ff8e46", 62, 0, 205),
            burst(Square, "#ffc18a", 7, 155, 65, 340),
        ],
    );
    add(
        Win,
        "festival",
        "金彩庆典",
        "金色柔光亮起，暖色彩纸飘落",
        vec![
            glow("#ffcb59", 175, 44, 750),
            confetti(&["#ffe498", "#fe947a", "#a1fcd4"], 36),
        ],
    );
    add(
        Win,
        "tide",
        "潮汐礼赞",
        "蓝绿光圈与海风色彩纸",
        vec![
            ring("#6ff7ef", 174, 0, 690),
            confetti(&["#5ce7ff", "#85ffdc", "#fff5c5"], 28),
        ],
    );
    add(
        Win,
        "prism",
        "霓虹派对",
        "紫色光环伴随多彩纸片",
        vec![
            glow("#ad7aff", 156, 42, 670),
            ring("#f48aff", 190, 45, 675),
            confetti(&["#f87dff", "#6defff", "#ae8dff", "#ffff97"], 42),
        ],
    );
    add(
        Win,
        "stars",
        "星河加冕",
        "银色星屑向外散开，无彩纸",
        vec![
            glow("#e3efff", 140, 35, 695),
            burst(Star, "#fff7c4", 22, 240, 60, 940),
        ],
    );
    add(
        Loss,
        "dusk",
        "暮色余晖",
        "琥珀色柔光缓缓熄灭",
        vec![glow("#ff946e", 138, 36, 775)],
    );
    add(
        Loss,
        "mist",
        "薄雾渐隐",
        "一圈蓝灰色的微光消退",
        vec![glow("#aec2ef", 152, 29, 820)],
    );
    add(
        Loss,
        "eclipse",
        "黯星回声",
        "紫色光圈逐层淡出",
        vec![ring("#a492e3", 125, 0, 560), ring("#8574ae", 105, 150, 525)],
    );
    // Keep one id per graphic. The default event applies to a name without
    // an explicit trigger, e.g. "御剑飞行" in the studio chat.
    let default_event = if cfg.mode == Mode::Avoid {
        Damage
    } else {
        Pickup
    };
    entries.extend(crate::motif_catalog::motifs(default_event));
    Ok(entries)
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, rename_all = "camelCase")]
pub struct Request {
    pub schema_version: u8,
    pub base_revision: u32,
    pub operations: Vec<Operation>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields, tag = "op", rename_all = "camelCase")]
pub enum Operation {
    Complete {},
    UsePreset {
        event: Event,
        id: String,
        version: u8,
    },
    Describe {
        event: Option<Event>,
        text: String,
    },
    SetBinding {
        event: Event,
        anchor: Anchor,
        layers: Vec<Layer>,
    },
    UpdateLayer {
        event: Event,
        id: String,
        params: CountEdit,
    },
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CountEdit {
    pub count: u8,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Proposal {
    pub base_revision: u32,
    pub effects: Effects,
    pub changed: Vec<Event>,
}

fn binding(effects: &mut Effects, event: Event) -> &mut Option<Vec<Layer>> {
    match event {
        Event::Pickup => &mut effects.pickup,
        Event::Damage => &mut effects.damage,
        Event::Win => &mut effects.win,
        Event::Loss => &mut effects.loss,
    }
}

const UNAVAILABLE: &str = "当前玩法没有这个事件，极限躲避可选择受伤、胜利或失败。";
const UNKNOWN: &str = "请使用当前事件的组合名称，或输入“补齐特效”。规则和特效请分开修改。";

fn ensure_event(entries: &[Preset], event: Event) -> Result<(), String> {
    if entries.iter().any(|p| p.event == event) {
        Ok(())
    } else {
        Err(UNAVAILABLE.into())
    }
}

fn complete(entries: &[Preset], next: &mut Effects) {
    for entry in entries.iter().filter(|p| p.recommended) {
        binding(next, entry.event).get_or_insert_with(|| entry.layers.clone());
    }
}

fn describe(
    entries: &[Preset],
    next: &mut Effects,
    selected: Option<Event>,
    text: &str,
) -> Result<(), String> {
    if text.chars().count() > 240 {
        return Err("特效描述请限制在 240 字内。".into());
    }
    let folded = fold(text);
    let mut q = folded.trim_end_matches(['。', '！', '!']);
    consume(&mut q, &["请帮我", "帮我", "请"]);
    if matches!(
        q,
        "补齐特效" | "一键补齐特效" | "自动搭配特效" | "推荐特效" | "添加特效"
    ) {
        complete(entries, next);
        return Ok(());
    }
    let explicit = if consume(&mut q, &["点中目标", "拾取", "收集到", "命中"]) {
        Some(Event::Pickup)
    } else if consume(&mut q, &["受伤", "扣血"]) {
        Some(Event::Damage)
    } else if consume(&mut q, &["胜利", "获胜", "通关"]) {
        Some(Event::Win)
    } else if consume(&mut q, &["失败", "落败"]) {
        Some(Event::Loss)
    } else {
        None
    };
    if explicit.is_some() {
        consume(&mut q, &["的时候", "时", "后"]);
    }
    consume(
        &mut q,
        &[
            "特效换成",
            "特效改成",
            "换成",
            "改成",
            "使用",
            "播放",
            "用",
            "加上",
            "加",
            "放",
        ],
    );
    if let Some(p) = entries.iter().find(|p| p.name == q) {
        let event = if p.group.is_some() {
            let target = explicit.or(selected).unwrap_or(p.event);
            ensure_event(entries, target)?;
            target
        } else if explicit.is_some_and(|e| e != p.event) {
            return Err(UNKNOWN.into());
        } else {
            p.event
        };
        *binding(next, event) = Some(p.layers.clone());
        return Ok(());
    }
    let event = explicit.or(selected).unwrap_or(Event::Pickup);
    ensure_event(entries, event)?;
    let slot = binding(next, event);
    match q {
        "关闭特效" if explicit.is_some() || selected.is_some() => {
            *slot = Some(vec![]);
            return Ok(());
        }
        "星星减半" | "星屑减半" | "星星减半，光圈保留" | "星星减半,光圈保留" =>
        {
            let layers = slot.as_mut().ok_or("先选择含星屑的组合。")?;
            if q.contains("光圈") && !layers.iter().any(|l| matches!(l, Layer::Ring { .. })) {
                return Err("当前组合没有可保留的光圈。".into());
            }
            let mut stars = layers.iter_mut().filter_map(|l| match l {
                Layer::Burst { params, .. } if params.shape == Shape::Star => Some(params),
                _ => None,
            });
            let params = stars.next().ok_or("当前组合没有星屑。")?;
            if stars.next().is_some() {
                return Err("有多层星屑，请在特效面板选中要调整的图层。".into());
            }
            params.count = params.count.div_ceil(2);
            return Ok(());
        }
        _ => {}
    }
    if event != Event::Pickup {
        return Err(UNKNOWN.into());
    }
    let mut layers = entries
        .iter()
        .find(|p| p.id == "firefly")
        .ok_or(UNAVAILABLE)?
        .layers
        .clone();
    let [
        Layer::Ring { params: halo, .. },
        Layer::Burst {
            params: stars,
            delay_ms,
            ..
        },
    ] = layers.as_mut_slice()
    else {
        return Err(UNKNOWN.into());
    };
    if consume(
        &mut q,
        &["先扩散一圈金光", "先扩散一圈金色光圈", "金色光圈", "光圈"],
    ) {
        consume(&mut q, &["，", ","]);
    } else if consume(&mut q, &["蓝色光圈", "蓝光圈"]) {
        halo.color = "#66baff".into();
        stars.color = "#9ae7ff".into();
    } else {
        return Err(UNKNOWN.into());
    }
    let delayed = consume(&mut q, &["过", "延迟"]);
    if delayed {
        *delay_ms = read_amount(&mut q)
            .and_then(|n| n.try_into().ok())
            .ok_or(UNKNOWN)?;
        if !consume(&mut q, &["毫秒"]) {
            return Err(UNKNOWN.into());
        }
    }
    if q.is_empty() && !delayed {
        layers.truncate(1)
    } else {
        if !consume(&mut q, &["飘出", "散开", "配", "加", "和", "搭配"]) {
            return Err(UNKNOWN.into());
        }
        if let Some(n) = read_amount(&mut q) {
            stars.count = n.try_into().map_err(|_| "星屑数量应为 1 到 64。")?;
            consume(&mut q, &["颗", "个"]);
        }
        if !consume(&mut q, &["星星", "星屑", "星"]) {
            return Err(UNKNOWN.into());
        }
        consume(&mut q, &["，半秒消失", ",半秒消失", "半秒消失"]);
        if !q.is_empty() {
            return Err(UNKNOWN.into());
        }
    }
    *slot = Some(layers);
    Ok(())
}

/// Apply atomically on a clone. Even a later replacement cannot hide an invalid
/// intermediate binding. No draft, project or simulation is owned by this API.
pub fn plan(
    cfg: &GameSpec,
    old: &Effects,
    revision: u32,
    request: Request,
) -> Result<Proposal, String> {
    if request.schema_version != 1 || revision == 0 || revision != request.base_revision {
        return Err("特效请求版本不支持或草稿已经变化，请刷新后重试。".into());
    }
    if !(1..=8).contains(&request.operations.len()) {
        return Err("每次请提交 1 到 8 项特效操作。".into());
    }
    old.validate()?;
    let entries = catalog(cfg)?;
    let mut next = old.clone();
    for op in request.operations {
        match op {
            Operation::Complete {} => complete(&entries, &mut next),
            Operation::UsePreset { event, id, version } => {
                ensure_event(&entries, event)?;
                let p = entries
                    .iter()
                    .find(|e| {
                        (e.event == event || e.group.is_some())
                            && e.id == id
                            && e.version == version
                    })
                    .ok_or("请使用当前事件目录中的组合 ID 和版本。")?;
                *binding(&mut next, event) = Some(p.layers.clone());
            }
            Operation::SetBinding {
                event,
                anchor: at,
                layers,
            } => {
                ensure_event(&entries, event)?;
                if at != anchor(event) {
                    return Err("拾取和受伤使用命中点，胜负使用屏幕中心。".into());
                }
                *binding(&mut next, event) = Some(layers);
            }
            Operation::UpdateLayer { event, id, params } => {
                ensure_event(&entries, event)?;
                let layers = binding(&mut next, event)
                    .as_mut()
                    .ok_or("请先选择一个组合。")?;
                let count = layers
                    .iter_mut()
                    .find_map(|l| match l {
                        Layer::Burst {
                            id: key, params, ..
                        } if key == &id => Some(&mut params.count),
                        Layer::Confetti {
                            id: key, params, ..
                        } if key == &id => Some(&mut params.count),
                        _ => None,
                    })
                    .ok_or("请指定已有的粒子或彩纸图层 ID。")?;
                *count = params.count;
            }
            Operation::Describe { event, text } => {
                if let Some(e) = event {
                    ensure_event(&entries, e)?
                }
                describe(&entries, &mut next, event, &text)?;
            }
        }
        next.validate()?;
    }
    let changed = [
        (Event::Pickup, old.pickup != next.pickup),
        (Event::Damage, old.damage != next.damage),
        (Event::Win, old.win != next.win),
        (Event::Loss, old.loss != next.loss),
    ]
    .into_iter()
    .filter_map(|(e, changed)| changed.then_some(e))
    .collect();
    Ok(Proposal {
        base_revision: revision,
        effects: next,
        changed,
    })
}
