use crate::world::*;
use Kind::*;
use Target::*;
pub const BAG: [&str; 13] = [
    "萝卜种",
    "南瓜种",
    "蓝莓种",
    "赤萝卜",
    "金南瓜",
    "蓝莓",
    "木材",
    "晶矿",
    "萤火",
    "野果",
    "银鳞鱼",
    "暖锅",
    "鸡蛋",
];
pub const TOOLS: [&str; 8] = [
    "短剑", "锄头", "种子", "水壶", "斧镐", "钓竿", "暖锅", "营灯",
];
pub const SOUND_OK: i32 = 1;
pub const SOUND_GAIN: i32 = 2;
pub const SOUND_HIT: i32 = 3;
pub const SOUND_LEVEL: i32 = 4;
pub const SOUND_WATER: i32 = 5;
pub const SOUND_HURT: i32 = 6;

impl Game {
    pub fn max_hp(&self) -> i32 {
        90 + self.level * 10 + self.coat * 15
    }
    pub fn damage(&self) -> i32 {
        13 + self.level * 3 + self.sword * 7
    }
    pub fn need(&self) -> i32 {
        24 + self.level * 12
    }
    pub fn rain(&self) -> bool {
        self.day % 4 == 3
    }
    pub fn night(&self) -> bool {
        (3600..6600).contains(&self.time)
    }
    pub fn say(&mut self, s: impl Into<String>, sound: i32) {
        self.fx.text = s.into();
        self.fx.toast = 78;
        self.fx.sound = sound;
    }
    pub fn event(&mut self, p: P, color: u32) {
        for i in 0..9 {
            self.fx.particles.push((p, 22 + i, color))
        }
    }
    pub fn earn(&mut self, x: i32) {
        self.xp += x;
        while self.xp >= self.need() && self.level < 999 {
            self.xp -= self.need();
            self.level += 1;
            self.hp = self.max_hp();
            self.energy = 100;
            self.say(
                format!("升至 Lv.{}  ·  攻击 +3   生命 +10", self.level),
                SOUND_LEVEL,
            );
            self.event(self.p, 0xffeb70);
        }
        self.progress()
    }
    pub fn progress(&mut self) {
        if self.quests == 0 && self.harvest >= 3 {
            self.quests = 1;
            self.bag[11] += 2;
            self.say("丰收！获得暖锅 ×2  ·  去荒野找萤火", SOUND_LEVEL)
        }
        if self.quests == 1 && self.bag[8] >= 3 && self.bag[7] >= 3 {
            self.quests = 2;
            self.say("灯芯备齐  ·  前往北方长明台", SOUND_LEVEL)
        }
    }
    pub fn objective(&self) -> (&'static str, String, P, &'static str) {
        match self.quests {
            0 => (
                "第一篮收成",
                format!("收获作物  {}/3", self.harvest),
                P(42., 4.),
                "爷爷的灯熄灭后，回家的路被雾吞没了。院里的菜已经熟了，先收三株，给远行准备干粮。点成熟作物即可收获。",
            ),
            1 => (
                "雾中的火种",
                format!(
                    "萤火 {}/3  ·  晶矿 {}/3",
                    self.bag[8].min(3),
                    self.bag[7].min(3)
                ),
                MINE,
                "矿坡的晶石能聚光，怪物身上还有被夺走的萤火。向东过桥，靠近发光的石头开采，击败怪物取回三点萤火。",
            ),
            2 => (
                "重燃长明灯",
                "前往北方灯台".into(),
                BEACON,
                "把三点萤火和三块晶矿放回北边的长明台。点石台或在旁边按 E 就能点灯。这里有野怪，记得带暖锅。",
            ),
            3 => (
                "最后的守夜者",
                "击败暮影鹿王".into(),
                DEN,
                "灯火映出东北山岭上的黑影。躲开鹿王蓄力时的红圈，趁它喘息时攻击。可以先在背包里锻剑、缝制护甲。",
            ),
            4 => (
                "归途有光",
                "回到农舍挂灯".into(),
                HOME,
                "黑雾散了，最后一盏灯属于等你回家的人。回到农舍，在门前挂起归灯。",
            ),
            _ => (
                "长灯不熄",
                format!("自由生活 · 已完成 {} 单", self.orders),
                SHOP,
                "谷地的每条路都有了灯。可以继续扩建菜园、钓鱼、追猎，或到松果集市完成每天的委托。",
            ),
        }
    }
    pub fn nearby(&self) -> Option<Target> {
        let mut best = 43.;
        let mut target = None;
        let mut consider = |t: Target, bias: f32| {
            let p = self.position(t);
            let d = p.d(self.p);
            let cost = d + bias - 0.22 * (d - p.d(self.p.shift(self.face, 18.)));
            if d <= 40. && cost < best {
                best = cost;
                target = Some(t)
            }
        };
        for (i, m) in self.mobs.iter().enumerate() {
            if m.alive() {
                consider(Enemy(i), -26.)
            }
        }
        for (i, a) in self.plots.iter().enumerate() {
            let bias = if a.ripe() {
                -16.
            } else if a.wet {
                16.
            } else if a.seed.is_some() {
                -5.
            } else {
                0.
            };
            consider(Farm(i), bias);
        }
        for (i, o) in self.objs.iter().enumerate() {
            if o.usable() && (o.p.0 - self.p.0).abs() < 44. {
                consider(Object(i), 0.)
            }
        }
        target.or_else(|| self.shore().map(Pond))
    }
    pub fn hint(&self, t: Target) -> String {
        match t {
            Farm(i) => self.plots[i].label(self.seed),
            Pond(_) => "抛竿钓鱼".into(),
            Dig(_) => "开垦".into(),
            Enemy(i) => format!(
                "攻击{}",
                ["苔团", "石甲兽", "夜蝠", "暮影鹿王"][self.mobs[i].ty]
            ),
            Object(i) => match self.objs[i].kind {
                Oak | Maple | Pine => "伐木",
                Rock => "采集晶矿",
                Berry => "摘野果",
                House if self.quests == 4 => "挂起归灯",
                House => "回家休息",
                Stall => "松果集市",
                Beacon => "查看长明灯",
                Chest => "打开宝箱",
                Fire => "野炊",
                Sign => "查看地图",
                Hen => "收鸡蛋",
                Well => "喝井水",
                _ => "",
            }
            .into(),
        }
    }
    pub fn interact(&mut self) {
        if self.fx.fishing > 0 {
            self.reel();
            return;
        }
        self.stop();
        if let Some(t) = self.nearby() {
            self.use_target(t)
        } else {
            self.say("靠近目标再互动，或直接点选目标", 0)
        }
    }
    pub fn use_target(&mut self, t: Target) {
        let p = self.position(t);
        if self.p.d(p) > 45. {
            self.say("目标已离开，靠近一些再试", 0);
            return;
        }
        if self.p != p {
            self.face = self.p.toward(p);
        }
        self.fx.action = 9;
        match t {
            Farm(i) => self.farm(i),
            Dig(p) => self.build(p, self.tool == 7),
            Pond(p) => self.cast(p),
            Enemy(_) => self.attack(),
            Object(i) => {
                let obj = self.objs[i];
                if !obj.usable() {
                    return;
                }
                let (slot, num, wait, xp) = match obj.kind {
                    House if self.quests == 4 => {
                        self.quests = 5;
                        self.gold += 300;
                        self.fx.menu = 8;
                        self.say("归灯长明  ·  获得 300 金币", SOUND_LEVEL);
                        return;
                    }
                    House => {
                        self.fx.menu = 4;
                        return;
                    }
                    Stall => {
                        self.fx.menu = 5;
                        return;
                    }
                    Fire => {
                        self.fx.menu = 6;
                        return;
                    }
                    Sign => {
                        self.fx.menu = 2;
                        return;
                    }
                    Beacon => {
                        if self.quests == 2 && self.bag[7] >= 3 && self.bag[8] >= 3 {
                            self.bag[7] -= 3;
                            self.bag[8] -= 3;
                            self.quests = 3;
                            self.mobs.push(Mob::new(DEN, 3));
                            self.event(p, 0x86ffff);
                            self.say("长明灯已点亮  ·  东北方传来鹿鸣", SOUND_LEVEL);
                            self.earn(60);
                        } else if self.quests >= 3 {
                            self.say("长明灯照着山谷，风里有铃声", 1)
                        } else {
                            self.say("需要先收获 3 株作物，再带来 3 萤火与 3 晶矿", 0)
                        }
                        return;
                    }
                    Well => {
                        self.energy = 100;
                        self.hp = (self.hp + 15).min(self.max_hp());
                        self.say("甘甜的井水  ·  体力已恢复", SOUND_WATER);
                        self.objs[i].cooldown = 450;
                        return;
                    }
                    Oak | Maple | Pine => (6, 3, DAY, 6),
                    Rock => (7, 2, DAY, 8),
                    Berry => (9, 3, DAY / 2, 4),
                    Hen => (12, 2, DAY - self.time, 5),
                    Chest => {
                        self.gold += 80;
                        self.bag[2] += 2;
                        (11, 2, u32::MAX, 30)
                    }
                    _ => return,
                };
                if !self.pay_energy(4) {
                    return;
                }
                self.objs[i].cooldown = wait;
                self.bag[slot] += num;
                self.event(p, 0xffd988);
                self.say(
                    if slot == 11 {
                        "宝箱  ·  金币 +80  蓝莓种 +2  暖锅 +2".into()
                    } else {
                        format!("{} +{}   ·   经验 +{}", BAG[slot], num, xp)
                    },
                    SOUND_GAIN,
                );
                self.earn(xp)
            }
        }
    }
    fn farm(&mut self, i: usize) {
        let a = &self.plots[i];
        let p = a.p;
        if let Some(s) = a.seed {
            if a.ripe() {
                self.bag[s + 3] += 1;
                self.bag[s] += 1;
                self.harvest += 1;
                self.plots[i].seed = None;
                self.plots[i].wet = false;
                self.plots[i].growth = 0;
                self.event(p, 0xffdc68);
                self.say(format!("{} +1  ·  留种 +1", NAMES[s]), SOUND_GAIN);
                self.earn(6 + s as i32 * 5);
            } else if !a.wet {
                if !self.pay_energy(2) {
                    return;
                }
                self.plots[i].wet = true;
                self.event(p, 0xa3eeff);
                self.say("浇好了，等它慢慢长大", SOUND_WATER);
            } else {
                self.say(a.label(self.seed), 0)
            }
        } else if self.bag[self.seed] > 0 {
            self.bag[self.seed] -= 1;
            self.plots[i].seed = Some(self.seed);
            self.plots[i].wet = self.rain();
            self.say(
                if self.rain() {
                    "雨水滋润了种子"
                } else {
                    "已播种，再互动一次浇水"
                },
                SOUND_OK,
            );
        } else {
            self.say("种子用完了，点背包换一种或去集市购买", 0)
        }
    }
    fn pay_energy(&mut self, n: i32) -> bool {
        if self.energy < n {
            self.say("歇一下，吃点东西或喝井水恢复体力", 0);
            false
        } else {
            self.energy -= n;
            true
        }
    }
    pub fn build(&mut self, p: P, lamp: bool) {
        let p = P((p.0 / 22.).round() * 22., (p.1 / 22.).round() * 22.);
        if self.plots.len() >= 128 && !lamp {
            self.say("菜园已达到 128 块", 0);
            return;
        }
        if !p.safe()
            || !self.clear(p)
            || road(p.0 as i32, p.1 as i32)
            || self.plots.iter().any(|a| a.p.d(p) < 21.9)
            || self
                .objs
                .iter()
                .any(|o| o.p.d(p) < o.size().0.max(10.) + 12.)
        {
            self.say("请选择农庄、集市或湖边的空草地", 0);
            return;
        }
        if lamp {
            if self.bag[6] < 2 || self.bag[9] < 1 {
                self.say("营灯需要 2 木材和 1 野果", 0);
                return;
            }
            self.bag[6] -= 2;
            self.bag[9] -= 1;
            self.objs.push(Obj::new(p, Lamp));
            self.say("夜色里多了一盏灯", 1)
        } else {
            if !self.pay_energy(5) {
                return;
            }
            self.plots.push(Plot {
                p,
                seed: None,
                growth: 0,
                wet: false,
            });
            self.say("新田地已开好，互动即可播种", 1)
        }
        self.event(p, 0xf8d278);
    }
    pub fn shore(&self) -> Option<P> {
        for i in 0..16 {
            let a = i as f32 * std::f32::consts::PI / 8.;
            let p = self.p.offset(a.sin() * 33., a.cos() * 33.);
            if water(p.0 as i32, p.1 as i32) {
                return Some(p);
            }
        }
        None
    }
    fn cast(&mut self, p: P) {
        if !self.pay_energy(3) {
            return;
        }
        self.fx.fishing = 145;
        self.fx.bobber = p;
        self.say("等浮标跳动，再按 E 或点水面收竿", SOUND_WATER);
    }
    pub fn reel(&mut self) {
        if (1..=61).contains(&self.fx.fishing) {
            self.fish += 1;
            let n = if self.rain() { 2 } else { 1 };
            self.bag[10] += n;
            self.say(format!("钓到银鳞鱼 ×{n}  ·  经验 +14"), SOUND_GAIN);
            self.earn(14)
        } else {
            self.say("收得太早了，再试试", 0)
        }
        self.fx.fishing = 0;
    }
    pub fn eat(&mut self, k: usize) {
        if self.bag[k] == 0 {
            self.say("背包里没有这种食物", 0);
            return;
        }
        if self.hp >= self.max_hp() && self.energy == 100 {
            self.say("生命和体力都已满", 0);
            return;
        }
        let n = match k {
            11 => 65,
            4 | 10 => 32,
            12 | 5 => 22,
            _ => 14,
        };
        self.bag[k] -= 1;
        self.hp = (self.hp + n).min(self.max_hp());
        self.energy = (self.energy + n).min(100);
        self.say(format!("吃掉{}  ·  恢复生命和体力", BAG[k]), SOUND_GAIN);
    }
    pub fn use_tool(&mut self) {
        if self.fx.fishing > 0 {
            self.reel();
            return;
        }
        self.stop();
        let front = self.p.shift(self.face, 23.);
        match self.tool {
            0 => self.attack(),
            1 | 7 => self.build(front, self.tool == 7),
            2 | 3 => {
                let pick = self
                    .plots
                    .iter()
                    .enumerate()
                    .filter(|(_, a)| {
                        a.p.d(self.p) < 41.
                            && if self.tool == 2 {
                                a.seed.is_none()
                            } else {
                                a.seed.is_some() && !a.wet
                            }
                    })
                    .min_by_key(|(_, a)| a.p.d(front) as i32);
                if let Some((i, _)) = pick {
                    self.farm(i)
                } else {
                    self.say("附近没有合适的田地", 0)
                }
            }
            4 => {
                let ob = self
                    .objs
                    .iter()
                    .enumerate()
                    .filter(|(_, a)| {
                        a.active()
                            && a.p.d(self.p) < 43.
                            && matches!(a.kind, Oak | Pine | Maple | Rock)
                    })
                    .min_by_key(|(_, a)| a.p.d(front) as i32);
                if let Some((i, _)) = ob {
                    self.use_target(Object(i))
                } else {
                    self.say("靠近树木或晶矿使用", 0)
                }
            }
            5 => {
                if let Some(p) = self.shore() {
                    self.cast(p)
                } else {
                    self.say("靠近小河或月镜湖抛竿", 0)
                }
            }
            _ => self.eat(11),
        }
    }
    pub fn order(&self) -> (usize, i32, i32) {
        [
            (3, 3, 75),
            (4, 2, 95),
            (10, 2, 110),
            (5, 2, 125),
            (12, 2, 80),
        ][(self.day as usize - 1) % 5]
    }
    // Menu actions come from buttons, but costs, prerequisites and effects stay in the simulation.
    pub fn command(&mut self, n: i32) {
        match n {
            1..=7 => {
                self.stop();
                self.fx.menu = n;
            }
            0 => self.fx.menu = 0,
            10..=17 => {
                self.tool = n - 10;
                self.fx.sound = 1;
                if self.tool == 6 {
                    self.eat(11)
                }
            }
            20..=22 => {
                self.seed = (n - 20) as usize;
                self.tool = 2;
                self.fx.menu = 0;
                self.say(format!("已选{}种子", NAMES[self.seed]), 1)
            }
            30..=36 => {
                self.fx.menu = 0;
                let p = DEST[(n - 30) as usize];
                self.travel(p, None);
            }
            37 => {
                self.fx.menu = 0;
                self.travel(self.objective().2, None);
            }
            38 => {
                self.peaceful = !self.peaceful;
            }
            39 => {
                self.fx.menu = 0;
                self.p = SPAWN;
                self.stop();
                self.fx.invul = 45;
                self.say("风铃送你回到了农庄", SOUND_WATER)
            }
            40 if self.p.d(HOME) < 45. => {
                self.fx.menu = 0;
                self.advance(DAY - self.time);
                self.hp = self.max_hp();
                self.energy = 100;
                self.p = SPAWN;
                self.say("睡了个好觉，生命和体力已恢复", SOUND_GAIN)
            }
            43..=45 | 49..=52 => self.eat((n - 40) as usize),
            60..=62 if self.p.d(SHOP) < 45. => {
                let k = (n - 60) as usize;
                let cost = [5, 14, 22][k];
                if self.gold >= cost {
                    self.gold -= cost;
                    self.bag[k] += 1;
                    self.say(format!("购入{} ×1", BAG[k]), 1)
                } else {
                    self.say("金币不足", 0)
                }
            }
            63..=65 | 69..=70 | 72 if self.p.d(SHOP) < 45. => {
                let k = (n - 60) as usize;
                let price = [0, 0, 0, 12, 27, 45, 0, 0, 0, 5, 30, 0, 18][k];
                if self.bag[k] > 0 {
                    self.bag[k] -= 1;
                    self.gold += price;
                    self.say(format!("售出{}  ·  +{} 金币", BAG[k], price), SOUND_GAIN)
                } else {
                    self.say("背包里没有这种物品", 0)
                }
            }
            73 if self.p.d(SHOP) < 45. => {
                let (i, m, g) = self.order();
                if !self.sold && self.bag[i] >= m {
                    self.bag[i] -= m;
                    self.gold += g;
                    self.orders += 1;
                    self.sold = true;
                    self.say(format!("完成委托  ·  +{g} 金币"), SOUND_GAIN);
                    self.earn(30)
                } else {
                    self.say("物品不足，或今天的委托已完成", 0)
                }
            }
            80..=84 => {
                let (a, b, c, d) = match n {
                    80 => (3, 1, 9, 1),
                    81 => (10, 1, 6, 1),
                    82 => (4, 1, 12, 1),
                    83 => (6, 3 + self.sword, 7, 2 + self.sword),
                    _ => (6, 4 + self.coat, 7, 1 + self.coat),
                };
                if n == 83 && self.sword >= 8 || n == 84 && self.coat >= 8 {
                    self.say("装备已满级", 0);
                    return;
                }
                if self.bag[a] < b || self.bag[c] < d {
                    self.say("材料不足", 0);
                    return;
                }
                self.bag[a] -= b;
                self.bag[c] -= d;
                match n {
                    83 => {
                        self.sword += 1;
                        self.say("锻剑成功  ·  攻击 +7", 2)
                    }
                    84 => {
                        self.coat += 1;
                        self.hp += 15;
                        self.say("缝制成功  ·  生命 +15", 2)
                    }
                    _ => {
                        self.bag[11] += 2;
                        self.say("做好了两份暖锅", SOUND_GAIN)
                    }
                }
            }
            _ => {}
        }
    }
}
