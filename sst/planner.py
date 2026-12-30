"""Decides, before a round starts, which shooter and window each ball uses."""

from __future__ import annotations

import random

from .models import SHOOTERS, WINDOWS, Level, Selector, Shot


def _pool(selector: Selector, everything: tuple[int, ...], chosen: tuple[int, ...]):
    if selector is Selector.HIGH:
        return [n for n in everything if n % 2 == 0]
    if selector is Selector.LOW:
        return [n for n in everything if n % 2 == 1]
    if selector is Selector.MIX:
        return list(everything)
    return sorted(set(chosen))


def plan_round(level: Level, rng: random.Random | None = None) -> list[Shot]:
    rng = rng or random.Random()
    shooters = _pool(level.shooter_selector, SHOOTERS, level.shooters)
    windows = _pool(level.window_selector, WINDOWS, level.windows)
    shots = []
    for ball in range(1, level.balls + 1):
        shooter = rng.choice(shooters)
        high = shooter % 2 == 0
        shots.append(
            Shot(
                ball=ball,
                shooter=shooter,
                window=rng.choice(windows),
                speed=level.high_speed if high else level.low_speed,
                angle=level.high_angle if high else level.low_angle,
            )
        )
    return shots


def test_round() -> list[Shot]:
    """The old "Test Level": every window in turn, using shooter 1."""
    return [Shot(ball=w, shooter=1, window=w, speed=1, angle=1) for w in WINDOWS]


test_round.__test__ = False  # not a pytest test
