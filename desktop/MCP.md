# 从开发工具调用思无界 PC 引擎

Windows 桌面版从 0.4.0 起支持本地 MCP。客户端启动同一个 `thinkbeyond-desktop.exe`，只需传入 `--mcp`。无需先开创作台、登录、启动模型服务或配置端口。普通双击启动仍打开创作台。

每个客户端进程有自己的试玩实例。它只能操作本次连接传入的规则和创建的游戏，无法读取已打开窗口的草稿、文件、账号、对话或更新状态。服务不写磁盘，不发布作品。需要在桌面继续编辑时，使用下面的工程导出步骤。

## 连接

支持 stdio 的客户端可将启动命令设为本机可执行文件的绝对路径，参数单独填 `--mcp`。下面以支持 `mcpServers` 的客户端为例，请将示例路径换成实际安装位置。若软件使用 `servers` 配置项，请按该软件要求填写。

```json
{
  "mcpServers": {
    "thinkbeyond": {
      "command": "D:/Games/ThinkBeyond/thinkbeyond-desktop.exe",
      "args": ["--mcp"]
    }
  }
}
```

使用 TOML 的客户端可采用以下配置。

```toml
[mcp_servers.thinkbeyond]
command = "D:/Games/ThinkBeyond/thinkbeyond-desktop.exe"
args = ["--mcp"]
```

源码开发者在仓库根目录运行以下命令。最后一步生成 `outputs/ThinkBeyond-MCP.json`，包含这台电脑上的绝对路径，不会修改客户端设置。换电脑或移动程序后需重新生成。

```sh
pnpm install --frozen-lockfile
pnpm run desktop:prepare
cargo build --release --locked -p thinkbeyond-desktop
pnpm run mcp:config
```

也可以用 `pnpm run desktop:build` 构建含此入口的安装包。若已安装，请直接指定安装目录中的应用程序，不能用安装向导代替它。重载客户端后应能发现 12 个工具。手工运行时程序会等待标准输入，直到客户端断开。

## 试一局

可以直接向已接入的开发助手发送下面的指令。

> 用思无界生成「森林里点击 8 只萤火虫，限时 30 秒」，校验规则，用种子 42 开始试玩。每次推进 20 帧，在快照的 objects 里选 bad 为 false 的对象，点击它的 x、y 坐标，直到 outcome 为 won 或 lost。告诉我结果，关闭这局试玩。再把这份规则生成标题为「森林寻宝」的工程。

开发者可按以下顺序调用。工具返回 JSON 对象，既可读 `structuredContent`，也可解析 `content[0].text`。每一步都要检查 `isError`。下表的编号 1 仅作示例，请使用 start 实际返回的 id。

| 工具 | arguments 示例或来源 | 结果 |
| --- | --- | --- |
| `thinkbeyond_decode` | `{"text":"森林里点击 8 只萤火虫，限时 30 秒"}` | 返回 `cfg`。可传原规则 `old` 做增量调整 |
| `thinkbeyond_validate` | `{"cfg":{"theme":"wood","mode":"tap","time":30,"target":8,"lives":3,"speed":2,"item":"light"}}` | 返回 valid 和 cfg，失败说明原因 |
| `thinkbeyond_effect_catalog` | 传入 cfg | 返回当前玩法的 presets，含推荐项、事件、锚点和可编辑图层 |
| `thinkbeyond_effects` | 传入 cfg、revision、request，可选 effects | 返回候选 effects、变化事件 changed 和 baseRevision |
| `thinkbeyond_start` | 传入 cfg，七字段玩法可加 `"seed":42`，支持特效的玩法可加 effects | 返回 id、初始 snapshot 和当前玩法的 input 示例 |
| `thinkbeyond_step` | `{"id":1,"frames":20}` | 保持同一输入推进，返回末帧 snapshot |
| `thinkbeyond_tap` | `{"id":1,"x":300,"y":180}` | 点击 960 × 540 逻辑画布上的位置并返回快照 |
| `thinkbeyond_snapshot` | `{"id":1}` | 只读快照，时间不前进 |
| `thinkbeyond_dig` | `{"id":1,"x":345,"y":120,"toX":460,"toY":360}` | 挖土引水中挖一段水道 |
| `thinkbeyond_next_level` | `{"id":1}` | 挖土引水过关后进入下一关 |
| `thinkbeyond_close` | `{"id":1}` | 释放本局，编号失效 |
| `thinkbeyond_project` | 传入 title 和 cfg，可选 effects | 返回建议的 fileName 和单版本 project 对象 |

### 为新作补齐反馈

1. 用 `thinkbeyond_decode` 得到作品的 `cfg`。飞行收集、点选寻宝和极限躲避可以查询 `thinkbeyond_effect_catalog`。只使用该作品可用的事件，极限躲避没有拾取。
   返回条目中带 `group` 的是 52 款图形特效。`event` 和 `anchor` 表示默认事件与位置，可用 `usePreset` 指定该玩法支持的其他事件。例如把 `fx-ascend` 的版本 1 用于 `win`，会在胜利时从屏幕中心播放「羽化飞升」。未带 `group` 的组合只适用于其指定事件。
