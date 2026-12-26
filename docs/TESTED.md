# Tested versions and hashes

Test date: 2026-12-26 (Asia/Shanghai)

## Toolchain

| Component | Tested value |
|---|---|
| OS | Windows |
| Node.js | v24.22.3 |
| Browser | Microsoft Edge (headless, `--headless=new`) |
| Phone | Xiaomi 24129RT7CC, Android 17 / HyperOS (arm64) |
| Game | Steam Balatro 1.0.1o, `Balatro.exe` |
| LMM web source | `WilsontheWolf/lovely-mobile-maker` @ `2b00deb63e1cc6f4a7abf14e6bbe39a1ff0d4dbc` |
| LMM base version | Lovely 0.10.0 built in, app versionName `11.5a` |
| Steamodded | `26.1223.0` (main branch download) |
| Built app | name `Balatro Mod`, package `systems.shorty.lmm.balatro` |

## SHA-256 of LMM inputs downloaded on the test date

| File | Bytes | SHA-256 |
|---|---:|---|
| `base.apk` | 13,439,774 | `b2e06e936dc2686926409be8837dc3ebc7e24938522566b9c7b2faeb3e5318db` |
| `js/pkg/mbf_bindgen.js` | 13,683 | `d35d34779607f8e857ad7d02b71b25a381269aa3a5d61e7fdae9e95e831ab2ca` |
| `js/pkg/mbf_bindgen_bg.wasm` | 1,186,672 | `94f9225f990c0e212dee3f08e92575e1f7ca5020a93f92ea882ac8e5c78d320c` |
| `debug-cert.pem` | 2,655 | `89d7ac6e591a9953b07451cd82907af902d6a1f91db5c1947e3f4d697005e9d7` |

The LMM base app and WASM package are served from
`https://lmm.shorty.systems/` and may be updated upstream after this date.
`tools/setup-lmm.mjs` downloads the current files from the official location;
the web source is pinned to the tested commit.

## Observed behavior

- Original `balatro-mobile-builder` beta-0.9.4 APK has no Lovely loader, so
  copying Mods/dumps into its game directory does not load Steamodded.
- LMM save directory on Android:
  `/data/user/0/systems.shorty.lmm.balatro/files/save/ASET/`
- Mods directory:
  `/data/user/0/systems.shorty.lmm.balatro/files/save/ASET/Mods/`
- Lovely log:
  `/data/user/0/systems.shorty.lmm.balatro/files/save/ASET/Mods/lovely/log/`
  (Lovely was version 0.10.0; Steamodded 26.1223.0 loaded from `Mods/smods`).
- Without Steamodded, a large black circular CRT-shader artifact covered the
  screen on the tested phone. After installing Steamodded, the main menu was
  clean.
- First launch showed `PageSizeMismatchDialog` (“LOAD 区段未对齐”); tapping
  “不再显示” dismissed it and the app ran normally.
- A custom 192×192 transparent jester PNG passed to `--icon` produced the same
  PNG in `res/drawable-xxxhdpi-v4/love.png` of the rebuilt APK.
