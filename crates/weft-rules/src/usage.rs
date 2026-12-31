//! Model selection never grants permission to send arbitrary prose. Only a
//! fully understood template plus an explicit balancing request can go online.
use super::{contains, coverage, decode, mode, text, theme, unsupported, validate};
use serde::{Deserialize, Serialize};
use weft_spec::{GameSpec, Mode};

#[derive(Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Task {
    Create,
    Edit,
    Remix,
}

#[derive(Serialize)]
pub struct Decision {
    pub kind: Task,
    pub status: &'static str,
    pub reason: &'static str,
    pub fields: Vec<&'static str>,
    pub cfg: Option<GameSpec>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub required_mode: Option<Mode>,
    pub message: String,
}

fn fields(base: GameSpec, next: GameSpec, balance: bool) -> Vec<&'static str> {
    [
        ("theme", base.theme != next.theme),
        ("mode", base.mode != next.mode),
        ("time", balance || base.time != next.time),
        (
            "target",
            next.mode != Mode::Avoid && (balance || base.target != next.target),
        ),
        ("lives", balance || base.lives != next.lives),
        ("speed", balance || base.speed != next.speed),
        ("item", next.mode != Mode::Avoid && base.item != next.item),
    ]
    .into_iter()
    .filter_map(|(key, writable)| writable.then_some(key))
    .collect()
}

// decode intentionally tolerates surrounding prose for legacy offline files.
// For a service request, account for the *entire* clause before reusing decode.
fn template_clause(mut s: &str) -> bool {
    const WORDS: &str = "我想要 我想 我要 帮我 请 做一个 做一局 做 生成 创建 设计
        制作 来一局 一个 一局 小游戏 游戏 玩法 模式 挑战 场景 主题
        背景 改成 改为 换成 换为 变成 调为 设为 把 将 从
        到 森林 树林 林间 丛林 草地 云海 天空 云 天际 飞岛
        白天 霓虹 赛博 城市 都市 夜晚 夜空 夜景 深海 海底 海洋
        潜水 水下 大海 海中 驾驶 纸飞机 飞机 飞行 收集 搜集 接住
        拾取 吃到 极限 躲避 避开 闪避 生存 坚持 存活 撑过 只躲
        躲 点选 寻宝 点击 点亮 点按 点中 萤火虫 星星 星光 星
        钻石 宝石 水晶 信封 封信 信件 邮件 目标物 目标 数量 时间
        时长 限时 生命值 生命 条命 点生命 命 次机会 速度 难度 降低难度
        速度降低 速度提高 快一点 慢一点 慢点 快点 加速 减速 加快 减慢 简单
        舒缓 轻松 容易 休闲 快速 困难 极速 高难 更难 中等 标准
        正常 快 慢 延长 缩短 增加 减少 加 减 给我 给
        有 分钟 秒 颗 个 枚 只 条 封 在 中
        里 内 的 并 和 再 为 吧 了 就能通关";
    while !s.is_empty() {
        if let Some(rest) = WORDS
            .split_ascii_whitespace()
            .find_map(|w| s.strip_prefix(w))
        {
            s = rest;
        } else if let Some(rest) = s.strip_prefix(text::is_numeral) {
            s = rest;
        } else {
            return false;
        }
    }
    true
}

fn balancing(s: &str) -> bool {
    let s = s.strip_prefix("请").unwrap_or(s);
    [
        "帮新手",
        "为新手",
        "帮我",
        "为高手",
        "按新手水平",
        "根据玩家水平",
        "",
    ]
    .iter()
    .any(|prefix| {
        matches!(
            s.strip_prefix(prefix),
            Some("平衡难度" | "搭配时长和目标" | "平衡游戏难度")
        )
    })
}