2. 调用 `thinkbeyond_effects`，传入同一个 `cfg`、当前 `revision`（新作填 1）和下方的 `request`。改已有作品时另传它当前的 `effects`。先补齐未设置的事件，再按创作者明确要求替换胜利组合。只需自动搭配时，保留第一项即可。

```json
{
  "schemaVersion": 1,
  "baseRevision": 1,
  "operations": [
    {"op": "complete"},
    {"op": "usePreset", "event": "win", "id": "stars", "version": 1}
  ]
}
```

3. 检查 `changed`，用相同 `cfg` 和返回的 `effects` 交给 `thinkbeyond_start` 试玩。继续预演时传上一轮结果和同一基线版本。例如用 `{"op":"describe","text":"星星减半，光圈保留","event":"pickup"}` 微调萤火绽放。也可用 `updateLayer` 按图层 ID 修改粒子数量，或用 `setBinding` 提交目录中的完整图层列表和锚点。每次 1 至 8 项，任一项无效则整次拒绝。
4. 确认当前草稿仍与基线一致后，把选定的 `effects` 和 `cfg`、`title` 一起传给 `thinkbeyond_project`。工程中的 `effects[0]` 和 `versions[0]` 配对。MCP 不读取已打开的工程，调用方负责提供最新修订并在保存前复核。省略特效时保持旧工程格式。

### 在桌面继续编辑

将 `thinkbeyond_project` 返回的 **project 对象本身** 序列化成 UTF-8 JSON，另存为 `.thinkbeyond` 文件。在创作台按 Ctrl+O 打开为独立草稿。引擎按规则重新开局，实时位置、计时和分数不随工程保存。该工具仅用于新作品，只生成一条规则版本、空来源和默认界面。已有工程可取 `versions[0]` 做试玩。要保留其历史、设计与署名，请使用原工程在创作台编辑，二创请走原有授权流程。

### 输入与回放

- 中文解析的 `template` 可选 `classic`（默认）、`scene3d`、`water`、`duel` 或 `badminton`。例如传 `{"template":"scene3d","text":"做一个 3D 密室，30 秒内找齐三把钥匙，开门逃出去"}`。二维互动场景和带 level 的双人闯关可直接传桌面工程中的 cfg。独立游戏库和画面渲染未开放为工具。
- `thinkbeyond_step` 的 frames 为 1 至 120 的整数，默认为 1。每帧 dt 默认为 1/60 秒，取值大于 0 且不超过 0.06。对战和羽毛球按固定帧计时，省略 dt。未发出推进指令时计时停止。要检查逐帧事件，请每次只推进 1 帧。重放时重新 start，并按原顺序发送相同的 cfg、种子、输入和步长。
- 普通移动用 `"input":{"dx":1,"dy":0}` 或 `{"touch":{"x":320,"y":200}}`。横版用 dx、jump、dx2、jump2。泡泡用 `{"first":{"dir":1,"drop":true}}`，可传同结构的 second，方向 0 至 4 依次为停、右、下、左、上。二维互动场景用 tap，引水用 dig。带 level 的双人闯关用 `{"axes":[1,0],"jumps":[true,false]}`。
- 三维用 `{"dx":1,"dz":0,"interact":false}`，看快照中的 player、nearby 和 entities，再向附近目标发送 interact。移动分量在 -1 到 1 之间，二维使用整数。仅需单次交互或跳跃时推进 1 帧，之后松开。
- 对战和羽毛球用 `{"inputs":[{"dx":1},{}]}`。对战的单人输入可加 jump、guard、attack、skill，羽毛球可加 hit、smash。每次请求的 input 从默认值开始，嵌套对象和数组按整个字段替换。

## 协议与排查

使用标准输入输出传送 UTF-8 JSON-RPC 2.0，每行一个消息。先发 `initialize`，收到结果后发无 id 的 `notifications/initialized`，再用 `tools/list` 和 `tools/call`。支持 `ping`。优先协商 2025-11-25，另支持 2025-06-18 和 2024-11-05。协议请求错误返回 JSON-RPC error，玩法或参数错误返回工具结果 `isError: true`。服务无 HTTP、SSE 或局域网监听。

单条消息含换行上限 64 KiB，描述上限 2048 字符，单次底层引擎请求上限 16 KiB。每个连接最多同时 8 局。若收到编号无效，请检查客户端是否为每个请求重新启动了程序。关闭 stdin 即可结束本次服务并释放所有实例。

在 Windows 运行 `pnpm run test:mcp` 可重建调试程序并通过两个真实进程测试协议。运行 `pnpm run test:desktop` 还会测试 Rust 工程读写、更新和桌面流程。对已构建的发布程序，在 PowerShell 中设置 `$env:THINKBEYOND_MCP_PROFILE = 'release'` 后运行 `node --test work/mcp.test.cjs`。
