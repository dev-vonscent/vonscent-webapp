-- Бэлгийн картын загвар: кодоор давхарлах элемент бүрийн өнгө — туг `gift_cards`.
--
-- Нүүр ба ар өөр зурагтай тул өнгө тал тусдаа, элемент тус бүрдээ:
--   { "front": { "logo", "amount", "footer" },
--     "back":  { "logo", "amount", "to", "from", "divider", "message",
--                "footer" } }
-- Утга бүр `#RRGGBB`. Түлхүүр орхисон (эсвэл багана null) бол renderer
-- өмнөх дүрмээр `text_color` / `muted_color` / `accent_color`-оос fallback
-- (`resolveOverlayColors`, src/features/gift-cards/layout.ts) — хуучин
-- загвар өөрчлөгдөхгүй.
--
-- `bg_color`-ийг админ засахаа больсон (зурагтай талд зураг дэвсгэр) — багана,
-- өгөгдөл хэвээр: зураггүй загварын fallback.
--
-- Expand-only: nullable багана, анхдагчгүй — хуучин код ч хэвээр ажиллана.
-- Түлхүүрийн жагсаалтыг server (Zod) шалгана; энд бүтэц + HEX.

alter table public.gift_card_designs
  add column if not exists overlay_colors jsonb;

alter table public.gift_card_designs
  drop constraint if exists gift_card_designs_overlay_colors_check;

alter table public.gift_card_designs
  add constraint gift_card_designs_overlay_colors_check check (
    overlay_colors is null
    or (
      jsonb_typeof(overlay_colors) = 'object'
      -- Дээд түвшин зөвхөн front/back, тус бүр object.
      and not jsonb_path_exists(
        overlay_colors,
        'strict $.keyvalue() ? (!(@.key == "front" || @.key == "back") || @.value.type() != "object")'
      )
      -- Бүх утга `#RRGGBB` мөр.
      and not jsonb_path_exists(
        overlay_colors,
        'strict $.*.* ? (@.type() != "string" || !(@ like_regex "^#[0-9a-fA-F]{6}$"))'
      )
    )
  );

comment on column public.gift_card_designs.overlay_colors is
  'Overlay элемент бүрийн HEX өнгө, тал тусдаа ({front:{…}, back:{…}}); null/орхисон түлхүүр → text/muted/accent fallback.';
