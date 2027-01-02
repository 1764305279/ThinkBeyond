// Run after cargo build -p weft-wasm --lib --release --target wasm32-unknown-unknown --locked.
// Only instantiate the locally built trusted core. No game logic runs in JS.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const wasm = readFileSync(new URL("../../../target/wasm32-unknown-unknown/release/weft_wasm.wasm", import.meta.url));
const bytes = readFileSync(new URL("../../weft-spec/tests/fixtures/a03/manifest.json", import.meta.url));
const manifest = JSON.parse(bytes);
const core = new WebAssembly.Module(wasm);
assert.deepEqual(WebAssembly.Module.imports(core), []);

// Inspect the binary declarations, including the maximum, before instantiation.
let at = 8;
function uint() {
  let n = 0;
  for (let shift = 0; shift < 35; shift += 7) {
    const b = wasm[at++];
    n += (b & 127) * 2 ** shift;
    if (b < 128) return n;
  }
  throw new Error("invalid u32");
}
function vector(read) {
  return Array.from({ length: uint() }, read);
}
const types = [], functions = [], signatures = new Map();
let pages;
while (at < wasm.length) {
  const id = wasm[at++], size = uint(), end = at + size;
  assert.notEqual(id, 8, "no start function");
  if (id === 1) {
    types.push(...vector(() => {
      assert.equal(uint(), 96);
      return [vector(uint), vector(uint)];
    }));
  } else if (id === 3) {
    functions.push(...vector(uint));
  } else if (id === 5) {
    assert.equal(uint(), 1);
    assert.equal(uint(), 1, "private wasm32 memory with a maximum");
    const minimum = uint();
    pages = uint();
    assert.ok(minimum <= pages && pages <= 256);
  } else if (id === 7) {
    vector(() => {
      const len = uint(), name = wasm.toString("utf8", at, at + len);
      at += len;
      const kind = uint(), index = uint();
      if (kind === 0) signatures.set(name, types[functions[index]]);
    });
  }
  at = end;
}
assert.ok(pages);
for (const name of ["tb_abi", "tb_len"]) assert.deepEqual(signatures.get(name), [[], [127]]);
for (const name of ["tb_call", "tb_reserve"]) assert.deepEqual(signatures.get(name), [[127], [127]]);
assert.deepEqual(signatures.get("tb_drop"), [[], []]);

function open() {
  const api = new WebAssembly.Instance(core).exports;
  assert.equal(api.tb_abi(), 1);
  assert.equal(api.tb_reserve(0), 0);
  assert.equal(api.tb_reserve(-1), 0);
  assert.equal(api.tb_reserve(65537), 0);
  assert.equal(api.tb_call(1), 0);
  assert.ok(api.tb_reserve(1));
  assert.equal(api.tb_call(2), 0);
  assert.equal(api.tb_call(1), 0);
  const view = (ptr, size) => {
    ptr >>>= 0;
    const buffer = api.memory.buffer;
    assert.ok(ptr && ptr + size <= 2 ** 32 && ptr + size <= buffer.byteLength);
    return new Uint8Array(buffer, ptr, size);
  };
  const write = data => {
    view(api.tb_reserve(data.length), data.length).set(data);
    assert.equal(api.tb_len(), 0);
    return data.length;
  };
  const full = Buffer.alloc(65536, 32);
  bytes.copy(full);
  assert.equal(api.tb_bind_manifest(write(full)), 1);
  assert.equal(api.tb_bind_manifest(write(bytes)), 0);
  assert.equal(api.prepare(16385), 0);
  const legacy = Buffer.from('{"op":"defaults"}');
  view(api.prepare(legacy.length), legacy.length).set(legacy);
  const legacyPtr = api.dispatch();
  assert.ok(JSON.parse(Buffer.from(view(legacyPtr, api.response_len())).toString()));
  let seq = 0;
  function send(op, body = {}) {
    const request = JSON.stringify({v: 1, session: "s_test", seq: ++seq, op, body});
    const size = write(Buffer.from(seq === 1 ? request.padEnd(65536) : request));
    const ptr = api.tb_call(size);
    const len = api.tb_len();
    assert.ok(len > 0 && len <= 262144);
    const result = JSON.parse(Buffer.from(view(ptr, len)).toString());
    assert.equal(result.seq, seq);
    assert.equal(result.session, "s_test");
    assert.equal(result.ok, true, result.error?.code);
    assert.equal(api.tb_call(size), 0);
    assert.equal(api.tb_len(), 0);
    return result.body;
  }
  return { send, api };
}
const init = {
  releaseId: "r_test",
  manifestHash: "7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7",
  values: manifest.params.values, seed: 42, simulation: "fixed60.v1",
  assets: [], grants: ["draw2d.v1", "input.pointer.v1", "audio.cue.v1"], save: null
};
const a = open(), b = open();
assert.notEqual(a.api.memory.buffer, b.api.memory.buffer);
for (const {send} of [a, b]) {
  assert.deepEqual(send("validate", {values:init.values, schemaVersion:1}), {valid:true, issues:[]});
  assert.equal(send("init", init).ready, true);
  assert.equal(send("start").tick, 0);
}
const event = {type:"pointer.down", player:1, id:7, x:290, y:280, sub:12, order:0};
const reason = {reason:"user"};
const hashes = createHash("sha256");
for (let tick = 1; tick <= 1800; tick++) {
  const result = a.send("tick", {tick, events: tick === 1 ? [event] : [], replies:[]});
  if (tick === 1) {
    assert.deepEqual(result.effects, [{op:"audio.cue", id:"pickup"}]);
    assert.equal(b.send("snapshot").tick, 0);
    assert.equal(a.send("pause", reason).tick, 1);
    assert.equal(a.send("resume", reason).tick, 1);
  }
  if (tick % 60 === 0) {
    const snapshot = a.send("snapshot");
    assert.equal(snapshot.tick, tick);
    hashes.update(snapshot.stateHash);
  }
  if (tick === 1800) assert.equal(result.status, "lost");
}
for (const {send, api} of [a, b]) {
  assert.equal(send("stop", reason).stopped, true);
  api.tb_drop();
  api.tb_drop();
  assert.equal(api.tb_len(), 0);
  assert.equal(api.tb_reserve(1), 0);
}
const replay = hashes.digest("hex");
assert.equal(replay, "5717791dba20b8de73261abf434a44e0e252e496bd5da0e34aef66e56237f274");
console.log("ABI 1 OK. Memory pages", pages, "replay digest", replay);