pub fn classify(text: &str, kind: Task, old: Option<GameSpec>, forced: Option<Mode>) -> Decision {
    let stop = |status, reason, message: &str| Decision {
        kind,
        status,
        reason,
        message: message.into(),
        fields: vec![],
        cfg: None,
        required_mode: None,
    };
    let clarify = || {
        stop(
            "clarify",
            "unclear",
            "请单独描述游戏玩法或要修改的参数，例如“森林寻宝，限时 30 秒”。",
        )
    };
    let context = || {
        stop(
            "clarify",
            "missing_context",
            "请先选择要修改的作品，再描述改动。",
        )
    };
    let unavailable = || {
        stop(
            "unsupported",
            "unsupported",
            "当前只支持飞行收集、极限躲避和点选寻宝的规则编辑。",
        )
    };
    let base = match (kind, old) {
        (Task::Create, _) => GameSpec::default(),
        (_, Some(cfg)) if validate(&cfg).is_ok() => cfg,
        _ => return context(),
    };
    let q = text::fold(text);
    if q.is_empty() || q.chars().count() > 240 {
        return clarify();
    }
    let mut rules = Vec::new();
    let mut balance = false;
    let mut target_only = false;
    let mut unrelated = false;
    let mut missing = false;
    for clause in q
        .split(['，', '。', '；', '、', ',', ';', '！', '!'])
        .filter(|s| !s.is_empty())
    {
        if matches!(clause, "只改目标" | "只改目标数量" | "只调整目标数量") {
            if target_only {
                return clarify();
            }
            target_only = true;
        } else if balancing(clause) {
            if balance {
                return clarify();
            }
            balance = true;
        } else if contains(
            clause,
            &[
                "论文",
                "报表",
                "通用助手",
                "天气预报",
                "翻译",
                "写信",
                "写代码",
                "总结文章",
            ],
        ) {
            // Never extract an edit out of the middle of an unrelated sentence.
            if mode(clause).is_some() || clause.contains("秒") {
                return clarify();
            }
            unrelated = true;
        } else if unsupported(clause)
            || coverage::check(
                clause,
                clause,
                forced.or_else(|| mode(clause)).unwrap_or(base.mode),
            )
            .is_err()
            || contains(
                clause,
                &[
                    "对白", "剧情", "村长", "银行", "角色", "地图", "背包", "装备", "素材",
                ],
            )
        {
            missing = true;
        } else if template_clause(clause) {
            rules.push(clause);
        } else {
            return clarify();
        }
    }
    if target_only
        && (!balance
            || kind == Task::Create
            || !rules.is_empty()
            || base.mode == Mode::Avoid
            || forced.is_some_and(|m| m != base.mode))
    {
        return clarify();
    }
    if balance && (unrelated || missing) {
        return clarify();
    }
    if rules.is_empty() {
        if missing {
            return unavailable();
        }
        if unrelated {
            return stop(
                "reject",
                "unrelated",
                "思无界目前支持创建和修改游戏。试试“在森林里点击 12 只萤火虫”。",
            );
        }
        if !balance {
            return clarify();
        }
    }
    let request = rules.join("，").replace("点中", "点击");
    if kind == Task::Create && forced.is_none() && mode(&request).is_none() {
        if theme(&request).is_some() {
            return stop(
                "clarify",
                "choose_mode",
                "想玩哪一种？请选择点选寻宝、飞行收集或极限躲避。",
            );
        }
        return if contains(&request, &["改", "换", "目标", "只", "秒", "生命", "速度"]) {
            context()
        } else {
            clarify()
        };
    }
    let next = if request.is_empty() {
        GameSpec {
            mode: forced.unwrap_or(base.mode),
            ..base
        }
    } else {
        match decode(&request, &base, forced) {
            Ok(cfg) => cfg,
            Err(msg) => return stop("clarify", "invalid_rules", &msg),
        }
    };
    if next.mode == Mode::Avoid && (next.target != base.target || next.item != base.item) {
        return clarify();
    }
    let fields = if target_only {
        vec!["target"]
    } else {
        fields(base, next, balance)
    };
    let (status, reason, message) = if balance {
        ("cloud", "balance", "")
    } else if unrelated || missing {
        if fields.is_empty() {
            return clarify();
        }
        (
            "confirm",
            "mixed",
            if unrelated {
                "已忽略与游戏无关的部分。"
            } else {
                "已忽略暂不支持的玩法或素材。"
            },
        )
    } else {
        ("local", "matched", "")
    };
    Decision {
        kind,
        status,
        reason,
        fields,
        cfg: (!balance).then_some(next),
        required_mode: balance.then_some(next.mode),
        message: message.into(),
    }
}
