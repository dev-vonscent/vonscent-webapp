# Gift card message font

Caveat Regular (static, 400). Used only for the greeting text on the gift card
message back (`GiftCardMessageBack`). The browser loads the WOFF2 through
`next/font/local` (`../message-font.ts`). The PNG route (satori, which cannot
read WOFF2 or variable fonts) loads the TTF (`../og-font.ts`).

- Source: https://github.com/googlefonts/caveat, commit
  `fc2a58c4d2ec864d8a2ab7e434f427b01dbe89e5`, `fonts/ttf/Caveat-Regular.ttf`
- License: SIL Open Font License 1.1 (`OFL.txt`); no Reserved Font Name.
- `Caveat-Regular.woff2` is the same TTF re-wrapped as WOFF2 with fontTools
  (`TTFont.flavor = "woff2"`); the glyphs are unchanged.
- Covers Ө ө Ү ү Ё ё ₮.
