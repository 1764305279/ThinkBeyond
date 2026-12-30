# 思无界 PHP 8.6 服务验证版

此分支保留原有 Node.js 与 SQLite 启动方式用于比对。PHP 服务目前供本机验证，尚未切换默认入口。请使用新的空数据库，勿直接连接业务库。演示和正式模式各使用一个独立库。初始化后不允许混用。

## 本机验证

准备 PHP 8.6 CLI 和 MySQL 8.4，启用 pdo_mysql、mbstring、bcmath、curl，允许 PHP CLI 调用本地规则程序。按仓库说明准备 Rust、WASM、Node 和 pnpm。通过进程环境设置 TB_DB_HOST、TB_DB_PORT、TB_DB_NAME、TB_DB_USER 和 TB_DB_PASSWORD。连接默认使用 127.0.0.1 和 3306。为演示创建空库，使用 utf8mb4 和 utf8mb4_0900_bin，账号仅授予该库权限。自动检查要求库名以 _test 结尾。

在工作树根目录用 PowerShell 执行以下命令。构建脚本只生成服务页面和内置示例目录，规则校验由 Rust 执行。

```powershell
pnpm install --frozen-lockfile
pnpm run build
node server/php/build.cjs
cargo build --locked -p weft-wasm --bin thinkbeyond-rules
$env:TB_RULES_BIN = (Resolve-Path target/debug/thinkbeyond-rules.exe).Path
$env:TB_DEMO = '1'
php server/php/init.php
node --test server/php/smoke.test.cjs
php -S 127.0.0.1:34806 -t server/php/public server/php/public/index.php
```

打开 [管理后台](http://127.0.0.1:34806/admin/) 或 [创作台](http://127.0.0.1:34806/)。演示入口仅限本机，允许直接以演示管理员进入。演示数据保存在 MySQL，重启会保留。请勿对外提供 PHP 内置服务器。仅将 public 目录作为站点根目录。

## 切换前还需验证

- SQLite 历史数据转换、旧账号验证方式和回滚演练。当前初始化只支持空库，没有读取或改写原数据库。
- 完整浏览器回归、并发扣点、审核和二创、异常恢复及与模拟上游的兼容性。当前自动检查覆盖模拟登录、退出、访问限制、页面和管理查询。
- 正式启动入口、持续集成和部署流程。请在上述验证完成前继续使用原版服务。
