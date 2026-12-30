// Top view of the pitch. 28 wall columns: every 7th is a shooting tower, the
// rest are windows. Inner ring = low, outer ring = high.
const SIZE = 800, MID = SIZE / 2;
const PITCH = 290, RING = 50, CIRCLE = PITCH * 0.326;  // as on the real pitch
const COLUMN = (Math.PI * 2) / 28;
const REACH = CIRCLE * 0.2, WALK = CIRCLE * 1.8, KICK_SECONDS = 0.45;
const PASS_SECONDS = { 1: 2.2, 2: 1.8, 3: 1.4, 4: 1.1 };
const COLOURS = { green: "#22e04a", purple: "#b04cff", red: "#ff3b30", white: "#ffffff" };
const MAP = { x: 712, y: 88, scale: 0.2 };  // the small top view inside the 3D view
const HALF_VIEW = Math.atan(400 / 720), BALL_REST = 0.13;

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
  const view3d = createView3D(ctx);
  let is3d = true, yaw = -Math.PI / 2, yawGoal = null, press = null;
  const keys = new Set();
  const player = { x: MID, y: MID, goal: null, face: -Math.PI / 2 };
  let ball = null, seen = 0, frame = 0, last = null, sent = false, muted = false;
  let note = "Press Start", noteFor = Infinity, flash = 0, clock = 0, audio = null;

  const say = (text, seconds = 1.5) => { note = text; noteFor = seconds; };

  function beep(freq, seconds, type = "square") {
    if (muted || !audio) return;
    const osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.08, audio.currentTime);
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
    // Aim on the line through the middle. Some passes end outside the circle,
    // so the player must choose between the ball and an offside.
    const reach = CIRCLE * (0.3 + Math.random() * 0.95);
    const spread = angleOf(cell.column) + (Math.random() - 0.5) * 1.6;
    ball = { x: from.x, y: from.y, from, to: polar(reach, spread), t: 0,
             time: PASS_SECONDS[shot.speed], high: cell.high };
    yawGoal = Math.atan2(from.y - player.y, from.x - player.x);  // face the pass
  }

  function handleEvents() {
    for (; seen < engine.events.length; seen++) {
      const ev = engine.events[seen];
      if (ev.kind === "offside") { say(`OFFSIDE  -${cfg.points.offside}`); beep(160, 0.4); flash = 0.4; }
      if (ev.kind !== "phase") continue;
      if (ev.phase === "firing") { newBall(); say(`Ball ${ev.ball} from shooter ${cfg.shots[ev.ball - 1].shooter}`); beep(720, 0.5); }
      if (ev.phase === "addressing" && !cfg.fireShooters) newBall();
      if (ev.phase === "goal") {
        const kind = engine.outcomes[engine.ball - 1];
        say(`GOAL!  +${cfg.points[kind]}`); beep(1040, 0.35, "triangle");
      }
      if (ev.phase === "miss") { say("Missed"); beep(220, 0.3, "sawtooth"); }
      if (ev.phase === "finished") finish();
    }
  }

  function finish() {
    say(`Round over: ${engine.score()} points`, Infinity);
    if (!sent && engine.outcomes.length) {
      sent = true;
      send({ roundId: data.roundId, outcomes: engine.outcomes,
             offsides: engine.offsides, duration: engine.elapsed });
    }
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
    if (is3d && (dx || dy)) {  // arrows follow the way the camera looks
      const c = Math.cos(yaw + Math.PI / 2), sn = Math.sin(yaw + Math.PI / 2);
      [dx, dy] = [dx * c - dy * sn, dx * sn + dy * c];
    }
    let step = WALK * dt;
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

  function moveBall(dt) {
    if (!ball) return;
    if (ball.kick) {
      const k = ball.kick;
      if (k.done) return;
      k.t = Math.min(1, k.t + dt / KICK_SECONDS);
      ball.x = k.from.x + (k.to.x - k.from.x) * k.t;
      ball.y = k.from.y + (k.to.y - k.from.y) * k.t;
      if (k.t === 1) {
        k.done = true;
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
    ball.kick = { from: { x: ball.x, y: ball.y }, to, t: 0, window };
    player.face = Math.atan2(to.y - player.y, to.x - player.x);
    player.goal = null;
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
      const t = Math.floor(clock * 48) % 144;
      const colour = [COLOURS.red, COLOURS.green, COLOURS.purple][Math.floor(t / 48)];
      return [{ cell: windowCell((t % 48) + 1), colour }];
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
      circle(ball.x, ball.y, r, "#d8f23a", "#14212b", 2);
      circle(ball.x, ball.y, r * 0.4, "#14212b");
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
    return Math.abs(by) > HALF_VIEW ? { side: Math.sign(by), by, colour: lit.colour } : null;
  }

  function draw() {
    const height = is3d ? VIEW.height : SIZE;
    if (canvas.height !== height) canvas.height = height;
    ctx.clearRect(0, 0, SIZE, height);
    if (is3d) {
      const scene = ball && { x: ball.x, y: ball.y, h: ballHeight(), held: ball.held };
      if (scene?.held) {  // at the player's right foot, where it can be seen
        scene.x = player.x - Math.sin(yaw) * 16;
        scene.y = player.y + Math.cos(yaw) * 16;
      }
      view3d.draw({ player, yaw, ball: scene, lit: litCells(), outside: isOutside() });
      const arrow = offScreen();
      if (arrow) {
        const x = arrow.side < 0 ? 34 : SIZE - 34;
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
      ctx.arc(player.x, player.y, 130, yaw - HALF_VIEW, yaw + HALF_VIEW);
      ctx.fillStyle = "rgba(255,255,255,.3)";
      ctx.fill();
      ctx.restore();
    } else drawTop(false);

    if (flash > 0) {
      ctx.fillStyle = `rgba(255,59,48,${flash * 0.6})`;
      ctx.fillRect(0, 0, SIZE, height);
    }

    if (noteFor > 0 || engine.paused) {
      const text = engine.paused ? "Paused" : note;
      const top = is3d ? 40 : MID - PITCH * 0.62;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "700 26px system-ui, sans-serif";
      const w = ctx.measureText(text).width + 36, x = is3d ? Math.min(MID, 620 - w / 2) : MID;
      ctx.fillStyle = "rgba(10,20,15,.85)";
      ctx.fillRect(x - w / 2, top, w, 46);
      ctx.fillStyle = "#fff";
      ctx.fillText(text, x, top + 24);
    }
  }

  function hud() {
    const t = engine.elapsed;
    $("ball").textContent = `${engine.ball} / ${cfg.shots.length}`;
    $("time").textContent = `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
    for (const f of ["greens", "purples", "reds", "offsides"]) $(f).textContent = engine[f];
    $("score").textContent = engine.score();
    const running = engine.phase !== "ready" && engine.phase !== "finished";
    $("start").disabled = engine.phase !== "ready";
    $("pause").disabled = !running;
    $("stop").disabled = !running;
    $("pause").textContent = engine.paused ? "Resume" : "Pause";
  }

  function loop(now) {
    const dt = last === null ? 0 : Math.min(0.1, (now - last) / 1000);
    last = now;
    if (!engine.paused) {
      clock += dt;
      noteFor -= dt;
      flash = Math.max(0, flash - dt);
      turn(dt);
      if (engine.phase !== "ready" && engine.phase !== "finished") movePlayer(dt);
      engine.tick(dt);
      handleEvents();
      moveBall(dt);
      if (engine.ball && dist(player, { x: MID, y: MID }) > CIRCLE) engine.registerOffside();
      handleEvents();
    }
    draw();
    hud();
    frame = requestAnimationFrame(loop);
  }

  const togglePause = () => { engine.paused = !engine.paused; };
  $("start").onclick = () => {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    engine.start();
    handleEvents();
    canvas.focus({ preventScroll: true });
  };
  $("pause").onclick = () => { togglePause(); canvas.focus({ preventScroll: true }); };
  $("stop").onclick = () => { engine.stop(); handleEvents(); };
  $("sound").onclick = () => { muted = !muted; $("sound").textContent = muted ? "Sound off" : "Sound on"; };

  const toCanvas = (ev) => {
    const box = canvas.getBoundingClientRect();
    return { x: ((ev.clientX - box.left) * canvas.width) / box.width,
             y: ((ev.clientY - box.top) * canvas.height) / box.height };
  };

  function walkTo(spot) {
    if (engine.phase !== "ready" && engine.phase !== "finished") player.goal = spot;
  }

  function tapTop({ x, y }) {
    const target = hit(x, y);
    if (target?.window) kick(target.window);
    else if (!target && dist({ x, y }, { x: MID, y: MID }) < PITCH) walkTo({ x, y });
  }

  function tap({ x, y }) {
    if (!is3d) return tapTop({ x, y });
    const onMap = { x: MID + (x - MAP.x) / MAP.scale, y: MID + (y - MAP.y) / MAP.scale };
    if (dist(onMap, { x: MID, y: MID }) <= PITCH + 2 * RING) return tapTop(onMap);
    const arrow = offScreen();
    if (arrow && Math.hypot(x - (arrow.side < 0 ? 34 : SIZE - 34), y - VIEW.horizon) < 40) {
      yawGoal = yaw + arrow.by;
      return;
    }
    const target = view3d.pick(x, y);
    if (target?.window) kick(target.window);
    else if (target?.spot) walkTo(target.spot);
  }

  // A tap acts when released; dragging sideways turns the 3D view instead.
  canvas.onpointerdown = (ev) => {
    ev.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(ev.pointerId);
    press = { ...toCanvas(ev), last: toCanvas(ev).x, dragged: false };
  };
  canvas.onpointermove = (ev) => {
    if (!press || !is3d) return;
    const { x } = toCanvas(ev);
    if (Math.abs(x - press.x) > 14) press.dragged = true;
    if (press.dragged) { yaw -= (x - press.last) * 0.005; yawGoal = null; }
    press.last = x;
  };
  canvas.onpointerup = () => {
    if (press && !press.dragged) tap(press);
    press = null;
  };
  canvas.onpointercancel = () => { press = null; };
  $("view").onclick = () => {
    is3d = !is3d;
    $("view").textContent = is3d ? "Top view" : "3D view";
    root.classList.toggle("top", !is3d);
    canvas.focus({ preventScroll: true });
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
  return { roundId: data.roundId, destroy: () => { cancelAnimationFrame(frame); audio?.close(); } };
}

const games = new WeakMap();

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
