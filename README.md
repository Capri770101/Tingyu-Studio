# 听屿 · TINGYU STUDIO

**把录音放进风景里。** 听屿是一款离线环境声工作室。读书、写作时，可以让雨声和海浪在后台播放。想留住一段旅行、通勤或日常的声音，可以剪下一段录音，混进风景，寄给朋友。

[试听与产品介绍](showcase/index.html)　·　[使用手册](docs/guide.md)　·　[工程结构](docs/architecture.md)

![工作室的落日海岬混音台](docs/desktop.jpg)

## 打开听屿

- **网页体验**　完整解压网页包或源码包，用桌面版 Chrome 打开 `showcase/index.html`，试听海岬、松林和沙丘，再点「进入工作室」。也可以直接打开根目录的 `index.html`。GitHub 上的 HTML 链接指向源码文件，浏览器打开解压后的文件即可运行。
- **Windows 便携版**　解压 Windows x64 发行包，双击 `听屿.exe`。支持 Windows 10 和 11，需要 .NET Framework 4.8 与 Microsoft Edge WebView2 Runtime。应用未经数字签名。安装、更新和卸载见[桌面版说明](desktop/README.md)。

### 三段由工作室导出的声音

[![唱片封面与试听播放器，选择海岬、松林或沙丘](docs/showcase.jpg)](showcase/index.html)

| 落日海岬 | 雾隐松林 | 月光沙丘 |
| --- | --- | --- |
| 潮汐、海风和旋律 | 小雨、溪流和远处的列车 | 夜风、沙浪和钟音 |
| [试听 30 秒](showcase/media/coast.mp3) | [试听 30 秒](showcase/media/forest.mp3) | [试听 30 秒](showcase/media/dunes.mp3) |

## 用一段列车声做张明信片

1. 在「作品架 → 听屿精选」打开「窗外的自习室」。松风、细雨和溪流会一起播放。试试用滑杆或在「一句话调音」输入「雨声调到 30%，风轻一点」。
2. 选择「导入录音 → 远处的列车」，或导入自己的 WAV、MP3。拖动波形两端，选好 0.5 至 60 秒，点「试听混音」和「加入并播放」。
3. 把混音保存到作品架，或从「导出」生成 15、30、60 秒的立体声 WAV。选「声音明信片」并写下留言，朋友用桌面浏览器打开导出的 HTML 即可播放。

| 选出列车经过的一段声音 | 朋友收到的声音明信片 |
| --- | --- |
| ![波形选区与录音试听](docs/editor.jpg) | ![松林小雨明信片和播放按钮](docs/forest-card.jpg) |

### 保存、备份与分享

混音和剪辑在本机完成。作品架支持搜索、收藏、改名和删除。JSON 备份包含用到的录音选段，可用于在浏览器、桌面版和其他设备之间迁移作品。明信片默认不含录音，勾选后，收件人可单独提取选段。定时可设置 1 至 180 分钟，Windows 版最小化到通知区域后仍能播放。

## 目录结构

| 路径 | 用途 |
| --- | --- |
| `src/audio/` | Web Audio 声景合成、录音选段存储、列车示例 |
| `src/core/` | 场景参数、中文调音规则、作品数据 |
| `src/ui/` | 工作室、作品架、录音编辑器与界面样式 |
| `assets/` | 三幅风景插画、应用图标、字体子集和字体许可 |
| `showcase/` | 产品展示页、试听播放器及三段混音 |
| `desktop/` | Windows WebView2 宿主、托盘与桌面版构建 |
| `tests/unit/`、`tests/browser/` | Node.js 单元测试与 Chrome 交互回归 |
| `scripts/`、`docs/` | 构建与发布工具、手册、工程说明和截图 |
| `index.html` | 构建好的工作室单文件版，也是 Windows 程序内置的页面 |

实时播放与 WAV 导出共用一套 Web Audio 合成逻辑。播放录音时交叠选段首尾来减轻接缝，存储时保留完整选段，通过 SHA-256 让同一录音可被多份作品共用。[工程结构与数据流](docs/architecture.md)

## 从源码构建与打包

用 Node.js 24 在项目根目录执行以下命令。单页构建和单元测试只使用 Node.js 内置模块。

```sh
npm run build
npm test
```

浏览器测试需要桌面版 Chrome 和 Playwright，涵盖工作室、录音和展示页。

```sh
npm install --no-save --package-lock=false playwright-core@1.66.0
npm run test:browser
```

用 Python 3.11 或更高版本运行 `python scripts/package.py`，在 `dist/` 生成源码包、网页包与 `SHA256.txt`。在 Windows PowerShell 中可同时构建、测试并打包桌面版。

```powershell
.\desktop\build.ps1 -SmokeTest
python scripts/package.py --exe dist/听屿.exe --notices "$env:TEMP\TingyuDesktopBuild\Notices.txt"
```

重新绘制插画和图标时，安装 Pillow 与 NumPy，分别运行 `python scripts/paint.py` 和 `python scripts/icon.py`，再重新构建工作室。字体为 Noto Serif SC 子集，许可见 [OFL.txt](assets/OFL.txt)。项目的发布记录和验证步骤见[更新日志](CHANGELOG.md)与[验证说明](docs/checks.md)。
