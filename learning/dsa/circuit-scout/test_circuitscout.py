import json
import random

import pytest

from circuitscout import (brute_force_groups, circular_groups, example_cycle, main, normalise, scan_js, scan_python,
                          tarjan_scc)


def test_simple_cycle_self_loop_and_dag():
    g = {"a": ["b"], "b": ["c"], "c": ["a", "d"], "d": [], "x": ["x"], "y": ["z"]}
    assert circular_groups(g) == [["a", "b", "c"], ["x"]]


def test_acyclic_graph_has_no_groups_and_every_node_is_its_own_scc():
    g = {"a": ["b", "c"], "b": ["c"], "c": []}
    assert circular_groups(g) == []
    assert sorted(map(tuple, tarjan_scc(g))) == [("a",), ("b",), ("c",)]


def test_empty_and_targets_only_nodes():
    assert tarjan_scc({}) == []
    assert normalise({"a": ["b", "b"]}) == {"a": ["b"], "b": []}


def test_two_cycles_sharing_a_node_merge_into_one_component():
    g = {"a": ["b"], "b": ["a", "c"], "c": ["b"]}
    assert circular_groups(g) == [["a", "b", "c"]]


def test_two_separate_cycles_stay_separate_and_sorted_by_size():
    g = {"a": ["b"], "b": ["a"], "p": ["q"], "q": ["r"], "r": ["p"]}
    assert circular_groups(g) == [["p", "q", "r"], ["a", "b"]]


def test_bridge_between_cycles_does_not_merge_them():
    g = {"a": ["b"], "b": ["a", "c"], "c": ["d"], "d": ["c"]}
    assert circular_groups(g) == [["a", "b"], ["c", "d"]]


@pytest.mark.parametrize("seed", range(40))
def test_matches_brute_force_on_random_graphs(seed):
    rng = random.Random(seed)
    n = rng.randint(1, 14)
    g = {f"n{i}": [f"n{j}" for j in range(n) if rng.random() < rng.choice([0.05, 0.12, 0.3])] for i in range(n)}
    assert circular_groups(g) == brute_force_groups(g)


@pytest.mark.parametrize("seed", range(40))
def test_example_cycle_is_a_real_closed_path_inside_the_component(seed):
    rng = random.Random(1000 + seed)
    n = rng.randint(2, 12)
    g = {f"n{i}": [f"n{j}" for j in range(n) if rng.random() < 0.2] for i in range(n)}
    gn = normalise(g)
    for comp in circular_groups(g):
        cyc = example_cycle(g, comp)
        assert cyc[0] == cyc[-1]
        assert all(b in gn[a] for a, b in zip(cyc, cyc[1:])), (cyc, gn)
        assert set(cyc) <= set(comp)


def test_deep_chain_does_not_hit_the_recursion_limit():
    n = 50_000
    g = {f"m{i}": [f"m{i + 1}"] for i in range(n)}
    g[f"m{n}"] = ["m0"]                                    # close the loop: one giant cycle
    groups = circular_groups(g)
    assert len(groups) == 1 and len(groups[0]) == n + 1
    del g[f"m{n}"]
    assert circular_groups(g) == []


def test_scan_python_resolves_absolute_relative_and_package_imports(tmp_path):
    (tmp_path / "pkg").mkdir()
    (tmp_path / "pkg" / "__init__.py").write_text("from . import a\n")
    (tmp_path / "pkg" / "a.py").write_text("from .b import thing\n")
    (tmp_path / "pkg" / "b.py").write_text("import pkg.a\n")
    (tmp_path / "solo.py").write_text("import os, json\n")
    (tmp_path / "bad.py").write_text("def (:\n")             # syntax error must not crash the scan
    g = scan_python(tmp_path)
    assert "pkg.b" in g["pkg.a"] and "pkg.a" in g["pkg.b"]
    assert circular_groups(g) == [["pkg.a", "pkg.b"]]
    assert g["solo"] == []


def test_scan_python_ignores_node_modules_and_venvs(tmp_path):
    (tmp_path / "node_modules").mkdir(); (tmp_path / "node_modules" / "x.py").write_text("import y\n")
    (tmp_path / "ok.py").write_text("")
    assert set(scan_python(tmp_path)) == {"ok"}


def test_scan_js_handles_extensionless_index_and_reexports(tmp_path):
    (tmp_path / "lib").mkdir()
    (tmp_path / "a.ts").write_text("import { b } from './b'\n")
    (tmp_path / "b.ts").write_text("import x from './lib'\nexport * from './a'\n")
    (tmp_path / "lib" / "index.ts").write_text("const z = require('../c.js')\n")
    (tmp_path / "c.js").write_text("import './b.ts'\n")
    (tmp_path / "ext.ts").write_text("import React from 'react'\n")
    g = scan_js(tmp_path)
    assert g["ext.ts"] == []
    groups = circular_groups(g)
    assert any({"a.ts", "b.ts"} <= set(c) for c in groups)
    assert any({"b.ts", "lib/index.ts", "c.js"} <= set(c) for c in groups)


def test_cli_exit_codes_and_output(tmp_path, capsys):
    f = tmp_path / "g.json"
    f.write_text(json.dumps({"a": ["b"], "b": ["a"]}))
    assert main([str(f)]) == 1
    assert "a -> b -> a" in capsys.readouterr().out
    f.write_text(json.dumps({"a": ["b"], "b": []}))
    assert main([str(f)]) == 0 and "No circular" in capsys.readouterr().out
    assert main([str(tmp_path / "missing")]) == 2
    f.write_text(json.dumps({"a": ["a"]}))
    assert main([str(f), "--json"]) == 1
    assert json.loads(capsys.readouterr().out)["cycles"][0]["example"] == ["a", "a"]
