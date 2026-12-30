// The view from behind the player. A small perspective projection on the same
// canvas, so the game needs no 3D library. Positions on the ground are in the
// top view's units (PITCH = the real 6.75 m wall radius); heights are metres.
const METRE = () => PITCH / 6.75;
const VIEW = { width: 800, height: 650, horizon: 250, focal: 720, eye: 2.4, back: 4.8, near: 0.3 };
const LEVELS = { low: [0.17, 1.55], high: [1.62, 3.03] };
const SHOOTER_HEIGHT = { low: 0.65, high: 1.91 };
const WALL_TOP = 3.6;

function createView3D(ctx) {
  let cam = null, panels = [];

  function aim(player, yaw) {
    const back = VIEW.back * METRE(), fx = Math.cos(yaw), fy = Math.sin(yaw);
    cam = { x: player.x - fx * back, y: player.y - fy * back, fx, fy };
  }
  // world -> camera space: sideways, height above the eye, depth (all metres)
  function toCamera(x, y, h) {
    const dx = (x - cam.x) / METRE(), dy = (y - cam.y) / METRE();
    return [-dx * cam.fy + dy * cam.fx, h - VIEW.eye, dx * cam.fx + dy * cam.fy];
  }
  const project = ([side, up, depth]) =>
    [VIEW.width / 2 + (VIEW.focal * side) / depth, VIEW.horizon - (VIEW.focal * up) / depth];

  // Cut a polygon at the near plane so points behind the camera cannot wrap.
  function clip(points) {
    const out = [];
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length];
      if (a[2] >= VIEW.near) out.push(a);
      if ((a[2] >= VIEW.near) !== (b[2] >= VIEW.near)) {
        const t = (VIEW.near - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, VIEW.near]);
      }
    });
    return out.map(project);
  }
  function path(points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }
  function disc(radius, fill, stroke, width) {
    const ring = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      ring.push(toCamera(MID + radius * Math.cos(a), MID + radius * Math.sin(a), 0));
    }
    path(clip(ring));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }

  function wallQuad(column, h0, h1, shrink = 0) {
    const a = angleOf(column), half = COLUMN / 2 - shrink;
    const left = polar(PITCH, a + half), right = polar(PITCH, a - half);
    return [toCamera(left.x, left.y, h0), toCamera(right.x, right.y, h0),
            toCamera(right.x, right.y, h1), toCamera(left.x, left.y, h1)];
  }

  function label(text, column, h, colour, size) {
    const p = polar(PITCH, angleOf(column));
    const c = toCamera(p.x, p.y, h);
    if (c[2] < 1) return;
    const [x, y] = project(c);
    ctx.fillStyle = colour;
    ctx.font = `600 ${Math.min(34, (VIEW.focal * size) / c[2])}px system-ui, sans-serif`;
    ctx.fillText(text, x, y);
  }

  function drawWall(lit, playerDepth, aimed) {
    const items = [];
    for (let column = 0; column < 28; column++) {
      const p = polar(PITCH, angleOf(column));
      items.push({ column, depth: toCamera(p.x, p.y, 0)[2] });
    }
    items.sort((a, b) => b.depth - a.depth);
    panels = [];
    for (const { column, depth } of items) {
      const tower = column % 7 === 0, k = Math.floor(column / 7);
      // A wall between the camera and the player is drawn see-through.
      const faint = depth < playerDepth - 0.5;
      ctx.globalAlpha = faint ? 0.12 : 1;
      for (const level of ["low", "high"]) {
        const high = level === "high", [h0, h1] = LEVELS[level];
        const quad = clip(wallQuad(column, h0 - 0.1, h1 + 0.05));
        if (quad.length < 3) continue;
        path(quad);
        ctx.fillStyle = tower ? "#eceff1" : "rgba(14,52,36,.92)";
        ctx.fill();
        ctx.strokeStyle = tower ? "#90a4ae" : "#e8eee8";
        ctx.lineWidth = 2.5;
        ctx.stroke();
        let number;
        if (tower) {
          number = k * 2 + (high ? 2 : 1);
          const h = SHOOTER_HEIGHT[level];
          const hole = clip(wallQuad(column, h - 0.25, h + 0.25, COLUMN * 0.3));
          if (hole.length > 2) { path(hole); ctx.fillStyle = "#26323a"; ctx.fill(); }
          label("S" + number, column, h + 0.46, "#c8481f", 0.26);
        } else {
          number = (k * 6 + (column % 7) - 1) * 2 + (high ? 2 : 1);
          label(number, column, (h0 + h1) / 2, "#8fae98", 0.28);
        }
        if (!faint) panels.push({ points: quad, window: tower ? null : number });
        const glow = lit.find((l) => l.cell.column === column && l.cell.high === high);
        const frame = glow && clip(wallQuad(column, h0, h1, COLUMN * 0.05));
        if (frame && frame.length > 2) {
          ctx.save();
          ctx.shadowColor = glow.colour;
          ctx.shadowBlur = 26;
          path(frame);
          ctx.strokeStyle = glow.colour;
          ctx.lineWidth = 8;
          ctx.stroke();
          ctx.globalAlpha *= 0.28;
          ctx.fillStyle = glow.colour;
          ctx.fill();
          ctx.restore();
        }
      }
      if (column === aimed) {  // where the HIGH and LOW buttons will kick
        const mark = clip(wallQuad(column, LEVELS.low[0], LEVELS.high[1], COLUMN * 0.02));
        if (mark.length > 2) {
          ctx.save();
          ctx.setLineDash([12, 9]);
          path(mark);
          ctx.strokeStyle = "#ffe14d";
          ctx.lineWidth = 4;
          ctx.stroke();
          ctx.restore();
        }
      }
      const band = clip(wallQuad(column, LEVELS.high[1] + 0.05, WALL_TOP));
      if (band.length > 2) { path(band); ctx.fillStyle = "#f5f6f7"; ctx.fill(); ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
  }

  function drawPlayer(player, outside) {
    const c = toCamera(player.x, player.y, 0);
    if (c[2] < VIEW.near) return;
    const [x, y] = project(c), m = VIEW.focal / c[2];  // pixels per metre
    const limb = (x1, y1, x2, y2, width, colour) => {
      ctx.beginPath();
      ctx.moveTo(x + x1 * m, y - y1 * m);
      ctx.lineTo(x + x2 * m, y - y2 * m);
      ctx.lineCap = "round";
      ctx.lineWidth = width * m;
      ctx.strokeStyle = colour;
      ctx.stroke();
    };
    ctx.beginPath();
    ctx.ellipse(x, y, 0.35 * m, 0.1 * m, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fill();
    const shirt = outside ? "#ff9f1a" : "#f4f6f8";
    limb(-0.12, 0.85, -0.17, 0.08, 0.13, "#14212b");
    limb(0.12, 0.85, 0.17, 0.08, 0.13, "#14212b");
    limb(0, 1.38, 0, 0.98, 0.42, shirt);
    limb(-0.24, 1.4, -0.34, 0.95, 0.1, shirt);
    limb(0.24, 1.4, 0.34, 0.95, 0.1, shirt);
    ctx.beginPath();
    ctx.arc(x, y - 1.72 * m, 0.14 * m, 0, Math.PI * 2);
    ctx.fillStyle = "#5d4037";
    ctx.fill();
    ctx.lineCap = "butt";
  }

  function drawBall(ball) {
    const c = toCamera(ball.x, ball.y, ball.h);
    if (c[2] < VIEW.near) return;
    const [x, y] = project(c), r = Math.max(5, (VIEW.focal * 0.13) / c[2]);
    const floor = project(toCamera(ball.x, ball.y, 0));
    ctx.beginPath();
    ctx.ellipse(floor[0], floor[1], r, r * 0.35, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(0,0,0,.3)";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = "#d8f23a";
    ctx.fill();
    ctx.strokeStyle = "#14212b";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.4, 0, Math.PI * 2);
    ctx.fillStyle = "#14212b";
    ctx.fill();
  }

  function draw({ player, yaw, ball, lit, outside, aimed }) {
    aim(player, yaw);
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW.horizon);
    sky.addColorStop(0, "#0d151c");
    sky.addColorStop(1, "#37474f");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW.width, VIEW.horizon);
    ctx.fillStyle = "#1d3326";
    ctx.fillRect(0, VIEW.horizon, VIEW.width, VIEW.height - VIEW.horizon);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    disc(PITCH, "#2f8f3a");
    disc(CIRCLE, null, "#eef6ee", 4);
    drawWall(lit, VIEW.back, aimed);
    // Far things first. A held ball is always shown, even behind the player.
    const behind = ball && !ball.held && toCamera(ball.x, ball.y, 0)[2] > VIEW.back;
    if (ball && behind) drawBall(ball);
    drawPlayer(player, outside);
    if (ball && !behind) drawBall(ball);
  }

  function inside(x, y, points) {
    let hit = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [xi, yi] = points[i], [xj, yj] = points[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }

  // What is under a tap: a window, a spot on the pitch, or nothing.
  function pick(x, y) {
    if (!cam) return null;
    for (let i = panels.length - 1; i >= 0; i--) {  // nearest was drawn last
      if (inside(x, y, panels[i].points)) return panels[i].window ? { window: panels[i].window } : null;
    }
    if (y <= VIEW.horizon + 1) return null;
    const depth = (VIEW.focal * VIEW.eye) / (y - VIEW.horizon);
    const side = ((x - VIEW.width / 2) * depth) / VIEW.focal;
    const spot = { x: cam.x + (cam.fx * depth - cam.fy * side) * METRE(),
                   y: cam.y + (cam.fy * depth + cam.fx * side) * METRE() };
    return Math.hypot(spot.x - MID, spot.y - MID) < PITCH ? { spot } : null;
  }

  // How far to turn (radians) to face a wall cell, as seen from the camera.
  function bearing(cell, yaw) {
    const p = polar(PITCH, angleOf(cell.column));
    const d = Math.atan2(p.y - cam.y, p.x - cam.x) - yaw;
    return Math.atan2(Math.sin(d), Math.cos(d));
  }

  return { draw, pick, bearing };
}
