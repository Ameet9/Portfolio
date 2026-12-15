# Fluent query builder

```python
from querybuilder import QueryBuilder as Q
Q("users").where(age__gt=25).order_by("-age").limit(2).to_sql()
# ('SELECT * FROM users WHERE age > ? ORDER BY age DESC LIMIT ?', [25, 2])
Q("users").where(age__gt=25).order_by("-age").limit(2).execute(conn)     # list of dicts
```
`python -m pytest -q` runs 49 tests (about 0.2 s).

**Supported:** `where`/`exclude` (AND, NOT), operators `exact ne gt gte lt lte contains startswith endswith in isnull`, `select`, multi-field `order_by` (`-` = DESC), `limit`, `offset`, `first`, `count`, `clone`.

## Why it is safe
1. **Values are never in the SQL text.** `to_sql()` returns `(sql, params)`; sqlite3 binds the params. Tests push `x'; DROP TABLE users;--`, `' OR '1'='1` and friends through `where`, `contains`, `startswith`, and check the table is intact and nothing matched.
2. **Identifiers can't be bound, so they're validated.** Table and column names must match `^[A-Za-z_][A-Za-z0-9_]{0,63}$` (and an optional per-table allow-list) at the moment you call the method, so `where(**{"name; DROP TABLE users": 1})` raises before any SQL exists.
3. **LIKE wildcards in user input are escaped** (`%`, `_`, `\`, with `ESCAPE '\'`). Without that, `name__contains="%"` would match every row. A test shows it matches only the literal `%`.
4. **Bounded input**: `IN` lists max 500 items, `limit`/`offset` must be non-negative ints (bools rejected), unknown operators raise, a failed `where` leaves the builder unchanged.

## Design notes
- **Lazy rendering**: chain methods only store intent; SQL exists only in `to_sql()`. Validation is eager though, so mistakes fail at the call site, not at execution.
- **SQL NULL traps handled**: `field=None` becomes `IS NULL`; `field__in=[]` becomes `0 = 1` (empty `IN ()` is a syntax error); `field__gt=None` is rejected.
- **A documented gotcha, not hidden**: `city__ne="Pune"` does **not** match rows where `city` is NULL (plain SQL three-valued logic). A test pins that, as Django also special-cases it.
- **Correctness check beyond examples**: random rows and seven condition shapes are compared against an equivalent Python filter.

## Mutable on purpose (follows the brief), with consequences
Each chain method mutates and returns `self`. Two tests show what that costs: branching without `.clone()` makes both branches share conditions, and one builder used from 20 threads accumulates all 20 callers' conditions into a single query. An immutable builder (each call returns a copy) removes both hazards at the price of an allocation per call; Django's QuerySet does that. Use one builder per request either way.

## Limits
SQLite dialect only (`LIMIT -1 OFFSET`, `?` placeholders). No OR groups, joins, aggregates beyond `count`, insert/update/delete, or type coercion. The column allow-list is opt-in; without it any well-formed identifier is accepted, so if column names can come from users, pass `columns=`.
