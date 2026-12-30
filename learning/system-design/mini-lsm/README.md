# MiniLSM: a log-structured merge tree key-value store

A small LSM store: writes go to a write-ahead log and an in-memory table, which is flushed to immutable sorted files (SSTables); reads check newest to oldest, with a bloom filter per file; deletes are tombstones; compaction merges files and drops dead data. Pure Python, single process.

```bash
python bench.py           # write throughput, bloom effect, compaction effect
python -m pytest -q       # 12 tests
```

## Idea (`minilsm.py`)
- **Why LSM:** disks like sequential appends. A write is one log append plus a memory insert; sorting and merging happen later in the background, in bulk.
- **Write path:** WAL append (fsync) -> memtable -> at `memtable_limit` entries, write a sorted SSTable via temp file + fsync + atomic rename, then truncate the WAL.
- **Read path:** memtable, then SSTables newest to oldest; the first hit wins, and a tombstone hit means "deleted".
- **Tombstones:** a delete must shadow older copies in older files, so it is written as a record, not by removing anything.
- **Compaction:** merge all files into one keeping the newest version of each key, and drop tombstones (safe because nothing older remains). The new file is complete before the old ones are deleted.
- **Recovery:** on open, replay the WAL. A half-written last record (torn write) is detected, ignored and truncated so later appends are clean.

## Bug found by the tests
On Windows the WAL was written in text mode (`\n` became `\r\n` on disk) while recovery counted offsets from decoded lines, so it truncated at the wrong byte and **lost valid records**. The torn-tail test caught it. Fix: read the WAL as bytes and write it with `newline="\n"`.

## Measured (pure Python, one laptop, single runs)
| | result |
|---|---|
| puts, fsync on every write | about 376 per second |
| puts, no fsync | about 14,100 per second (37x) |
| 2,000 lookups of **missing** keys, 20 SSTables, bloom on | 705 table lookups, 161 ms |
| same, bloom off | 40,000 table lookups, 39 ms |
| 2,000 lookups of present keys, 20 tables -> after compaction (1 table) | 93 ms -> 21 ms |

Findings, stated plainly:
- **fsync is the cost of durability**, not the data structure.
- **The bloom filter avoided 98% of table lookups (about 1.8% false positives), yet made this benchmark about 4x slower**, because my SSTables are lists in memory: a binary search is cheaper than hashing the key with blake2b in Python. A bloom filter pays off when a skipped lookup avoids a **disk read**, which this toy does not do. I report the lookup count as the meaningful number and the time as an artifact of the implementation.
- Compaction cut read cost about 4.5x by reducing the number of files to check (read amplification), at the price of rewriting the data (write amplification), which I did not measure.

## Tests
Put/get/overwrite/delete, flush, tombstone shadowing, crash recovery by WAL replay, a torn WAL tail (including that appends after recovery are intact), restart after flush, compaction (one file left, tombstones physically gone, old files deleted), range scan, bloom (no false negatives, under 5% false positives), lookup avoidance, input validation, and **1,500 random operations (put/delete/get/compact/reopen) checked against a plain `dict`**.

## Limits
- Whole SSTables are loaded into memory; there is no block index or on-disk binary search. Not suitable for data bigger than RAM.
- Compaction is a single full merge (no levels or size tiers), and runs on the caller's thread.
- Single process, no locking; keys and values are strings. A crash mid-compaction leaves valid data (new file written before old ones are removed), but I did not crash-test that step with fault injection, only the WAL.
- A leftover `.tmp` file from a crash during a flush is ignored, not cleaned up.

## Interview answers
- **LSM vs B-tree:** LSM trades read cost and background compaction for fast sequential writes; B-trees update pages in place (random writes, cheaper reads). RocksDB, Cassandra and LevelDB are LSMs.
- **Read, write and space amplification** are the three costs compaction strategies trade against each other.
- **Why a WAL if the memtable is in memory?** So an acknowledged write survives a crash before the flush.
