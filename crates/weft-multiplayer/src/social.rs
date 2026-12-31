//! Process-local identities. Public friend codes are never accepted as logins.
use crate::lobby::{Hello, Lobby, random_id};
use axum::extract::ws::{Message, WebSocket};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{
    collections::{BTreeMap, BTreeSet, VecDeque},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::{
    sync::watch,
    time::{interval, timeout},
};

const LIMIT: usize = 24;
const MAX_USERS: usize = 512;
const LIFETIME: Duration = Duration::from_secs(90);
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Login {
    login: Option<String>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
pub enum Invitation {
    AcceptInvite { login: String, id: u64 },
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "camelCase", deny_unknown_fields)]
enum Action {
    Rename {
        name: String,
    },
    Request {
        peer: String,
    },
    Accept {
        peer: String,
    },
    Remove {
        peer: String,
    },
    Block {
        peer: String,
    },
    Unblock {
        peer: String,
    },
    Say {
        peer: String,
        text: String,
    },
    Invite {
        peer: String,
        code: String,
        key: String,
    },
    Dismiss {
        peer: String,
        id: u64,
    },
}

struct Person {
    name: String,
    login: String,
    friends: BTreeSet<String>,
    requests: BTreeSet<String>,
    sent: BTreeSet<String>,
    blocked: BTreeSet<String>,
    changed: watch::Sender<()>,
    last_seen: Instant,
    budget: u32,
    window: Instant,
}

impl Person {
    fn new(id: &str, now: Instant) -> Result<Self> {
        Ok(Self {
            name: format!("玩家{}", &id[..4]),
            login: random_id::<32>()?,
            friends: BTreeSet::new(),
            requests: BTreeSet::new(),
            sent: BTreeSet::new(),
            blocked: BTreeSet::new(),
            changed: watch::channel(()).0,
            last_seen: now,
            budget: 0,
            window: now,
        })
    }
    fn online(&self) -> bool {
        self.changed.receiver_count() > 0
    }
    fn notify(&self) {
        self.changed.send_replace(());
    }
}

struct Pass {
    room: String,
    owner: String,
    until: Instant,
}
struct Line {
    id: u64,
    from: String,
    text: String,
    pass: Option<Pass>,
    invite: bool,
}

#[derive(Default)]
pub struct Hub {
    people: BTreeMap<String, Person>,
    chats: BTreeMap<(String, String), VecDeque<Line>>,
    serial: u64,
}

fn pair(a: &str, b: &str) -> (String, String) {
    if a < b {
        (a.to_owned(), b.to_owned())
    } else {
        (b.to_owned(), a.to_owned())
    }
}

fn clean(value: String, limit: usize) -> Result<String> {
    let value = value.trim();
    if value.is_empty()
        || value.chars().count() > limit
        || value.chars().any(|c| {
            c.is_control() || matches!(c, '\u{202a}'..='\u{202e}' | '\u{2066}'..='\u{2069}')
        })
    {
        return Err("text");
    }
    Ok(value.to_owned())
}

impl Hub {
    fn identify(&self, login: &str) -> Option<String> {
        self.people
            .iter()
            .find(|(_, p)| p.login == login)
            .map(|(id, _)| id.clone())
    }

    fn enter(
        &mut self,
        login: Option<String>,
        now: Instant,
    ) -> Result<(String, watch::Receiver<()>)> {
        let id = if let Some(id) = login.and_then(|s| self.identify(&s)) {
            id
        } else {
            if self.people.len() >= MAX_USERS {
                // Recycle anonymous, unused slots only. Never evict a contact.
                let oldest = self
                    .people
                    .iter()
                    .filter(|(id, p)| {
                        !p.online()
                            && p.friends.is_empty()
                            && !self.people.values().any(|user| user.blocked.contains(*id))
                            && p.requests.is_empty()
                            && p.sent.is_empty()
                            && p.blocked.is_empty()
                            && now.duration_since(p.last_seen) > Duration::from_secs(300)
                    })
                    .min_by_key(|(_, p)| p.last_seen)
                    .map(|(id, _)| id.clone())
                    .ok_or("capacity")?;
                self.people.remove(&oldest);
            }
            let id = random_id::<8>()?;
            if self.people.contains_key(&id) {
                return Err("unavailable");
            }
            self.people.insert(id.clone(), Person::new(&id, now)?);
            id
        };
        let rx = self.people[&id].changed.subscribe();
        self.notify_contacts(&id);
        Ok((id, rx))
    }

    fn notify_contacts(&self, id: &str) {
        let me = &self.people[id];
        for other in me.friends.iter().chain(&me.requests).chain(&me.sent) {
            self.people[other].notify();
        }
    }

    fn snapshot(&self, id: &str, now: Instant) -> Value {
        let me = &self.people[id];
        let list = |set: &BTreeSet<String>| {
            set.iter()
                .map(|peer| json!({"id":peer,"name":self.people[peer].name}))
                .collect::<Vec<_>>()
        };
        let friends:Vec<_>=me.friends.iter().map(|peer|{
            let person=&self.people[peer];
            let lines:Vec<_>=self.chats.get(&pair(id,peer)).into_iter().flatten().map(|line|{
                let left=line.pass.as_ref().map_or(0,|p|p.until.saturating_duration_since(now).as_secs());
                json!({"id":line.id,"mine":line.from==id,"text":line.text,"invite":line.invite,"left":left})
            }).collect();
            json!({"id":peer,"name":person.name,"online":person.online(),"lines":lines})
        }).collect();
        json!({"type":"social","id":id,"name":me.name,"friends":friends,"requests":list(&me.requests),
            "sent":list(&me.sent),"blocked":list(&me.blocked)})
    }

    fn unlink(&mut self, id: &str, peer: &str) {
        for (a, b) in [(id, peer), (peer, id)] {
            let p = self.people.get_mut(a).unwrap();
            p.friends.remove(b);
            p.requests.remove(b);
            p.sent.remove(b);
        }
        self.chats.remove(&pair(id, peer));
    }

    fn action(&mut self, id: &str, action: Action, lobby: &Lobby, now: Instant) -> Result<()> {
        let me = self.people.get_mut(id).ok_or("missing")?;
        if now.duration_since(me.window) >= Duration::from_secs(5) {
            me.window = now;
            me.budget = 0;
        }
        if me.budget >= 16 {
            return Err("rate");
        }
        me.budget += 1;
        let peer = match &action {
            Action::Rename { name } => {
                me.name = clean(name.clone(), 12)?;
                me.notify();
                self.notify_contacts(id);
                return Ok(());
            }
            Action::Request { peer }
            | Action::Accept { peer }
            | Action::Remove { peer }
            | Action::Say { peer, .. }
            | Action::Invite { peer, .. }
            | Action::Block { peer }
            | Action::Unblock { peer }
            | Action::Dismiss { peer, .. } => peer.clone(),
        };
        let me = &self.people[id];
        if peer == id {
            return Err("self");
        }
        let other = self.people.get(&peer).ok_or("unknown")?;
        if matches!(action, Action::Unblock { .. }) {
            self.people.get_mut(id).unwrap().blocked.remove(&peer);
            self.people[id].notify();
            return Ok(());
        }
        if me.blocked.contains(&peer) || other.blocked.contains(id) {
            return Err("unknown");
        }
        let friends = me.friends.contains(&peer);
        match action {
            Action::Request { .. } => {
                if friends || me.sent.contains(&peer) || me.requests.contains(&peer) {
                    return Err("duplicate");
                }
                if me.sent.len() >= LIMIT
                    || other.requests.len() >= LIMIT
                    || me.friends.len() >= LIMIT
                    || other.friends.len() >= LIMIT
                {
                    return Err("limit");
                }
                self.people.get_mut(id).unwrap().sent.insert(peer.clone());
                self.people
                    .get_mut(&peer)
                    .unwrap()
                    .requests
                    .insert(id.to_owned());
            }
            Action::Accept { .. } => {
                if !me.requests.contains(&peer) {
                    return Err("unknown");
                }
                if me.friends.len() >= LIMIT || other.friends.len() >= LIMIT {
                    return Err("limit");
                }
                self.unlink(id, &peer);
                self.people
                    .get_mut(id)
                    .unwrap()
                    .friends
                    .insert(peer.clone());
                self.people
                    .get_mut(&peer)
                    .unwrap()
                    .friends
                    .insert(id.to_owned());
            }
            Action::Block { .. } if friends || me.requests.contains(&peer) => {
                if me.blocked.len() >= LIMIT {
                    return Err("limit");
                }
                self.unlink(id, &peer);
                self.people
                    .get_mut(id)
                    .unwrap()
                    .blocked
                    .insert(peer.clone());
            }
            Action::Remove { .. }
                if friends || me.requests.contains(&peer) || me.sent.contains(&peer) =>
            {
                self.unlink(id, &peer);
            }
            Action::Dismiss { id: line, .. } if friends => {
                let item = self
                    .chats
                    .get_mut(&pair(id, &peer))
                    .and_then(|chat| chat.iter_mut().find(|m| m.id == line))
                    .ok_or("expired")?;
                item.pass = None;
            }
            Action::Say { .. } | Action::Invite { .. } if friends => {
                let (text, pass) = if let Action::Invite { code, key, .. } = action {
                    if !other.online() {
                        return Err("offline");
                    }
                    let cfg = lobby.invitable(&code, &key, now).ok_or("closed")?;
                    (
                        format!("霓虹对决 · {} 秒 · {} 生命", cfg.time, cfg.hp),
                        Some(Pass {
                            room: code,
                            owner: key,
                            until: now + LIFETIME,
                        }),
                    )
                } else if let Action::Say { text, .. } = action {
                    (clean(text, 160)?, None)
                } else {
                    unreachable!()
                };
                let chat = self.chats.entry(pair(id, &peer)).or_default();
                if pass.is_some() {
                    for m in chat.iter_mut().filter(|m| m.from == id) {
                        m.pass = None;
                    }
                }
                self.serial += 1;
                chat.push_back(Line {
                    id: self.serial,
                    from: id.to_owned(),
                    text,
                    invite: pass.is_some(),
                    pass,
                });
                if chat.len() > LIMIT {
                    chat.pop_front();
                }
            }
            _ => return Err("friends"),
        }
        self.people[id].notify();
        self.people[&peer].notify();
        Ok(())
    }

    pub fn redeem(&mut self, invite: Invitation, lobby: &Lobby, now: Instant) -> Result<Hello> {
        let Invitation::AcceptInvite { login, id } = invite;
        let me = self.identify(&login).ok_or("expired")?;
        for peer in &self.people[&me].friends {
            if let Some(item) = self
                .chats
                .get_mut(&pair(&me, peer))
                .and_then(|chat| chat.iter_mut().find(|m| m.id == id && m.from == *peer))
            {
                let pass = item.pass.take().ok_or("expired")?;
                self.people[&me].notify();
                self.people[peer].notify();
                if pass.until <= now || lobby.invitable(&pass.room, &pass.owner, now).is_none() {
                    return Err("expired");
                }
                return Ok(Hello::Join { code: pass.room });
            }
        }
        Err("expired")
    }
}

pub async fn serve(mut ws: WebSocket, hub: Arc<Mutex<Hub>>, lobby: Arc<Mutex<Lobby>>) {
    let Ok(Some(Ok(Message::Text(text)))) = timeout(Duration::from_secs(5), ws.recv()).await else {
        return;
    };
    let Ok(login) = serde_json::from_str::<Login>(&text) else {
        return;
    };
    let registration = hub.lock().unwrap().enter(login.login, Instant::now());
    let (id, mut updates) = match registration {
        Ok(pair) => pair,
        Err(why) => return crate::reject(&mut ws, why).await,
    };
    let hello =
        json!({"type":"identity","login":hub.lock().unwrap().people[&id].login}).to_string();
    let mut timer = interval(Duration::from_secs(5));
    let mut pong = Instant::now();
    let mut dirty = true;
    let mut frames = 0;
    if crate::send(&mut ws, Message::Text(hello.into())).await {
        loop {
            if dirty {
                let view = hub.lock().unwrap().snapshot(&id, Instant::now());
                if !crate::send(&mut ws, Message::Text(view.to_string().into())).await {
                    break;
                }
                dirty = false;
            }
            tokio::select! {
                _=updates.changed()=>dirty=true,
                _=timer.tick()=>{
                    frames=0;
                    if pong.elapsed()>Duration::from_secs(15) || !crate::send(&mut ws,Message::Ping(Default::default())).await {break;}
                }
                event=ws.recv()=>{
                    frames+=1;
                    if frames>48 {break;}
                    match event {
                        Some(Ok(Message::Pong(_)))=>pong=Instant::now(),
                        Some(Ok(Message::Ping(_)))=>{},
                        Some(Ok(Message::Text(text)))=>{
                            let result=serde_json::from_str::<Action>(&text).map_err(|_|"invalid").and_then(|cmd|{
                                let rooms=lobby.lock().unwrap();
                                hub.lock().unwrap().action(&id,cmd,&rooms,Instant::now())
                            });
                            if let Err(why)=result {crate::reject(&mut ws,why).await;}
                        }
                        _=>break
                    }
                }
            }
        }
    }
    let mut hub = hub.lock().unwrap();
    drop(updates);
    hub.people.get_mut(&id).unwrap().last_seen = Instant::now();
    hub.notify_contacts(&id);
}

#[cfg(test)]
mod tests {
    use super::*;
    use tokio::sync::mpsc::channel;

    fn request(peer: &str) -> Action {
        Action::Request { peer: peer.into() }
    }
    fn say(peer: &str, text: &str) -> Action {
        Action::Say {
            peer: peer.into(),
            text: text.into(),
        }
    }
    fn accept(peer: &str) -> Action {
        Action::Accept { peer: peer.into() }
    }

    #[test]
    fn private_until_accepted_and_block_erases_both_histories() {
        let mut hub = Hub::default();
        let now = Instant::now();
        let lobby = Lobby::default();
        let (a, _a) = hub.enter(None, now).unwrap();
        let (b, _b) = hub.enter(None, now).unwrap();
        let (c, _c) = hub.enter(None, now).unwrap();
        assert_eq!(hub.action(&a, request(&a), &lobby, now), Err("self"));
        assert_eq!(hub.action(&a, accept(&b), &lobby, now), Err("unknown"));
        hub.action(&a, request(&b), &lobby, now).unwrap();
        assert_eq!(hub.action(&a, request(&b), &lobby, now), Err("duplicate"));
        assert_eq!(
            hub.action(&a, say(&b, "hello"), &lobby, now),
            Err("friends")
        );
        hub.action(&b, accept(&a), &lobby, now).unwrap();
        assert!(hub.action(&a, say(&b, "  "), &lobby, now).is_err());
        assert!(
            hub.action(&a, say(&b, &"甲".repeat(161)), &lobby, now)
                .is_err()
        );
        hub.action(&a, say(&b, "一起玩吧"), &lobby, now).unwrap();
        assert_eq!(
            hub.snapshot(&b, now)["friends"][0]["lines"][0]["text"],
            "一起玩吧"
        );
        assert!(!hub.snapshot(&c, now).to_string().contains("一起玩吧"));
        hub.action(&b, Action::Block { peer: a.clone() }, &lobby, now)
            .unwrap();
        assert!(hub.chats.is_empty());
        assert!(hub.action(&a, say(&b, "blocked"), &lobby, now).is_err());
        assert!(hub.action(&a, request(&b), &lobby, now).is_err());
        hub.action(&b, Action::Unblock { peer: a.clone() }, &lobby, now)
            .unwrap();
        assert!(hub.action(&a, say(&b, "not friends"), &lobby, now).is_err());
        assert!(hub.action(&a, request(&b), &lobby, now).is_ok());
    }

    #[test]
    fn bounded_history_rate_and_presence_survive_reconnect() {
        let now = Instant::now();
        let lobby = Lobby::default();
        let mut hub = Hub::default();
        let (a, _a) = hub.enter(None, now).unwrap();
        let (b, rx) = hub.enter(None, now).unwrap();
        hub.action(&a, request(&b), &lobby, now).unwrap();
        hub.action(&b, accept(&a), &lobby, now).unwrap();
        drop(rx);
        assert_eq!(hub.snapshot(&a, now)["friends"][0]["online"], false);
        for _ in 0..15 {
            hub.action(&a, say(&b, "hello"), &lobby, now).unwrap();
        }
        assert_eq!(hub.action(&a, say(&b, "hello"), &lobby, now), Err("rate"));
        for _ in 0..16 {
            hub.action(&a, say(&b, "hi"), &lobby, now + Duration::from_secs(6))
                .unwrap();
        }
        let login = hub.people[&b].login.clone();
        let (back, _rx) = hub.enter(Some(login), now).unwrap();
        assert_eq!(back, b);
        assert_eq!(
            hub.snapshot(&b, now)["friends"][0]["lines"]
                .as_array()
                .unwrap()
                .len(),
            LIMIT
        );
        assert_eq!(hub.snapshot(&a, now)["friends"][0]["online"], true);
    }

    #[test]
    fn a_pass_is_bound_to_sender_recipient_room_and_expiration() {
        let now = Instant::now();
        let mut hub = Hub::default();
        let mut lobby = Lobby::default();
        let (a, _a) = hub.enter(None, now).unwrap();
        let (b, _b) = hub.enter(None, now).unwrap();
        let (c, _c) = hub.enter(None, now).unwrap();
        hub.action(&a, request(&b), &lobby, now).unwrap();
        hub.action(&b, accept(&a), &lobby, now).unwrap();
        let (tx, mut rx) = channel(8);
        let host = lobby
            .enter(
                Hello::Create {
                    cfg: Default::default(),
                },
                tx,
                now,
            )
            .unwrap();
        let welcome: Value = serde_json::from_str(&rx.try_recv().unwrap()).unwrap();
        let code = welcome["code"].as_str().unwrap();
        let key = welcome["key"].as_str().unwrap();
        let invite = |s: &str| Action::Invite {
            peer: b.clone(),
            code: code.into(),
            key: s.into(),
        };
        assert!(hub.action(&a, invite("wrong"), &lobby, now).is_err());
        hub.action(&a, invite(key), &lobby, now).unwrap();
        let body = hub.snapshot(&b, now).to_string();
        assert!(
            !body.contains(code) && !body.contains(key) && !body.contains(&hub.people[&a].login)
        );
        let claim = |who: &str, seq| Invitation::AcceptInvite {
            login: who.into(),
            id: seq,
        };
        let recipient = hub.people[&b].login.clone();
        let stranger = hub.people[&c].login.clone();
        assert!(hub.redeem(claim(&stranger, 1), &lobby, now).is_err());
        assert!(
            hub.redeem(claim(&recipient, 1), &lobby, now + LIFETIME)
                .is_err()
        );
        hub.action(&a, invite(key), &lobby, now).unwrap();
        assert!(hub.redeem(claim(&recipient, 2), &lobby, now).is_ok());
        assert!(hub.redeem(claim(&recipient, 2), &lobby, now).is_err());
        hub.action(&a, invite(key), &lobby, now).unwrap();
        lobby.disconnect(&host, now);
        assert!(hub.redeem(claim(&recipient, 3), &lobby, now).is_err());
    }
}
