# 思无界管理后台

## 运行条件

使用 64 位 PHP 8.6、MySQL 8.4 和 InnoDB。启用 pdo_mysql、mbstring、ctype、bcmath、curl、zip 以及 proc_open。迁移 SQLite 另需 pdo_sqlite。规则校验使用随包提供的 Rust 程序。仅公开 `public`，将所有请求交给 `public/index.php`。内置服务器只供本机测试。

通过服务进程环境设置 `TB_DB_NAME`、`TB_DB_USER`、`TB_DB_PASSWORD`。可选 `TB_DB_HOST`、`TB_DB_PORT`，默认连接本机 3306。为思无界分配独立的空库和专用账号。安装时需要建表权限，若要自动建库还需目标库的创建权限。数据库名仅使用英文字母、数字和下划线。CLI 与 Web 进程须使用相同配置。不要把配置文件放在网站目录。

## 从发布包安装

下载 `ThinkBeyond-Admin.zip` 并与同一正式版的 `SHA256SUMS.txt` 比对。正式包包含 Linux x64 与 Windows x64 规则程序。源码执行 `pnpm run package:admin` 只构建本机平台包。解压到站点专用目录，保留目录结构。Linux 如未保留执行权限，执行 `chmod 755 app/target/release/thinkbeyond-rules`。

配置数据库后，在解压目录执行 `php install.php`。程序自动建库、导入表结构和初始模型。若要迁移旧 SQLite，首次安装改用 `php install.php --sqlite=/path/to/backup.sqlite`。本机运行 `php -S 127.0.0.1:4173 -t public public/index.php` 并访问 `/admin/` 创建管理员。无需 Node.js 或编译器。确认初始化成功后再对外提供服务。

## 从源码运行

在仓库根目录安装依赖和 WASM 目标后运行 `pnpm start`。此命令构建页面和带旧账号验证功能的 Rust 程序，然后执行 PHP 安装器并监听本机 4173 端口。打开 [管理后台](http://127.0.0.1:4173/admin/) 初始化管理员，再配置反向代理。`pnpm demo` 使用独立的演示数据库和 4174 端口，重启后保留数据。禁止对外开放演示服务。

## 从旧版迁移

1. 停止写入，等待生成任务结束。备份原 SQLite 数据库（含 WAL 中未合并的数据）或 MySQL 数据库，并保留旧服务目录。迁移前确认备份能恢复。选择一个新的 MySQL 空库。
2. 在源码根目录执行 `pnpm run build:service`，再执行 `php server/php/install.php --sqlite=/path/to/backup.sqlite`。支持旧库版本 0 至 3。只读导入账号、设置、积分、模型、报价、调用、审核和举报。会话不迁移，用户需重新登录。旧账号首次验证后转换为 PHP 密码格式。Rust 的 scrypt 和 subtle 依赖仅用于服务版旧账号验证。
3. 核对人数、余额、作品和报表，再切换入口。遇到未结束的任务、异常数据或字段冲突会回滚整批导入。修正备份后用原命令重试，勿在重试前运行普通安装。已初始化的库拒绝二次导入。切换前可恢复旧服务和旧库，切换后若已有新写入，须先对账。
4. 旧 PHP 验证版使用原 MySQL 库执行 `php server/php/install.php --upgrade`。脚本按版本新增升级设置表，不重置账号和业务数据。演示库需保持 `TB_DEMO=1`。重复运行会检查版本与模式。

## 测试

安装 PHP 扩展并将 php、mysqld 加入 PATH。执行 `pnpm run test:php`，测试在临时目录创建独立的回环 MySQL 实例，只使用虚构数据。`pnpm run test:service` 保留旧服务对照回归。
