use weft_spec::GameSpec;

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

fn seconds(unit: &str) -> bool {
    unit.strip_prefix('s')
        .is_some_and(|tail| !tail.starts_with(|ch: char| ch.is_ascii_alphanumeric() || ch == '_'))
}

fn quantity(unit: &str) -> bool {
    starts(unit, &["颗", "只", "枚", "封", "星", "宝石", "水晶"])
        || unit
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

impl Amount {
    fn assign(self, field: &mut i32) -> bool {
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
            true
        } else {
            false
        }
    }
}

/// The last explicit quantity takes precedence over a unitless field label.
/// All deltas are relative to the original draft, never an intermediate edit.
pub(super) fn apply(q: &str, next: &mut GameSpec) -> Result<bool, String> {
    let mut lives = Amount::default();
    let mut time = Amount::default();
    let mut target = Amount::default();
    let mut rest = q;
    while let Some(start) = rest.find(|ch: char| ch.is_ascii_digit()) {
        let number = &rest[start..];
        let prefix = &q[..q.len() - number.len()];
        let before = prefix.strip_suffix('-').unwrap_or(prefix);
        rest = number.trim_start_matches(|ch: char| ch.is_ascii_digit());
        let raw = &q[before.len()..q.len() - rest.len()];
        // Never allow a very large value to wrap back into the accepted range.
        let n = raw.parse::<i32>().unwrap_or(i32::MAX);
        // Bind an explicit unit once. For example, “收集 30s” sets the timer
        // and must not also use 30 as the target via the preceding verb.
        if starts(rest, &["条命", "条生命", "点生命", "命", "次机会"]) {
            lives.explicit = Some(n);
            if !rest.starts_with("次机会") {
                lives.increase |= ends(prefix, &["加", "额外给", "多给", "再给"]);
                lives.decrease |= ends(prefix, &["减", "减少", "扣掉"]);
            }
        } else if starts(rest, &["秒", "分钟"]) {
            let delta = if rest.starts_with("分钟") {
                n.saturating_mul(60)
            } else {
                n
            };
            time.explicit = Some(delta);
            time.increase |= ends(prefix, &["延长", "加"]);
            time.decrease |= ends(prefix, &["缩短", "减少", "减"]);
        } else if seconds(rest) {
            time.explicit = Some(n);
        } else if quantity(rest) {
            super::coverage::check_object(rest)?;
            target.explicit = Some(n);
        } else if labelled(
            before,
            &["生命值", "生命", "血量", "命数"],
            &["增加到", "调为", "为", "改成", "改为", "设为", "设成", "到"],
        ) {
            lives.label.get_or_insert(n);
        } else if labelled(before, &["限时", "时间"], &["调为", "设为", "改为", "为"]) {
            time.label.get_or_insert(n);
        } else if !rest.starts_with(['秒', '条', '分'])
            && labelled(
                before,
                &["收集", "数量", "目标", "点击", "点中", "射中", "击中"],
                &["改为", "改成", "设为", "变成", "为"],
            )
        {
            super::coverage::check_noun(rest)?;
            target.label.get_or_insert(n);
        }
    }
    Ok(lives.assign(&mut next.lives)
        | time.assign(&mut next.time)
        | target.assign(&mut next.target))
}
