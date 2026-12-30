"""Hands a round to the browser game, and turns what it reports into a result."""

from __future__ import annotations

from datetime import datetime, timezone

from . import engine
from .models import MOVE_INTERVALS, Level, Player, Rotation, RoundResult, Shot

OUTCOMES = ("green", "purple", "miss", "stopped")


def round_config(level: Level, shots: list[Shot], *, fire_shooters: bool = True,
                 flashing: bool = False) -> dict:
    """Everything the browser needs, so the numbers live only in Python."""
    return {
        "shots": [{"shooter": s.shooter, "window": s.window, "speed": s.speed}
                  for s in shots],
        "greenSeconds": level.green_seconds,
        "purpleSeconds": level.purple_seconds,
        "step": {Rotation.NONE: 0, Rotation.COUNTER_CLOCKWISE: 2,
                 Rotation.CLOCKWISE: -2}[level.rotation],
        "moveInterval": MOVE_INTERVALS[level.move_speed],
        "fireShooters": fire_shooters,
        "flashing": flashing,
        "seconds": {
            "flashing": engine.FLASH_SECONDS,
            "firing": engine.FIRE_SECONDS,
            "reloading": engine.RELOAD_SECONDS,
            "addressing": engine.ADDRESS_SECONDS,
            "goal": engine.GOAL_SECONDS,
            "miss": engine.MISS_SECONDS,
            "moveDelay": engine.MOVE_DELAY_SECONDS,
        },
        "points": {"green": engine.GREEN_POINTS, "purple": engine.PURPLE_POINTS,
                   "offside": engine.OFFSIDE_PENALTY},
    }


def result_from_report(player: Player, level: Level, total_balls: int,
                       report: dict) -> RoundResult:
    """Check the browser's report and score it here, not in the browser."""
    outcomes = list(report["outcomes"])
    offsides = int(report["offsides"])
    duration = float(report["duration"])
    if len(outcomes) > total_balls or not set(outcomes) <= set(OUTCOMES):
        raise ValueError("The game sent an invalid list of balls.")
    if not 0 <= offsides <= len(outcomes) or not 0 <= duration < 86_400:
        raise ValueError("The game sent invalid totals.")
    greens, purples = outcomes.count("green"), outcomes.count("purple")
    return RoundResult(
        player_id=player.id, player_name=player.name, level_name=level.name,
        balls=len(outcomes), greens=greens, purples=purples,
        reds=outcomes.count("miss"), offsides=offsides,
        score=engine.points(greens, purples, offsides),
        duration_seconds=round(duration, 2), played_at=datetime.now(timezone.utc),
    )
