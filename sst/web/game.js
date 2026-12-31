// Top view of the pitch. 28 wall columns: every 7th is a shooting tower, the
// rest are windows. Inner ring = low, outer ring = high.
const SIZE = 800, MID = SIZE / 2;
const PITCH = 290, RING = 50, CIRCLE = PITCH * 0.326;  // as on the real pitch
const COLUMN = (Math.PI * 2) / 28;
const REACH = CIRCLE * 0.2, WALK = CIRCLE * 2.2, KICK_SECONDS = 0.45;
const WINDUP = 0.13;  // the ball leaves when the swinging foot reaches it
const PASS_SECONDS = { 1: 2.2, 2: 1.8, 3: 1.4, 4: 1.1 };
const COLOURS = { green: "#22e04a", purple: "#b04cff", red: "#ff3b30", white: "#ffffff" };
const MAP = { x: 712, y: 88, scale: 0.2 };  // the small top view inside the 3D view
const BALL_REST = 0.13, STICK = 55;  // joystick travel in CSS pixels
const halfView = () => Math.atan(VIEW.width / 2 / VIEW.focal);

const angleOf = (column) => -Math.PI / 2 - column * COLUMN;
const polar = (r, a) => ({ x: MID + r * Math.cos(a), y: MID + r * Math.sin(a) });
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function windowCell(n) {
  const i = Math.floor((n - 1) / 2);            // 0..23 round the ring
  return { column: Math.floor(i / 6) * 7 + (i % 6) + 1, high: n % 2 === 0 };
}
function shooterCell(n) {
  return { column: Math.floor((n - 1) / 2) * 7, high: n % 2 === 0 };
}
function cellCentre({ column, high }) {
  return polar(PITCH + RING * (high ? 1.5 : 0.5), angleOf(column));
}
// What was clicked: {window: n}, or null for the pitch.
function hit(x, y) {
  const r = Math.hypot(x - MID, y - MID);
  if (r < PITCH || r > PITCH + 2 * RING) return null;
  const turn = -(Math.atan2(y - MID, x - MID) + Math.PI / 2) / COLUMN;
  const column = ((Math.round(turn) % 28) + 28) % 28;
  if (column % 7 === 0) return { tower: true };
  const i = Math.floor(column / 7) * 6 + (column % 7) - 1;
  return { window: i * 2 + (r > PITCH + RING ? 2 : 1) };
}

function cellPath(ctx, { column, high }, inset = 0) {
  const a = angleOf(column), r0 = PITCH + (high ? RING : 0) + inset;
  const r1 = PITCH + (high ? 2 * RING : RING) - inset, half = COLUMN / 2 - inset / r0;
  ctx.beginPath();
  ctx.arc(MID, MID, r1, a - half, a + half);
  ctx.arc(MID, MID, r0, a + half, a - half, true);
  ctx.closePath();
}

