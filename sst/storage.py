"""Players, levels and results in PostgreSQL (Neon).

The connection string comes from the caller or the DATABASE_URL variable.
Never write it into the code.
"""

from __future__ import annotations

import os
from dataclasses import asdict
from pathlib import Path

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .models import Level, Player, Rotation, RoundResult, Selector

_RESULT_COLUMNS = ("player_id", "player_name", "level_name", "balls", "greens",
                   "purples", "reds", "offsides", "score", "duration_seconds", "played_at")


def _level(name: str, settings: dict) -> Level:
    s = dict(settings)
    s["shooter_selector"] = Selector(s["shooter_selector"])
    s["window_selector"] = Selector(s["window_selector"])
    s["rotation"] = Rotation(s["rotation"])
    s["shooters"] = tuple(s["shooters"])
    s["windows"] = tuple(s["windows"])
    return Level(name=name, **s)


class Store:
    def __init__(self, url: str | None = None):
        self.url = url or os.environ.get("DATABASE_URL")
        if not self.url:
            raise RuntimeError("Set DATABASE_URL to your Neon connection string.")

    def _run(self, sql: str, params=None) -> list[dict]:
        # One short connection per call: Neon suspends idle databases.
        with psycopg.connect(self.url, row_factory=dict_row) as con:
            cur = con.execute(sql, params)
            return cur.fetchall() if cur.description else []

    def create_tables(self) -> None:
        self._run(Path(__file__).with_name("schema.sql").read_text())

    # -- players -------------------------------------------------------------

    def save_player(self, p: Player) -> None:
        self._run(
            "INSERT INTO players (id, name, mobile, birth_date, photo) "
            "VALUES (%s, %s, %s, %s, %s) ON CONFLICT (id) DO UPDATE SET "
            "name = EXCLUDED.name, mobile = EXCLUDED.mobile, "
            "birth_date = EXCLUDED.birth_date, photo = EXCLUDED.photo",
            (p.id, p.name, p.mobile, p.birth_date, p.photo),
        )

    def players(self, search: str = "") -> list[Player]:
        """All players, or those matching an ID, part of a name or a mobile."""
        rows = self._run(
            "SELECT id, name, mobile, birth_date, photo FROM players "
            "WHERE %(q)s = '' OR id::text = %(q)s OR mobile = %(q)s "
            "OR strpos(lower(name), lower(%(q)s)) > 0 ORDER BY name, id",
            {"q": search.strip()},
        )
        return [Player(**row) for row in rows]

    def delete_player(self, player_id: int) -> None:
        self._run("DELETE FROM players WHERE id = %s", (player_id,))

    # -- levels --------------------------------------------------------------

    def save_level(self, level: Level) -> None:
        settings = asdict(level)
        name = settings.pop("name")
        self._run(
            "INSERT INTO levels (name, settings) VALUES (%s, %s) "
            "ON CONFLICT (name) DO UPDATE SET settings = EXCLUDED.settings",
            (name, Jsonb(settings)),
        )

    def levels(self) -> list[Level]:
        rows = self._run("SELECT name, settings FROM levels ORDER BY name")
        return [_level(row["name"], row["settings"]) for row in rows]

    def delete_level(self, name: str) -> None:
        self._run("DELETE FROM levels WHERE name = %s", (name,))

    # -- results -------------------------------------------------------------

    def save_result(self, result: RoundResult) -> int:
        columns = ", ".join(_RESULT_COLUMNS)
        marks = ", ".join(["%s"] * len(_RESULT_COLUMNS))
        row = self._run(
            f"INSERT INTO results ({columns}) VALUES ({marks}) RETURNING id",
            [getattr(result, c) for c in _RESULT_COLUMNS],
        )
        return row[0]["id"]

    def results(self, player_id: int | None = None) -> list[RoundResult]:
        rows = self._run(
            "SELECT * FROM results WHERE %(p)s::integer IS NULL OR player_id = %(p)s "
            "ORDER BY played_at DESC, id DESC",
            {"p": player_id},
        )
        return [RoundResult(**row) for row in rows]
