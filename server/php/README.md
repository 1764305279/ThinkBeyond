# 思无界管理后台

## 运行条件

使用 64 位 PHP 8.6、MySQL 8.4 和 InnoDB。启用 pdo_mysql、mbstring、ctype、bcmath、curl、zip 以及 proc_open。迁移 SQLite 另需 pdo_sqlite。规则校验使用随包提供的 Rust 程序。仅公开 `public`，将所有请求交给 `public/index.php`。内置服务器只供本机测试。

通过服务进程环境设置 `TB_DB_NAME`、`TB_DB_USER`、`TB_DB_PASSWORD`。可选 `TB_DB_HOST`、`TB_DB_PORT`，默认连接本机 3306。为思无界分配独立的空库和专用账号。安装时需要建表权限，若要自动建库还需目标库的创建权限。数据库名仅使用英文字母、数字和下划线。CLI 与 Web 进程须使用相同配置。不要把配置文件放在网站目录。

## 从发布包安装

下载 `ThinkBeyond-Admin.zip` 并与同一正式版的 `SHA256SUMS.txt` 比对。正式包包含 Linux x64 与 Windows x64 规则程序。源码执行 `pnpm run package:admin` 只构建本机平台包。解压到站点专用目录，保留目录结构。Linux 如未保留执行权限，执行 `chmod 755 app/target/release/thinkbeyond-rules`。

配置数据库后，在解压目录执行 `php install.php`。程序自动建库、导入表结构和初始模型。若要迁移旧 SQLite，首次安装改用 `php install.php --sqlite=/path/to/backup.sqlite`。本机运行 `php -S 127.0.0.1:4173 -t public public/index.php` 并访问 `/admin/` 创建管理员。无需 Node.js 或编译器。确认初始化成功后再对外提供服务。

## 在线升级

独立后台包的正式库支持更新。使用源码或演示库时不会自动安装。请给服务和计划任务配置只读访问项目内容的 `TB_GITHUB_TOKEN`，通过进程环境提供。面板只显示是否已配置。PHP-FPM 还需将 `TB_PHP_CLI` 指向相同版本的 PHP CLI 可执行文件。Web 和 CLI 进程应能访问同一数据库、相同安装目录和扩展配置，具备创建版本目录、写入当前版本标记和执行规则校验的权限。仅用于单机部署。

1. 打开「系统管理 → 后台升级」。默认直连 GitHub。如需代理，填写 SOCKS5 主机和端口，保存后点击「检查更新」。支持无需认证的 SOCKS5，目标域名交给代理解析。清空两项后保存即可关闭。代理不会用于模型请求。仓库地址固定，私仓授权只发往 GitHub API。
2. 确认已备份数据库和安装目录后，可点击「安装更新」。系统只接受最新正式版中沿当前提交历史前进的版本。核对标签、提交、版本号、GitHub 文件摘要、SHA-256 清单和包内文件，执行 PHP 语法、Rust 规则及数据库预检后再切换。重复检查不会重装。仅限兼容本安装器格式且能保留原版本可用性的增量迁移。
3. 自动安装默认关闭。需要时勾选「允许计划任务自动安装正式版」并保存，在 Windows 任务计划程序或 Linux cron 中设置每小时执行一次 `php /absolute/path/to/update.php`，使用安装目录下的实际路径。请确保计划任务也能获得所需环境变量。关闭开关后定时命令将直接退出。手动与定时更新共用同一把锁。
4. 下载、权限或校验失败时继续使用原版本。排查网络、私仓权限、磁盘空间和扩展后重试。`current` 记录正在使用的版本目录。首次安装为 `app`，新版本保存在 `versions`。如需人工回退，停服并停用计划任务，先备份最新数据，恢复升级前的 `current` 和相容的数据库备份，再启动检查。首次回退可将 `current` 内容改为 `app`。保留需要的旧版本，定期检查可用空间。

## 从源码运行

在仓库根目录安装依赖和 WASM 目标后运行 `pnpm start`。此命令构建页面和带旧账号验证功能的 Rust 程序，然后执行 PHP 安装器并监听本机 4173 端口。打开 [管理后台](http://127.0.0.1:4173/admin/) 初始化管理员，再配置反向代理。`pnpm demo` 使用独立的演示数据库和 4174 端口，重启后保留数据。禁止对外开放演示服务。

## 从旧版迁移

1. 停止写入，等待生成任务结束。备份原 SQLite 数据库（含 WAL 中未合并的数据）或 MySQL 数据库，并保留旧服务目录。迁移前确认备份能恢复。选择一个新的 MySQL 空库。
2. 在源码根目录执行 `pnpm run build:service`，再执行 `php server/php/install.php --sqlite=/path/to/backup.sqlite`。支持旧库版本 0 至 3。只读导入账号、设置、积分、模型、报价、调用、审核和举报。会话不迁移，用户需重新登录。旧账号首次验证后转换为 PHP 密码格式。Rust 的 scrypt 和 subtle 依赖仅用于服务版旧账号验证。
3. 核对人数、余额、作品和报表，再切换入口。遇到未结束的任务、异常数据或字段冲突会回滚整批导入。修正备份后用原命令重试，勿在重试前运行普通安装。已初始化的库拒绝二次导入。切换前可恢复旧服务和旧库，切换后若已有新写入，须先对账。
4. 旧 PHP 验证版使用原 MySQL 库执行 `php server/php/install.php --upgrade`。脚本按版本新增升级设置表，不重置账号和业务数据。演示库需保持 `TB_DEMO=1`。重复运行会检查版本与模式。

## 测试

安装 PHP 扩展并将 php、mysqld 加入 PATH。执行 `pnpm run test:php`，测试在临时目录创建独立的回环 MySQL 实例，只使用虚构数据。`pnpm run test:service` 保留旧服务对照回归。
