# Third-party notices

This repository does **not** redistribute the third-party projects or binaries
below. The setup script downloads some of them from their official locations
at the user's request. Their licenses and terms remain in effect.

## Lovely Mobile Maker

- Project: https://github.com/WilsontheWolf/lovely-mobile-maker
- Pinned web source: commit `2b00deb63e1cc6f4a7abf14e6bbe39a1ff0d4dbc`
- License in the upstream repository: GNU Affero General Public License v3
  (AGPL-3.0); its `mbf-zip` / `mbf-axml` components include an MIT-licensed
  notice from ModsBeforeFriday.
- The scripts in this repository download the upstream web page files and the
  assets it serves. The `--debug` option modifies the downloaded local copy of
  `js/manifest.js` so the generated APK is debuggable. That local modification
  is provided by the user's own setup run and is not redistributed here.
- LMM's Android base is built from
  https://github.com/WilsontheWolf/lmm-love-android.

## Lovely Injector

- Project: https://github.com/ethangreen-dev/lovely-injector
- LMM embeds Lovely in its base app; the tested version was Lovely 0.10.0.
- See the upstream repository for license and source.

## Steamodded

- Project: https://github.com/Steamodded/smods
- Mod framework placed in the app's Mods folder by the user, not included here.
- See the upstream repository for license and source.

## LÖVE / LÖVE for Android

- LÖVE: https://love2d.org/ (zlib license)
- LÖVE for Android and the LMM fork are part of the base app ecosystem.
- See upstream repositories for licenses and sources.

## ModsBeforeFriday

- Project: https://github.com/Lauriethefish/ModsBeforeFriday
- Parts of LMM's zip/AXML tooling derive from this project; see the upstream
  notices.

## Bilibili article

- URL: https://www.bilibili.com/opus/1033746457228738568
- Title: 《再次无门槛学会移植 Balatro 小丑牌并安装新 Steamodded 1.0》
- This repository documents why the old builder route did not load Lovely in
  testing and uses a different approach. The article's author is credited as
  the inspiration; no article content is redistributed.

## Balatro

- Balatro is a game by LocalThunk / Playstack. No game files are included.
- This is an unofficial community project and is not affiliated with or
  endorsed by the Balatro rights holders.
