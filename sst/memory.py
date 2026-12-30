"""Same interface as Store, kept in memory. Used when no database is set."""

from dataclasses import replace

from .models import Level, Player, RoundResult


class MemoryStore:
    def __init__(self):
        self._players: dict[int, Player] = {}
        self._levels: dict[str, Level] = {}
        self._results: list[RoundResult] = []

    def create_tables(self) -> None:
        pass

    def save_player(self, p: Player) -> None:
        self._players[p.id] = p

    def players(self, search: str = "") -> list[Player]:
        q = search.strip().lower()
        found = [p for p in self._players.values()
                 if not q or q == str(p.id) or q == p.mobile.lower() or q in p.name.lower()]
        return sorted(found, key=lambda p: (p.name, p.id))

    def delete_player(self, player_id: int) -> None:
        self._players.pop(player_id, None)

    def save_level(self, level: Level) -> None:
        self._levels[level.name] = level

    def levels(self) -> list[Level]:
        return [self._levels[n] for n in sorted(self._levels)]

    def delete_level(self, name: str) -> None:
        self._levels.pop(name, None)

    def save_result(self, result: RoundResult) -> int:
        new_id = len(self._results) + 1
        self._results.append(replace(result, id=new_id))
        return new_id

    def results(self, player_id: int | None = None) -> list[RoundResult]:
        return [r for r in reversed(self._results)
                if player_id is None or r.player_id == player_id]
