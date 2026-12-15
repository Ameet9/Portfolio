"""Generate sample.png: dim background (optionally a gradient) + noise + one bright blob at a KNOWN place."""
import random
import sys

from PIL import Image

BLOB = (200, 60, 260, 110)         # left, top, right (excl), bottom (excl)


def make(path: str, w: int = 320, h: int = 240, seed: int = 7, gradient: int = 0) -> tuple[int, int, int, int]:
    rng = random.Random(seed)
    im = Image.new("L", (w, h))
    px = im.load()
    for y in range(h):
        for x in range(w):
            v = 60 + gradient * x // w + rng.randint(-15, 15)     # dim background (+ optional gradient) + noise
            if BLOB[0] <= x < BLOB[2] and BLOB[1] <= y < BLOB[3]:
                v = 220 + rng.randint(-15, 15)
            px[x, y] = max(0, min(255, v))
    im.save(path)
    return BLOB


if __name__ == "__main__":
    print("blob:", make(sys.argv[1] if len(sys.argv) > 1 else "sample.png"))
