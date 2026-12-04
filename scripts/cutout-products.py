"""
Одоо байгаа барааны cutout (тунгалаг фонтой сав) — локал rembg + birefnet-general.
Туг `packshot_cutout`, төлөвлөгөө: `Claude outputs/packshot-cutout-plan.md` §3.2 A.

САН, STORAGE-Д ЮУ Ч БИЧИХГҮЙ — зөвхөн уншиж, локал PNG гаргана. Санд оруулах нь
дараагийн алхам: `pnpm db:upload-cutouts-dev|prod` (scripts/upload-cutouts.ts).

Суулгах (нэг удаа):
  python3 -m venv ~/.venv-rembg
  ~/.venv-rembg/bin/pip install "rembg[cpu]" pillow certifi
  (birefnet-general ~1GB — анх ажиллуулахад ~/.rembg/models/-д татагдана)

Ажиллуулах (repo-гийн root-оос):
  ~/.venv-rembg/bin/python scripts/cutout-products.py --limit=3
  ~/.venv-rembg/bin/python scripts/cutout-products.py                 # бүгд
  ~/.venv-rembg/bin/python scripts/cutout-products.py slug-a slug-b --from=reference --force
  ~/.venv-rembg/bin/python scripts/cutout-products.py --sheet-only    # contact sheet л

Сонголт:
  --env=.env.dev     аль сангаас бараа уншина (dev, prod-ийн slug ижил тул
                     dev-ээс гаргасан PNG prod-д дахин ашиглагдана)
  --out=.cutouts     гаралтын хавтас (.gitignore-д)
  --limit=N          эхний N бараа
  --from=backup|reference|current
                     эх зургийн дарааллыг энэ шатнаас эхлүүлнэ (муу гарсныг
                     дараагийн эх зургаар дахин хийх)
  --force            PNG байгаа ч дахин хийнэ (өгөөгүй бол алгасна → resume)
  --sheet-only       cutout хийхгүй, байгаа PNG-үүдээс contact sheet

Эх зургийн дараалал (бараа бүрт):
  1. backup    — docs/import/enrichment/image-backup.json: AI regen-ээс өмнөх
                 АНХНЫ зураг (шошго 100% жинхэнэ). Энэ файлыг ЗӨВХӨН уншина.
  2. reference — products.reference_image_url
  3. current   — одоогийн үндсэн зураг (sort_order хамгийн бага, is_visible)

Гаралт:
  <out>/<slug>.png         тунгалаг, trim хийгээгүй (normalize-ийг B хийнэ)
  <out>/manifest.json      slug → ашигласан эх зураг
  <out>/contact-sheet.png  бараа бүр packshot / sage / ink (хар) фон дээр.
                           Хар фон бол тунгалаг шилийн хамгийн хүнд сорил —
                           муу гарсныг тэмдэглээд --from=… --force-оор дахин хий,
                           эсвэл B-д оруулалгүй орхи.
"""
from __future__ import annotations

import io
import json
import ssl
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKUP = ROOT / "docs/import/enrichment/image-backup.json"
SOURCES = ["backup", "reference", "current"]
MODEL = "birefnet-general"

# Картын фон (`--packshot`, globals.css) + хоёр сорил.
BGS = {"packshot": (231, 229, 226), "sage": (214, 224, 207), "ink": (0, 0, 0)}
TILE_W, TILE_H = 200, 250  # 4:5
# src/lib/ai/packshot-normalize.ts-тэй ижил (зөвхөн contact sheet-д).
BOX_H, BOX_W, BASELINE = 0.60, 0.64, 0.86


def arg(name: str, default: str | None = None) -> str | None:
    for a in sys.argv[1:]:
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1]
    return default


def flag(name: str) -> bool:
    return f"--{name}" in sys.argv[1:]


