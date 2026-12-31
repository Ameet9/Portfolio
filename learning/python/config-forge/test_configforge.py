import dataclasses
import subprocess
import sys

import pytest

from configforge import Config, ConfigError, coerce, load, load_cli, load_env, load_yaml, main, merge


def write(tmp_path, text, name="c.yaml"):
    p = tmp_path / name; p.write_text(text, encoding="utf-8"); return str(p)


# ------------------------------------------------------------------ layers & precedence
def test_defaults_only():
    cfg, src = merge({})
    assert cfg == Config() and set(src.values()) == {"default"}


def test_precedence_default_file_env_cli_end_to_end(tmp_path):
    f = write(tmp_path, "db_host: file-host\ndb_port: 1111\nlog_level: debug\ndebug: false\n")
    cfg, src = load(["--config", f, "--db-host", "cli-host"], {"APP_DB_HOST": "env-host", "APP_DB_PORT": "2222"})
    assert cfg.db_host == "cli-host" and src["db_host"] == "cli"                       # cli beats env beats file
    assert cfg.db_port == 2222 and src["db_port"] == "env"                              # env beats file
    assert cfg.log_level == "DEBUG" and src["log_level"] == "file"                      # file beats default
    assert cfg.debug is False and src["debug"] == "file"
    assert src["db_password"] == "default"


def test_each_layer_alone_overrides_defaults(tmp_path):
    f = write(tmp_path, "db_port: 7\n")
    assert load([], {}, config_path=f)[0].db_port == 7
    assert load([], {"APP_DB_PORT": "8"})[0].db_port == 8
    assert load(["--db-port", "9"], {})[0].db_port == 9


def test_cli_flag_absent_does_not_override_lower_layers():
    cfg, src = load([], {"APP_DEBUG": "true"})
    assert cfg.debug is True and src["debug"] == "env"                                   # argparse default must be None, not False


def test_cli_no_debug_overrides_env_true():
    cfg, src = load(["--no-debug"], {"APP_DEBUG": "true"})
    assert cfg.debug is False and src["debug"] == "cli"
    assert load(["--debug"], {})[0].debug is True


def test_env_prefix_handling():
    assert load_env({"APP_DB_HOST": "x", "OTHER": "y", "APP_": "z", "APPDB": "q", "app_lower": "n"}) == {"db_host": "x"}


def test_config_path_from_env_var(tmp_path):
    f = write(tmp_path, "db_port: 4242\n")
    cfg, _ = load([], {"APP_CONFIG_FILE": f})
    assert cfg.db_port == 4242                                                          # APP_CONFIG_FILE selects the file, is not an "unknown setting"


# ------------------------------------------------------------------ coercion and validation
@pytest.mark.parametrize("raw,want", [("true", True), ("TRUE", True), ("1", True), ("yes", True), ("on", True), (" Off ", False), ("0", False), ("no", False), ("false", False)])
def test_bool_spellings(raw, want):
    assert coerce("debug", raw, bool, "env") is want


@pytest.mark.parametrize("raw", ["flase", "", "2", "maybe", "nope", None, 2, 1.0, [], {}])
def test_bool_rejects_everything_else(raw):
    with pytest.raises(ConfigError, match="debug"):
        coerce("debug", raw, bool, "env")


@pytest.mark.parametrize("raw,want", [("8080", 8080), (" 7 ", 7), ("-3", -3), (5, 5)])
def test_int_coercion(raw, want):
    assert coerce("p", raw, int, "env") == want


@pytest.mark.parametrize("raw", ["80x", "", "1.5", "0x10", True, None, 3.0, "abc"])
def test_int_rejections(raw):
    with pytest.raises(ConfigError):
        coerce("p", raw, int, "env")


def test_str_coercion_and_rejects_containers():
    assert coerce("h", 123, str, "file") == "123"
    with pytest.raises(ConfigError):
        coerce("h", ["a"], str, "file")


def test_error_messages_name_key_layer_and_value():
    with pytest.raises(ConfigError, match=r"db_port \(from env\).*'80x'"):
        load([], {"APP_DB_PORT": "80x"})
    with pytest.raises(ConfigError, match=r"debug \(from cli\)"):
        merge({"cli": {"debug": "maybe"}})


@pytest.mark.parametrize("port", ["0", "65536", "-1", "99999"])
def test_port_range(port):
    with pytest.raises(ConfigError, match="db_port"):
        load([], {"APP_DB_PORT": port})


def test_port_boundaries_ok():
    assert load([], {"APP_DB_PORT": "1"})[0].db_port == 1 and load([], {"APP_DB_PORT": "65535"})[0].db_port == 65535


