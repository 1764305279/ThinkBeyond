//! Local, newline-delimited MCP over stdio. One process, one client, no external I/O.
mod runtime;
#[cfg(test)]
mod tests;
mod tools;

use serde_json::{Value, json};
use std::io::{self, BufRead, Read, Write};

const PROTOCOLS: [&str; 3] = ["2025-11-25", "2025-06-18", "2024-11-05"];
const MAX_LINE: usize = 64 * 1024;

#[derive(Default, PartialEq)]
enum Phase {
    #[default]
    New,
    Negotiated,
    Ready,
}

#[derive(Default)]
struct Server {
    phase: Phase,
    engine: runtime::Engine,
}

fn error(id: &Value, code: i32, message: &str) -> Value {
    json!({"jsonrpc":"2.0","id":id,"error":{"code":code,"message":message}})
}

impl Server {
    fn receive(&mut self, line: &[u8]) -> Option<Value> {
        let Ok(msg) = serde_json::from_slice::<Value>(line) else {
            return Some(error(&Value::Null, -32700, "Parse error"));
        };
        let id = msg.get("id");
        let invalid = || Some(error(&Value::Null, -32600, "Invalid Request"));
        let Some(method) = msg["method"].as_str() else {
            return invalid();
        };
        if msg["jsonrpc"] != "2.0" || id.is_some_and(|i| !i.is_string() && !i.is_number()) {
            return invalid();
        }
        let params = &msg["params"];
        let valid_params = msg.get("params").is_none_or(Value::is_object);
        let Some(id) = id else {
            // Notifications, including cancellation, never generate a response.
            if method == "notifications/initialized"
                && valid_params
                && self.phase == Phase::Negotiated
            {
                self.phase = Phase::Ready;
            }
            return None;
        };
        let bad_params = || Some(error(id, -32602, "Invalid params"));
        if !valid_params {
            return bad_params();
        }
        let result = match method {
            "ping" => json!({}),
            "initialize" if self.phase == Phase::New => {
                let Some(version) = params["protocolVersion"].as_str() else {
                    return bad_params();
                };
                if !params["capabilities"].is_object()
                    || !params["clientInfo"]["name"].is_string()
                    || !params["clientInfo"]["version"].is_string()
                {
                    return bad_params();
                }
                self.phase = Phase::Negotiated;
                json!({
                    "protocolVersion": if PROTOCOLS.contains(&version) {version} else {PROTOCOLS[0]},
                    "capabilities":{"tools":{"listChanged":false}},
                    "serverInfo":{"name":"ThinkBeyond","version":env!("CARGO_PKG_VERSION")},
                    "instructions":"用 thinkbeyond_decode 生成 cfg。收集、点选、躲避可用 thinkbeyond_effect_catalog 查询组合，thinkbeyond_effects 补齐反馈。把确认后的 effects 与 cfg 一起传给 thinkbeyond_start 和 thinkbeyond_project。仅在调用时推进，结束后用 thinkbeyond_close 释放。"
                })
            }
            "initialize" => return Some(error(id, -32600, "Already initialized")),
            _ if self.phase != Phase::Ready => {
                return Some(error(id, -32002, "Server not initialized"));
            }
            "tools/list" => {
                if params.get("cursor").is_some() {
                    return bad_params();
                }
                json!({"tools":tools::list()})
            }
            "tools/call" => {
                let Some(name) = params["name"].as_str() else {
                    return bad_params();
                };
                let args = params
                    .get("arguments")
                    .cloned()
                    .unwrap_or_else(|| json!({}));
                if !args.is_object() {
                    return bad_params();
                }
                match tools::call(&mut self.engine, name, &args) {
                    None => return Some(error(id, -32602, "Unknown tool")),
                    Some(Err(message)) => {
                        json!({"isError":true,"content":[{"type":"text","text":message}]})
                    }
                    Some(Ok(data)) => json!({
                        "content":[{"type":"text","text":data.to_string()}],
                        "structuredContent":data, "isError":false
                    }),
                }
            }
            _ => return Some(error(id, -32601, "Method not found")),
        };
        Some(json!({"jsonrpc":"2.0","id":id,"result":result}))
    }
}

pub(super) fn serve(mut input: impl BufRead, mut output: impl Write) -> io::Result<()> {
    let mut server = Server::default();
    let mut line = Vec::new();
    loop {
        line.clear();
        // Bound allocation before parsing, even if a sender never writes a newline.
        let n = input
            .by_ref()
            .take(MAX_LINE as u64 + 1)
            .read_until(b'\n', &mut line)?;
        if n == 0 {
            return Ok(());
        }
        let response = if n > MAX_LINE {
            if !line.ends_with(b"\n") {
                input.skip_until(b'\n')?;
            }
            error(&Value::Null, -32600, "Message exceeds 64 KiB")
        } else if line.iter().all(u8::is_ascii_whitespace) {
            continue;
        } else if let Some(response) = server.receive(&line) {
            response
        } else {
            continue;
        };
        serde_json::to_writer(&mut output, &response)?;
        output.write_all(b"\n")?;
        output.flush()?;
    }
}
