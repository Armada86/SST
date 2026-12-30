import random

import pytest

from sst.engine import Phase, RoundEngine, move_window
from sst.models import Level, Player, Rotation, Selector
from sst.planner import plan_round, test_round as all_windows
from sst.report import score_sheet


def engine(shots=None, **settings):
    level = Level("t", **{"balls": 3, "green_seconds": 2, "purple_seconds": 2, **settings})
    e = RoundEngine(Player(1, "P"), level, shots or plan_round(level, random.Random(1)))
    e.start()
    return e


def run_until(e, phase):
    for _ in range(10_000):
        if e.phase is phase:
            return
        e.tick(0.05)
    raise AssertionError(f"never reached {phase}")


@pytest.mark.parametrize("selector, shooters, windows", [
    (Selector.HIGH, {2, 4, 6, 8}, set(range(2, 49, 2))),
    (Selector.LOW, {1, 3, 5, 7}, set(range(1, 49, 2))),
    (Selector.MIX, set(range(1, 9)), set(range(1, 49))),
])
def test_selectors_cover_exactly_their_range(selector, shooters, windows):
    level = Level("t", balls=3000, shooter_selector=selector, window_selector=selector)
    shots = plan_round(level, random.Random(0))
    assert {s.shooter for s in shots} == shooters
    assert {s.window for s in shots} == windows


def test_specific_selection_and_high_low_settings():
    level = Level("t", balls=50, shooter_selector=Selector.SPECIFIC, shooters=(2, 3),
                  window_selector=Selector.SPECIFIC, windows=(7,), high_angle=6,
                  low_angle=3, high_speed=4, low_speed=1)
    for s in plan_round(level, random.Random(0)):
        assert s.window == 7
        assert (s.angle, s.speed) == ((6, 4) if s.shooter == 2 else (3, 1))


def test_empty_specific_selection_is_refused():
    with pytest.raises(ValueError):
        Level("t", window_selector=Selector.SPECIFIC)


def test_green_purple_and_miss_scoring():
    e = engine()
    run_until(e, Phase.GREEN)
    assert e.register_goal()
    assert not e.register_goal()  # one ball scores once
    run_until(e, Phase.PURPLE)
    assert e.register_goal()
    run_until(e, Phase.FINISHED)
    r = e.result()
    assert (r.balls, r.greens, r.purples, r.reds, r.score) == (3, 1, 1, 1, 15)
    assert "Score          15" in score_sheet(r)


def test_goal_while_shooter_fires_does_not_count():
    e = engine()
    assert e.phase is Phase.FIRING
    assert not e.register_goal()


def test_one_long_tick_plays_the_whole_round():
    e = engine()
    e.tick(1000)
    assert e.finished and e.reds == 3
    assert e.result().duration_seconds == pytest.approx(3 * (1.5 + 0.3 + 0.1 + 2 + 2 + 0.5))


def test_pause_freezes_and_stop_ends():
    e = engine()
    run_until(e, Phase.GREEN)
    e.pause()
    before = e.elapsed
    e.tick(60)
    assert e.phase is Phase.GREEN and e.elapsed == before and not e.register_goal()
    e.resume()
    e.stop()
    assert e.finished and e.result().balls == 1


@pytest.mark.parametrize("window, rotation, expected", [
    (47, Rotation.COUNTER_CLOCKWISE, 1), (48, Rotation.COUNTER_CLOCKWISE, 2),
    (1, Rotation.CLOCKWISE, 47), (2, Rotation.CLOCKWISE, 48),
])
def test_window_wraps_round_the_ring(window, rotation, expected):
    assert move_window(window, rotation) == expected


def test_moving_window_waits_then_steps():
    e = engine(rotation=Rotation.COUNTER_CLOCKWISE, move_speed=2, green_seconds=4)
    run_until(e, Phase.GREEN)
    start = e.window
    e.tick(1.9)
    assert e.window == start
    e.tick(0.2)
    assert e.window == move_window(start, Rotation.COUNTER_CLOCKWISE)


def test_test_level_visits_every_window():
    e = engine(shots=all_windows())
    e.tick(10_000)
    assert e.balls_played == 48


def test_offside_costs_points_once_per_ball():
    e = engine()
    run_until(e, Phase.GREEN)
    assert e.register_offside() and not e.register_offside()
    assert e.score == 0  # never below zero
    e.register_goal()
    assert (e.offsides, e.score) == (1, 5)
