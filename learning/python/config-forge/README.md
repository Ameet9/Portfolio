# ConfigForge — layered, typed configuration (12-factor style)

`defaults < YAML file < APP_* environment < CLI flags` — later layers win. `python configforge.py --config config.yaml --db-host cli-host --show-sources` prints the merged result and which layer supplied each value.

Design choices (each tested):
* **Typed schema** = a frozen dataclass (`db_host`, `db_port`, `debug`, `log_level`, `db_password`). Sources only *read* (`load_yaml`, `load_env`, `load_cli`); `merge` alone decides precedence — adding a TOML/JSON source is a one-function change.
* **Unknown keys are errors** (`APP_DB_HSOT=…` → `unknown setting 'db_hsot' in env`), not silently ignored — a typo that silently falls back to a default is the worst kind of misconfiguration.
* **Fail fast with a useful message**: `db_port (from env): expected an integer; got '80x'`, exit code 2. Booleans accept `true/false/1/0/yes/no/on/off` and *nothing else* (`"flase"` is an error, not `False`); `True` is not a valid int; ports must be 1–65535; `log_level` is validated and normalised to upper case.
* **CLI flags that are absent do not override** (argparse defaults are `None`; `--debug` / `--no-debug` pair so a CLI can force either way).
* **Secrets**: `db_password` is refused if it comes from the YAML file (files get committed; use env or a secrets manager — override with `allow_file_secrets=True`), hidden from `repr`/`str`, masked as `***` in `as_dict()` and in the CLI output. `yaml.safe_load` only (a `!!python/object` tag is rejected — tested).
* `APP_CONFIG_FILE` picks the YAML file and is not treated as a setting.

## Verification
61 pytest tests: precedence end to end (and each layer alone), absent-flag behaviour, bool/int coercion tables, error messages naming key + layer + value, port/log-level/host validation, unknown keys/layers, YAML error handling and safety, secret handling and redaction, immutability, `main()` output/exit codes, and a real subprocess run. 17 hand-made mutants, all caught.
**Not verified:** nested/list settings, TOML/JSON sources, reloading at runtime, Windows-specific env-var case rules (Windows upper-cases env names, so `APP_db_host` also matches there — I did not test that), a real secrets manager.
