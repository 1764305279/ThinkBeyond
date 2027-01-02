# 思无界玩家的安卓更新

Android 8.0 及以上设备可用。打开应用或从后台返回时，播放器在后台检查[同站清单](https://tb.jihutuku.cn/download/index.json)。大厅仍可手动检查，原有前台每 10 分钟检查一次的行为保留。冷启动时大厅和原生端共用一次检查。检查本身不弹窗，也不下载 APK。断网时仍可打开内置游戏、收藏和本地作品。

## 获取新版

1. 大厅显示新版时点「前往下载页」，在应用内核对站点、版本和大小。点「下载并校验」后才获取 APK，取消可继续游玩。
2. 应用核对实际字节数、SHA-256、包名、版本、最低系统版本和签名。已缓存的同一文件会复验，复验通过就直接复用。损坏、缺失或不兼容的包不会交给系统安装。
3. 当前测试包每次构建使用一次性签名，通常只能选择「另存 APK」。**卸载会清除收藏、最近游玩记录和应用数据。** 请先在应用外保留原始作品文件。应用不会卸载旧版，也不会自动安装另存的 APK。
4. 对签名集合完全相同的构建，按需进入系统设置允许此来源，再点「继续安装」，最后由 Android 确认。拒绝或取消不会自动重试。返回时若应用已被系统回收，重新从大厅进入即可。

已经安装的旧客户端保留原更新方式，需先通过[下载页](https://tb.jihutuku.cn/download)获取含此功能的版本。本地开发包的版本尾段为 0，只显示网站版本。旧版签名轮换、无法读取签名或版本名与构建号不一致时，不尝试覆盖安装。

## 检查边界

- 仅使用清单的顶层 `tag`、`version` 和 `files["ThinkBeyond-Player-debug.apk"]`。标签为 `main-` 加 12 位小写十六进制字符。版本各段沿用播放器的五位上限，末段须为正整数，与安卓 `versionCode` 一致。构建号必须更高，主次版本也不能倒退。
- 只访问 `https://tb.jihutuku.cn/download/{tag}/ThinkBeyond-Player-debug.apk`。服务器须支持 HEAD，返回 200 和与清单一致的 Content-Length。清单限 16 KiB，APK 限 64 MiB，不跟随重定向。清单与文件来自同一站点，摘要校验不能代替系统签名校验。
- 下载保存在应用私有缓存，系统可能回收。页面只能请求检查或打开原生确认框，无法指定下载地址、传入文件或调用安装。非导出的内容提供程序仅对系统安装流程临时授予单个 APK 的只读权限。

## 本地验证

在仓库根目录按[构建说明](../README.md)准备依赖、JDK 21 和 Android SDK 35。以下 PowerShell 命令运行不联网的更新专项、播放器回归和 APK 构建。专项使用模拟站点和虚构字节，覆盖无效字段、旧版、签名差异、丢包、重定向、离线、文件损坏和缓存复用。

```powershell
$api = Join-Path $env:ANDROID_HOME 'platforms/android-35/android.jar'
$out = 'target/android-update-tests'
javac --release 8 -encoding UTF-8 -cp $api -d $out android/MainActivity.java android/UpdateTest.java
java -cp "$out;$api" com.thinkbeyond.player.UpdateTest
pnpm run test:android
pnpm run android:build
```

真机复验应记录系统和 WebView 版本。分别检查离线启动、后台返回、游戏中的前台检查、取消下载、签名不一致时另存、相同签名时拒绝授权和取消安装。仅在专用测试设备上用已备份的虚构数据验证升级后收藏与记录仍在。
