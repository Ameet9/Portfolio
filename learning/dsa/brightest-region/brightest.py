"""Find the brightest rectangle in a grayscale image with 2D Kadane.

All-positive pixel values would make "the whole image" the answer, so we centre them first.
To keep everything in exact integers we use  centred = pixel * N - sum(all pixels),  which is
(pixel - mean) * N: same sign and same ordering as subtracting the float mean, with no rounding.
"""
from __future__ import annotations

from dataclasses import dataclass

from kadane import max_submatrix

DEFAULT_MAX_SIDE = 160        # the algorithm is O(min(R,C)^2 * max(R,C)); keep the working grid small


@dataclass(frozen=True)
class Region:
    left: int
    top: int
    right: int      # exclusive, in original-image pixels
    bottom: int     # exclusive
    score: int      # centred sum on the working grid (mostly useful for comparing regions)


def centre(grid: list[list[int]], shift: int = 0) -> list[list[int]]:
    """Scaled, exact centring. `shift` (pixel units) raises the bar above the mean: with shift=0 the
    winner is the region with the largest total surplus over the mean, which can be a big, mildly
    bright area rather than a small, very bright one. Raising it tightens the region."""
    n = len(grid) * len(grid[0])
    total = sum(map(sum, grid))
    return [[(v - shift) * n - total for v in row] for row in grid]


def brightest_region_of_grid(grid: list[list[int]], shift: int = 0) -> tuple[int, int, int, int, int]:
    """(score, top, left, bottom, right) inclusive, on a plain 2D list of ints."""
    return max_submatrix(centre(grid, shift))


def find_brightest(path: str, max_side: int = DEFAULT_MAX_SIDE, shift: int = 0) -> tuple[Region, tuple[int, int]]:
    """Return (Region in ORIGINAL pixel coordinates, (width, height) of the original image)."""
    from PIL import Image
    if max_side < 1:
        raise ValueError("max_side must be >= 1")
    with Image.open(path) as im:
        gray = im.convert("L")
        w, h = gray.size
        scale = min(1.0, max_side / max(w, h))
        small = gray.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.BOX) if scale < 1 else gray
        sw, sh = small.size
        flat = list(small.get_flattened_data() if hasattr(small, 'get_flattened_data') else small.getdata())
    grid = [flat[r * sw:(r + 1) * sw] for r in range(sh)]
    score, top, left, bottom, right = brightest_region_of_grid(grid, shift)
    fx, fy = w / sw, h / sh
    region = Region(left=int(left * fx), top=int(top * fy),
                    right=min(w, round((right + 1) * fx)), bottom=min(h, round((bottom + 1) * fy)), score=score)
    return region, (w, h)


def draw_region(src: str, dst: str, region: Region, width: int = 3) -> None:
    from PIL import Image, ImageDraw
    with Image.open(src) as im:
        out = im.convert("RGB")
    d = ImageDraw.Draw(out)
    for k in range(width):
        d.rectangle([region.left + k, region.top + k, region.right - 1 - k, region.bottom - 1 - k], outline=(255, 0, 0))
    out.save(dst)
