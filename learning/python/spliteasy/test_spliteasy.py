import itertools

import pytest
from click.testing import CliRunner

from cli import cli
from money import fmt, parse_rupees, split_evenly
from settle import net_balances, settle
from store import Store


def apply(bal, payments):
    out = dict(bal)
    for d, c, amt in payments:
        out[d] += amt
        out[c] -= amt
    return out


def test_two_person_split():
    bal = net_balances([("A", 1000_00, ["A", "B"])])
    assert bal == {"A": 500_00, "B": -500_00}
    assert settle(bal) == [("B", "A", 500_00)]


def test_debts_cancel_to_one_payment():
    # A paid for B (200), B paid for A (150) -> B owes A 50, nothing else
    ex = [("A", 200_00, ["B"]), ("B", 150_00, ["A"])]
    assert settle(net_balances(ex)) == [("B", "A", 50_00)]


def test_three_people_at_most_n_minus_1_payments_and_all_cleared():
    ex = [("A", 900_00, ["A", "B", "C"]), ("B", 300_00, ["B", "C"]), ("C", 60_00, ["A"])]
    bal = net_balances(ex)
    pays = settle(bal)
    assert len(pays) <= 2
    assert all(v == 0 for v in apply(bal, pays).values())


def test_payer_who_never_owes():
    bal = net_balances([("A", 300_00, ["B", "C"])])
    assert bal == {"A": 300_00, "B": -150_00, "C": -150_00}
    assert sorted(settle(bal)) == [("B", "A", 150_00), ("C", "A", 150_00)]


def test_rounding_100_three_ways_sums_exactly():
    shares = split_evenly(100_00, ["A", "B", "C"])
    assert sum(shares.values()) == 100_00
    assert sorted(shares.values()) == [3333, 3333, 3334]
    assert sum(net_balances([("A", 100_00, ["A", "B", "C"])]).values()) == 0


def test_settle_rejects_unbalanced_input():
    with pytest.raises(ValueError):
        settle({"A": 100, "B": -50})


def test_settle_clears_random_groups():
    import random
    rng = random.Random(1)
    names = list("ABCDEFG")
    ex = [(rng.choice(names), rng.randrange(1, 50000), rng.sample(names, rng.randrange(1, 8))) for _ in range(40)]
    bal = net_balances(ex)
    pays = settle(bal)
    assert all(v == 0 for v in apply(bal, pays).values())
    assert len(pays) <= len(names) - 1


@pytest.mark.parametrize("text,paise", [("1200", 120000), ("99.50", 9950), ("0.01", 1)])
def test_parse_rupees_ok(text, paise):
    assert parse_rupees(text) == paise


@pytest.mark.parametrize("text", ["0", "-5", "abc", "1.005", "nan", "inf", ""])
def test_parse_rupees_rejects(text):
    with pytest.raises(ValueError):
        parse_rupees(text)


def test_fmt():
    assert fmt(123456) == "₹1,234.56" and fmt(5) == "₹0.05"


def test_store_roundtrip_and_delete(tmp_path):
    s = Store(str(tmp_path / "t.db"))
    e1 = s.add_expense("trip", "A", 600_00, ["A", "B", "C"], "dinner")
    s.add_expense("trip", "B", 90_00, ["A", "B"])
    assert s.expenses("trip")[0][:2] == ("A", 600_00)
    assert sorted(s.expenses("trip")[0][2]) == ["A", "B", "C"]
    assert s.delete_expense("trip", e1) and len(s.expenses("trip")) == 1
    with pytest.raises(KeyError):
        s.expenses("nope")


def test_store_is_injection_safe(tmp_path):
    s = Store(str(tmp_path / "t.db"))
    s.add_expense("g'; DROP TABLE expenses;--", "A'; --", 100, ["B"])
    assert len(s.expenses("g'; DROP TABLE expenses;--")) == 1


def test_cli_end_to_end(tmp_path):
    r = CliRunner()
    db = ["--db", str(tmp_path / "c.db")]
    assert r.invoke(cli, db + ["add-expense", "-g", "t", "--paid-by", "Ameet", "--amount", "1200",
                               "--among", "Ameet,Rohan,Sam,Priya"]).exit_code == 0
    out = r.invoke(cli, db + ["settle", "-g", "t"]).output
    assert "Rohan owes Ameet ₹300.00" in out and len(out.strip().splitlines()) == 3
    assert "Ameet is owed ₹900.00" in r.invoke(cli, db + ["balances", "-g", "t"]).output


def test_cli_errors_are_clean(tmp_path):
    r = CliRunner()
    db = ["--db", str(tmp_path / "c.db")]
    bad = r.invoke(cli, db + ["add-expense", "-g", "t", "--paid-by", "A", "--amount", "-3", "--among", "A"])
    assert bad.exit_code == 2 and "positive" in bad.output
    assert r.invoke(cli, db + ["balances", "-g", "ghost"]).exit_code == 2
