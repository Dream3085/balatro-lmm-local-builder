# Balatro Mobile Modding — Local LMM Build Notes

[中文说明](README.zh-CN.md)

A tested, reproducible way to build an Android Balatro APK that actually loads
Steamodded and Lovely mods, using **Lovely Mobile Maker (LMM)** locally instead
of the 2024 `balatro-mobile-builder`.

> **AI assistance disclosure**
> This guide and the included scripts were drafted with the help of an AI coding
> agent, **DeepSeek** (`deepseek-flash` via DeepSeek Harness), during a hands-on
> troubleshooting and testing session. The repository owner provided the
> environment, made the decisions, and reviewed the result. See
> [AI_DISCLOSURE.md](AI_DISCLOSURE.md).

> **Why this exists**
> The [Bilibili tutorial](https://www.bilibili.com/opus/1033746457228738568)
> uses `balatro-mobile-builder` and then copies Mods/dumps into the app.
> When tested on 2026-12-26, that builder's APK (`com.unofficial.balatro`) did
> **not** contain Lovely, so simply adding Mods did nothing. The working method
> is to build the APK with LMM (which embeds Lovely), install it, and put Mods
> in its save directory.

This repository contains **original scripts and documentation only**. It does
not ship Balatro, the LMM base APK, the WASM package, or a built APK.

## Verified result

Tested on 2026-12-26 with:

- Windows, Node.js 24.22.3, Microsoft Edge (headless)
- Steam Balatro 1.0.1o
- Android 17 / HyperOS (`24129RT7CC`, arm64)
- LMM web source pinned to commit `2b00deb63e1cc6f4a7abf14e6bbe39a1ff0d4dbc`
- LMM base APK from `https://lmm.shorty.systems/base.apk` (Lovely built in)
- Steamodded `26.1223.0`, plus the user's existing PC Mods

Result: main menu showed `Steamodded v26.1223.0`; the mod list showed all
imported mods; the classic jester icon was replaced successfully.

## Requirements

- Your own legally owned **Steam** copy of Balatro (`Balatro.exe`)
- Android 8+ device with **USB debugging** and **USB installation** enabled
- [Node.js](https://nodejs.org/) **22 or newer**
- Microsoft Edge, Google Chrome, or Chromium
- `adb` (from Android platform-tools, or from Escrcpy/other tools)

The APK is built on the machine running Node; the phone is only needed to
install the result. Node 22+ is required because the builder uses the built-in
`WebSocket` and `fetch`.

## Quick start (Windows / local build)

Run from the repository root, in PowerShell or cmd:

```bat
:: 1. Download the LMM web build files, base APK, certificate and WASM package
node --use-system-ca tools/setup-lmm.mjs --debug

:: 2. Build the APK locally (change the path to your Balatro.exe)
node tools/build-apk.mjs --game "D:/Steam/steamapps/common/Balatro/Balatro.exe" --out "dist/Balatro-Mod.apk"

:: 3. Install it
adb install -r "dist/Balatro-Mod.apk"
```

`--debug` makes the APK debuggable so `adb shell run-as ...` can write Mods
into the app's private save directory. Omit `--debug` if you do not need adb
access; in that case use the app's normal save/Mods folder through Android.

### Options

```text
node tools/build-apk.mjs --help

--game <file>      Balatro.exe (required)
--site <dir>       Local LMM directory (default .lmm-site)
--out <file>       Output APK (default dist/balatro-mod.apk)
--name <text>      App name (default "Balatro Mod")
--bundle <id>      Package ID (default systems.shorty.lmm.balatro)
--icon <file>      Custom square PNG/JPG launcher icon
--icon-round       Clip the custom icon to a circle
--browser <file>   Explicit Edge/Chrome/Chromium path
```

If downloading fails with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, pass
`--use-system-ca` to Node (as shown above) or use a network without a TLS
interception proxy.

## Why does this build locally?

The LMM website is a static HTML/WASM app. `tools/setup-lmm.mjs` downloads its
static files, the base APK, the debug certificate and the compiled WASM ZIP
helper. `tools/build-apk.mjs` then starts a local HTTP server and drives the
same page in headless Edge/Chrome. It feeds the page your `Balatro.exe` and
optional icon, clicks through the normal steps, and saves the resulting APK.

The base APK download is the slow part on some networks: setup uses parallel
range requests when the server supports them. Everything after the downloads
is local and takes roughly 15–40 seconds.

## Installing Mods on the phone

With the `--debug` build installed, the real Mods directory is:

```text
/data/user/0/systems.shorty.lmm.balatro/files/save/ASET/Mods/
```

Do **not** copy Mods to `/sdcard/Android/data/...`; that directory is not the
save directory of this LMM build. The app's DocumentsProvider exposes
`files/save` if you prefer a file manager, but adb is convenient:

```bat
:: Example: install Steamodded from an extracted release folder named smods
adb push "smods" "/data/local/tmp/lmm-smods"
adb shell run-as systems.shorty.lmm.balatro sh -c "rm -rf files/save/ASET/Mods/smods && cp -r /data/local/tmp/lmm-smods files/save/ASET/Mods/smods"
```

For many mods at once, make a tar archive (ASCII or UTF-8 names) and extract it
with the app UID:

```bat
adb push "mods.tar" "/data/local/tmp/mods.tar"
adb shell run-as systems.shorty.lmm.balatro sh -c "cd files/save/ASET/Mods && tar -xf /data/local/tmp/mods.tar"
```

Launch the app once **with at least Steamodded installed**. Without it, the
unpatched CRT shader on some phones (including the tested Xiaomi) produces a
large black circular region over the game. Steamodded 26.1223.0 includes the
mobile/CRT fixes and removes that issue.

### Mods folder rules

- Put each mod in its own subfolder, e.g. `Mods/smods/`, `Mods/Amulet/`.
- Use the folder name `smods` for Steamodded (the release ZIP may unpack as
  `smods` or `smods-main`; rename it to `smods`).
- No dump files, `nativefs.lua`, `json.lua`, `version.lua`, or `lovely.lua`
  are needed with LMM; Lovely is already built into the app.
- LMM's Android save identity is `ASET`; saves and Mods live under
  `files/save/ASET/`.

## Changing the icon

Pass a square image to `--icon`:

```bat
node tools/build-apk.mjs --game ".../Balatro.exe" --icon "icon.png" --out "dist/Balatro-Mod.apk"
```

For the classic jester icon, extract
`res/drawable-xxxhdpi-v4/love.png` (192×192) from an older Balatro APK you
already have, and pass that file. On a Xiaomi launcher it appears as the small
jester in a white rounded tile. A transparent square PNG works best.

## First launch warning

The LMM base app's native libraries are not 16 KB page aligned. HyperOS/Android
may show **“Android app compatibility — LOAD segment not aligned”** with a
“Don't show again” button. This warning is benign; tapping it once lets the
game continue normally.

## Repository layout

```text
tools/setup-lmm.mjs    Download LMM sources/assets locally (pinned web commit)
tools/build-apk.mjs    Drive the local LMM page and produce an APK
docs/TESTED.md         Exact versions and SHA-256 values from the tested run
THIRD_PARTY_NOTICES.md Attribution and upstream licenses
```

`.lmm-site/`, `dist/` and APK files are ignored by git because they contain
downloaded third-party binaries and/or your own build output.

## License and credits

The scripts and documentation in this repository are released under the MIT
License (see `LICENSE`). Third-party projects remain under their own licenses;
see `THIRD_PARTY_NOTICES.md`.

Special thanks to:

- [WilsontheWolf/lovely-mobile-maker](https://github.com/WilsontheWolf/lovely-mobile-maker) (AGPL-3.0) and [lmm-love-android](https://github.com/WilsontheWolf/lmm-love-android)
- [ethangreen-dev/lovely-injector](https://github.com/ethangreen-dev/lovely-injector)
- [Steamodded/smods](https://github.com/Steamodded/smods)
- The Bilibili author of [“再次无门槛学会移植 Balatro 小丑牌并安装新 Steamodded 1.0”](https://www.bilibili.com/opus/1033746457228738568), whose article prompted this investigation

This is an unofficial community guide, not affiliated with LocalThunk, Playstack,
or the Lovely/Steamodded maintainers. Only use it with a copy of Balatro you
legally own, and respect the terms of the platforms you use.
