"""ConfigForge: layered, typed configuration.  defaults < YAML file < APP_* environment < CLI flags  (later wins).

* Typed dataclass is the schema: unknown keys are an ERROR (a typo like APP_DB_HSOT must not be silently ignored).
* Values from env/CLI are strings and are coerced to the field type; failures raise ConfigError naming the key, the layer and the value.
* Booleans accept true/false/1/0/yes/no/on/off (case-insensitive) and nothing else - "flase" is an error, not False.
* `load()` returns the Config plus a provenance map {field: layer}. Secrets are redacted in repr/str/`as_dict(redact=True)`.
"""
from __future__ import annotations

import argparse
import dataclasses
import os
from dataclasses import dataclass, field, fields
from typing import Any, Mapping, Optional, Sequence, get_type_hints

import yaml

LAYERS = ("default", "file", "env", "cli")
TRUE, FALSE = {"true", "1", "yes", "on"}, {"false", "0", "no", "off"}


class ConfigError(ValueError):
    pass


@dataclass(frozen=True)
class Config:
    db_host: str = "localhost"
    db_port: int = 5432
    debug: bool = False
    log_level: str = "INFO"
    db_password: str = field(default="", repr=False, metadata={"secret": True})      # never in repr()

    def as_dict(self, redact: bool = True) -> dict[str, Any]:
        out = dataclasses.asdict(self)
        if redact:
            for f in fields(self):
                if f.metadata.get("secret") and out[f.name]:
                    out[f.name] = "***"
        return out

    def __str__(self) -> str:
        return "Config(" + ", ".join(f"{k}={v!r}" for k, v in self.as_dict(redact=True).items()) + ")"


LOG_LEVELS = {"DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"}


# ------------------------------------------------------------------ sources: each one only READS and returns a plain dict
def load_yaml(path: str) -> dict[str, Any]:
    try:
        with open(path, encoding="utf-8") as fh:
            data = yaml.safe_load(fh)                       # safe_load: never execute tags from a config file
    except FileNotFoundError:
        raise ConfigError(f"config file not found: {path}")
    except yaml.YAMLError as exc:
        raise ConfigError(f"invalid YAML in {path}: {exc}")
    if data is None:
        return {}
    if not isinstance(data, dict):
        raise ConfigError(f"{path}: top level must be a mapping, got {type(data).__name__}")
    return {str(k).lower(): v for k, v in data.items()}


def load_env(environ: Mapping[str, str], prefix: str = "APP_") -> dict[str, str]:
    return {k[len(prefix):].lower(): v for k, v in environ.items() if k.startswith(prefix) and len(k) > len(prefix)}


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="configforge", description="Show the merged configuration.")
    p.add_argument("--config", help="path to a YAML file")
    p.add_argument("--db-host"); p.add_argument("--db-port"); p.add_argument("--log-level"); p.add_argument("--db-password")
    p.add_argument("--debug", dest="debug", action="store_const", const="true", default=None)       # absent -> None -> does NOT override
    p.add_argument("--no-debug", dest="debug", action="store_const", const="false")
    p.add_argument("--show-sources", action="store_true")
    return p


def load_cli(argv: Sequence[str]) -> tuple[dict[str, str], argparse.Namespace]:
    ns = build_parser().parse_args(list(argv))
    cli = {k: v for k, v in vars(ns).items() if k not in ("config", "show_sources") and v is not None}
    return cli, ns


# ------------------------------------------------------------------ coercion + merge
def coerce(name: str, value: Any, typ: type, layer: str) -> Any:
    def bad(why: str) -> ConfigError:
        return ConfigError(f"{name} (from {layer}): {why}; got {value!r}")
    if typ is bool:
        if isinstance(value, bool):
            return value
        if isinstance(value, str) and value.strip().lower() in TRUE:
            return True
        if isinstance(value, str) and value.strip().lower() in FALSE:
            return False
        if isinstance(value, int) and value in (0, 1):
            return bool(value)
        raise bad("expected a boolean (true/false/1/0/yes/no/on/off)")
    if typ is int:
        if isinstance(value, bool):
            raise bad("expected an integer, not a boolean")
        if isinstance(value, int):
            return value
        if isinstance(value, str):
            try:
                return int(value.strip())
            except ValueError:
                raise bad("expected an integer")
        raise bad("expected an integer")
    if typ is str:
        if isinstance(value, (dict, list)):
            raise bad("expected a string")
        return str(value)
    raise bad(f"unsupported field type {typ}")


def _validate(cfg: Config) -> None:
    if not (1 <= cfg.db_port <= 65535):
        raise ConfigError(f"db_port: must be 1-65535; got {cfg.db_port}")
    if cfg.log_level.upper() not in LOG_LEVELS:
        raise ConfigError(f"log_level: must be one of {sorted(LOG_LEVELS)}; got {cfg.log_level!r}")
    if not cfg.db_host.strip():
        raise ConfigError("db_host: must not be empty")


def merge(layers: Mapping[str, Mapping[str, Any]], allow_file_secrets: bool = False) -> tuple[Config, dict[str, str]]:
    """layers: {'file': {...}, 'env': {...}, 'cli': {...}} in any subset. Applied in LAYERS order; later wins.
    A secret field (db_password) in the FILE layer is refused unless allow_file_secrets: files get committed; env/secret managers don't."""
    specs = {f.name: f for f in fields(Config)}
    hints = get_type_hints(Config)
    for layer in layers:
        if layer not in LAYERS:
            raise ConfigError(f"unknown layer {layer!r}")
    values: dict[str, Any] = {}
    source: dict[str, str] = {n: "default" for n in specs}
    for layer in LAYERS[1:]:
        for key, raw in layers.get(layer, {}).items():
            if key not in specs:
                raise ConfigError(f"unknown setting {key!r} in {layer} (known: {', '.join(sorted(specs))})")
            if layer == "file" and specs[key].metadata.get("secret") and not allow_file_secrets:
                raise ConfigError(f"{key} (from file): secrets must not live in a config file; use the environment or a secrets manager")
            values[key] = coerce(key, raw, hints[key], layer)
            source[key] = layer
    cfg = Config(**values)
    _validate(cfg)
    return dataclasses.replace(cfg, log_level=cfg.log_level.upper()), source


def load(argv: Sequence[str] = (), environ: Optional[Mapping[str, str]] = None, config_path: Optional[str] = None) -> tuple[Config, dict[str, str]]:
    cli, ns = load_cli(argv)
    path = config_path or ns.config or (environ if environ is not None else os.environ).get("APP_CONFIG_FILE")
    file_layer = load_yaml(path) if path else {}
    env = load_env(environ if environ is not None else os.environ)
    env.pop("config_file", None)                            # APP_CONFIG_FILE selects the file; it is not a setting
    return merge({"file": file_layer, "env": env, "cli": cli})


def main(argv: Optional[Sequence[str]] = None) -> int:
    import sys
    args = list(sys.argv[1:] if argv is None else argv)
    try:
        cfg, src = load(args)
    except ConfigError as exc:
        print(f"configuration error: {exc}", file=sys.stderr)
        return 2
    show = "--show-sources" in args
    for k, v in cfg.as_dict(redact=True).items():
        print(f"{k:<12} = {v!r}" + (f"   <- {src[k]}" if show else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
