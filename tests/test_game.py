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


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_faster_passes_travel_further():
    script = """
    const { passSpot } = require(process.argv[1]);
    console.log(JSON.stringify([1, 2, 3, 4].map((speed) =>
      Array.from({ length: 4000 }, () => passSpot(speed)))));
    """
    done = subprocess.run(["node", "-e", script, str(ENGINE_JS)], capture_output=True,
                          text=True, check=True)
    spots = json.loads(done.stdout)
    means = [sum(s["along"] for s in speed) / len(speed) for speed in spots]
    assert means == sorted(means, reverse=True)  # each step goes further from the shooter

    def gets_out(spot):
        """Ends outside the circle without touching a player left in the middle.
        Lengths are in circle radii; the shooter is 1 / 0.326 of them away."""
        x, y = 1 / 0.326, 0.0
        dx, dy = spot["along"] - x, spot["across"] - y
        t = max(0.0, min(1.0, -(x * dx + y * dy) / (dx * dx + dy * dy)))
        trapped = (x + t * dx) ** 2 + (y + t * dy) ** 2 <= 0.2 ** 2  # the player's reach
        return not trapped and spot["along"] ** 2 + spot["across"] ** 2 > 1

    out = [sum(map(gets_out, speed)) / len(speed) for speed in spots]
    assert out[:3] == [0, 0, 0]
    assert 0.4 < out[3] < 0.65


@pytest.mark.skipif(not shutil.which("node"), reason="needs node")
def test_conveyor_fills_only_towers_that_are_not_full():
    script = ENGINE_JS.with_name("conveyor.js").read_text() + """
    let seed = 3;
    const c = createConveyor(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const run = (seconds) => { for (let t = 0; t < seconds; t += 0.05) c.update(0.05); };
    run(90);
    const filled = [...c.stock], waiting = c.balls.length;
    run(30);
    const settled = c.balls.length;
    c.fire(3); c.fire(4);
    const after = [...c.stock];
    run(60);
    c.drop(1.0, 2.3);
    const falling = c.balls.at(-1).state;
    run(3);
    console.log(JSON.stringify({filled, waiting, settled, after, again: c.stock, falling,
                                states: [...new Set(c.balls.map((b) => b.state))]}));
    """
    out = subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True)
    got = json.loads(out.stdout)
    assert got["filled"] == got["again"] == [5, 5, 5, 5]
    assert got["waiting"] == got["settled"] == 30 - (3 + 1 + 4 + 2)
    assert got["after"] == [5, 3, 5, 5]
    assert got["falling"] == "drop" and got["states"] == ["belt"]


@pytest.mark.skipif(not shutil.which("node"), reason="needs Node.js")
def test_the_players_feet_do_not_slide_and_the_legs_keep_their_length():
    script = (ENGINE_JS.with_name("legs.js").read_text() + """
    const out = { slip: 0, bone: 0, contact: null };
    for (const side of [0, 1]) {
      let held = null;
      for (let body = 0; body < 3; body += 0.01) {  // walking forwards at full pace
        const stride = (body / CYCLE) * Math.PI * 2, leg = legPose({ run: 1, stride, kick: 1 }).legs[side];
        for (const [a, b] of [[leg.hip, leg.knee], [leg.knee, leg.foot]]) {
          out.bone = Math.max(out.bone, Math.abs(Math.hypot(b[0] - a[0], b[1] - a[1]) - 0.43));
        }
        const down = leg.foot[1] < 0.0901;
        if (down && held !== null) out.slip = Math.max(out.slip, Math.abs(body + leg.foot[0] - held));
        held = down ? (held ?? body + leg.foot[0]) : null;
      }
    }
    out.contact = legPose({ run: 0, stride: 0, kick: CONTACT }).legs[1].foot;
    console.log(JSON.stringify(out));""")
    out = json.loads(subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout)
    assert out["slip"] < 0.02 and out["bone"] < 1e-9
    assert out["contact"] == pytest.approx([0.14, 0.12])  # the foot reaches the ball
