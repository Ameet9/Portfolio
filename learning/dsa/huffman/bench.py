"""Compression ratio on different kinds of data, with the entropy floor and zlib for context.  python bench.py"""
import os
import random
import time
import zlib

from huffman import average_code_length, compress, decompress, entropy_bits_per_symbol

rng = random.Random(4)
WORDS = ("the of and to in is that it was for on are as with his they at be this from have or by one had not but what all were when we there "
         "can an your which their said if do will each about how up out them then she many some so these would other into has more her two like "
         "him see time could no make than first been its who now people my made over did down only way find use may water long little very after "
         "words called just where most know").split()
text = " ".join(rng.choices(WORDS, weights=[1 / (i + 1) for i in range(len(WORDS))], k=40_000)).encode()      # Zipf-like word use
cases = {
    "Zipf-distributed English-like words": text,
    "one character repeated": b"a" * 100_000,
    "very skewed (95% 'a')": bytes(rng.choices(b"abcdefgh", weights=[95, 1, 1, 1, 0.5, 0.5, 0.5, 0.5], k=100_000)),
    "uniform random bytes": os.urandom(100_000),
    "already compressed (zlib of the text)": zlib.compress(text, 9),
}
print(f"{'data':<40}{'bytes':>9}{'entropy':>9}{'avg len':>9}{'huffman':>10}{'ratio':>8}{'zlib -9':>10}{'enc s':>7}{'dec s':>7}")
for name, data in cases.items():
    t = time.perf_counter(); blob = compress(data); te = time.perf_counter() - t
    t = time.perf_counter(); assert decompress(blob) == data; td = time.perf_counter() - t
    print(f"{name:<40}{len(data):>9}{entropy_bits_per_symbol(data):>9.3f}{average_code_length(data):>9.3f}{len(blob):>10}"
          f"{len(blob) / len(data):>8.1%}{len(zlib.compress(data, 9)):>10}{te:>7.2f}{td:>7.2f}")
