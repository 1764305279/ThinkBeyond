# ThinkBeyond 声明式游戏会话

本阶段仅运行已通过 [清单协议](../weft-spec/src/package/mod.rs) 校验的 rules.v1 数据。参见[运行契约](../../docs/CLOUD-PLATFORM-DESIGN.md)。旧版 prepare、dispatch 和 response_len 继续使用独立的 16 KiB 控制区。

## 接入

- 原生 Rust 用 `SessionBridge::new(manifest)` 绑定单份清单，再用 `call(&[u8])` 交换 UTF-8 JSON。
- Web 使用本地构建的可信核心。先检查 `tb_abi() == 1`，通过 `tb_reserve(n)` 写入清单，调用一次 `tb_bind_manifest(n)`，成功返回 1。这个入口属于可信核心，独立于八个消息操作。不得将下载的扩展直接实例化。验证资源字节和发布签名由外层负责。
- 后续每条消息先预留输入，再写入并调用 `tb_call(n)`。用 `tb_len()` 获取输出长度，重新获取内存视图，检查偏移和区间后立即复制。请求最多 65536 字节，响应最多 262144 字节。零指针表示协议故障。每次调用消费预留，退出调用 `tb_drop()`，重玩使用新实例。
- 会话从 seq 1 开始。信封通过版本、会话和序号检查即消费序号。操作错误也要使用下一个序号。先 validate 或直接 init，之后 start、tick、pause、resume、snapshot、stop。暂停和快照不推进模拟。终局后只接受快照或关闭。
- 初版只接收 pointer.down。每步最多 64 个事件和 4 个触点，按 sub、order 稳定排序。没有持续触点、存档动作和异步请求，save 传 null，replies 传空数组。grants 包含获准的必需输入和绘制能力，音效可选。无音效授权不影响结算。请求和响应示例见[原生测试](tests/session.rs)及 [WASM 测试](tests/abi.mjs)。

## 待定的宿主约定

设计未规定清单绑定入口的名称、资源描述符细节及声明式初始化计量单价。当前接线使用上述 tb_bind_manifest、字符串能力数组和含 id、type（MIME）、width、height、handle 的图片记录。初始场使用平台基础图元，额外图元必须同时匹配清单和本局资源。初始化按清单规范化字节、表达式指令、动作条数和展开字符串字节计量，上限 200 万。单步 4096 个动作由全部事件共享。超限分别返回 INIT_BUDGET_EXCEEDED 和 ACTION_BUDGET_EXCEEDED，并结束本局。受控模块解释器与其指令计量留待后续实现。

## 复验

在项目根目录执行以下命令。测试核对二进制签名、内存声明、零导入、双实例隔离，以及与原生 Rust 共用的 1800 步回放摘要。

```sh
cargo test -p weft-engine -p weft-wasm -p weft-spec --locked
cargo build -p weft-wasm --lib --release --target wasm32-unknown-unknown --locked
node crates/weft-wasm/tests/abi.mjs
```