function createGame(root, data, send) {
  const cfg = data.config;
  const $ = (name) => root.querySelector(`[data-f="${name}"]`);
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const engine = createEngine(cfg);
  const belt = createConveyor();
  const view3d = createView3D(ctx);
  // The richer view needs WebGL; without it the flat drawing is used.
  // A fresh canvas each round: a released graphics context cannot be reused.
  const oldCanvas = root.querySelector("canvas.gl"), glCanvas = oldCanvas.cloneNode();
  oldCanvas.replaceWith(glCanvas);
  let gl = null, high = localStorage.getItem("sst-quality") !== "low", slow = 0, frames = 0;
  try {
    gl = createViewGL(glCanvas);
    gl.setQuality(high);
  } catch (error) {
    console.warn("3D graphics unavailable, using the simple view:", error);
  }
  const dropGl = () => { gl = null; glCanvas.hidden = true; $("quality").hidden = true; };
  if (!gl) dropGl();
  glCanvas.addEventListener("webglcontextlost", dropGl);
  let is3d = true, yaw = -Math.PI / 2, yawGoal = null, press = null;
  const touch = window.matchMedia("(pointer: coarse)").matches;
  let full = false, turned = false, stick = null;
  const keys = new Set();
  const player = { x: MID, y: MID, goal: null, face: -Math.PI / 2 };
  // How the body is moving: where in the step, how hard (0 standing, 1 running)
  // and how far through a kick (1 = not kicking).
  const pose = { stride: 0, run: 0, kick: 1 };
  // What the screen shows on top of the play: pop-ups, the countdown and a burst.
  let pops = [], goals = 0, phaseAt = 0, shatter = null;
  const pop = (text, colour, size = 76) => pops.push({ text, colour, size, at: clock });
  let ball = null, seen = 0, frame = 0, last = null, sent = false, muted = false;
  let note = "", noteFor = 0, flash = 0, clock = 0, audio = null;
  let intro = null;  // seconds into the opening animation, or null when over
  let finale = null;  // seconds into the end-of-round film, or null before it

  const say = (text, seconds = 1.5) => { note = text; noteFor = seconds; };

  function beep(freq, seconds, type = "square") {
    if (muted || !audio) return;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.05, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + seconds);
  }

  function newBall() {
    const shot = cfg.shots[engine.ball - 1];
    if (!cfg.fireShooters) {
      ball = { x: player.x, y: player.y, held: true };
      return;
    }
    const cell = shooterCell(shot.shooter);
    const from = polar(PITCH, angleOf(cell.column));
    // Speed decides how far it goes. A fast one can run past the circle, so the
    // player must choose between the ball and an offside.
    const spot = passSpot(shot.speed), towards = angleOf(cell.column);
    const line = polar(spot.along * CIRCLE, towards);
    const to = { x: line.x - spot.across * CIRCLE * Math.sin(towards),
                 y: line.y + spot.across * CIRCLE * Math.cos(towards) };
    ball = { x: from.x, y: from.y, from, to, t: 0,
             time: PASS_SECONDS[shot.speed], high: cell.high };
    yawGoal = Math.atan2(from.y - player.y, from.x - player.x);  // face the pass
  }

  function handleEvents() {
    for (; seen < engine.events.length; seen++) {
      const ev = engine.events[seen];
      if (ev.kind === "offside") {
        say("OFFSIDE"); beep(160, 0.4); flash = 0.4;
        pop(`-${cfg.points.offside}`, "#ff9f1a");
      }
      if (ev.kind !== "phase") continue;
      phaseAt = clock;
      if (ev.phase === "firing") {
        newBall();
        const shot = cfg.shots[ev.ball - 1];
        belt.fire(shot.shooter);
        say(`Ball ${ev.ball} from shooter ${shot.shooter}, speed ${shot.speed}`, 2.5);
        beep(720, 0.5);
      }
      if (ev.phase === "addressing" && !cfg.fireShooters) newBall();
      if (ev.phase === "goal") {
        const kind = engine.outcomes[engine.ball - 1];
        noteFor = 0; beep(1040, 0.35, "triangle");
        pop(`+${cfg.points[kind]}`, COLOURS[kind]);
        if (++goals > 1) pop(`${goals} IN A ROW`, "#ffd21a", 38);
        const cell = windowCell(ev.window);
        shatter = { column: cell.column, high: cell.high, colour: COLOURS[kind], at: clock };
      }
      if (ev.phase === "miss") { say("Missed"); beep(220, 0.3, "sawtooth"); goals = 0; }
      if (ev.phase === "finished") {
        finish();
        // Only a round played to its last ball ends with the film. The short
        // wait lets the last ball and its points be seen.
        const played = engine.outcomes.length === cfg.shots.length && !engine.outcomes.includes("stopped");
        if (played && full) finale = -1.2;
      }
    }
  }

  function finish() {
    say(`Round over: ${engine.score()} points`, Infinity);
    if (!sent && engine.outcomes.length) {
      sent = true;
      reported.add(data.roundId);
      send({ roundId: data.roundId, outcomes: engine.outcomes,
             offsides: engine.offsides, duration: engine.elapsed });
    }
  }

  function startFinale() {
    root.classList.add("finale");
    note = ""; pops = []; stick = null; keys.clear();
    $("final").textContent = engine.score();
    $("breakdown").innerHTML = `Green ${engine.greens} &middot; Purple ${engine.purples}<br>` +
                               `Missed ${engine.reds} &middot; Offside ${engine.offsides}`;
    [523, 659, 784, 1047].forEach((freq, i) => setTimeout(() => beep(freq, i < 3 ? 0.18 : 0.6, "triangle"), i * 140));
  }

  function turn(dt) {
    const by = (keys.has("turnRight") ? 1 : 0) - (keys.has("turnLeft") ? 1 : 0);
    if (by) { yaw += by * 2.4 * dt; yawGoal = null; return; }
    if (yawGoal === null) return;
    const left = Math.atan2(Math.sin(yawGoal - yaw), Math.cos(yawGoal - yaw));
    const step = Math.sign(left) * Math.min(Math.abs(left), 4 * dt);
    yaw += step;
    if (Math.abs(left - step) < 0.001) yawGoal = null;
  }

  function movePlayer(dt) {
    let dx = (keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0);
    let dy = (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0);
    let push = 1;  // the joystick can also walk slowly
    if (stick && (stick.x || stick.y)) {
      [dx, dy] = [stick.x, stick.y];
      push = Math.min(1, Math.hypot(dx, dy));
    }
    if (is3d && (dx || dy)) {  // arrows follow the way the camera looks
      const c = Math.cos(yaw + Math.PI / 2), sn = Math.sin(yaw + Math.PI / 2);
      [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c];
    }
    let step = WALK * dt * push;
    if (dx || dy) player.goal = null;
    else if (player.goal) {
      dx = player.goal.x - player.x;
      dy = player.goal.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d <= step) { step = d; player.goal = null; }
    }
    const len = Math.hypot(dx, dy);
    if (!len) return;
    player.face = Math.atan2(dy, dx);
    player.x += (dx / len) * step;
    player.y += (dy / len) * step;
    const r = Math.hypot(player.x - MID, player.y - MID), limit = PITCH - 14;
    if (r > limit) {
      player.x = MID + ((player.x - MID) * limit) / r;
      player.y = MID + ((player.y - MID) * limit) / r;
    }
  }

  // Legs and arms follow the ground actually covered, so they never slide.
  function animate(dt, from) {
    const covered = dist(player, from);
    const pace = dt ? Math.min(1, covered / (WALK * dt)) : 0;
    pose.run += (pace - pose.run) * Math.min(1, dt * 12);
    pose.stride += (covered / METRE() / CYCLE) * Math.PI * 2;
    pose.kick = Math.min(1, pose.kick + dt / SWING_SECONDS);
  }

  function moveBall(dt) {
    if (!ball) return;
    if (ball.kick) {
      const k = ball.kick;
      if (k.done) return;
      if (k.wait > 0) return void (k.wait -= dt);
      k.t = Math.min(1, k.t + dt / (KICK_SECONDS - WINDUP));
      ball.x = k.from.x + (k.to.x - k.from.x) * k.t;
      ball.y = k.from.y + (k.to.y - k.from.y) * k.t;
      if (k.t === 1) {
        k.done = true;
        // Through the window and down onto the conveyor behind it.
        const cell = windowCell(k.window), [h0, h1] = LEVELS[cell.high ? "high" : "low"];
        belt.drop(angleOf(cell.column), (h0 + h1) / 2);
        if (engine.window === k.window) engine.registerGoal();
      }
      return;
    }
    if (!ball.held && ball.t < 1) {
      ball.t = Math.min(1, ball.t + dt / ball.time);
      const eased = 1 - (1 - ball.t) ** 2;
      ball.x = ball.from.x + (ball.to.x - ball.from.x) * eased;
      ball.y = ball.from.y + (ball.to.y - ball.from.y) * eased;
    }
    if (!ball.held && dist(ball, player) <= REACH) ball.held = true;
    if (ball.held) {
      ball.x = player.x + Math.cos(player.face) * 14;
      ball.y = player.y + Math.sin(player.face) * 14;
    }
  }

  function kick(window) {
    if (engine.paused || engine.phase === "ready" || engine.phase === "finished" || !ball || ball.kick) return;
    if (!ball.held) return say("Get the ball first");
    const to = cellCentre(windowCell(window));
    ball.held = false;
    player.face = Math.atan2(to.y - player.y, to.x - player.x);
    // It sits in front of the right foot until the swing gets there.
    const c = Math.cos(player.face), s = Math.sin(player.face);
    [ball.x, ball.y] = [player.x + c * 16 - s * 4, player.y + s * 16 + c * 4];
    ball.kick = { from: { x: ball.x, y: ball.y }, to, t: 0, wait: WINDUP, window };
    player.goal = null;
    pose.kick = 0;
    yawGoal = player.face;
    beep(330, 0.08);
  }

  function circle(x, y, r, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function frameCell(cell, colour) {
    ctx.save();
    ctx.shadowColor = colour;
    ctx.shadowBlur = 22;
    cellPath(ctx, cell, 3);
    ctx.strokeStyle = colour;
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = colour;
    ctx.fill();
    ctx.restore();
  }

  // The wall cells that are lit right now.
  function litCells() {
    const phase = engine.phase;
    if (phase === "firing") return [{ cell: shooterCell(cfg.shots[engine.ball - 1].shooter), colour: COLOURS.red }];
    if (phase === "flashing") {
      // Groups of lights chase round the ring, so some are in view wherever you look.
      const step = Math.floor(clock * 16);
      const colour = [COLOURS.red, COLOURS.green, COLOURS.purple][Math.floor(clock) % 3];
      const lights = [];
      for (let n = 0; n < 48; n++) {
        if ((n + step) % 12 < 4) lights.push({ cell: windowCell(n + 1), colour });
      }
      return lights;
    }
    const colour = { green: COLOURS.green, purple: COLOURS.purple, goal: COLOURS.white, miss: COLOURS.red }[phase];
    return colour ? [{ cell: windowCell(engine.window), colour }] : [];
  }

  const isOutside = () => dist(player, { x: MID, y: MID }) > CIRCLE;

  function drawTop(small) {
    circle(MID, MID, PITCH + 2 * RING + 4, "#10251a");
    circle(MID, MID, PITCH, "#2f8f3a");
    circle(MID, MID, CIRCLE, null, "#eef6ee", 4);
    circle(MID, MID, 4, "#eef6ee");

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 13px system-ui, sans-serif";
    for (let n = 1; n <= 48; n++) {
      const cell = windowCell(n), c = cellCentre(cell);
      cellPath(ctx, cell, 1);
      ctx.fillStyle = cell.high ? "#1b3b2a" : "#23492f";
      ctx.fill();
      ctx.strokeStyle = "#e8eee8";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = "#9fb8a6";
      if (!small) ctx.fillText(n, c.x, c.y);
    }
    for (let n = 1; n <= 8; n++) {
      const cell = shooterCell(n), c = cellCentre(cell);
      cellPath(ctx, cell, 1);
      ctx.fillStyle = "#e9ecef";
      ctx.fill();
      ctx.fillStyle = "#c8481f";
      if (!small) ctx.fillText("S" + n, c.x, c.y);
    }
    for (const { cell, colour } of litCells()) frameCell(cell, colour);

    const size = small ? 2 : 1;
    circle(player.x, player.y, 15 * size, isOutside() ? "#ff9f1a" : "#f4f4f4", "#14212b", 3);
    circle(player.x + Math.cos(player.face) * 8 * size, player.y + Math.sin(player.face) * 8 * size, 4 * size, "#14212b");

    if (ball) {
      // A high ball looks bigger in the middle of its flight.
      const t = ball.kick ? ball.kick.t : ball.held ? 1 : ball.t;
      const high = ball.kick ? windowCell(ball.kick.window).high : ball.high;
      const r = (9 + (high ? 6 : 1) * Math.sin(Math.PI * t)) * size;
      drawSoccerBall(ctx, ball.x, ball.y, r * 1.15, (ball.x + ball.y) / 25);
    }
  }

  function ballHeight() {
    const k = ball.kick;
    if (k) {
      if (k.done) return BALL_REST;
      const high = windowCell(k.window).high, [h0, h1] = LEVELS[high ? "high" : "low"];
      return BALL_REST + ((h0 + h1) / 2 - BALL_REST) * k.t + Math.sin(Math.PI * k.t) * (high ? 0.6 : 0.25);
    }
    if (ball.held || !ball.from) return BALL_REST;
    const from = SHOOTER_HEIGHT[ball.high ? "high" : "low"];
    return from + (BALL_REST - from) * ball.t + Math.sin(Math.PI * ball.t) * 0.35;
  }

  // Arrow at the edge when the lit cell is out of sight.
  function offScreen() {
    const lit = litCells()[0];
    if (!lit || engine.phase === "flashing") return null;
    const by = view3d.bearing(lit.cell, yaw);
    return Math.abs(by) > halfView() ? { side: Math.sign(by), by, colour: lit.colour } : null;
  }

  function draw() {
    // Full screen takes the shape of the phone; otherwise the shape is fixed.
    const height = is3d ? VIEW.height : SIZE;
    const stage = canvas.parentElement;
    const aspect = full && stage.clientHeight ? stage.clientWidth / stage.clientHeight : SIZE / height;
    const width = Math.round(height * aspect);
    if (canvas.height !== height) canvas.height = height;
    if (canvas.width !== width) canvas.width = width;
    VIEW.width = is3d ? width : SIZE;
    MAP.x = width - 88;
    ctx.clearRect(0, 0, width, height);
    if (gl) glCanvas.hidden = !is3d;
    if (intro !== null && gl) return drawOpening(width, height);
    if (intro !== null) endIntro();  // no 3D graphics: nothing to show
    if (finale !== null && finale >= 0 && gl) {
      glCanvas.hidden = false;
      return gl.drawFinale(finale, width, belt, player, engine.score() > 0);
    }
    if (is3d) {
      const scene = ball && !ball.kick?.done && { x: ball.x, y: ball.y, h: ballHeight(), held: ball.held };
      if (scene?.held) {  // at the player's right foot, where it can be seen
        // Dribbling: each touch of the right foot pushes it a little ahead.
        const touched = (1 - Math.cos(pose.stride)) / 2 * pose.run;
        scene.x = player.x - Math.sin(yaw) * 16 + Math.cos(player.face) * 22 * touched;
        scene.y = player.y + Math.cos(yaw) * 16 + Math.sin(player.face) * 22 * touched;
        scene.h += 0.07 * Math.sin(touched * Math.PI);
      }
      const view = { player, pose, yaw, belt, ball: scene, lit: litCells(), outside: isOutside(),
                     shatter: shatter && { ...shatter, age: clock - shatter.at },
                     aimed: full ? aimedColumn() : null };
      if (gl) {
        view3d.locate(view);
        gl.draw(view, width, performance.now());
      } else view3d.draw(view);
      const arrow = offScreen();
      if (arrow) {
        const x = arrow.side < 0 ? 34 : width - 34;
        circle(x, VIEW.horizon, 30, "rgba(10,20,15,.85)", arrow.colour, 4);
        ctx.fillStyle = arrow.colour;
        ctx.font = "700 36px system-ui, sans-serif";
        ctx.fillText(arrow.side < 0 ? "\u25C0" : "\u25B6", x, VIEW.horizon);
      }
      ctx.save();  // the map turns with nothing: top is always shooters 1 and 2
      ctx.translate(MAP.x, MAP.y);
      ctx.scale(MAP.scale, MAP.scale);
      ctx.translate(-MID, -MID);
      drawTop(true);
      ctx.beginPath();
      ctx.moveTo(player.x, player.y);
      ctx.arc(player.x, player.y, 130, yaw - halfView(), yaw + halfView());
      ctx.fillStyle = "rgba(255,255,255,.3)";
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate((width - SIZE) / 2, 0);
      drawTop(false);
      ctx.restore();
    }

    countdown(is3d ? width / 2 : (width - SIZE) / 2 + 52, is3d ? 56 : 52);
    popups(is3d ? width / 2 + 230 : width / 2, is3d ? 225 : MID);  // beside the window

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,59,48,${flash * 0.6})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (noteFor > 0 || engine.paused) {
      const text = engine.paused ? "Paused" : note;
      const top = is3d ? (full ? 170 : 40) : MID - PITCH * 0.62;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 26px system-ui, sans-serif";
      const w = ctx.measureText(text).width + 36;
      const x = is3d ? Math.min(width / 2, width - 180 - w / 2) : width / 2;
      ctx.fillStyle = "rgba(10,20,15,.85)";
      ctx.fillRect(x - w / 2, top, w, 46);
      ctx.fillStyle = "#fff";
      ctx.fillText(text, x, top + 24);
    }
  }

  // The time left on the lit window, as a ring that runs down.
  function countdown(x, y) {
    const all = { green: cfg.greenSeconds, purple: cfg.purpleSeconds }[engine.phase];
    if (!all) return;
    const left = Math.max(0, all - (clock - phaseAt));
    circle(x, y, 36, "rgba(8,14,20,.82)", "rgba(255,255,255,.2)", 9);
    ctx.beginPath();
    ctx.arc(x, y, 36, -Math.PI / 2, -Math.PI / 2 + (left / all) * Math.PI * 2);
    ctx.strokeStyle = COLOURS[engine.phase];
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "italic 900 34px system-ui, sans-serif";
    ctx.fillText(Math.ceil(left), x, y + 2);
  }

  // Points and streaks jump up from the middle and fade.
  function popups(x, y) {
    pops = pops.filter((p) => clock - p.at < 1.2);
    for (const p of pops) {
      const age = clock - p.at, grow = 1 + 0.5 * Math.max(0, 1 - age / 0.18);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1.2 - age) / 0.4);
      ctx.translate(x, y - 40 * age + (p.size < 50 ? 62 : 0));
      ctx.scale(grow, grow);
      ctx.font = `italic 900 ${p.size}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = p.size / 7;
      ctx.strokeStyle = "rgba(6,12,18,.9)";
      ctx.strokeText(p.text, 0, 0);
      ctx.fillStyle = p.colour;
      ctx.fillText(p.text, 0, 0);
      ctx.restore();
    }
  }

  function hud() {
    const t = engine.elapsed;
    $("ball").textContent = `${engine.ball} / ${cfg.shots.length}`;
    $("time").textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    const counts = { greens: engine.greens, purples: engine.purples, reds: engine.reds,
                     offsides: engine.offsides, score: engine.score() };
    for (const [f, value] of Object.entries(counts)) {
      const shown = $(f);
      if (shown.textContent === String(value)) continue;
      shown.textContent = value;
      shown.animate?.([{ transform: "scale(1.7)", color: "#ffd21a" }, { transform: "scale(1)" }], 350);
    }
    const running = engine.phase !== "ready" && engine.phase !== "finished";
    const canStart = engine.phase === "ready" && !reported.has(data.roundId) && intro === null;
    $("start").disabled = !canStart;
    $("go").hidden = !canStart;
    $("pause").disabled = !running;
    $("stop").disabled = !running;
    $("pause").textContent = engine.paused ? "Resume" : "Pause";
    $("full").hidden = false;
  }

  // A phone that cannot keep up is moved to low quality, once.
  function watchSpeed(seconds) {
    if (!gl || !high || !is3d || !full || document.hidden) return;
    slow += seconds;
    frames += 1;
    if (slow < 4) return;
    if (frames / slow < 28 && localStorage.getItem("sst-quality") === null) setQuality(false);
    slow = frames = 0;
  }
  function setQuality(value) {
    high = value;
    gl?.setQuality(high);
    $("quality").textContent = high ? "Quality: high" : "Quality: low";
  }
  setQuality(high);

  function endIntro() {
    intro = null;
    root.classList.remove("intro");
  }
  function drawOpening(width, height) {
    gl.drawIntro(intro, width);
    const caption = INTRO_CAPTIONS.filter(([from]) => from <= intro).at(-1)[1];
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 24px system-ui, sans-serif";
    const w = Math.min(width - 20, ctx.measureText(caption).width + 40);
    ctx.fillStyle = "rgba(10,20,15,.82)";
    ctx.fillRect((width - w) / 2, height - 80, w, 46);
    ctx.fillStyle = "#fff";
    ctx.fillText(caption, width / 2, height - 56, w - 20);
  }

  function loop(now) {
    if (last !== null) watchSpeed(Math.min(1, (now - last) / 1000));
    const elapsed = last === null ? 0 : (now - last) / 1000, dt = Math.min(0.1, elapsed);
    last = now;
    if (!engine.paused) {
      clock += dt;
      // The intro keeps to real time, even on a device that draws it slowly.
      if (intro !== null && last !== null && (intro += Math.min(0.25, elapsed)) >= INTRO_SECONDS) endIntro();
      if (finale !== null) {
        const before = finale;
        finale += Math.min(0.25, elapsed);
        if (before < 0 && finale >= 0) startFinale();
      }
      noteFor -= dt;
      flash = Math.max(0, flash - dt);
      turn(dt);
      const from = { x: player.x, y: player.y };
      if (engine.phase !== "ready" && engine.phase !== "finished") movePlayer(dt);
      animate(dt, from);
      engine.tick(dt);
      handleEvents();
      moveBall(dt);
      belt.update(dt);
      if (engine.ball && dist(player, { x: MID, y: MID }) > CIRCLE) engine.registerOffside();
      handleEvents();
    }
    draw();
    hud();
    frame = requestAnimationFrame(loop);
  }

  // Full screen for phones. A popover sits above everything on the page. Where
  // the browser cannot turn the screen (iPhone), the game is turned instead.
  function fit() {
    if (!full) return;
    const w = window.innerWidth, h = window.innerHeight;
    turned = h > w;
    Object.assign(root.style, {
      width: `${turned ? h : w}px`, height: `${turned ? w : h}px`,
      transform: turned ? `translate(${w}px, 0) rotate(90deg)` : "none",
    });
  }

  // Only works shortly after a tap; if refused, the game still fills the page.
  async function askForFullscreen() {
    try {
      await document.documentElement.requestFullscreen();
      await screen.orientation.lock("landscape");
    } catch { /* not supported here: fit() already shows it sideways */ }
  }

  async function setFull(on) {
    if (on === full) return;
    full = on;
    root.classList.toggle("full", on);
    if (on) {
      root.setAttribute("popover", "manual");
      root.showPopover?.();
      fit();
      await askForFullscreen();
    } else {
      root.hidePopover?.();
      root.removeAttribute("popover");
      root.removeAttribute("style");
      turned = false;
      stick = null;
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    }
  }
  window.addEventListener("resize", fit);

  const togglePause = () => { engine.paused = !engine.paused; };
  const refocus = () => canvas.focus({ preventScroll: true });
  const start = () => {
    if (intro !== null) return;
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    audio.resume?.();
    if (!document.fullscreenElement) askForFullscreen();
    engine.start();
    if (engine.phase === "flashing") say("Get ready", cfg.seconds.flashing);
    handleEvents();
    refocus();
  };
  $("skip").onclick = () => { endIntro(); refocus(); };
  $("start").onclick = start;
  $("go").onclick = start;
  $("pause").onclick = () => { togglePause(); refocus(); };
  $("stop").onclick = () => { engine.stop(); handleEvents(); };
  $("sound").onclick = () => { muted = !muted; $("sound").textContent = muted ? "Sound off" : "Sound on"; };
  $("quality").onclick = () => {
    setQuality(!high);
    localStorage.setItem("sst-quality", high ? "high" : "low");
    refocus();
  };
  $("done").onclick = () => setFull(false);
  $("full").onclick = () => {
    // Leaving ends a round in play, and what was played is saved.
    if (engine.phase !== "finished" && engine.phase !== "ready") { engine.stop(); handleEvents(); }
    setFull(false);
  };
  $("view").onclick = () => {
    is3d = !is3d;
    $("view").textContent = is3d ? "Top view" : "3D view";
    root.classList.toggle("top", !is3d);
    refocus();
  };

  // Where a touch landed, in the game's own CSS pixels (allowing for the turn).
  function local(ev) {
    const stage = canvas.parentElement;
    if (turned) return { x: ev.clientY, y: window.innerWidth - ev.clientX,
                         w: window.innerHeight, h: window.innerWidth };
    const box = stage.getBoundingClientRect();
    return { x: ev.clientX - box.left, y: ev.clientY - box.top, w: box.width, h: box.height };
  }
  const toCanvas = (at) => ({ x: (at.x * canvas.width) / at.w, y: (at.y * canvas.height) / at.h });

  function walkTo(spot) {
    if (engine.phase !== "ready" && engine.phase !== "finished") player.goal = spot;
  }

  function tapTop({ x, y }) {
    const target = hit(x, y);
    if (target?.window) kick(target.window);
    else if (!target && !full && dist({ x, y }, { x: MID, y: MID }) < PITCH) walkTo({ x, y });
  }

  function tap({ x, y }) {
    if (!is3d) return tapTop({ x: x - (canvas.width - SIZE) / 2, y });
    const onMap = { x: MID + (x - MAP.x) / MAP.scale, y: MID + (y - MAP.y) / MAP.scale };
    if (dist(onMap, { x: MID, y: MID }) <= PITCH + 2 * RING) return tapTop(onMap);
    const arrow = offScreen();
    if (arrow && Math.hypot(x - (arrow.side < 0 ? 34 : canvas.width - 34), y - VIEW.horizon) < 40) {
      yawGoal = yaw + arrow.by;
      return;
    }
    const target = view3d.pick(x, y);
    if (target?.window) kick(target.window);
    else if (target?.spot && !full) walkTo(target.spot);
  }

  // The window column straight ahead of the player; null when it is a tower.
  function aimedColumn() {
    const px = player.x - MID, py = player.y - MID;
    const b = px * Math.cos(yaw) + py * Math.sin(yaw);
    const t = -b + Math.sqrt(b * b - (px * px + py * py - PITCH * PITCH));
    const angle = Math.atan2(py + Math.sin(yaw) * t, px + Math.cos(yaw) * t);
    const column = ((Math.round(-(angle + Math.PI / 2) / COLUMN) % 28) + 28) % 28;
    return column % 7 === 0 ? null : column;
  }

  function kickAhead(high) {
    const column = aimedColumn();
    if (column === null) return say("That is a tower: turn to a window");
    kick((Math.floor(column / 7) * 6 + (column % 7) - 1) * 2 + (high ? 2 : 1));
  }
  for (const [name, high] of [["high", true], ["low", false]]) {
    $(name).onpointerdown = (ev) => { ev.preventDefault(); if (is3d) kickAhead(high); };
  }

  // Left thumb: joystick, shown where the thumb lands.
  const pad = $("pad"), knob = $("knob");
  function releaseStick() {
    stick = null;
    pad.style.left = pad.style.top = "";
    knob.style.transform = "";
  }
  function startStick(ev, at) {
    stick = { id: ev.pointerId, cx: at.x, cy: at.y, x: 0, y: 0 };
    pad.style.left = `${at.x}px`;
    pad.style.top = `${at.y}px`;
  }
  function moveStick(at) {
    let dx = at.x - stick.cx, dy = at.y - stick.cy;
    const len = Math.hypot(dx, dy);
    if (len > STICK) { dx *= STICK / len; dy *= STICK / len; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    const still = len < 8;  // a resting thumb does not walk
    stick.x = still ? 0 : dx / STICK;
    stick.y = still ? 0 : dy / STICK;
  }

  // Elsewhere a tap acts when released, and dragging sideways turns the view.
  // In full screen only the right side does this, so the thumbs do not clash.
  canvas.onpointerdown = (ev) => {
    ev.preventDefault();
    refocus();
    canvas.setPointerCapture(ev.pointerId);
    const at = local(ev), c = toCanvas(at);
    const onMap = is3d && Math.hypot(c.x - MAP.x, c.y - MAP.y) < 80;
    if (full && touch && at.x < at.w * 0.45 && !onMap) {
      if (!stick) startStick(ev, at);
    } else if (!press) {
      press = { id: ev.pointerId, ...c, from: at.x, last: at.x, dragged: false };
    }
  };
  canvas.onpointermove = (ev) => {
    if (stick?.id === ev.pointerId) return moveStick(local(ev));
    if (press?.id !== ev.pointerId || !is3d) return;
    const { x } = local(ev);
    if (Math.abs(x - press.from) > 10) press.dragged = true;
    if (press.dragged) {  // the phone's thumb turns the opposite way to a mouse drag
      yaw += (x - press.last) * (touch ? 0.008 : -0.008);
      yawGoal = null;
    }
    press.last = x;
  };
  canvas.onpointerup = (ev) => {
    if (stick?.id === ev.pointerId) return releaseStick();
    if (press?.id !== ev.pointerId) return;
    if (!press.dragged) tap(press);
    press = null;
  };
  canvas.onpointercancel = (ev) => {
    if (stick?.id === ev.pointerId) releaseStick();
    if (press?.id === ev.pointerId) press = null;
  };

  const NAMES = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right",
                  KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
                  KeyQ: "turnLeft", KeyE: "turnRight" };
  canvas.onkeydown = (ev) => {
    if (NAMES[ev.code]) { ev.preventDefault(); keys.add(NAMES[ev.code]); }
    if (ev.code === "Space") { ev.preventDefault(); if (!$("pause").disabled) togglePause(); }
  };
  canvas.onkeyup = (ev) => keys.delete(NAMES[ev.code]);
  canvas.onblur = () => keys.clear();

  frame = requestAnimationFrame(loop);
  if (reported.has(data.roundId)) say("Round saved: load a new one", Infinity);
  // A newly loaded round goes straight to full screen. Coming back to the page
  // later does not.
  if (!opened.has(data.roundId)) {
    setFull(true);
    if (gl) { intro = 0; root.classList.add("intro"); }
  } else root.classList.remove("intro");
  opened.add(data.roundId);
  const destroy = () => {
    cancelAnimationFrame(frame);
    window.removeEventListener("resize", fit);
    setFull(false);
    audio?.close();
    gl?.dispose();
  };
  return { roundId: data.roundId, destroy };
}

const games = new WeakMap();
const opened = new Set();  // rounds that have already been shown
const reported = new Set();  // rounds already saved: they can't be played again

export default function ({ data, parentElement, setTriggerValue }) {
  const root = parentElement.querySelector(".sst");
  let game = games.get(parentElement);
  if (game?.roundId !== data.roundId) {
    game?.destroy();
    game = createGame(root, data, (report) => setTriggerValue("finished", report));
    games.set(parentElement, game);
  }
  return () => { game.destroy(); games.delete(parentElement); };
}
