"""Play a simulated round in the terminal: python -m sst"""

import random

from .engine import RoundEngine
from .models import Level, Player
from .planner import plan_round
from .report import score_sheet


def main() -> None:
    rng = random.Random()
    level = Level("Demo", balls=5)
    engine = RoundEngine(Player(0, "Default Player"), level, plan_round(level, rng))
    engine.start()
    seen = 0
    while not engine.finished:
        engine.tick(0.1)
        if rng.random() < 0.02:  # a pretend player
            engine.register_goal()
        for e in engine.events[seen:]:
            if e.kind == "phase" and not engine.finished:
                print(f"ball {e.ball}  shooter {e.shooter}  window {e.window:>2}  {e.phase.value}")
        seen = len(engine.events)
    print()
    print(score_sheet(engine.result()))


if __name__ == "__main__":
    main()
