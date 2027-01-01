use crate::*;
impl Game {
    pub fn click(&mut self, p: P) {
        self.fx.started = true;
        if self.fx.fishing > 0 {
            self.reel();
            return;
        }
        if p.d(self.p) < 9. {
            self.interact();
            return;
        }
        let mut target = self.at(p);
        if self.tool == 7 && target.is_none() {
            target = Some(Target::Dig(p));
        }
        if self.tool == 7 && matches!(target, Some(Target::Dig(_))) && self.p.d(p) < 41. {
            self.build(p, true);
            return;
        }
        self.travel(target.map_or(p, |t| self.position(t)), target);
    }
    pub fn attack(&mut self) {
        if self.fx.swing > 0 {
            return;
        }
        self.stop();
        self.fx.swing = 13;
        self.fx.sound = 7;
        let nearest = self
            .mobs
            .iter()
            .filter(|m| m.alive() && m.p.d(self.p) <= 46.)
            .min_by_key(|m| m.p.d(self.p) as i32);
        if let Some(m) = nearest {
            self.face = self.p.toward(m.p)
        }
        let damage = self.damage();
        let mut hits = vec![];
        for m in &mut self.mobs {
            let distance = m.p.d(self.p);
            if !m.alive() || distance > 46. {
                continue;
            }
            if distance > 26. && m.p.d(self.p.shift(self.face, 21.)) > distance {
                continue;
            }
            m.hit = 6;
            m.hp = (m.hp - damage).max(0);
            self.fx.floats.push((m.p, 21, damage));
            if !m.alive() {
                m.respawn = if m.ty == 3 { u32::MAX } else { 1800 };
            }
            hits.push((m.p, m.ty, m.alive()));
        }
        for (p, k, lives) in hits {
            self.event(p, 0xffedaa);
            self.fx.sound = SOUND_HIT;
            self.fx.shake = 3;
            if lives {
                continue;
            }
            self.kills += 1;
            self.bag[8] += 1;
            self.gold += [6, 9, 12, 180][k];
            let xp = [23, 34, 42, 150][k];
            if k == 3 {
                self.quests = 4;
                self.bag[11] += 5;
                self.say("暮影退散！回农舍挂起最后一盏灯", SOUND_LEVEL);
            } else {
                self.say(format!("萤火 +1   ·   经验 +{xp}"), SOUND_GAIN)
            }
            self.earn(xp)
        }
    }
    pub fn advance(&mut self, dt: u32) {
        self.time += dt;
        for a in &mut self.plots {
            if a.wet
                && let Some(i) = a.seed
            {
                a.growth = (a.growth + dt).min(GROW[i]);
            }
        }
        for obj in &mut self.objs {
            if obj.cooldown != u32::MAX {
                obj.cooldown = obj.cooldown.saturating_sub(dt)
            }
        }
        for m in &mut self.mobs {
            if m.respawn != u32::MAX && m.respawn > 0 {
                m.respawn = m.respawn.saturating_sub(dt);
                if m.respawn == 0 {
                    m.p = m.home;
                    m.hp = m.max;
                    m.hit = 0;
                    m.attack = 0;
                }
            }
        }
        if self.time >= DAY {
            self.day += 1;
            self.time -= DAY;
            self.sold = false;
            if self.rain() {
                for a in &mut self.plots {
                    if a.seed.is_some() {
                        a.wet = true
                    }
                }
            }
            self.say(format!("新的一天  ·  第 {} 天", self.day), 1);
        }
    }
    pub fn dodge(&mut self, v: P) {
        if self.fx.cooldown == 0 && self.energy >= 9 {
            self.stop();
            self.energy -= 9;
            self.fx.cooldown = 28;
            self.fx.dash = 7;
            self.fx.invul = 12;
            if v.d(P::default()) > 0.1 {
                self.face = v.unit()
            }
            self.event(self.p, 0xffedc0);
            self.fx.sound = 7;
        }
    }
    fn walk(&mut self, v: P) {
        let mut aim = None;
        if v.d(P::default()) > 0.1 {
            self.stop();
            aim = Some(v.unit())
        } else if let Some(p) = self.fx.route.front().copied() {
            if self.p.d(p) < 3.1 {
                self.fx.route.pop_front();
                self.p = p;
                self.fx.walk += 1;
                return;
            }
            aim = Some(self.p.toward(p))
        } else if let Some(t) = self.fx.arrive.take() {
            self.fx.focus = None;
            self.use_target(t)
        } else {
            self.fx.focus = None
        }
        let dashing = self.fx.dash > 0;
        if dashing {
            aim = Some(self.face)
        }
        if let Some(dir) = aim {
            self.face = dir;
            let pos = self.p;
            let dest = self.p.shift(dir, if dashing { 7. } else { 3. });
            if self.clear(P(dest.0, pos.1)) {
                self.p.0 = dest.0
            }
            if self.clear(P(self.p.0, dest.1)) {
                self.p.1 = dest.1
            }
            if self.p == pos && !self.fx.route.is_empty() {
                self.stop()
            }
            self.fx.walk += 1;
        } else {
            self.fx.walk = 0
        }
    }
    fn monsters(&mut self) {
        let mut hurt = 0;
        let night = self.night();
        for m in &mut self.mobs {
            if !m.alive() {
                continue;
            }
            if m.hit > 0 {
                m.hit -= 1
            }
            let boss = m.ty == 3;
            let dist = m.p.d(self.p);
            let aggro = !self.p.safe()
                && (!self.peaceful || boss || m.hp < m.max)
                && dist
                    < if boss {
                        175.
                    } else if night {
                        138.
                    } else {
                        104.
                    }
                && m.home.d(self.p) < 205.;
            if m.attack > 0 {
                m.attack -= 1;
                if m.attack == 0 {
                    if m.aim.d(self.p) < m.reach() && !self.p.safe() && self.fx.invul == 0 {
                        hurt = [9, 14, 16, 27][m.ty] + if night { 3 } else { 0 };
                    }
                    m.attack = if boss { -27 } else { -33 };
                }
                continue;
            }
            if m.attack < 0 {
                m.attack += 1
            }
            let goal = if aggro {
                if dist < m.reach() * 0.82 && m.attack == 0 {
                    m.aim = if boss { self.p } else { m.p };
                    m.attack = if boss { 23 } else { 12 };
                    continue;
                }
                if dist < m.reach() * 0.62 || m.attack < -15 {
                    continue;
                }
                self.p
            } else {
                m.home
            };
            if m.p.d(goal) > 2. && m.hit < 4 {
                let speed = if aggro {
                    [1.05, 0.91, 1.6, 1.85][m.ty] + if night { 0.24 } else { 0. }
                } else {
                    1.
                };
                let p = m.p.shift(m.p.toward(goal), speed);
                if !p.safe() && !water(p.0 as i32, p.1 as i32) {
                    m.p = p
                }
            }
        }
        if hurt > 0 {
            self.fx.invul = 21;
            self.fx.shake = 6;
            self.fx.sound = SOUND_HURT;
            self.fx.floats.push((self.p, 26, -hurt));
            self.hp -= hurt;
            if self.hp <= 0 {
                self.p = SPAWN;
                self.hp = self.max_hp();
                self.energy = 100;
                self.stop();
                self.fx.invul = 70;
                self.advance(600);
                self.say("风铃把你送回了家，背包和经验都还在", SOUND_HURT);
            }
        }
    }
    pub fn tick(&mut self, v: P, attack: bool) {
        if self.fx.menu != 0 {
            return;
        }
        self.fx.frame = self.fx.frame.wrapping_add(1);
        if v.d(P::default()) > 0.1 || attack {
            self.fx.started = true
        }
        if !self.fx.started {
            return;
        }
        for n in [
            &mut self.fx.toast,
            &mut self.fx.dash,
            &mut self.fx.cooldown,
            &mut self.fx.swing,
            &mut self.fx.invul,
            &mut self.fx.shake,
            &mut self.fx.action,
        ] {
            if *n > 0 {
                *n -= 1
            }
        }
        self.fx.particles.retain_mut(|(_, n, _)| {
            *n -= 1;
            *n > 0
        });
        self.fx.floats.retain_mut(|(_, n, _)| {
            *n -= 1;
            *n > 0
        });
        if self.fx.fishing > 0 {
            self.fx.fishing -= 1;
            if self.fx.fishing == 61 {
                self.say("上钩了！按 E 或点水面", SOUND_GAIN)
            }
            if self.fx.fishing == 0 {
                self.say("鱼溜走了……", 0)
            }
        }
        self.advance(1);
        if self.time.is_multiple_of(18) {
            self.energy = (self.energy + 1).min(100)
        }
        if self.p.safe() && self.time.is_multiple_of(60) {
            self.hp = (self.hp + 2).min(self.max_hp())
        }
        self.walk(v);
        if attack {
            self.attack()
        }
        if self.fx.menu == 0 {
            self.monsters()
        }
    }
}
