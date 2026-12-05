# Database Sharding Router

An application-layer router that picks one of N SQLite files (shards) per `user_id`.

```bash
python sharding.py        # distribution + resharding cost
python -m pytest -q
```

- `hashlib` (SHA-256), not built-in `hash()`: Python salts `hash()` for strings per process, so routing would change on every restart (tested across subprocesses).
- Hashing gives even shards regardless of key shape (no hot shard from skewed names).
- **Naive `% N` resharding is expensive:** 4 -> 5 shards moves ~80% of keys (ideal minimum 20%). This motivates consistent hashing (`learning/system-design/consistent-hashing`) or a directory.
- `DirectoryRouter`: moving a user is one entry, but the directory is now state you must scale and keep available.
- `find_by_name` is scatter-gather: any query off the shard key hits every shard. Cross-shard joins/transactions are the real cost of sharding.
- Sharding splits different data (scales writes/storage); replication copies the same data (scales reads/availability).
- All SQL is parameterized.
