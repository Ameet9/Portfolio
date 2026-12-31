from collections.abc import Callable

from fastapi import FastAPI, HTTPException, Query

from slo import DEFAULT_RULES, RequestLog, budget_remaining, error_budget, evaluate

PERIOD = 30 * 24 * 3600.0


def create_app(log: RequestLog, slo: float = 0.999, clock: Callable[[], float] = lambda: 0.0) -> FastAPI:
    error_budget(slo)  # validate at startup
    app = FastAPI()

    @app.get("/slo-status")
    def slo_status(at: float | None = Query(None, description="evaluate as of this time (seconds); default: now")) -> dict:
        now = clock() if at is None else at
        if now < 0:
            raise HTTPException(400, "time must be >= 0")
        states = evaluate(log, slo, now, DEFAULT_RULES)
        sli = log.sli(now - PERIOD, now)
        return {
            "slo": slo,
            "sli_30d": sli,
            "budget_remaining": budget_remaining(log, slo, now, PERIOD),
            "alerts": [{"name": s.rule.name, "severity": s.rule.severity, "firing": s.firing,
                        "long_burn": round(s.long_burn, 2), "short_burn": round(s.short_burn, 2), "threshold": s.rule.threshold} for s in states],
            "page": any(s.firing and s.rule.severity == "page" for s in states),
        }

    return app
