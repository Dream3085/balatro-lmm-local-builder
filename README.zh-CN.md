# Balatro 手机端 Mod：LMM 本地构建笔记

[English](README.md)

这是一套 **2026-12-26 实测可用** 的流程和脚本：不用 2024 年的
`balatro-mobile-builder`，而是用 **Lovely Mobile Maker（LMM）** 在本地构建
带 Lovely 的 Android APK，再导入 Steamodded 和 Mod。

> **AI 参与说明**
> 本教程和脚本由 AI 编程助手 **DeepSeek**（`deepseek-flash`，运行于
> DeepSeek Harness）在一次实际排错与测试过程中协助整理、编写；仓库维护者
> 提供了环境、做出决策并审核结果。详见 [AI_DISCLOSURE.md](AI_DISCLOSURE.md)。

> **为什么不用 B 站教程里的旧工具？**
> [该教程](https://www.bilibili.com/opus/1033746457228738568) 用
> `balatro-mobile-builder` 生成 APK，再往手机里复制 Mods 和 dump。
> 2026-12-26 实测发现：这个工具生成的 APK（`com.unofficial.balatro`）里没有
> Lovely，直接放 Mods 不会加载，所以必须改用内置 Lovely 的 LMM 安装包。

本仓库只包含**原创脚本和文档**，不包含 Balatro 游戏文件、LMM 基础包、WASM 包
或任何构建好的 APK。

## 实测环境与结果

- Windows，Node.js 24.22.3，Microsoft Edge（无头模式）
- Steam 版 Balatro 1.0.1o
- Android 17 / HyperOS（24129RT7CC，arm64）
- LMM 网页源码固定为提交 `2b00deb63e1cc6f4a7abf14e6bbe39a1ff0d4dbc`
- 基础包来自 `https://lmm.shorty.systems/base.apk`（LMM 内置 Lovely）
- Steamodded 26.1223.0，以及电脑上原有的 Mod

结果：主菜单显示 `Steamodded v26.1223.0`，模组列表能显示所有已导入 Mod，
旧版经典小丑图标也成功替换。

## 需要准备

- 自己合法拥有的 **Steam 版** Balatro（`Balatro.exe`）
- 安卓 8+ 手机，已打开 **USB 调试** 和 **USB 安装**
- [Node.js](https://nodejs.org/) **22 或更高版本**
- Microsoft Edge、Google Chrome 或 Chromium 浏览器
- `adb`（Android platform-tools，或 Escrcpy 自带的 adb 也可以）

Node 22+ 是必须的，因为构建脚本使用了内置的 `WebSocket` 和 `fetch`。

## 快速开始（Windows 本地构建）

在仓库根目录打开 PowerShell 或 cmd：

```bat
:: 1. 下载 LMM 网页、基础 APK、证书和 WASM 到本地
node --use-system-ca tools/setup-lmm.mjs --debug

:: 2. 本地生成 APK（把 Balatro.exe 路径改成你自己的）
node tools/build-apk.mjs --game "D:/Steam/steamapps/common/Balatro/Balatro.exe" --out "dist/Balatro-Mod.apk"

:: 3. 安装到手机
adb install -r "dist/Balatro-Mod.apk"
```

`--debug` 会让 APK 带 `android:debuggable=true`，方便之后用
`adb shell run-as ...` 把 Mod 写进应用私有目录。如果不需要 adb 管理 Mod，
可以不加 `--debug`，改用应用自己的存储/Mods 目录。

### 参数

```text
node tools/build-apk.mjs --help

--game <file>      Balatro.exe（必填）
--site <dir>       本地 LMM 目录（默认 .lmm-site）
--out <file>       输出 APK（默认 dist/balatro-mod.apk）
--name <text>      应用名（默认 "Balatro Mod"）
--bundle <id>      包名（默认 systems.shorty.lmm.balatro）
--icon <file>      自定义方形 PNG/JPG 图标
--icon-round       把自定义图标裁成圆形
--browser <file>   手动指定 Edge/Chrome 路径
```

如果 Node 报 `UNABLE_TO_VERIFY_LEAF_SIGNATURE`，请像上面一样在 Node 后加
`--use-system-ca`，或换用没有 TLS 拦截代理的网络。

## 本地构建的原理

LMM 网站本身是一个静态 HTML + WASM 应用。`tools/setup-lmm.mjs` 把它的网页
文件、基础 APK、调试证书和 WASM 拉到本地；`tools/build-apk.mjs` 启动一个
只监听 `127.0.0.1` 的静态服务器，用无头 Edge/Chrome 打开本地页面，然后
自动完成“选择 Balatro.exe → 选择 Android → 设置名称/图标 → 生成”这些
步骤，最后把下载到的 `game.apk` 复制成指定输出文件。

从 LMM 服务器下载基础 APK 是最慢的一步。脚本对支持 Range 的大文件会自动
使用 8 路并发下载；下载完成后，本地生成通常只需 15–40 秒。

## 把 Mod 放进手机

使用 `--debug` 构建安装后，真正的 Mods 目录在应用私有存储：

```text
/data/user/0/systems.shorty.lmm.balatro/files/save/ASET/Mods/
```

**不要**放到 `/sdcard/Android/data/...`，实测那个目录不是这个 LMM 版本的
存档/Mods 目录。应用也提供 DocumentsProvider 暴露 `files/save`，可以用文件
管理器访问；用 adb 更直接：

```bat
:: 以 Steamodded 为例：把解压后的 smods 文件夹推入手机
adb push "smods" "/data/local/tmp/lmm-smods"
adb shell run-as systems.shorty.lmm.balatro sh -c "rm -rf files/save/ASET/Mods/smods && cp -r /data/local/tmp/lmm-smods files/save/ASET/Mods/smods"
```

一次导入很多 Mod 时，建议在电脑上打个 tar 包，再用应用的 UID 解压：

```bat
adb push "mods.tar" "/data/local/tmp/mods.tar"
adb shell run-as systems.shorty.lmm.balatro sh -c "cd files/save/ASET/Mods && tar -xf /data/local/tmp/mods.tar"
```

**请至少先装好 Steamodded 再启动游戏。** 没有它时，部分手机（包括实测的
小米）会因为 CRT 着色器出现一个很大的黑色圆形遮挡；Steamodded 26.1223.0
自带移动端/CRT 修复，装上后遮挡会消失。

### Mods 目录规则

- 每个 Mod 一个独立子文件夹，例如 `Mods/smods/`、`Mods/Amulet/`。
- Steamodded 发布包解压后可能叫 `smods` 或 `smods-main`，请把文件夹名改成
  `smods`。
- 从旧教程来的 dump、`nativefs.lua`、`json.lua`、`version.lua`、`lovely.lua`
  **都不需要**；LMM 已经把 Lovely 内置在 APK 里。
- LMM 安卓端存档 identity 是 `ASET`，存档和 Mods 都在
  `files/save/ASET/` 下。

## 改应用图标

用 `--icon` 传一张方形图：

```bat
node tools/build-apk.mjs --game ".../Balatro.exe" --icon "icon.png" --out "dist/Balatro-Mod.apk"
```

想用经典小丑图标，可以从你自己已有的旧版 Balatro APK 中提取
`res/drawable-xxxhdpi-v4/love.png`（192×192），把它传给 `--icon`。在小米
启动器上，它会显示为白色圆角方块中的小丑图标。建议使用透明背景的方形 PNG。

## 首次启动的系统提示

LMM 基础包里有些 `.so` 没有按 16 KB 对齐，HyperOS/Android 可能弹出
“Android 应用兼容性 — LOAD 区段未对齐”，底部有“确定”和“不再显示”。
这不是 Mod 或构建错误，点一次“不再显示”即可正常游戏。

## 仓库结构

```text
tools/setup-lmm.mjs    下载 LMM 网页与基础资源（网页提交固定）
tools/build-apk.mjs    驱动本地 LMM 页面生成 APK
docs/TESTED.md         实测版本与 SHA-256
THIRD_PARTY_NOTICES.md 第三方归属与许可证
```

`.lmm-site/`、`dist/` 和 `*.apk` 都在 `.gitignore` 里：它们包含下载到的第三方
二进制和/或你的构建产物，不应该进仓库。

## 许可证与致谢

本仓库的脚本和文档采用 MIT 许可证（见 `LICENSE`）。第三方项目保留各自的
许可证，详见 `THIRD_PARTY_NOTICES.md`。

特别感谢：

- [WilsontheWolf/lovely-mobile-maker](https://github.com/WilsontheWolf/lovely-mobile-maker)（AGPL-3.0）与 [lmm-love-android](https://github.com/WilsontheWolf/lmm-love-android)
- [ethangreen-dev/lovely-injector](https://github.com/ethangreen-dev/lovely-injector)
- [Steamodded/smods](https://github.com/Steamodded/smods)
- B 站文章[《再次无门槛学会移植 Balatro 小丑牌并安装新 Steamodded 1.0》](https://www.bilibili.com/opus/1033746457228738568)的作者

这是非官方社区教程，与 LocalThunk、Playstack 或 Lovely/Steamodded 维护者
无关。请只对你合法拥有的 Balatro 使用，并遵守所用平台的规定。
