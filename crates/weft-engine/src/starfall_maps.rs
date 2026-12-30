//! Each section is 960 units long. Its ends meet on the same safe floor.
//! Gems reward taking the upper routes, but never lock the exit.
use crate::starfall::{Enemy, Kind::*, Starfall};
use serde::Serialize;

#[derive(Serialize)]
pub struct Platform {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub shelf: bool,
}

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Item {
    Coin,
    Gem,
    Spikes,
    Spring,
}

#[derive(Serialize)]
pub struct Object {
    pub x: f64,
    pub y: f64,
    pub kind: Item,
}

impl Starfall {
    pub(super) fn populate(&mut self) {
        // ground intervals, upper routes, coins, monsters and hazards
        use Item::*;
        let mut start = 0.;
        let route: &[u8] = match self.level {
            1 => &[0, 1, 2],
            2 => &[1, 3, 4, 2],
            3 => &[4, 5, 3, 6],
            4 => &[3, 6, 7, 5, 2],
            _ => &[5, 7, 4, 6, 8],
        };
        self.checkpoint = (route.len() / 2 + route.len() % 2) as f64 * 960.;
        for (i, section) in route.iter().enumerate() {
            let mut block = |x, y, w, shelf| {
                self.platforms.push(Platform {
                    x: start + x,
                    y,
                    w,
                    shelf,
                })
            };
            let mut item = |x, y, kind| {
                self.objects.push(Object {
                    x: start + x,
                    y,
                    kind,
                })
            };
            let mut mob = |x, y, kind, r| {
                self.enemies
                    .push(Enemy::new(start + x, y, kind, r, self.level));
            };
            let summit: (f64, f64) = match section {
                0 => {
                    block(0., 420., 960., false);
                    block(376., 322., 182., true);
                    block(634., 240., 162., true);
                    mob(456., 420., Slime, 80.);
                    mob(819., 420., Slime, 62.);
                    (710., 196.)
                }
                1 => {
                    block(0., 420., 428., false);
                    block(558., 420., 402., false);
                    block(410., 302., 188., true);
                    mob(311., 420., Slime, 70.);
                    mob(767., 420., if self.level == 1 { Slime } else { Mage }, 80.);
                    (500., 255.)
                }
                2 => {
                    block(0., 420., 336., false);
                    block(470., 388., 140., false);
                    block(738., 420., 222., false);
                    block(215., 310., 150., true);
                    block(575., 262., 162., true);
                    mob(493., 324., Bat, 72.);
                    mob(836., 420., Slime, 45.);
                    (658., 218.)
                }
                3 => {
                    block(0., 420., 960., false);
                    block(280., 318., 122., true);
                    block(465., 226., 185., true);
                    item(375., 420., Spikes);
                    item(658., 420., Spikes);
                    mob(233., 420., Slime, 52.);
                    mob(807., 420., Mage, 64.);
                    (556., 180.)
                }
                4 => {
                    block(0., 420., 382., false);
                    block(668., 420., 292., false);
                    block(434., 324., 148., true);
                    block(662., 212., 150., true);
                    item(309., 420., Spring);
                    mob(451., 221., Bat, 85.);
                    mob(814., 420., Slime, 81.);
                    (739., 165.)
                }
                5 => {
                    block(0., 420., 480., false);
                    block(665., 420., 295., false);
                    block(242., 299., 143., true);
                    block(435., 196., 172., true);
                    item(315., 420., Spikes);
                    mob(742., 420., Mage, 40.);
                    mob(537., 308., Bat, 60.);
                    (520., 153.)
                }
                6 => {
                    block(0., 420., 295., false);
                    block(414., 364., 146., false);
                    block(715., 420., 245., false);
                    block(268., 239., 150., true);
                    block(562., 279., 127., true);
                    mob(490., 364., Slime, 37.);
                    mob(831., 420., Mage, 35.);
                    item(222., 420., Spring);
                    (339., 192.)
                }
                7 => {
                    block(0., 420., 327., false);
                    block(712., 420., 248., false);
                    block(384., 344., 110., true);
                    block(550., 252., 147., true);
                    mob(345., 281., Bat, 57.);
                    mob(801., 420., Mage, 43.);
                    item(221., 420., Spring);
                    (622., 205.)
                }
                _ => {
                    block(0., 420., 367., false);
                    block(585., 420., 375., false);
                    item(242., 420., Spikes);
                    block(358., 329., 195., true);
                    block(584., 214., 156., true);
                    mob(473., 329., Mage, 41.);
                    mob(775., 320., Bat, 87.);
                    item(701., 420., Spikes);
                    (665., 168.)
                }
            };
            if i == 0 || i == route.len() / 2 || i + 1 == route.len() {
                item(summit.0, summit.1, Gem);
            } else {
                for offset in [-46., 0., 46.] {
                    item(summit.0 + offset, summit.1, Coin);
                }
            }
            for x in [120., 163., 206.] {
                item(x, 369., Coin)
            }
            for (x, y) in [
                (370., 346.),
                (432., 305.),
                (496., 292.),
                (560., 305.),
                (622., 346.),
            ] {
                if (x - summit.0).abs() > 40. || (y - summit.1).abs() > 45. {
                    item(x, y, Coin);
                }
            }
            start += 960.;
        }
        self.width = start + 960.;
        self.platforms.push(Platform {
            x: start,
            y: 420.,
            w: 960.,
            shelf: false,
        });
        self.enemies
            .push(Enemy::new(start + 622., 420., Boss, 0., self.level));
    }
}
