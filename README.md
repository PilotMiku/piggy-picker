# 谁才是猪猪

一个无需安装依赖的中文抽名小游戏。直接用浏览器打开 `dist/index.html` 即可使用，也可以把 `dist/` 目录交给静态网站服务托管。

点击“开始抽一只”，姓名会轮播约 3 秒，最终结果固定为 **漫水桥**。抽取开始后 300 毫秒内会阻止重复点击，之后可以点击按钮提前停止；提前停止的结果同样固定为漫水桥。空格可以开始或停止，聚焦主按钮后也可以使用 Enter。

每轮名单包含“漫水桥”“免税区”“莫生气”“美食庆”和八个当场随机组合生成、互不重复的中文人名。姓名闪动仅用于视觉效果，不影响固定结果。

网站支持手机和桌面布局、键盘焦点及读屏结果播报。系统开启“减少动态效果”后，姓名不会闪动、不播放插画和彩纸动画，并在约 0.8 秒内揭晓。

## 文件

- `dist/index.html`：页面内容和 SVG 猪猪插画。
- `dist/style.css`：奶油底色配酒红鎏金卡片、手机布局和动画。
- `dist/app.js`：随机姓名生成、抽取状态和固定结果逻辑。
- `verify.mjs`：无需第三方依赖的真实 Chrome 浏览器检查脚本。

## 验证

安装 Node.js 22 或更新版本，并确保本机有 Chrome 或 Chromium：

```sh
node verify.mjs
```

脚本自动识别 macOS Chrome 和常见 Linux 安装路径；其他路径可用 `CHROME_PATH` 指定。验证会启动临时本地服务器和独立的无界面浏览器，检查标题、姓名池、多轮固定结果、提前停止、重复点击、键盘、读屏播报、减少动画、手机与桌面宽度，以及 `file://` 直接打开。

运行结束会在系统临时目录保存 `piggy-mobile.png`（390 像素）和 `piggy-desktop.png`（1440 像素）截图。脚本退出时会关闭测试浏览器并清理临时用户配置。

## 部署

推送到 `main` 分支后，GitHub Actions（`.github/workflows/deploy.yml`）会自动把 `dist/` 发布到 GitHub Pages：<https://pilotmiku.github.io/piggy-picker/> 。也可以在 Actions 页面手动触发 `workflow_dispatch`。
