//! One in-memory lobby. No socket I/O or disk access in the simulation loop.
use crate::room::Room;
use serde::Deserialize;
use serde_json::json;
use std::{
    collections::HashMap,
    time::{Duration, Instant},
};
use tokio::sync::mpsc::Sender;
use weft_engine::duel::Input;
use weft_spec::DuelSpec;

const MAX_ROOMS: usize = 64;
const RECONNECT: Duration = Duration::from_secs(20);
const IDLE: Duration = Duration::from_secs(300);
const CODE: &[u8; 32] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

pub(crate) fn random_id<const N: usize>() -> Result<String, &'static str> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(|_| "unavailable")?;
    Ok(bytes
        .into_iter()
        .map(|b| CODE[usize::from(b & 31)] as char)
        .collect())
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Hello {
    Create { cfg: DuelSpec },
    Join { code: String },
    Resume { code: String, key: String },
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Command {
    Ready { epoch: u32 },
    Input { epoch: u32, seq: u32, input: Input },
    Leave {},
}

enum Link {
    Online(Sender<String>),
    Away(Instant),
}

struct Player {
    key: String,
    link: Link,
}

struct Table {
    room: Room,
    players: [Option<Player>; 2],
    active: Instant,
}

impl Table {
    fn paused(&self) -> bool {
        self.players
            .iter()
            .flatten()
            .any(|p| matches!(p.link, Link::Away(_)))
    }

    fn expired(&self, now: Instant) -> bool {
        now.duration_since(self.active) >= IDLE
            || self.players.iter().flatten().any(
                |p| matches!(p.link, Link::Away(since) if now.duration_since(since) >= RECONNECT),
            )
    }

    fn send(&self, text: String) {
        for player in self.players.iter().flatten() {
            if let Link::Online(tx) = &player.link {
                // A stalled writer must never stall the other rooms. The
                // socket task has a write deadline and a bounded queue.
                let _ = tx.try_send(text.clone());
            }
        }
    }

    fn publish(&self) {
        let online = self.players.each_ref().map(|p| {
            matches!(
                p,
                Some(Player {
                    link: Link::Online(_),
                    ..
                })
            )
        });
        self.send(serde_json::to_string(&self.room.state(online, self.paused())).unwrap());
    }
}

// The gateway keeps this binding private until the socket is dropped.
pub struct Binding {
    code: String,
    seat: usize,
    key: String,
}

#[derive(Default)]
pub struct Lobby(HashMap<String, Table>);

impl Lobby {
    pub fn invitable(&self, code: &str, key: &str, now: Instant) -> Option<DuelSpec> {
        let table = self.0.get(code)?;
        let host = table.players[0].as_ref()?;
        (host.key == key && table.players[1].is_none() && !table.paused() && !table.expired(now))
            .then_some(table.room.config())
    }

    pub fn enter(
        &mut self,
        hello: Hello,
        tx: Sender<String>,
        now: Instant,
    ) -> Result<Binding, &'static str> {
        let (code, seat, key) = match hello {
            Hello::Create { cfg } => {
                weft_rules::validate_duel(&cfg).map_err(|_| "rules")?;
                if self.0.len() >= MAX_ROOMS {
                    return Err("capacity");
                }
                let code = random_id::<8>()?;
                if self.0.contains_key(&code) {
                    return Err("unavailable");
                }
                let key = random_id::<32>()?;
                self.0.insert(
                    code.clone(),
                    Table {
                        room: Room::new(cfg),
                        players: [None, None],
                        active: now,
                    },
                );
                (code, 0, key)
            }
            Hello::Join { code } => {
                let table = self
                    .0
                    .get(&code)
                    .filter(|t| !t.expired(now))
                    .ok_or("missing")?;
                if table.players[1].is_some() {
                    return Err("full");
                }
                if table.paused() {
                    return Err("away");
                }
                (code, 1, random_id::<32>()?)
            }
            Hello::Resume { code, key } => {
                let table = self
                    .0
                    .get(&code)
                    .filter(|t| !t.expired(now))
                    .ok_or("missing")?;
                let seat = table
                    .players
                    .iter()
                    .position(|p| p.as_ref().is_some_and(|p| p.key == key))
                    .ok_or("missing")?;
                if matches!(table.players[seat].as_ref().unwrap().link, Link::Online(_)) {
                    return Err("busy");
                }
                (code, seat, key)
            }
        };
        let table = self.0.get_mut(&code).unwrap();
        let welcome = json!({"type":"welcome", "code":code, "seat":seat, "key":key});
        // First two messages go to a fresh channel, before the writer starts.
        let _ = tx.try_send(welcome.to_string());
        table.players[seat] = Some(Player {
            key: key.clone(),
            link: Link::Online(tx),
        });
        table.active = now;
        table.publish();
        Ok(Binding { code, seat, key })
    }

    fn table(&mut self, who: &Binding) -> Option<&mut Table> {
        self.0.get_mut(&who.code).filter(|table| {
            table.players[who.seat]
                .as_ref()
                .is_some_and(|p| p.key == who.key && matches!(p.link, Link::Online(_)))
        })
    }

    pub fn command(&mut self, who: &Binding, command: Command, now: Instant) {
        let Some(table) = self.table(who) else { return };
        match command {
            Command::Leave {} => {
                table.send(json!({"type":"closed","reason":"left"}).to_string());
                self.0.remove(&who.code);
            }
            Command::Ready { epoch } if !table.paused() && table.room.ready(who.seat, epoch) => {
                table.active = now;
                table.publish();
            }
            Command::Input { epoch, seq, input } => table.room.input(who.seat, epoch, seq, input),
            _ => {}
        }
    }

    pub fn disconnect(&mut self, who: &Binding, now: Instant) {
        if let Some(table) = self.table(who) {
            table.players[who.seat].as_mut().unwrap().link = Link::Away(now);
            table.room.pause();
            table.active = now;
            table.publish();
        }
    }

    pub fn advance(&mut self, now: Instant) {
        self.0.retain(|_, table| {
            if table.expired(now) {
                table.send(json!({"type":"closed","reason":"expired"}).to_string());
                return false;
            }
            if table.room.advance() {
                table.active = now;
                table.publish();
            }
            true
        });
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::mpsc::channel;

    fn create(lobby: &mut Lobby, now: Instant) -> Binding {
        lobby
            .enter(
                Hello::Create {
                    cfg: DuelSpec::default(),
                },
                channel(8).0,
                now,
            )
            .unwrap()
    }

    #[test]
    fn a_room_has_two_private_seats_and_a_finite_grace_period() {
        let mut lobby = Lobby::default();
        let now = Instant::now();
        let p1 = create(&mut lobby, now);
        let join = || Hello::Join {
            code: p1.code.clone(),
        };
        let (tx, mut rx) = channel(8);
        let p2 = lobby.enter(join(), tx, now).unwrap();
        assert_eq!(p2.seat, 1);
        assert_ne!(p1.key, p2.key);
        assert!(!rx.try_recv().unwrap().contains(&p1.key));
        let state = rx.try_recv().unwrap();
        assert!(!state.contains(&p1.key) && !state.contains(&p2.key));
        lobby.disconnect(&p1, now);
        assert_eq!(lobby.enter(join(), channel(8).0, now).err(), Some("full"));
        assert!(rx.try_recv().unwrap().contains("paused"));
        let resume = || Hello::Resume {
            code: p1.code.clone(),
            key: p1.key.clone(),
        };
        let p1b = lobby
            .enter(resume(), channel(8).0, now + RECONNECT / 2)
            .unwrap();
        assert_eq!(p1b.seat, 0);
        assert_eq!(lobby.enter(resume(), channel(8).0, now).err(), Some("busy"));
        lobby.disconnect(&p1b, now + RECONNECT / 2);
        lobby.advance(now + RECONNECT);
        assert_eq!(lobby.0.len(), 1);
        let expired = now + RECONNECT * 2;
        assert_eq!(
            lobby.enter(resume(), channel(8).0, expired).err(),
            Some("missing")
        );
        lobby.advance(expired);
        assert!(lobby.0.is_empty());
    }

    #[test]
    fn capacity_idle_cleanup_and_explicit_leave_are_isolated() {
        let mut lobby = Lobby::default();
        let now = Instant::now();
        let p1 = create(&mut lobby, now);
        for _ in 1..MAX_ROOMS {
            create(&mut lobby, now);
        }
        assert_eq!(
            lobby
                .enter(
                    Hello::Create {
                        cfg: DuelSpec::default()
                    },
                    channel(8).0,
                    now
                )
                .err(),
            Some("capacity")
        );
        lobby.command(&p1, Command::Leave {}, now);
        assert_eq!(lobby.0.len(), MAX_ROOMS - 1);
        lobby.advance(now + IDLE);
        assert!(lobby.0.is_empty());
    }

    #[test]
    fn only_intentions_are_accepted() {
        for message in [
            r#"{"type":"input","epoch":1,"seq":3,"input":{"hp":10}}"#,
            r#"{"type":"input","epoch":1,"seq":3,"seat":1,"input":{"skill":true}}"#,
            r#"{"type":"input","epoch":1,"seq":-1,"input":{}}"#,
            r#"{"type":"ready","epoch":1,"outcome":"p1"}"#,
        ] {
            assert!(serde_json::from_str::<Command>(message).is_err());
        }
        let mut lobby = Lobby::default();
        let bad = Hello::Create {
            cfg: DuelSpec {
                hp: 0,
                ..Default::default()
            },
        };
        assert_eq!(
            lobby.enter(bad, channel(8).0, Instant::now()).err(),
            Some("rules")
        );
        assert!(lobby.0.is_empty());
    }
}
