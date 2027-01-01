# Performance report

Measured 2026-12-26 in local Chromium against production builds: 412 px wide, 4× CPU slowdown, 150 ms latency, 1.6 Mbit/s, empty cache, median of 5 loads. These are lab numbers, not visitor data.

## Site

| Page | Largest paint before | after | Download before | after | Page elements before | after |
|---|---|---|---|---|---|---|
| Home | 1000 ms | 1060 ms | 74 KB | 78 KB | 68 | 83 |
| Projects | 1188 ms | 1232 ms | 84 KB | 103 KB | 1234 | 525 |
| Interview | 1324 ms | 1292 ms | 117 KB | 123 KB | 1497 | 406 |
| System Design | 1220 ms | 1172 ms | 84 KB | 87 KB | 1004 | 961 |

**Load time did not improve in a meaningful way**: the differences are about the size of the variation between runs. It was already well under the 3 s target. Pages build 58% (Projects) and 73% (Interview) fewer elements because lists now show 24 or 30 items with "Show more".

Downloads grew by 3 to 19 KB. Projects now includes all 130 projects instead of 68, and the secure React Router 7 is larger than version 6; removing the unused TanStack Query offset most of that.

## Crawler

| Page to parse | Before | After |
|---|---|---|
| 20,000 nested tags (100 KB) | 2.3 s | 6 ms (refused) |
| 100,000 nested tags (500 KB) | 60.9 s, then 20 s more to search | 3 ms (refused) |

Risk: a real page nested deeper than 512 elements is reported as failed. Browsers also cap nesting at 512.

## Not done

* Splitting interview answers from questions (47 KB compressed) would shrink that page, but search covers the answers and would need them anyway.
* There is no database, so query and index work does not apply.
