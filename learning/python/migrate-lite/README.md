# MigrateLite: a database migration CLI from scratch (SQLite)

A small Alembic/Flyway. The database records its own history, so the tool is stateless and safe to re-run.

```bash
python migratelite.py --db app.db status              # applied vs pending, runs nothing
python migratelite.py --db app.db up --dry-run        # what would run
python migratelite.py --db app.db up
python migratelite.py --db app.db down 2              # roll back the last 2
python -m pytest -q                                   # 15 tests
```
`--dir` defaults to `./migrations`. Four sample migrations are included (create table, add column, add index, rename column).

## Format
`migrations/NNNN_name.py` with `up(conn)` and `down(conn)`. Only names matching `NNNN_name.py` are loaded, and any other `.py` in the folder is an error. Duplicate versions are rejected. The files are Python you wrote, run with full privileges as in Alembic, so review them like any code.

## Safety rules, each tested
| Rule | Why |
|---|---|
| **One transaction per migration, including its bookkeeping row** | the schema change and the `schema_migrations` row commit together or not at all, so a crash can't leave "applied but unrecorded". A test runs a migration that calls `os._exit(1)` after creating a table, and afterwards the table doesn't exist and the version isn't recorded |
| `BEGIN IMMEDIATE`, then re-check what is applied | two runners started together can't both apply a migration (4 threads, 6 migrations: each bump ran exactly once) |
| checksum per applied migration | editing a migration after it ran is refused. Write a new one |
| applied migration with no file, or a new file numbered before the latest applied one | refused. The folder doesn't match the database, or a stale branch was merged |
| `down` pre-flight | if any target lacks `down()`, nothing is rolled back |
| `--dry-run` and `status` | "what will this do?" is the first question before any production run |

SQLite supports transactional DDL, which is what makes the first rule possible. MySQL does not. Its DDL auto-commits, so there you need idempotent migrations and careful ordering instead.

## Verified
- 15 tests pass, including the real sample migrations through up and down.
- Mutation check: removing `BEGIN IMMEDIATE` and the re-check fails the concurrency test, and committing instead of rolling back on failure fails the rollback test.

## Interview answers
- **Adding a NOT NULL column to a big table:** add it nullable (with a default), backfill in batches, then add the constraint. A single `ALTER` with a default can lock or rewrite the table, depending on the database and version.
- **Migrate on app startup or as a separate step?** Replicas starting together race and lock each other. A single-runner step before the rollout avoids that, and the lock here is the fallback.
- **Huge table without long locks:** online schema change tools (gh-ost, pt-online-schema-change) or batched backfills.
- **Crash halfway:** with the transaction nothing is half applied. Without one, the tracking table must still reflect reality, or the next run double-applies or skips.
- **Why not one `schema.sql`:** you need an auditable, ordered, reversible history.

## Limits
- SQLite only. Other databases need a different connection and locking story (advisory locks for Postgres).
- No branching or merge of migration histories, no autogeneration from models, and no data-migration helpers.
- `down` is only as good as what you write. Dropping a column loses its data, and `DROP COLUMN` needs SQLite 3.35 or later.
- Sample migrations are tiny. A migration that holds the write lock for minutes would block all writers.
