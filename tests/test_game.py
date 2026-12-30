import json
import random
import shutil
import subprocess
from pathlib import Path

import pytest

from sst.engine import RoundEngine
from sst.game import result_from_report, round_config
from sst.models import Level, Player, Rotation
from sst.planner import plan_round

ENGINE_JS = Path(__file__).parent.parent / "sst" / "web" / "engine.js"
RUNNER = """
const { createEngine } = require(process.argv[1]);
const { config, actions } = JSON.parse(require("fs").readFileSync(0, "utf8"));
const e = createEngine(config);
e.start();
for (const [name, value] of actions) e[name](value);
console.log(JSON.stringify([e.phase, e.ball, e.window, e.greens, e.purples, e.reds,
  e.offsides, e.score(), e.elapsed.toFixed(6), e.events.length]));
"""
PY_NAMES = {"tick": "tick", "registerGoal": "register_goal",
            "registerOffside": "register_offside"}


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
@pytest.mark.parametrize("seed", range(25))
def test_browser_engine_matches_python(seed):
    rng = random.Random(seed)
    level = Level("t", balls=6, green_seconds=rng.randint(0, 3), purple_seconds=rng.randint(1, 3),
                  rotation=rng.choice(list(Rotation)), move_speed=rng.randint(1, 4))
    shots = plan_round(level, rng)
    fire, flashing = rng.random() < 0.7, rng.random() < 0.3
    actions = []
    for _ in range(rng.randint(20, 300)):
        name = rng.choices(list(PY_NAMES), weights=(20, 2, 1))[0]
        actions.append([name, round(rng.uniform(0, 0.4), 3) if name == "tick" else None])

    py = RoundEngine(Player(1, "P"), level, shots, fire_shooters=fire, flashing=flashing)
    py.start()
    for name, value in actions:
        getattr(py, PY_NAMES[name])(*([] if value is None else [value]))

    config = round_config(level, shots, fire_shooters=fire, flashing=flashing)
    js = json.loads(subprocess.run(
        ["node", "-e", RUNNER, str(ENGINE_JS)], check=True, capture_output=True, text=True,
        input=json.dumps({"config": config, "actions": actions})).stdout)
    assert js == [py.phase.value, py.balls_played, py.window, py.greens, py.purples, py.reds,
                  py.offsides, py.score, f"{py.elapsed:.6f}", len(py.events)]


def test_report_is_scored_in_python():
    r = result_from_report(Player(1, "P"), Level("t"), 4, {
        "outcomes": ["green", "purple", "miss", "stopped"], "offsides": 1, "duration": 9.5,
        "score": 999})
    assert (r.balls, r.greens, r.purples, r.reds, r.offsides, r.score) == (4, 1, 1, 1, 1, 10)


@pytest.mark.parametrize("report", [
    {"outcomes": ["green"] * 3, "offsides": 0, "duration": 1},
    {"outcomes": ["cheat"], "offsides": 0, "duration": 1},
    {"outcomes": ["green"], "offsides": 5, "duration": 1},
])
def test_bad_report_is_refused(report):
    with pytest.raises(ValueError):
        result_from_report(Player(1, "P"), Level("t"), 2, report)
