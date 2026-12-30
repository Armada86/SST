"""Runs a round as a state machine.

Nothing here sleeps or starts threads. The caller advances time with
``tick(seconds)`` and reports the goal sensor with ``register_goal()``, so a
dashboard, an animation or a test can all drive the same code.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone
from enum import Enum

from .models import MOVE_INTERVALS, Level, Player, Rotation, RoundResult, Shot

GREEN_POINTS = 10
PURPLE_POINTS = 5
OFFSIDE_PENALTY = 5  # the brochure's offside rule; at most one per ball

# Durations in seconds, taken from the old program.
FLASH_SECONDS = 3.0  # 3 colours x 48 windows x 21 ms
ADJUST_SECONDS = 0.6  # per shooter
FIRE_SECONDS = 1.5  # red lamp while the shooter fires
RELOAD_SECONDS = 0.3
ADDRESS_SECONDS = 0.1
GOAL_SECONDS = 0.6  # white lamp
MISS_SECONDS = 0.5  # red lamp
MOVE_DELAY_SECONDS = 1.0  # a moving window waits this long before it starts


class Phase(str, Enum):
    READY = "ready"
    FLASHING = "flashing"
    ADJUSTING = "adjusting"
    FIRING = "firing"
    RELOADING = "reloading"
    ADDRESSING = "addressing"
    GREEN = "green"
    PURPLE = "purple"
    GOAL = "goal"
    MISS = "miss"
    FINISHED = "finished"


LAMPS = {Phase.FIRING: "red", Phase.GREEN: "green", Phase.PURPLE: "purple",
         Phase.GOAL: "white", Phase.MISS: "red"}

_SETUP = (Phase.READY, Phase.FLASHING, Phase.ADJUSTING)
_OPEN = (Phase.GREEN, Phase.PURPLE)


def points(greens: int, purples: int, offsides: int = 0) -> int:
    total = greens * GREEN_POINTS + purples * PURPLE_POINTS
    return max(0, total - offsides * OFFSIDE_PENALTY)


@dataclass(frozen=True)
class Event:
    """Something that happened, for a screen or animation to show."""

    kind: str  # "phase", "move", "score" or "offside"
    phase: Phase
    ball: int
    shooter: int | None
    window: int | None


def move_window(window: int, rotation: Rotation) -> int:
    """Next window round the ring, staying on the same height."""
    step = {Rotation.COUNTER_CLOCKWISE: 2, Rotation.CLOCKWISE: -2}.get(rotation, 0)
    return (window - 1 + step) % 48 + 1


@dataclass
class RoundEngine:
    player: Player
    level: Level
    shots: list[Shot]
    fire_shooters: bool = True
    flashing: bool = False
    adjust: tuple[int, ...] = ()  # shooters whose angle is set before the round

    phase: Phase = field(default=Phase.READY, init=False)
    paused: bool = field(default=False, init=False)
    window: int | None = field(default=None, init=False)
    greens: int = field(default=0, init=False)
    purples: int = field(default=0, init=False)
    reds: int = field(default=0, init=False)
    offsides: int = field(default=0, init=False)
    balls_played: int = field(default=0, init=False)
    elapsed: float = field(default=0.0, init=False)
    events: list[Event] = field(default_factory=list, init=False)

    def __post_init__(self) -> None:
        if not self.shots:
            raise ValueError("A round needs at least one shot.")
        self._left = 0.0
        self._open_for = 0.0
        self._next_move = 0.0
        self._offside_ball = 0

    # -- what a screen reads -------------------------------------------------

    @property
    def shot(self) -> Shot | None:
        return self.shots[self.balls_played - 1] if self.balls_played else None

    @property
    def score(self) -> int:
        return points(self.greens, self.purples, self.offsides)

    @property
    def goals(self) -> int:
        return self.greens + self.purples

    @property
    def lamp(self) -> str:
        return LAMPS.get(self.phase, "off")

    @property
    def finished(self) -> bool:
        return self.phase is Phase.FINISHED

    # -- controls ------------------------------------------------------------

    def start(self) -> None:
        if self.phase is not Phase.READY:
            raise RuntimeError("This round has already started.")
        if self.flashing:
            self._enter(Phase.FLASHING, FLASH_SECONDS)
        else:
            self._after_flashing()

    def pause(self) -> None:
        self.paused = True

    def resume(self) -> None:
        self.paused = False

    def stop(self) -> None:
        if not self.finished:
            self.paused = False
            self._enter(Phase.FINISHED, 0)

    def register_goal(self) -> bool:
        """The goal sensor was broken. Returns True if it scored."""
        if self.paused or self.phase not in _OPEN:
            return False
        if self.phase is Phase.GREEN:
            self.greens += 1
        else:
            self.purples += 1
        self._enter(Phase.GOAL, GOAL_SECONDS)
        self._emit("score")
        return True

    def register_offside(self) -> bool:
        """The player left the circle. Counts once per ball."""
        if (self.paused or self.phase in _SETUP or self.finished
                or self._offside_ball == self.balls_played):
            return False
        self._offside_ball = self.balls_played
        self.offsides += 1
        self._emit("offside")
        return True

    def tick(self, seconds: float) -> None:
        if seconds < 0:
            raise ValueError("Time cannot go backwards.")
        while not self.paused and self.phase not in (Phase.READY, Phase.FINISHED):
            moving = self.phase in _OPEN and self.level.rotation is not Rotation.NONE
            step = min(seconds, self._left)
            if moving:
                step = min(step, max(0.0, self._next_move - self._open_for))
            if self.phase not in _SETUP:
                self.elapsed += step
            self._left -= step
            if self.phase in _OPEN:
                self._open_for += step
            seconds -= step
            if self._left <= 1e-9:
                self._advance()
            elif moving and self._open_for >= self._next_move - 1e-9:
                self.window = move_window(self.window, self.level.rotation)
                self._next_move += MOVE_INTERVALS[self.level.move_speed]
                self._emit("move")
            elif seconds <= 1e-9:
                break

    def result(self, played_at: datetime | None = None) -> RoundResult:
        if not self.finished:
            raise RuntimeError("The round is still running.")
        return RoundResult(
            player_id=self.player.id,
            player_name=self.player.name,
            level_name=self.level.name,
            balls=self.balls_played,
            greens=self.greens,
            purples=self.purples,
            reds=self.reds,
            offsides=self.offsides,
            score=self.score,
            duration_seconds=round(self.elapsed, 2),
            played_at=played_at or datetime.now(timezone.utc),
        )

    # -- transitions ---------------------------------------------------------

    def _emit(self, kind: str) -> None:
        shot = self.shot
        self.events.append(Event(kind, self.phase, self.balls_played,
                                 shot.shooter if shot else None, self.window))

    def _enter(self, phase: Phase, seconds: float) -> None:
        self.phase = phase
        self._left = seconds
        self._emit("phase")

    def _after_flashing(self) -> None:
        if self.adjust:
            self._enter(Phase.ADJUSTING, ADJUST_SECONDS * len(self.adjust))
        else:
            self._next_ball()

    def _next_ball(self) -> None:
        if self.balls_played >= len(self.shots):
            self._enter(Phase.FINISHED, 0)
            return
        self.balls_played += 1
        self.window = self.shot.window
        if self.fire_shooters:
            self._enter(Phase.FIRING, FIRE_SECONDS)
        else:
            self._enter(Phase.ADDRESSING, ADDRESS_SECONDS)

    def _open_window(self) -> None:
        self._open_for = 0.0
        self._next_move = MOVE_DELAY_SECONDS + MOVE_INTERVALS[self.level.move_speed]
        self._enter(Phase.GREEN, self.level.green_seconds)

    def _miss(self) -> None:
        self.reds += 1
        self._enter(Phase.MISS, MISS_SECONDS)
        self._emit("score")

    def _advance(self) -> None:
        if self.phase is Phase.FLASHING:
            self._after_flashing()
        elif self.phase is Phase.ADJUSTING:
            self._next_ball()
        elif self.phase is Phase.FIRING:
            self._enter(Phase.RELOADING, RELOAD_SECONDS)
        elif self.phase is Phase.RELOADING:
            self._enter(Phase.ADDRESSING, ADDRESS_SECONDS)
        elif self.phase is Phase.ADDRESSING:
            self._open_window()
        elif self.phase is Phase.GREEN:
            self._enter(Phase.PURPLE, self.level.purple_seconds)
        elif self.phase is Phase.PURPLE:
            self._miss()
        else:  # GOAL or MISS
            self._next_ball()
