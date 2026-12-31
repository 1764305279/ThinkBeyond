# ThinkBeyond 游戏包 v1

协议见[云端平台设计第 3 节](../../docs/CLOUD-PLATFORM-DESIGN.md#3-游戏包格式)。旧版七字段 `GameSpec` 保持独立。以下命令从工作区根目录运行。

```sh
cargo test -p weft-spec --locked
cargo build -p weft-spec --bin tbpack --locked
target/debug/tbpack crates/weft-spec/tests/fixtures/a03/manifest.json
```

只传 JSON 时，`files=declared` 表示已校验清单结构、参数和规则，文件摘要来自声明。检查实际资源时，将示例清单复制到空目录，把 `work/art/wood.webp` 原样复制为该目录下的 `assets/cover.webp`。设目录名为 `wood-lights`，可执行

```sh
target/debug/tbpack check --manifest wood-lights/manifest.json --profile data-v1
target/debug/tbpack build --manifest wood-lights/manifest.json --out game.tbpkg
target/debug/tbpack verify game.tbpkg --offline
target/debug/tbpack game.tbpkg
```

`build` 只创建新文件。以上四条命令成功时输出 `files=verified`、清单摘要和逐文件摘要。失败时进程返回非零，标准错误首项是稳定错误码，部分错误附带 `field`。清单摘要按 RFC 8785 计算，文件摘要基于原始字节。结果不证明署名、授权或审核状态。

Rust 入口为 `package::Manifest::parse`。通过校验的对象只提供只读字段、`canonical_json()` 和 `manifest_hash()`。用 `pack` 按文件声明读取来源，用 `package::verify` 在不解压到磁盘的情况下检查 ZIP，或用 `verify_objects` 按摘要读取对象。向流写包时如返回错误，调用方应丢弃该次输出。

当前数据包校验范围覆盖第 3.2 节的 `field2d.v1`、预置音效 `pickup` 和静态 WebP。未定义具体校验规则的资源格式一律拒绝。受控模块只解析第 4.1 节的结构和文件绑定，普通打包与对象校验拒绝模块。ZIP 写入采用 Unix ZIP 2.0、普通文件 0644、标志位 0，读取端逐字节核对头部。