def test_log_level_validated_and_normalised_to_upper():
    assert load([], {"APP_LOG_LEVEL": "warning"})[0].log_level == "WARNING"
    with pytest.raises(ConfigError, match="log_level"):
        load([], {"APP_LOG_LEVEL": "LOUD"})


def test_empty_host_rejected():
    with pytest.raises(ConfigError, match="db_host"):
        load([], {"APP_DB_HOST": "  "})


def test_unknown_setting_is_an_error_not_silently_ignored(tmp_path):
    with pytest.raises(ConfigError, match="unknown setting 'db_hsot' in env"):
        load([], {"APP_DB_HSOT": "typo"})
    with pytest.raises(ConfigError, match="unknown setting 'colour' in file"):
        load([], {}, config_path=write(tmp_path, "colour: red\n"))


def test_unknown_layer_name_rejected():
    with pytest.raises(ConfigError):
        merge({"vault": {"db_host": "x"}})


# ------------------------------------------------------------------ YAML loader
def test_yaml_errors_are_config_errors(tmp_path):
    with pytest.raises(ConfigError, match="not found"):
        load_yaml(str(tmp_path / "nope.yaml"))
    with pytest.raises(ConfigError, match="invalid YAML"):
        load_yaml(write(tmp_path, "a: [unclosed\n"))
    with pytest.raises(ConfigError, match="mapping"):
        load_yaml(write(tmp_path, "- a\n- b\n"))


def test_empty_yaml_is_empty_config_and_keys_are_case_insensitive(tmp_path):
    assert load_yaml(write(tmp_path, "")) == {} and load_yaml(write(tmp_path, "DB_HOST: x\n")) == {"db_host": "x"}


def test_yaml_native_types_are_accepted_and_checked(tmp_path):
    cfg, _ = load([], {}, config_path=write(tmp_path, "db_port: 6000\ndebug: true\n"))
    assert cfg.db_port == 6000 and cfg.debug is True
    with pytest.raises(ConfigError):
        load([], {}, config_path=write(tmp_path, "db_port: [1]\n"))
    with pytest.raises(ConfigError, match="boolean"):
        load([], {}, config_path=write(tmp_path, "debug: 5\n"))


def test_yaml_cannot_execute_python_tags(tmp_path):
    with pytest.raises(ConfigError, match="invalid YAML"):
        load_yaml(write(tmp_path, "db_host: !!python/object/apply:os.system ['echo pwned']\n"))


# ------------------------------------------------------------------ secrets
def test_secret_in_file_refused_by_default_allowed_explicitly(tmp_path):
    f = write(tmp_path, "db_password: hunter2\n")
    with pytest.raises(ConfigError, match="secrets must not live in a config file"):
        load([], {}, config_path=f)
    assert merge({"file": {"db_password": "x"}}, allow_file_secrets=True)[0].db_password == "x"


def test_secret_from_env_works_and_is_redacted_everywhere():
    cfg, _ = load([], {"APP_DB_PASSWORD": "hunter2"})
    assert cfg.db_password == "hunter2"
    assert "hunter2" not in repr(cfg) and "hunter2" not in str(cfg)
    assert cfg.as_dict()["db_password"] == "***" and cfg.as_dict(redact=False)["db_password"] == "hunter2"
    assert "***" in str(cfg)


def test_empty_secret_is_shown_empty_not_masked():
    assert Config().as_dict()["db_password"] == ""


def test_config_is_immutable():
    with pytest.raises(dataclasses.FrozenInstanceError):
        Config().db_port = 1


# ------------------------------------------------------------------ CLI
def test_main_prints_merged_config_with_sources_and_redaction(capsys, monkeypatch):
    monkeypatch.setenv("APP_DB_PASSWORD", "hunter2"); monkeypatch.setenv("APP_DB_HOST", "env-host")
    assert main(["--db-port", "9", "--show-sources"]) == 0
    out = capsys.readouterr().out
    assert "db_host      = 'env-host'   <- env" in out and "db_port      = 9   <- cli" in out
    assert "hunter2" not in out and "'***'" in out


def test_main_reports_errors_with_exit_code_2(capsys, monkeypatch):
    monkeypatch.setenv("APP_DB_PORT", "abc")
    assert main([]) == 2
    assert "configuration error" in capsys.readouterr().err


def test_argparse_rejects_unknown_flag():
    with pytest.raises(SystemExit):
        load_cli(["--nonsense"])


def test_real_subprocess_precedence(tmp_path):
    f = write(tmp_path, "db_host: file-host\ndb_port: 1\n")
    import os
    env = {**os.environ, "APP_DB_HOST": "env-host"}
    r = subprocess.run([sys.executable, "configforge.py", "--config", f, "--db-port", "5", "--show-sources"], capture_output=True, text=True, env=env)
    assert r.returncode == 0 and "'env-host'   <- env" in r.stdout and "= 5   <- cli" in r.stdout
