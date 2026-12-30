"""Data the machine works with: players, levels, shots and results."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from enum import Enum

SHOOTERS = tuple(range(1, 9))  # odd shooters are low, even shooters are high
WINDOWS = tuple(range(1, 49))  # 24 positions round the ring; odd = low, even = high

# Seconds between window moves, keyed by the old program's speed setting.
MOVE_INTERVALS = {1: 0.5, 2: 1.0, 3: 2.0, 4: 0.75}


class Selector(str, Enum):
    HIGH = "hi"
    LOW = "lo"
    MIX = "mix"
    SPECIFIC = "sp"


class Rotation(str, Enum):
    NONE = "none"
    CLOCKWISE = "cw"
    COUNTER_CLOCKWISE = "ccw"


@dataclass(frozen=True)
class Level:
    name: str
    balls: int = 10
    green_seconds: int = 3
    purple_seconds: int = 3
    seconds_between_balls: int = 0  # saved by the old program but never used
    shooter_selector: Selector = Selector.MIX
    window_selector: Selector = Selector.MIX
    shooters: tuple[int, ...] = ()  # used when shooter_selector is SPECIFIC
    windows: tuple[int, ...] = ()  # used when window_selector is SPECIFIC
    high_angle: int = 5  # 0-7, the range of the old settings sliders
    high_speed: int = 2  # 1-4, the motor speed steps
    low_angle: int = 2
    low_speed: int = 2
    rotation: Rotation = Rotation.NONE
    move_speed: int = 2  # key into MOVE_INTERVALS

    def __post_init__(self) -> None:
        if not self.name.strip():
            raise ValueError("A level needs a name.")
        if self.balls < 1:
            raise ValueError("A level needs at least one ball.")
        if self.green_seconds < 0 or self.purple_seconds < 0:
            raise ValueError("Green and purple times cannot be negative.")
        if not all(0 <= a <= 7 for a in (self.high_angle, self.low_angle)):
            raise ValueError("Angles must be from 0 to 7.")
        if not all(1 <= s <= 4 for s in (self.high_speed, self.low_speed)):
            raise ValueError("Speeds must be from 1 to 4.")
        if self.move_speed not in MOVE_INTERVALS:
            raise ValueError("Window move speed must be 1, 2, 3 or 4.")
        if not set(self.shooters) <= set(SHOOTERS):
            raise ValueError("Shooters must be from 1 to 8.")
        if not set(self.windows) <= set(WINDOWS):
            raise ValueError("Windows must be from 1 to 48.")
        if self.shooter_selector is Selector.SPECIFIC and not self.shooters:
            raise ValueError("No shooters selected.")
        if self.window_selector is Selector.SPECIFIC and not self.windows:
            raise ValueError("No windows selected.")


@dataclass(frozen=True)
class Player:
    id: int
    name: str
    mobile: str = ""
    birth_date: date | None = None
    photo: bytes | None = None


@dataclass(frozen=True)
class Shot:
    ball: int
    shooter: int
    window: int
    speed: int
    angle: int


@dataclass(frozen=True)
class RoundResult:
    player_id: int
    player_name: str
    level_name: str
    balls: int
    greens: int
    purples: int
    reds: int
    offsides: int
    score: int
    duration_seconds: float
    played_at: datetime
    id: int | None = None

    @property
    def goals(self) -> int:
        return self.greens + self.purples
