# DurableKV: a write-ahead log and crash-recovery simulator

A tiny key-value store where every write goes to an append-only log and is `fsync`ed **before** memory changes. Reopening the store rebuilds state from a snapshot plus the log.

```bash
pip install -r requirements.txt
python crash_demo.py     # a child process os._exit()s mid-run; the parent recovers
python bench.py          # what fsync costs
python -m pytest -q      # 16 tests
```

## How it works
| Step | Code | Why |
|---|---|---|
| validate | `_check_key`, `json.dumps(value)` | a bad write must never reach the log, or recovery would replay it forever |
| append `<crc32> <json>\n` | `_append` | the log is the source of truth |
| `flush()` then `os.fsync()` | `_append` | `flush` moves bytes to the OS page cache. `fsync` moves them to the device, and only then is the write durable |
| apply to the dict | `_apply` | memory is just a cache of the log |
| recover | `_recover` | load the snapshot, replay records with `seq` above the snapshot's, stop at the first bad record, truncate the damaged tail |
| checkpoint | `checkpoint()` | write a temp snapshot, `fsync`, atomic `os.replace`, then truncate the log |

Two details beyond the basic idea:
- **Torn writes.** A crash can leave half a line at the end of the log. Each line carries a CRC32 and a trailing newline, so recovery detects a torn or flipped record, stops there, and truncates the tail so new records don't follow garbage.
- **Checkpoint crash windows.** Dying after the snapshot rename but before the log truncate would re-apply old records. Records carry a sequence number, and replay skips `seq <=` the snapshot's.

## Measured
- `crash_demo.py`: the plain dict keeps 0 keys after a hard kill. With the WAL, 50 of 50 acknowledged writes came back. With `checkpoint_every=100`, 1050 writes recovered as 1000 from the snapshot plus 50 replayed, and the log was 3.3 kB instead of the full history.
- `bench.py` on this Windows laptop: **~370 writes/s with fsync vs ~31,000 without**, about 80x. That gap is why real databases batch commits (group commit). This store does not.

## Interview answers
- **Not losing a write:** log first, `fsync`, then acknowledge. `write()` alone only reaches the page cache.
- **`write()` vs `fsync()`:** the OS may hold a `write()` in memory for seconds. `fsync()` returns once the device reports the data persisted.
- **Unbounded replay:** checkpoint plus truncate. Replay time then depends on the writes since the last checkpoint, not on all history.
- **Same idea elsewhere:** Postgres WAL, SQLite WAL mode, Kafka log segments, Redis AOF.

## Limits (read before trusting it)
- `os._exit()` kills the **process** but the OS survives, so the page cache still gets written. The demo therefore proves crash recovery and log ordering. It does **not** prove survival of power loss. The `fsync` tests only check that the call happens (spied), not that a disk honours it.
- Disks and drivers can lie about `fsync`. On Windows the directory `fsync` after a rename is skipped.
- Single writer, no locking: two processes on one directory will corrupt it.
- No group commit, no log segments or compaction beyond whole-log truncation, no delete tombstone cleanup (a delete is just a record).
- Torn-write handling is tested by cutting the log at every byte offset and by flipping a byte, not by real power cuts.
