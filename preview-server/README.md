# 思无界云端试玩预览

这个本机 HTTPS 服务只开放人工核对过的《林间微光》两个版本。它使用独立的 Web 入口和本地私有存储。停止服务即可关闭预览。原有创作台、离线页面与旧链接的打包清单保持不变。

## 启动与验收

使用 Node.js 24.2 以上版本、pnpm、Rust 和 wasm32-unknown-unknown 目标。生成自签证书需要 OpenSSL 1.1.1+ 或 PowerShell 7.2+。浏览器须支持 Web Crypto Ed25519、Web Locks、Cache Storage 和 IndexedDB。所有命令在项目目录执行。

```sh
pnpm install --frozen-lockfile
rustup target add wasm32-unknown-unknown
pnpm run preview:build
pnpm run preview:pack
pnpm run preview:serve
```

1. 在本机浏览器打开 `https://127.0.0.1:8443/`。首次使用会看到本机自签证书提示。只在核对本机证书后访问该地址，无须安装系统根证书。服务只监听 IPv4 回环地址。
2. 在另一个终端执行 `pnpm run preview:publish 1.0.0`。打开命令输出的固定链接，或刷新目录选择作品。等首帧出现后点「开始游戏」。点黄色亮点，避开红色危险物。可用暂停键或空格暂停，切后台后手动继续。
3. 保持服务和播放器不变，执行 `pnpm run preview:publish 1.0.1`。新链接目标为 8，原链接仍为 12。也可用 `/?release=<releaseId>`。每次重玩都要重新获得开局许可。已就绪局可断网完成。
4. 用 `pnpm run test:preview` 从头构建并执行打包、协议、缓存、Worker 和 HTTPS 浏览器测试。使用 Playwright Chromium 或本机 Edge/Chrome。测试用临时存储和独立签名密钥，不改变日常预览目录。

`preview:build` 冻结 `dist/preview/` 中的壳、Worker、可信公钥和 Rust WASM，摘要记录在 `platform.sha256`。摘要包含本机公钥，不同环境可能不同。服务启动时只读取已核对的文件。更新包无需重建或重启平台。换密钥或更换引擎后需重新构建并使用新的预览存储，旧版本不会自动信任新的构建。

`preview:pack` 读 [独立内容目录](../content/a03-wood-lights/manifest.json)，在临时副本上只修改版本号和目标。使用 `tbpack build` 与 `tbpack verify --offline`。两份 ZIP 及 `hashes.json` 输出到 `dist/packages/`。

| 文件 | 目标 | manifestHash | archiveHash |
| --- | --- | --- | --- |
| a03-1.0.0.tbpkg | 12 | `7d35e7e73799aa1a8475712ae6b96ce9277459063051ad13c19462bbe5c015e7` | `93e0d588fa1e91f316b2866d26228dec1892058642c8b8b95dbcd216013119be` |
| a03-1.0.1.tbpkg | 8 | `3445cbda27ed5bd2674e558b2ca9158856539625cc40e48d0dde00d0619d1ccd` | `6b5075f7342f68dfc9cf663e3cad962f3507c329bf1634d9ffcfb306bc182bd1` |

## 接口与边界

遵循[云端平台设计](../docs/CLOUD-PLATFORM-DESIGN.md)的 Web 数据包子集。JSON 为 UTF-8。所有 POST 均带 `Idempotency-Key`。创建与发布只有本机发布工具可用，不向播放器提供发布凭据。错误对象包含 `code`、`message`、`retryable`、`requestId` 和可选的 `field`。

| 请求 | 预览行为 |
| --- | --- |
| POST /api/v1/games | 预留白名单游戏、项目和修订号 |
| POST /api/v1/games/{id}/uploads | 绑定长度与 ZIP SHA-256，返回一次性 PUT 地址 |
| PUT /uploads/{uploadId} | 仅限签发的地址和 `application/vnd.thinkbeyond.package+zip`，写入隔离目录 |
| POST /api/v1/games/{id}/releases | 校验 Rust 包、归属、摘要、版本与人工批准清单，冻结版本并签名 |
| GET /api/v1/releases/{id} | 返回固定版本的标题、署名、能力、权利和状态 |
| GET /api/v1/catalog?channel=web | 按标签筛选唯一默认卡片，最多一项，无下一页 |
| POST /api/v1/releases/{id}/launches | 每局检查状态、渠道、版本、能力与引擎摘要，签发最长 5 分钟的读取地址 |
| GET /objects/{releaseId}/{sha256} | 只接受本版本本摘要的限时地址，不能列目录 |

本地单进程持有 `preview-storage/`，隔离包 24 小时后清理，已核验对象按 `objects/public/<sha256>` 去重。签名私钥、TLS、发布凭据、请求记录和版本状态不进入播放器或 Git。发布证明使用 Ed25519 和规范化 JSON，启动授权与发布证明分开。索引重启后保留。同一存储不能并发启动多个服务进程。

页面先检查发布证明，再读清单和对象。临时字节在内存中，校验后先放入 Cache Storage，再原子写 IndexedDB 的版本索引。进度只记各版本最后一次结果与步号。浏览器端不执行包内脚本，专用 Worker 只实例化摘要匹配的 Rust 核心。渲染端只消费帧命令。可选音效未授权，预览静音。

## 需决策

- 设计尚未指定 `testedHash` 的独立编码和回放证明提交格式。预览仅接受人工批准的完整清单摘要作为 `testedHash`，由浏览器测试验证两版实际结算。正式接入需要独立的有效试玩和回放审核。
- 本机只认证一个引擎构建，`clientBuild` 和 `buildSetId` 使用该 WASM 的 SHA-256。独立构建集合的编号、兼容签发与轮换留待平台接入。
- 预览仅覆盖公开可玩的 A03，未接生产账号、托管密钥、CDN、审核后台、真实撤销通知、二创或公众投稿。
