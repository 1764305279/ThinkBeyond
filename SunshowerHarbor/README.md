# 汐音港

独立的太阳雨渔港互动景观。拖动旋转视角，滚轮缩放，按 Home 回到初始视角。可将生成的单文件 HTML 复制到其他设备离线打开。

在本目录用 Node.js 和 pnpm 运行以下命令。项目有独立的锁文件，使用本目录的 Three.js 和 esbuild 版本。

```sh
pnpm --ignore-workspace install --frozen-lockfile
node build.js
node check.js
```

构建得到 `汐音港.html`。检查脚本使用本机 Chrome，从六个角度渲染 PNG。生成的页面和图片无需提交。
