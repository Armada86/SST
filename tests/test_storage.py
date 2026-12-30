"""Needs a throwaway PostgreSQL database in TEST_DATABASE_URL."""

import os
from datetime import date, datetime, timezone

import pytest

from sst.models import Level, Player, Rotation, RoundResult, Selector
from sst.storage import Store

URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not URL, reason="TEST_DATABASE_URL is not set")


@pytest.fixture
def store():
    s = Store(URL)
    s._run("DROP TABLE IF EXISTS players, levels, results")
    s.create_tables()
    s.create_tables()  # safe to run again
    return s


def test_players(store):
    p = Player(7, "Sam Example", "555", date(2000, 1, 2), b"jpg")
    store.save_player(p)
    store.save_player(p)
    assert store.players() == [p]
    for q in ("7", "exam", "555"):
        assert store.players(q) == [p]
    assert store.players("%") == []
    store.delete_player(7)
    assert store.players() == []


def test_levels(store):
    level = Level("L", window_selector=Selector.SPECIFIC, windows=(1, 2),
                  rotation=Rotation.CLOCKWISE)
    store.save_level(level)
    assert store.levels() == [level]
    store.delete_level("L")
    assert store.levels() == []


def test_results(store):
    r = RoundResult(7, "Sam", "L", 3, 1, 1, 1, 0, 15, 12.5,
                    datetime(2026, 1, 1, tzinfo=timezone.utc))
    new_id = store.save_result(r)
    (saved,) = store.results(7)
    assert saved.id == new_id and saved.score == 15 and saved.played_at == r.played_at
    assert store.results(8) == [] and len(store.results()) == 1
