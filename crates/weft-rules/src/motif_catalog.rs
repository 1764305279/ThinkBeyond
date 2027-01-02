//! Shared by the offline gallery, assistant and desktop tools. Only the expanded
//! layer is saved. Stable ids do not depend on display names or search terms.
use crate::effect_library::{Preset, anchor};
use weft_spec::effects::{Event, Layer, Motif, Style};

type Entry = (
    &'static str,
    Style,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    &'static str,
    u16,
);

#[rustfmt::skip]
const MOTIFS: &[Entry] = &[
    // Stable id, artwork, name, group, search terms, primary, accent, duration (ms).
    ("fx-slash", Style::Slash, "弧月刀光", "武器攻击", "动作 武侠 刀剑 近战 斩击", "#ff553e", "#ffcb72", 460),
    ("fx-wave", Style::Wave, "破空剑气", "武器攻击", "动作 武侠 长剑 剑刃 连斩", "#557dff", "#8bfaff", 560),
    ("fx-spear", Style::Spear, "龙胆枪突", "武器攻击", "动作 三国 长枪 枪刺 突刺", "#ea325b", "#ffc48b", 430),
    ("fx-muzzle", Style::Muzzle, "枪口焰火", "武器攻击", "射击 枪械 手枪 步枪 开火 枪炮 FPS", "#ff6922", "#ffe269", 320),
    ("fx-cannon", Style::Cannon, "重炮轰击", "武器攻击", "射击 火炮 大炮 爆炸 坦克 塔防", "#fa4317", "#ffce52", 780),
    ("fx-arrow", Style::Arrow, "风行连箭", "武器攻击", "弓箭 射击 齐射 塔防", "#25cc94", "#b0ffef", 620),
    ("fx-crosscut", Style::Crosscut, "双刃交锋", "武器攻击", "刀剑 双刀 交叉斩 近战 连击 武侠", "#ff473d", "#ffdb85", 640),
    ("fx-bladeDance", Style::BladeDance, "回旋刀阵", "武器攻击", "刀剑 飞刀 旋刃 环绕 武侠 技能", "#ff973d", "#fff5a7", 940),
    ("fx-swordfall", Style::Swordfall, "天剑坠地", "武器攻击", "刀剑 重剑 落剑 冲击 修仙 技能", "#4b85ff", "#aaeaff", 990),
    ("fx-ricochet", Style::Ricochet, "跳弹火花", "武器攻击", "枪炮 射击 弹道 跳弹 火花 FPS", "#ff7026", "#ffeb9a", 620),
    ("fx-railgun", Style::Railgun, "磁轨贯射", "武器攻击", "枪炮 电磁炮 轨道炮 射击 激光 科幻 FPS", "#3778ff", "#83ffff", 810),
    ("fx-barrage", Style::Barrage, "火炮齐射", "武器攻击", "枪炮 弹幕 迫击炮 轰炸 爆炸 塔防", "#ff4324", "#ffcf5c", 1100),
    ("fx-flight", Style::Flight, "御剑飞行", "飞行修仙", "仙侠 修真 飞剑 拖尾 角色 人物 技能", "#22bfa9", "#b0fff5", 1050),
    ("fx-wings", Style::Wings, "灵翼展翅", "飞行修仙", "角色 飞行 翅膀 天使 变身 人物 技能", "#7892ff", "#f5e2ff", 1080),
    ("fx-lotus", Style::Lotus, "莲华绽放", "飞行修仙", "仙侠 修炼 突破 灵气 莲花 人物 技能", "#ec4ca2", "#ffd2ea", 1250),
    ("fx-swords", Style::Swords, "万剑归宗", "飞行修仙", "仙侠 剑阵 飞剑 法阵 大招 技能", "#4789ff", "#9ef8ff", 1320),
    ("fx-tribulation", Style::Tribulation, "渡劫天雷", "飞行修仙", "仙侠 修真 雷劫 突破 技能", "#9253ff", "#efc9ff", 840),
    ("fx-talisman", Style::Talisman, "灵符敕令", "飞行修仙", "修仙 仙侠 符咒 朱砂 道术 技能", "#f63829", "#ffe18a", 1290),
    ("fx-ascend", Style::Ascend, "羽化飞升", "飞行修仙", "修仙 飞升 仙羽 光柱 飞行 突破 技能", "#26c7ae", "#fff5b6", 1580),
    ("fx-taiji", Style::Taiji, "太极化境", "飞行修仙", "修仙 太极 双鱼 阴阳 武侠 法阵 技能", "#4894d2", "#ffefc1", 1440),
    ("fx-quest", Style::Quest, "接取任务", "任务探索", "角色扮演 RPG 冒险 感叹号 NPC 提示", "#ef941f", "#fff182", 1060),
    ("fx-target", Style::Target, "目标锁定", "任务探索", "射击 准星 瞄准 追踪 塔防", "#ff345d", "#ffaea2", 760),
    ("fx-guide", Style::Guide, "寻路指引", "任务探索", "冒险 解谜 地图 导航 路径 路标", "#08c994", "#c4ffe8", 1500),
    ("fx-portal", Style::Portal, "传送入口", "任务探索", "冒险 解谜 传送门 空间 穿越", "#874afe", "#e6a8ff", 1290),
    ("fx-complete", Style::Complete, "任务完成", "任务探索", "冒险 解谜 通关 成功 打勾", "#18ba97", "#bbffe7", 1100),
    ("fx-fire", Style::Fire, "烈焰火球", "元素魔法", "法师 火焰 火系 魔幻 塔防 技能", "#fc431c", "#ffe062", 710),
    ("fx-frost", Style::Frost, "冰晶冻结", "元素魔法", "法师 冰霜 减速 控制 塔防 技能", "#289dff", "#b7faff", 930),
    ("fx-bolt", Style::Bolt, "连锁闪电", "元素魔法", "法师 雷电 电击 塔防 技能", "#9060ff", "#d3d7ff", 550),
    ("fx-wind", Style::Wind, "旋风升腾", "元素魔法", "法师 风系 龙卷风 击飞 技能", "#13c0aa", "#b7ffe3", 1150),
    ("fx-tide", Style::Tide, "潮汐拍岸", "元素魔法", "法师 海洋 水系 浪花 水花 技能", "#188bff", "#80f5ff", 1060),
    ("fx-shield", Style::Shield, "护盾格挡", "战斗状态", "角色 防御 无敌 护甲 坦克 动作", "#3884ff", "#b6ebff", 820),
    ("fx-heal", Style::Heal, "治疗回春", "战斗状态", "角色 生命 回复 加血 治愈 辅助 RPG", "#12c77b", "#acffc0", 1150),
    ("fx-poison", Style::Poison, "中毒侵蚀", "战斗状态", "角色 伤害 持续 掉血 负面 RPG", "#a448ef", "#e6baff", 1170),
    ("fx-critical", Style::Critical, "暴击命中", "战斗状态", "格斗 受伤 伤害 打击 火花 动作", "#ff3e42", "#ffb849", 420),
    ("fx-stun", Style::Stun, "眩晕星环", "战斗状态", "角色 控制 击晕 格斗 星星", "#f08816", "#fff194", 1280),
    ("fx-dash", Style::Dash, "疾风冲刺", "移动竞速", "跑酷 闪避 位移 加速 残影 动作", "#426aff", "#8cedff", 500),
    ("fx-boost", Style::Boost, "氮气喷射", "移动竞速", "赛车 加速 推进 喷焰 飞行 科幻", "#9f4afa", "#5cf7ff", 720),
    ("fx-jump", Style::Jump, "二段跳跃", "移动竞速", "平台 横版 跑酷 起跳 弹射", "#0cb199", "#a6ffdf", 600),
    ("fx-land", Style::Land, "落地冲击", "移动竞速", "平台 横版 跑酷 震地 冲击波", "#db7130", "#ffe9b4", 570),
    ("fx-snow", Style::Snow, "初雪飘落", "场景天气", "休闲 生存 模拟经营 冬天 雪花 下雪", "#5293ff", "#d6f8ff", 2160),
    ("fx-rain", Style::Rain, "斜风细雨", "场景天气", "生存 模拟经营 下雨 雨滴", "#328cff", "#89e5ff", 1680),
    ("fx-petals", Style::Petals, "落樱纷飞", "场景天气", "休闲 养成 模拟经营 春天 花瓣 樱花", "#ef5495", "#ffd5ec", 2200),
    ("fx-fireflies", Style::Fireflies, "林间萤光", "场景天气", "冒险 休闲 治愈 森林 夜晚 萤火虫", "#64d942", "#fcff89", 2200),
    ("fx-meteor", Style::Meteor, "流星雨", "场景天气", "太空 星空 飞行 科幻 冒险 陨石", "#717bff", "#b2f7ff", 1760),
    ("fx-coin", Style::Coin, "金币拾取", "奖励反馈", "收集 经营 跑酷 金钱 掉落 道具", "#ef9115", "#fff193", 830),
    ("fx-chest", Style::Chest, "宝箱开启", "奖励反馈", "冒险 抽卡 开箱 掉落 装备", "#e48116", "#fff390", 1250),
    ("fx-level", Style::Level, "等级提升", "奖励反馈", "角色 升级 养成 经验 RPG", "#47a4ff", "#ffe674", 1010),
    ("fx-match", Style::Match, "宝石消除", "奖励反馈", "益智 休闲 三消 连击 合成 配对", "#db4ca5", "#ffe1fb", 650),
    ("fx-firework", Style::Firework, "庆典烟花", "奖励反馈", "胜利 结算 通关 庆祝 成就 派对", "#f34e91", "#ffde78", 1350),
    ("fx-blink", Style::Blink, "瞬影移形", "角色技能", "角色技能 位移 刺客 残影 瞬移 闪避", "#8c56ff", "#b6faff", 820),
    ("fx-roar", Style::Roar, "战吼震荡", "角色技能", "角色技能 战士 咆哮 音波 震荡 增益", "#ff6235", "#ffed9a", 1060),
    ("fx-revive", Style::Revive, "生命复苏", "角色技能", "角色技能 牧师 治疗 复活 回血 心跳 辅助", "#f2477e", "#ffeab1", 1340),
];

pub(crate) fn motifs(event: Event) -> impl Iterator<Item = Preset> {
    MOTIFS.iter().map(
        move |&(id, style, name, group, tags, color, accent, duration_ms)| Preset {
            id,
            version: 1,
            name,
            description: tags,
            group: Some(group),
            event,
            anchor: anchor(event),
            recommended: false,
            layers: vec![Layer::Motif {
                id: id.into(),
                version: 1,
                delay_ms: 0,
                params: Motif {
                    style,
                    color: color.into(),
                    accent: accent.into(),
                    radius_px: 136,
                    duration_ms,
                },
            }],
        },
    )
}