def read_env(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def ssl_ctx() -> ssl.SSLContext:
    # macOS-ийн python.org Python системийн сертификатыг уншдаггүй тул certifi.
    import certifi

    return ssl.create_default_context(cafile=certifi.where())


def fetch(url: str, headers: dict | None = None) -> bytes:
    req = urllib.request.Request(url, headers=headers or {})
    with urllib.request.urlopen(req, timeout=90, context=ssl_ctx()) as r:
        return r.read()


def load_products(env: dict[str, str]) -> list[dict]:
    base = env.get("NEXT_PUBLIC_SUPABASE_URL", "").rstrip("/")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if not base or not key:
        sys.exit("NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY алга.")
    q = urllib.parse.urlencode({
        "select": "slug,reference_image_url,product_images(url,sort_order,is_visible)",
        "order": "slug",
    })
    rows = json.loads(fetch(
        f"{base}/rest/v1/products?{q}",
        {"apikey": key, "Authorization": f"Bearer {key}"},
    ))
    return rows


def current_url(p: dict) -> str | None:
    imgs = sorted(p.get("product_images") or [], key=lambda i: i["sort_order"])
    visible = [i for i in imgs if i.get("is_visible") is not False]
    pick = (visible or imgs)
    return pick[0]["url"] if pick else None


def sources_for(p: dict, backup: dict[str, str], start: str) -> list[tuple[str, str]]:
    cand = {
        "backup": backup.get(p["slug"]),
        "reference": p.get("reference_image_url"),
        "current": current_url(p),
    }
    order = SOURCES[SOURCES.index(start):]
    seen: set[str] = set()
    out: list[tuple[str, str]] = []
    for s in order:
        u = cand[s]
        if u and u not in seen:
            seen.add(u)
            out.append((s, u))
    return out


def place(cut, bg):
    """trim → 4:5 tile-д тогтсон хайрцагт → ёроол нэг шугамд (normalize-ийн толь)."""
    from PIL import Image

    bbox = cut.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if bbox:
        cut = cut.crop(bbox)
    s = min(TILE_H * BOX_H / cut.height, TILE_W * BOX_W / cut.width)
    cut = cut.resize((max(1, round(cut.width * s)), max(1, round(cut.height * s))), Image.LANCZOS)
    tile = Image.new("RGBA", (TILE_W, TILE_H), bg + (255,))
    tile.alpha_composite(cut, ((TILE_W - cut.width) // 2, round(TILE_H * BASELINE) - cut.height))
    return tile.convert("RGB")


def contact_sheet(out: Path, manifest: dict[str, dict]) -> Path | None:
    from PIL import Image, ImageDraw

    pngs = sorted(p for p in out.glob("*.png") if p.name != "contact-sheet.png")
    if not pngs:
        return None
    label_h, pad = 18, 6
    cols = len(BGS)
    # Хоёр бараа нэг мөрөнд — хуудас хэт урт болохгүй.
    per_row = 2
    cell_w = cols * (TILE_W + pad) + pad * 3
    rows = (len(pngs) + per_row - 1) // per_row
    sheet = Image.new("RGB", (pad + per_row * cell_w, pad + rows * (TILE_H + label_h + pad)), (247, 245, 240))
    d = ImageDraw.Draw(sheet)
    for i, png in enumerate(pngs):
        slug = png.stem
        cut = Image.open(png).convert("RGBA")
        x0 = pad + (i % per_row) * cell_w
        y0 = pad + (i // per_row) * (TILE_H + label_h + pad)
        src = manifest.get(slug, {}).get("source", "?")
        d.text((x0, y0 + 3), f"{i + 1}. {slug} · {src}", fill=(40, 40, 40))
        for c, bg in enumerate(BGS.values()):
            sheet.paste(place(cut, bg), (x0 + c * (TILE_W + pad), y0 + label_h))
    path = out / "contact-sheet.png"
    sheet.save(path)
    return path


def main() -> None:
    out = (ROOT / (arg("out", ".cutouts") or ".cutouts")).resolve()
    out.mkdir(parents=True, exist_ok=True)
    manifest_path = out / "manifest.json"
    manifest: dict[str, dict] = json.loads(manifest_path.read_text()) if manifest_path.exists() else {}

    if not flag("sheet-only"):
        start = arg("from", "backup") or "backup"
        if start not in SOURCES:
            sys.exit(f"--from нь {', '.join(SOURCES)}-ийн нэг байх ёстой.")
        env = read_env(ROOT / (arg("env", ".env.dev") or ".env.dev"))
        backup = {x["slug"]: x["url"] for x in json.loads(BACKUP.read_text())}
        only = {a for a in sys.argv[1:] if not a.startswith("--")}
        products = [p for p in load_products(env) if not only or p["slug"] in only]
        limit = int(arg("limit", "0") or 0)
        if limit > 0:
            products = products[:limit]

        from PIL import Image
        from rembg import new_session, remove

        session = new_session(MODEL)
        force = flag("force")
        failed: list[str] = []
        print(f"{len(products)} бараа · {MODEL} · эх зураг: {start}→ · {out}")

        for n, p in enumerate(products, 1):
            slug = p["slug"]
            dest = out / f"{slug}.png"
            if dest.exists() and not force:
                print(f"  · {n:>3} {slug}: байгаа (алгасав, --force)")
                continue
            done = False
            for src, url in sources_for(p, backup, start):
                try:
                    raw = Image.open(io.BytesIO(fetch(url))).convert("RGBA")
                except Exception as e:  # noqa: BLE001
                    print(f"    ⚠ {slug} · {src}: татаж чадсангүй ({e})")
                    continue
                cut = remove(raw, session=session)
                if not cut.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox():
                    print(f"    ⚠ {slug} · {src}: сав олдсонгүй")
                    continue
                cut.save(dest)
                manifest[slug] = {"source": src, "url": url}
                manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n")
                print(f"  ✓ {n:>3} {slug} ← {src}")
                done = True
                break
            if not done:
                failed.append(slug)
                print(f"  ✗ {n:>3} {slug}: ашиглах эх зураг алга")

        if failed:
            print(f"\nАмжилтгүй ({len(failed)}): {' '.join(failed)}")

    sheet = contact_sheet(out, manifest)
    if sheet:
        print(f"\nContact sheet → {sheet}")
        print("Муу гарсныг: <slug> --from=reference|current --force, эсвэл PNG-ийг устгаад B-д бүү оруул.")
        print("Дараа нь: pnpm db:upload-cutouts-dev --limit=3 --dry")


if __name__ == "__main__":
    sys.exit(main())
