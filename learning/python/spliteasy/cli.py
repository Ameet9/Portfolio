"""SplitEasy CLI.  python cli.py --help"""
from __future__ import annotations

import click

from money import fmt, parse_rupees
from settle import net_balances, settle
from store import Store


@click.group()
@click.option("--db", default="spliteasy.db", envvar="SPLITEASY_DB", show_default=True,
              help="SQLite file.")
@click.pass_context
def cli(ctx: click.Context, db: str) -> None:
    ctx.obj = Store(db)
    ctx.call_on_close(ctx.obj.close)


@cli.command("add-expense")
@click.option("-g", "--group", required=True)
@click.option("--paid-by", required=True)
@click.option("--amount", required=True, help="In rupees, e.g. 1200 or 99.50")
@click.option("--among", required=True, help="Comma-separated names sharing the cost.")
@click.option("-d", "--description", default="")
@click.pass_obj
def add_expense(store: Store, group: str, paid_by: str, amount: str, among: str, description: str) -> None:
    """Log an expense, split equally among the listed people."""
    try:
        paise = parse_rupees(amount)
        people = [p.strip() for p in among.split(",") if p.strip()]
        eid = store.add_expense(group, paid_by.strip(), paise, people, description)
    except ValueError as e:
        raise click.UsageError(str(e))
    click.echo(f"#{eid}: {paid_by} paid {fmt(paise)} split among {len(set(people))}")


def _load(store: Store, group: str) -> list:
    try:
        return store.expenses(group)
    except KeyError as e:
        raise click.UsageError(e.args[0])


@cli.command()
@click.option("-g", "--group", required=True)
@click.pass_obj
def balances(store: Store, group: str) -> None:
    """Show who is owed and who owes, net."""
    bal = net_balances(_load(store, group))
    if not bal:
        click.echo("No expenses yet.")
    for name, v in sorted(bal.items()):
        click.echo(f"{name} is owed {fmt(v)}" if v > 0 else f"{name} owes {fmt(-v)}" if v < 0 else f"{name} is settled up")


@cli.command("settle")
@click.option("-g", "--group", required=True)
@click.pass_obj
def settle_cmd(store: Store, group: str) -> None:
    """Print the payments that settle everyone."""
    payments = settle(net_balances(_load(store, group)))
    if not payments:
        click.echo("All settled up.")
    for debtor, creditor, paise in payments:
        click.echo(f"{debtor} owes {creditor} {fmt(paise)}")


@cli.command("delete-expense")
@click.option("-g", "--group", required=True)
@click.argument("expense_id", type=int)
@click.pass_obj
def delete_expense(store: Store, group: str, expense_id: int) -> None:
    """Remove a mistaken expense; balances are recomputed."""
    try:
        ok = store.delete_expense(group, expense_id)
    except KeyError as e:
        raise click.UsageError(e.args[0])
    click.echo("Deleted." if ok else "No such expense.")


if __name__ == "__main__":
    cli()
