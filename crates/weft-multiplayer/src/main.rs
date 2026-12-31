//! Private, invitation-only duel server. Run with --lan for a trusted network.
mod lobby;
mod pages;
mod room;

use axum::{
    Router,
    extract::{
        State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode, header},
    response::{IntoResponse, Response},
    routing::get,
};
use lobby::{Command, Lobby};
use serde_json::json;
use std::{
    net::{Ipv4Addr, SocketAddr},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tokio::{
    net::TcpListener,
    sync::{Semaphore, mpsc},
    time::{MissedTickBehavior, interval, timeout},
};

#[derive(Clone)]
struct Server {
    lobby: Arc<Mutex<Lobby>>,
    slots: Arc<Semaphore>,
}

async fn upgrade(
    State(server): State<Server>,
    headers: HeaderMap,
    ws: WebSocketUpgrade,
) -> Response {
    let Some(host) = headers.get(header::HOST).and_then(|h| h.to_str().ok()) else {
        return StatusCode::BAD_REQUEST.into_response();
    };
    let origin = headers.get(header::ORIGIN).and_then(|h| h.to_str().ok());
    if origin != Some(&format!("http://{host}")) && origin != Some(&format!("https://{host}")) {
        return StatusCode::FORBIDDEN.into_response();
    }
    let Ok(permit) = server.slots.try_acquire_owned() else {
        return StatusCode::SERVICE_UNAVAILABLE.into_response();
    };
    ws.max_frame_size(1024)
        .max_message_size(1024)
        .on_upgrade(move |socket| async move {
            let _permit = permit;
            play(socket, server.lobby).await;
        })
}

async fn send(socket: &mut WebSocket, message: Message) -> bool {
    matches!(
        timeout(Duration::from_secs(2), socket.send(message)).await,
        Ok(Ok(()))
    )
}

async fn reject(socket: &mut WebSocket, reason: &str) {
    let body = json!({"type":"error","reason":reason}).to_string();
    send(socket, Message::Text(body.into())).await;
}

async fn play(mut socket: WebSocket, lobby: Arc<Mutex<Lobby>>) {
    let Ok(Some(Ok(Message::Text(text)))) = timeout(Duration::from_secs(5), socket.recv()).await
    else {
        return;
    };
    let Ok(hello) = serde_json::from_str(&text) else {
        return reject(&mut socket, "invalid").await;
    };
    let (tx, mut rx) = mpsc::channel(16);
    let entry = lobby.lock().unwrap().enter(hello, tx, Instant::now());
    let who = match entry {
        Ok(who) => who,
        Err(reason) => return reject(&mut socket, reason).await,
    };
    let mut heartbeat = interval(Duration::from_secs(3));
    let mut last_pong = Instant::now();
    let mut window = Instant::now();
    let mut count = 0;
    loop {
        tokio::select! {
            output = rx.recv() => {
                let Some(body) = output else { break };
                // A full channel may have dropped the latest (even terminal)
                // state. Force a clean resume instead of rendering stale data.
                if rx.capacity() == 1 { break; }
                if !send(&mut socket, Message::Text(body.into())).await { break; }
            }
            _ = heartbeat.tick() => {
                if last_pong.elapsed() >= Duration::from_secs(9)
                    || !send(&mut socket, Message::Ping(Default::default())).await
                    || !send(&mut socket, Message::Text(r#"{"type":"heartbeat"}"#.into())).await { break; }
            }
            input = socket.recv() => {
                if window.elapsed() >= Duration::from_secs(1) {
                    count = 0;
                    window = Instant::now();
                }
                count += 1;
                if count > 100 { reject(&mut socket, "rate").await; break; }
                match input {
                    Some(Ok(Message::Pong(_))) => last_pong = Instant::now(),
                    Some(Ok(Message::Ping(_))) => {}
                    Some(Ok(Message::Text(text))) => {
                        if let Ok(command) = serde_json::from_str::<Command>(&text) {
                            lobby.lock().unwrap().command(&who, command, Instant::now());
                        } else {
                            reject(&mut socket, "invalid").await;
                            break;
                        }
                    }
                    _ => break,
                }
            }
        }
    }
    lobby.lock().unwrap().disconnect(&who, Instant::now());
}

async fn clock(lobby: Arc<Mutex<Lobby>>) {
    let mut timer = interval(Duration::from_secs(1) / room::HZ);
    timer.set_missed_tick_behavior(MissedTickBehavior::Skip);
    loop {
        timer.tick().await;
        lobby.lock().unwrap().advance(Instant::now());
    }
}

#[tokio::main(flavor = "current_thread")]
async fn main() -> std::io::Result<()> {
    let mut host = Ipv4Addr::LOCALHOST;
    let mut port = 4180;
    let mut args = std::env::args().skip(1);
    while let Some(arg) = args.next() {
        match arg.as_str() {
            "--lan" => host = Ipv4Addr::UNSPECIFIED,
            "--port" => {
                port = args
                    .next()
                    .and_then(|s| s.parse().ok())
                    .ok_or(std::io::Error::other("请指定有效端口"))?
            }
            _ => return Err(std::io::Error::other("可选参数 --lan 和 --port 4180")),
        }
    }
    let listener = TcpListener::bind(SocketAddr::from((host, port))).await?;
    let port = listener.local_addr()?.port();
    let lobby = Arc::new(Mutex::new(Lobby::default()));
    tokio::spawn(clock(lobby.clone()));
    let server = Server {
        lobby,
        slots: Arc::new(Semaphore::new(160)),
    };
    let app = Router::new()
        .route("/ws", get(upgrade))
        .with_state(server)
        .merge(pages::pages());
    println!("思无界 · 霓虹对决  http://127.0.0.1:{port}/  Ctrl+C 关闭");
    if host.is_unspecified() {
        println!("请在可信局域网内用本机的局域网地址和端口 {port} 打开游戏，再分享邀请。");
    }
    axum::serve(listener, app).await
}
