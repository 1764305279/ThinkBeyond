//! Separate independent appearance edits from the existing game-rule grammar.
//! Unrecognised clauses are deliberately left intact for the strict decoder.
#[derive(Debug, Default)]
pub struct PreviewRequest {
    pub rules: String,
    pub tone: Option<&'static str>,
    pub keep_time: bool,
    pub keep_target: bool,
}

fn button_tone(clause: &str) -> Option<&'static str> {
    let text = clause.strip_prefix('把').unwrap_or(clause);
    let rest = [
        "开场按钮颜色",
        "开始按钮颜色",
        "开场按钮",
        "开始按钮",
        "按钮颜色",
        "按钮",
        "主题色",
        "配色",
        "颜色",
    ]
    .iter()
    .find_map(|name| text.strip_prefix(name))?;
    if matches!(
        rest,
        "换回去" | "改回去" | "恢复原色" | "改回原色" | "换回来" | "还原"
    ) {
        return Some("original");
    }
    let color = ["换成", "改为", "改成", "设为", "变成", "换为", "用"]
        .iter()
        .find_map(|verb| rest.strip_prefix(verb))?;
    match color.trim_end_matches('色') {
        "薄荷绿" | "绿" => Some("mint"),
        "天蓝" | "蓝" => Some("blue"),
        "丁香紫" | "紫" => Some("lilac"),
        "珊瑚橙" | "橙" => Some("peach"),
        "日光黄" | "黄" => Some("gold"),
        _ => None,
    }
}

pub fn split_preview(text: &str, target: u32) -> Result<PreviewRequest, String> {
    let mut request = PreviewRequest::default();
    let mut rules = Vec::new();
    for raw in text.split(['，', ',', '。', '；', ';', '\n', '、']) {
        let clause: String = raw.chars().filter(|c| !c.is_whitespace()).collect();
        let clause = clause.strip_prefix("请").unwrap_or(&clause);
        if let Some(tone) = button_tone(clause) {
            if request.tone.is_some_and(|previous| previous != tone) {
                return Err("请为开场按钮选择一种颜色。".to_owned());
            }
            request.tone = Some(tone);
        } else if matches!(
            clause,
            "时间别动" | "时间不变" | "限时不变" | "保持时间不变" | "时间保持不变" | "保留时间"
        ) {
            request.keep_time = true;
        } else if ["只", "个", "颗"]
            .iter()
            .any(|unit| clause == format!("{target}{unit}保留"))
            || matches!(
                clause,
                "目标不变" | "目标别动" | "保留目标" | "目标保持不变" | "数量不变"
            )
        {
            request.keep_target = true;
        } else if !clause.is_empty() {
            rules.push(raw.trim());
        }
    }
    request.rules = if request.tone.is_none() && !request.keep_time && !request.keep_target {
        text.to_owned()
    } else {
        rules.join("，")
    };
    Ok(request)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn separates_only_complete_registered_edits() {
        let edit = split_preview("把开场按钮换成薄荷绿，目标改成 8 只，时间别动。", 12).unwrap();
        assert_eq!(edit.tone, Some("mint"));
        assert_eq!(edit.rules, "目标改成 8 只");
        assert!(edit.keep_time);
        assert_eq!(
            split_preview("颜色换回去，8 只保留", 8).unwrap().tone,
            Some("original")
        );
        assert!(split_preview("8 只保留", 8).unwrap().keep_target);
        assert!(!split_preview("8 只保留", 12).unwrap().keep_target);
        assert!(split_preview("按钮改成蓝色，配色改成绿色", 12).is_err());
        for text in [
            "不要把按钮改为蓝色",
            "按钮改为蓝色并增加怪物",
            "颜色换成粉色",
            "限时30秒，目标8只",
        ] {
            let untouched = split_preview(text, 12).unwrap();
            assert_eq!(untouched.rules, text);
            assert_eq!(untouched.tone, None);
        }
    }
}
