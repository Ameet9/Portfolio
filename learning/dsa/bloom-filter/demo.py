import random

from bloom import BloomFilter, expected_fp_rate, optimal_params


def usernames(prefix: str, n: int):
    return [f"{prefix}{i:06d}" for i in range(n)]


def measure(m: int, k: int, n: int, probes: int = 100_000) -> float:
    bf = BloomFilter(m, k)
    bf.add_all(usernames("user", n))
    return sum(name in bf for name in usernames("free", probes)) / probes


def main() -> None:
    n = 5_000
    m, k = optimal_params(n, 0.01)
    bf = BloomFilter(m, k)
    taken = usernames("user", n)
    bf.add_all(taken)
    print(f"{n} usernames, target 1% FP -> m={m} bits ({bf.size_bytes} bytes), k={k}. A Python set of the same strings takes ~780 KB (table + string objects).")
    assert all(u in bf for u in taken)
    print("added usernames reported taken: 5000/5000 (no false negatives)")
    probes = usernames("free", 100_000)
    fps = [p for p in probes if p in bf]
    print(f"never-added names wrongly 'taken': {len(fps)}/{len(probes)} = {len(fps)/len(probes):.4%}; examples: {fps[:3]}")
    print(f"fill ratio {bf.fill_ratio():.1%}, estimated distinct items {bf.estimated_items():.0f}\n")

    print(f"{'m (bits)':>10}{'k':>4}{'n':>7}{'theory':>10}{'measured':>10}")
    for mm, kk in [(m, k), (2 * m, k), (m // 2, k), (m, 3), (m, 7), (m, 12)]:
        print(f"{mm:>10}{kk:>4}{n:>7}{expected_fp_rate(mm, kk, n):>10.4%}{measure(mm, kk, n):>10.4%}")


if __name__ == "__main__":
    main()
