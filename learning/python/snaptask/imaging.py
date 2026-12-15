"""Pure image work, no HTTP. Step 1 of the plan: get this right synchronously first."""
from __future__ import annotations

import io

from PIL import Image, ImageDraw, UnidentifiedImageError

MAX_PIXELS = 25_000_000                      # decompression-bomb guard
THUMB_MAX = 256
ALLOWED = {"PNG", "JPEG", "WEBP"}

Image.MAX_IMAGE_PIXELS = MAX_PIXELS          # Pillow raises DecompressionBombError past 2x this


class InvalidImage(ValueError):
    pass


def sniff(data: bytes) -> tuple[str, tuple[int, int]]:
    """Cheap header check (does NOT decode pixels): returns (format, size) or raises InvalidImage."""
    try:
        with Image.open(io.BytesIO(data)) as im:
            fmt, size = im.format, im.size
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as e:
        raise InvalidImage("not a readable image") from e
    if fmt not in ALLOWED:
        raise InvalidImage(f"unsupported format {fmt}; allowed: {sorted(ALLOWED)}")
    if size[0] * size[1] > MAX_PIXELS:
        raise InvalidImage("image dimensions too large")
    return fmt, size


def make_thumbnail(data: bytes, watermark: str = "SnapTask") -> bytes:
    """Decode fully, shrink to fit THUMB_MAX, stamp a text watermark, return PNG bytes."""
    fmt, _ = sniff(data)
    with Image.open(io.BytesIO(data)) as im:
        im.load()                            # a truncated file fails HERE, which is why this runs in the job
        img = im.convert("RGBA")
    img.thumbnail((THUMB_MAX, THUMB_MAX))    # keeps aspect ratio, never upscales
    overlay = Image.new("RGBA", img.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    left, top, right, bottom = draw.textbbox((0, 0), watermark)
    x, y = img.width - (right - left) - 6, img.height - (bottom - top) - 6
    draw.text((x + 1, y + 1), watermark, fill=(0, 0, 0, 140))        # shadow for contrast on any background
    draw.text((x, y), watermark, fill=(255, 255, 255, 200))
    out = io.BytesIO()
    Image.alpha_composite(img, overlay).save(out, format="PNG")
    return out.getvalue()
