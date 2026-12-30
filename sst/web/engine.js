// The same round state machine as sst/engine.py. tests/test_game.py runs both
// with the same input and compares them: change them together.
function createEngine(cfg) {
  const SETUP = ["ready", "flashing"], OPEN = ["green", "purple"];
  const s = cfg.seconds;
  const e = {
    phase: "ready", paused: false, window: null, ball: 0, elapsed: 0,
    greens: 0, purples: 0, reds: 0, offsides: 0, outcomes: [], events: [],
  };
  let left = 0, openFor = 0, nextMove = 0, offsideBall = 0;

  const emit = (kind) => e.events.push({ kind, phase: e.phase, ball: e.ball, window: e.window });
  const enter = (phase, seconds) => { e.phase = phase; left = seconds; emit("phase"); };

  function nextBall() {
    if (e.ball >= cfg.shots.length) return enter("finished", 0);
    e.ball += 1;
    e.window = cfg.shots[e.ball - 1].window;
    if (cfg.fireShooters) enter("firing", s.firing);
    else enter("addressing", s.addressing);
  }

  function score(kind) {
    e.outcomes[e.ball - 1] = kind;
    if (kind === "miss") { e.reds += 1; enter("miss", s.miss); }
    else { e[kind + "s"] += 1; enter("goal", s.goal); }
    emit("score");
  }

  function advance() {
    switch (e.phase) {
      case "flashing": return nextBall();
      case "firing": return enter("reloading", s.reloading);
      case "reloading": return enter("addressing", s.addressing);
      case "addressing":
        openFor = 0;
        nextMove = s.moveDelay + cfg.moveInterval;
        return enter("green", cfg.greenSeconds);
      case "green": return enter("purple", cfg.purpleSeconds);
      case "purple": return score("miss");
      default: return nextBall();
    }
  }

  e.start = () => { if (cfg.flashing) enter("flashing", s.flashing); else nextBall(); };
  e.stop = () => {
    if (e.phase === "finished") return;
    if (e.ball && !e.outcomes[e.ball - 1]) e.outcomes[e.ball - 1] = "stopped";
    e.paused = false;
    enter("finished", 0);
  };
  e.registerGoal = () => {
    if (e.paused || !OPEN.includes(e.phase)) return false;
    score(e.phase);
    return true;
  };
  e.registerOffside = () => {
    if (e.paused || SETUP.includes(e.phase) || e.phase === "finished" || offsideBall === e.ball) return false;
    offsideBall = e.ball;
    e.offsides += 1;
    emit("offside");
    return true;
  };
  e.score = () => Math.max(0, e.greens * cfg.points.green + e.purples * cfg.points.purple
                              - e.offsides * cfg.points.offside);
  e.tick = (seconds) => {
    while (!e.paused && e.phase !== "ready" && e.phase !== "finished") {
      const moving = OPEN.includes(e.phase) && cfg.step !== 0;
      let step = Math.min(seconds, left);
      if (moving) step = Math.min(step, Math.max(0, nextMove - openFor));
      if (!SETUP.includes(e.phase)) e.elapsed += step;
      left -= step;
      if (OPEN.includes(e.phase)) openFor += step;
      seconds -= step;
      if (left <= 1e-9) advance();
      else if (moving && openFor >= nextMove - 1e-9) {
        e.window = (((e.window - 1 + cfg.step) % 48) + 48) % 48 + 1;
        nextMove += cfg.moveInterval;
        emit("move");
      } else if (seconds <= 1e-9) break;
    }
  };
  return e;
}
// Where a pass comes to rest: the faster the ball, the further it travels. In
// circle radii from the centre, `along` is positive short of the centre (on the
// shooter's side) and negative past it; `across` is the drift to either side.
// Only the fastest passes can leave the circle. They also drift more, so about
// half get past a player who stays in the middle instead of stepping across.
const PASS_REACH = { 1: 0.75, 2: 0.2, 3: -0.4, 4: -1.0 };
const PASS_DRIFT = { 1: 0.25, 2: 0.25, 3: 0.25, 4: 0.7 };
function passSpot(speed, random = Math.random) {
  return { along: PASS_REACH[speed] + (random() - 0.5) * 0.3, across: (random() - 0.5) * 2 * PASS_DRIFT[speed] };
}
if (typeof module !== "undefined") module.exports = { createEngine, passSpot };
