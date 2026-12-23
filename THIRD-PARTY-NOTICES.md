# Third-party notices

The code of alphatex-mcp is under the MIT licence (see `LICENSE`). It works with the software and fonts below, which keep their own licences.

## Shipped in this package

### Noto Sans and Noto Serif

- Files: `fonts/NotoSans-*.otf` and `fonts/NotoSerif-*.otf`, unchanged.
- Copyright 2022 The Noto Project Authors (https://github.com/notofonts/latin-greek-cyrillic)
- Licence: SIL Open Font License 1.1. The full text is in `fonts/OFL.txt`.

## Installed beside this package by npm

These are ordinary dependencies. Their code is not copied into this package and not changed. Each brings its licence in its own folder.

### alphaTab

- Packages: `@coderline/alphatab` 1.9.0 and `@coderline/alphatab-language-server` 1.9.0. They parse and draw the scores, and the reference tool reads alphaTab's documentation from them when it runs.
- Copyright © 2025, Daniel Kuschny and Contributors
- Licence: Mozilla Public License 2.0, https://mozilla.org/MPL/2.0/
- Source: https://github.com/CoderLine/alphaTab/tree/v1.9.0
- alphaTab draws a small "alphaTab.net" into a score. It must stay visible: https://alphatab.net/docs/attribution

### Bravura

- The font of the music symbols, part of `@coderline/alphatab` (`dist/font/Bravura.otf`, with its licence in `dist/font/Bravura-OFL.txt`).
- Copyright © 2015, Steinberg Media Technologies GmbH (http://www.steinberg.net/), with Reserved Font Name "Bravura".
- Licence: SIL Open Font License 1.1, https://openfontlicense.org
- Source: https://github.com/steinbergmedia/bravura

### resvg

- Package: `@resvg/resvg-wasm` 2.6.2. It turns alphaTab's drawing into pixels.
- Copyright (c) 2021-present, yisibl (一丝). It is built on resvg, https://github.com/linebender/resvg
- Licence: Mozilla Public License 2.0, https://mozilla.org/MPL/2.0/
- Source: https://github.com/yisibl/resvg-js/tree/v2.6.2

### Other dependencies

- `@modelcontextprotocol/server` (Apache-2.0) and `zod` (MIT), and the packages these and alphaTab's language server need.
