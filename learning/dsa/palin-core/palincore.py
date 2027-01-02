"""Longest palindromic subsequence (LPS): brute force -> memoized -> tabulated, plus reconstruction.

lps(i, j) = longest palindromic subsequence of s[i..j] (inclusive).
  i > j            -> 0
  i == j           -> 1
  s[i] == s[j]     -> 2 + lps(i+1, j-1)        (the matching ends wrap the best inner palindrome)
  otherwise        -> max(lps(i+1, j), lps(i, j-1))   (one of the two ends is not in the answer)
"""
from __future__ import annotations


def lps_brute(s: str) -> tuple[int, int]:
    """Plain recursion. Returns (length, number_of_calls)."""
    calls = 0

    def go(i: int, j: int) -> int:
        nonlocal calls
        calls += 1
        if i > j:
            return 0
        if i == j:
            return 1
        if s[i] == s[j]:
            return 2 + go(i + 1, j - 1)
        return max(go(i + 1, j), go(i, j - 1))

    return go(0, len(s) - 1), calls


def lps_memo(s: str) -> tuple[int, int, int]:
    """Memoised recursion. Returns (length, number_of_calls, distinct_states_computed)."""
    memo: dict[tuple[int, int], int] = {}
    calls = 0

    def go(i: int, j: int) -> int:
        nonlocal calls
        calls += 1
        if i > j:
            return 0
        if i == j:
            return 1
        key = (i, j)
        if key in memo:
            return memo[key]
        if s[i] == s[j]:
            r = 2 + go(i + 1, j - 1)
        else:
            r = max(go(i + 1, j), go(i, j - 1))
        memo[key] = r
        return r

    n = len(s)
    if n == 0:
        return 0, 0, 0
    res = go(0, n - 1)  # recursion depth <= n, so keep n below the interpreter's recursion limit
    return res, calls, len(memo)


def lps_table(s: str) -> list[list[int]]:
    """Bottom-up table; dp[i][j] for i <= j, filled by increasing substring length."""
    n = len(s)
    dp = [[0] * n for _ in range(n)]
    for i in range(n):
        dp[i][i] = 1
    for length in range(2, n + 1):
        for i in range(0, n - length + 1):
            j = i + length - 1
            if s[i] == s[j]:
                dp[i][j] = 2 + (dp[i + 1][j - 1] if length > 2 else 0)
            else:
                dp[i][j] = max(dp[i + 1][j], dp[i][j - 1])
    return dp


def lps_length(s: str) -> int:
    n = len(s)
    return lps_table(s)[0][n - 1] if n else 0


def lps_length_o_n(s: str) -> int:
    """Length only, O(n) extra space: one row per i, iterating i downwards."""
    n = len(s)
    if n == 0:
        return 0
    prev = [0] * n  # row i+1
    for i in range(n - 1, -1, -1):
        cur = [0] * n
        cur[i] = 1
        for j in range(i + 1, n):
            if s[i] == s[j]:
                cur[j] = 2 + (prev[j - 1] if j - 1 >= i + 1 else 0)
            else:
                cur[j] = max(prev[j], cur[j - 1])
        prev = cur
    return prev[n - 1]


def lps_string(s: str) -> str:
    """One longest palindromic subsequence, reconstructed by walking back through the table."""
    n = len(s)
    if n == 0:
        return ""
    dp = lps_table(s)
    left: list[str] = []
    i, j = 0, n - 1
    middle = ""
    while i <= j:
        if i == j:
            middle = s[i]
            break
        if s[i] == s[j]:
            left.append(s[i])
            i, j = i + 1, j - 1
        elif dp[i + 1][j] >= dp[i][j - 1]:
            i += 1
        else:
            j -= 1
    half = "".join(left)
    return half + middle + half[::-1]


def min_insertions_to_palindrome(s: str) -> int:
    return len(s) - lps_length(s)


def make_palindrome_with_min_insertions(s: str) -> str:
    """A palindrome containing s as a subsequence, built with exactly min_insertions_to_palindrome(s) insertions."""
    n = len(s)
    if n == 0:
        return ""
    dp = lps_table(s)
    front: list[str] = []
    back: list[str] = []
    i, j = 0, n - 1
    while i <= j:
        if i == j:
            front.append(s[i])
            break
        if s[i] == s[j]:
            front.append(s[i])
            back.append(s[j])
            i, j = i + 1, j - 1
        elif dp[i + 1][j] >= dp[i][j - 1]:
            # s[i] is not kept in the palindrome's core: mirror it
            front.append(s[i])
            back.append(s[i])
            i += 1
        else:
            front.append(s[j])
            back.append(s[j])
            j -= 1
    return "".join(front) + "".join(reversed(back))
