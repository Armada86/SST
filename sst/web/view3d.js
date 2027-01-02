// The view from behind the player. A small perspective projection on the same
// canvas, so the game needs no 3D library. Positions on the ground are in the
// top view's units (PITCH = the real 6.75 m wall radius); heights are metres.
const METRE = () => PITCH / 6.75;
const VIEW = { width: 800, height: 650, horizon: 250, focal: 720, eye: 2.4, back: 4.8, near: 0.3 };
const LEVELS = { low: [0.17, 1.55], high: [1.62, 3.03] };
const SHOOTER_HEIGHT = { low: 0.65, high: 1.91 };
const WALL_TOP = 3.6;
const SWING_SECONDS = 0.55;  // how long a kicking leg takes to swing and return
// Stands behind the machine, in metres. The camera never gets further than
// 11.55 m from the centre, so they start outside that.
const STANDS = { rows: 12, radius: 12.2, depth: 0.9, base: 0.7, rise: 0.75, parts: 48 };
const SHIRTS = ["#d94141", "#e8e8e8", "#2f6fd1", "#f2c230", "#7b4fc4", "#2fa36b"];
const SKINS = ["#f0c7a0", "#c68a63", "#8d5a3b"];
// The advertising boards above the windows: name, background, lettering. The
// names are plain text, not the brands' logos; change this list to suit sponsors.
const ADS = [["ADIDAS", "#111111", "#ffffff"], ["NIKE", "#f4f4f4", "#111111"],
             ["PUMA", "#c8102e", "#ffffff"], ["UNDER ARMOUR", "#1d1d1d", "#ffffff"],
             ["NEW BALANCE", "#b5121b", "#ffffff"], ["REEBOK", "#f4f4f4", "#14234b"],
             ["UMBRO", "#0b3d91", "#ffffff"], ["MIZUNO", "#0a2a6c", "#ffffff"]];
// Each window column gets the next board; the towers have the club's own badge.
const adFor = (column) => ADS[(Math.floor(column / 7) * 6 + (column % 7) - 1) % ADS.length];

// The same crowd every time: a simple seeded generator places the people.
function makeCrowd() {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: STANDS.rows }, (_, row) => {
    const radius = STANDS.radius + row * STANDS.depth;
    const seats = Math.floor((2 * Math.PI * radius) / 0.62), people = [];
    for (let i = 0; i < seats; i++) {
      if (random() < 0.1) continue;  // an empty seat
      people.push({ angle: ((i + random() * 0.3) / seats) * Math.PI * 2,
                    shirt: Math.floor(random() * SHIRTS.length),
                    skin: Math.floor(random() * SKINS.length),
                    phase: random() * Math.PI * 2 });
    }
    return people;
  });
}

// A classic ball: white, with a black patch in the middle, five more round the
// edge and the seams between them. It turns as it moves.
function drawSoccerBall(ctx, x, y, r, spin) {
  const corner = (cx, cy, radius, turn, i) => {
    const a = turn + (i * Math.PI * 2) / 5;
    return [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  };
  const patch = (cx, cy, radius, turn) => {
    ctx.beginPath();
    for (let i = 0; i < 5; i++) ctx.lineTo(...corner(cx, cy, radius, turn, i));
    ctx.fill();
  };
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  const shade = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  shade.addColorStop(0, "#ffffff");
  shade.addColorStop(1, "#c9ced3");
  ctx.fillStyle = shade;
  ctx.fill();
  ctx.clip();  // the outer patches are cut off by the edge of the ball
  ctx.fillStyle = "#15171a";
  ctx.strokeStyle = "#868d94";
  ctx.lineWidth = Math.max(0.6, r * 0.05);
  patch(x, y, r * 0.4, spin);
  for (let i = 0; i < 5; i++) {
    const near = corner(x, y, r * 0.4, spin, i), far = corner(x, y, r * 1.02, spin, i);
    ctx.beginPath();
    ctx.moveTo(...near);
    ctx.lineTo(...corner(x, y, r * 0.7, spin, i));
    ctx.stroke();
    patch(...far, r * 0.36, spin + (i * Math.PI * 2) / 5 + Math.PI);
    ctx.beginPath();  // seam across to the next outer patch
    ctx.moveTo(...corner(x, y, r * 0.7, spin, i));
    ctx.quadraticCurveTo(...corner(x, y, r * 0.9, spin + Math.PI / 5, i),
                         ...corner(x, y, r * 0.7, spin, i + 1));
    ctx.stroke();
  }
  ctx.restore();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.strokeStyle = "#2b3238";
  ctx.lineWidth = Math.max(1, r * 0.06);
  ctx.stroke();
}

function createView3D(ctx) {
  let cam = null, panels = [];
  const logo = new Image();
  logo.src = BADGE;
  const crowd = makeCrowd();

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

  // Back row first, so each row in front covers the feet of the one behind.
  function drawStands(time) {
    const at = (radius, angle, h) =>
      toCamera(MID + radius * METRE() * Math.cos(angle), MID + radius * METRE() * Math.sin(angle), h);
    for (let row = STANDS.rows - 1; row >= 0; row--) {
      const radius = STANDS.radius + row * STANDS.depth, floor = STANDS.base + row * STANDS.rise;
      ctx.beginPath();  // the concrete step under this row
      for (let i = 0; i < STANDS.parts; i++) {
        const a = (i / STANDS.parts) * Math.PI * 2, b = ((i + 1) / STANDS.parts) * Math.PI * 2;
        const quad = clip([at(radius, a, floor - STANDS.rise), at(radius, b, floor - STANDS.rise),
                           at(radius, b, floor), at(radius, a, floor)]);
        if (quad.length < 3) continue;
        quad.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
      }
      ctx.fillStyle = row % 2 ? "#4a5a66" : "#41505b";
      ctx.fill();
      const shirts = SHIRTS.map(() => new Path2D()), heads = SKINS.map(() => new Path2D());
      for (const person of crowd[row]) {
        const c = at(radius, person.angle, floor + 0.05 * Math.sin(time / 260 + person.phase));
        if (c[2] < 1) continue;
        const [x, y] = project(c), m = VIEW.focal / c[2];  // pixels per metre
        if (x < -20 || x > VIEW.width + 20 || y < -20) continue;
        shirts[person.shirt].rect(x - 0.2 * m, y - 0.55 * m, 0.4 * m, 0.55 * m);
        heads[person.skin].moveTo(x + 0.13 * m, y - 0.68 * m);
        heads[person.skin].arc(x, y - 0.68 * m, 0.13 * m, 0, Math.PI * 2);
      }
      SHIRTS.forEach((colour, i) => { ctx.fillStyle = colour; ctx.fill(shirts[i]); });
      SKINS.forEach((colour, i) => { ctx.fillStyle = colour; ctx.fill(heads[i]); });
    }
    // Shade the crowd a little so the machine and the ball stay easy to see.
    ctx.fillStyle = "rgba(8,16,24,.36)";
    ctx.fillRect(0, 0, VIEW.width, VIEW.horizon + 90);  // the pitch is drawn over this
  }

  // The net hangs on the outer frame, and the conveyor runs just inside it.
  function drawOuter(belt, playerDepth) {
    const at = (radius, angle, h) =>
      toCamera(MID + radius * METRE() * Math.cos(angle), MID + radius * METRE() * Math.sin(angle), h);
    const ahead = (p) => p[2] >= Math.max(VIEW.near, playerDepth);  // nothing in front of the player
    const cord = (a, b) => {
      if (!ahead(a) || !ahead(b)) return;
      ctx.moveTo(...project(a));
      ctx.lineTo(...project(b));
    };
    ctx.beginPath();
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2, b = ((i + 1) / 96) * Math.PI * 2;
      for (let row = 0; row <= 8; row++) cord(at(FRAME.radius, a, (row * FRAME.height) / 8), at(FRAME.radius, b, (row * FRAME.height) / 8));
      for (let j = 0; j < 3; j++) {
        const c = a + ((b - a) * j) / 3;
        cord(at(FRAME.radius, c, 0), at(FRAME.radius, c, FRAME.height));
      }
    }
    ctx.strokeStyle = "rgba(90,180,120,.4)";
    ctx.lineWidth = 1;
    ctx.stroke();
    // The slot the balls run in, its paved kerb and the fence behind.
    for (const [radius, h, colour, width] of [[BELT.radius, BELT.top, "#a79a92", 7],
                                              [BELT.radius + 0.2, 0.3, "#5f8a6c", 2], [BELT.radius + 0.2, 0.56, "#9aa7b0", 2]]) {
      ctx.beginPath();
      for (let i = 0; i < 96; i++) cord(at(radius, (i / 96) * Math.PI * 2, h), at(radius, ((i + 1) / 96) * Math.PI * 2, h));
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    // The joints in the conveyor, moving with the balls it carries.
    ctx.beginPath();
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2 + belt.travelled;
      cord(at(BELT.radius - 0.14, a, BELT.top), at(BELT.radius + 0.14, a, BELT.top));
    }
    ctx.strokeStyle = "#4e4641";
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const ball of belt.balls) {
      const c = at(ball.radius, ball.angle, ball.h);
      if (!ahead(c)) continue;
      const [x, y] = project(c);
      drawSoccerBall(ctx, x, y, Math.max(2, (VIEW.focal * 0.13) / c[2]), ball.roll);
    }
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
    if (colour === "#ffffff") {  // outlined, to read against the crowd
      ctx.strokeStyle = "rgba(0,0,0,.7)";
      ctx.lineWidth = 4;
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
    }
    ctx.fillText(text, x, y);
  }

  // The laser beams down both sides of a window: yellow with a black stripe.
  function beams(column) {
    const a = angleOf(column);
    for (const side of [-1, 1]) {
      const p = polar(PITCH, a + side * (COLUMN / 2 - 0.009));
      for (const [y0, y1] of [[0.13, 1.51], [1.67, 3.01]]) {
        const [from, to] = [toCamera(p.x, p.y, y0), toCamera(p.x, p.y, y1)];
        if (from[2] < VIEW.near || to[2] < VIEW.near) continue;
        for (const [colour, size] of [["#e6ae0a", 0.05], ["#14130f", 0.012]]) {
          ctx.beginPath();
          ctx.moveTo(...project(from));
          ctx.lineTo(...project(to));
          ctx.strokeStyle = colour;
          ctx.lineWidth = Math.max(0.6, (VIEW.focal * size) / from[2]);
          ctx.stroke();
        }
      }
    }
  }

  // The club's logo on the board above each tower, in line with the sponsors.
  function crest(column, h) {
    const p = polar(PITCH, angleOf(column));
    const c = toCamera(p.x, p.y, h);
    if (c[2] < 1 || !logo.complete || !logo.naturalWidth) return;
    const [x, y] = project(c), width = Math.min(220, (VIEW.focal * 0.76) / c[2]);
    const height = (width * logo.naturalHeight) / logo.naturalWidth;
    ctx.drawImage(logo, x - width / 2, y - height / 2, width, height);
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
        ctx.fillStyle = tower ? "#eceff1" : "rgba(10,36,28,.12)";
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
          label(number, column, (h0 + h1) / 2, "#ffffff", 0.28);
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
      if (band.length > 2) {
        const [name, back, ink] = tower ? [null, "#f5f6f7"] : adFor(column);
        path(band);
        ctx.fillStyle = back;
        ctx.fill();
        ctx.stroke();
        if (!tower) beams(column);
        if (tower) crest(column, (LEVELS.high[1] + WALL_TOP) / 2 + 0.02);
        if (name) label(name, column, (LEVELS.high[1] + WALL_TOP) / 2 + 0.02, ink, name.length > 7 ? 0.16 : 0.26);
      }
    }
    ctx.globalAlpha = 1;
  }

  // The team kit: white V-neck shirt with black cuffs and shoulder stripes,
  // black shorts, white socks. Sizes are metres from the player's feet.
  function drawPlayer(player, pose, yaw, outside, away) {
    const c = toCamera(player.x, player.y, 0);
    if (c[2] < VIEW.near) return;
    const [x, y] = project(c), m = VIEW.focal / c[2];  // pixels per metre
    const { run, stride, kick } = pose;
    const swung = Math.sin(Math.PI * kick);             // 0 at rest, 1 mid-kick
    const across = Math.sin(player.face - yaw);         // heading left or right
    const bob = 0.05 * run * Math.abs(Math.sin(stride));  // the body rises each step
    const lifted = (py) => py + (py > 0.55 ? bob : 0);
    const at = ([px, py]) => [x + px * m, y - lifted(py) * m];
    // Where each knee, foot, elbow and hand is now. Side +1 is the right of the
    // screen, and that leg does the kicking.
    const legs = [-1, 1].map((side) => {
      const phase = stride + (side > 0 ? 0 : Math.PI);
      const up = run * Math.max(0, Math.sin(phase));    // this foot is off the ground
      const swing = run * Math.cos(phase) * across;     // seen when running sideways
      const k = side > 0 ? swung : 0;
      return { side,
        knee: [side * (0.14 - 0.02 * k) + 0.2 * swing + 0.22 * k * across, 0.45 + 0.13 * up + 0.17 * k],
        foot: [side * (0.165 - 0.08 * k) + 0.4 * swing + 0.5 * k * across, 0.1 + 0.36 * up + 0.55 * k] };
    });
    const arms = [-1, 1].map((side) => {
      const forward = run * Math.sin(stride + (side > 0 ? Math.PI : 0));  // opposite the leg
      return { side,
        elbow: [side * (0.36 + 0.07 * run + 0.14 * swung) + 0.08 * forward * across,
                1.1 + 0.07 * forward + 0.12 * swung],
        hand: [side * (0.375 + 0.07 * run + 0.3 * swung) + 0.22 * forward * across,
               0.89 + 0.16 * run + 0.24 * forward + 0.28 * swung] };
    });
    const shape = (points, colour) => {
      path(points.map(at));
      ctx.fillStyle = colour;
      ctx.fill();
      ctx.strokeStyle = "rgba(20,33,43,.45)";
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    const limb = (a, b, width, colour) => {
      ctx.beginPath();
      ctx.moveTo(...at(a));
      ctx.lineTo(...at(b));
      ctx.lineCap = "round";
      ctx.lineWidth = width * m;
      ctx.strokeStyle = colour;
      ctx.stroke();
      ctx.lineCap = "butt";
    };
    const oval = (px, py, rx, ry, colour, from = 0, to = Math.PI * 2) => {
      ctx.beginPath();
      ctx.ellipse(...at([px, py]), rx * m, ry * m, 0, from, to);
      ctx.fillStyle = colour;
      ctx.fill();
    };
    const SKIN = "#c68a63", HAIR = "#2b1d16", WHITE = "#f7f7f5", BLACK = "#17130f";

    oval(0, 0, 0.36, 0.1, "rgba(0,0,0,.3)");
    if (outside) {  // offside: an orange ring under the feet
      ctx.beginPath();
      ctx.ellipse(x, y, 0.46 * m, 0.14 * m, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#ff9f1a";
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    for (const { side, knee, foot } of legs) {
      limb([side * 0.11, 0.62], knee, 0.13, SKIN);
      limb(knee, foot, 0.12, WHITE);
      const sock = (t) => [knee[0] + (foot[0] - knee[0]) * t, knee[1] + (foot[1] - knee[1]) * t];
      ctx.beginPath();                                    // band at the sock top
      ctx.moveTo(...at(sock(0.03)));
      ctx.lineTo(...at(sock(0.13)));
      ctx.lineWidth = 0.124 * m;
      ctx.strokeStyle = BLACK;
      ctx.stroke();
      const [bx, by] = [foot[0] + side * 0.01, foot[1] - 0.045];
      oval(bx, by, 0.095, 0.055, BLACK);
      limb([bx - side * 0.045, by + 0.02], [bx + side * 0.045, by + 0.02], 0.018, "#d8f23a");
    }
    // Each leg of the shorts follows its knee.
    const [hemL, hemR] = legs.map(({ side, knee }) => [(knee[0] - side * 0.14) * 0.6, (knee[1] - 0.45) * 0.7]);
    shape([[-0.22, 1.02], [0.22, 1.02], [0.25 + hemR[0], 0.6 + hemR[1]], [0.035 + hemR[0], 0.6 + hemR[1]],
           [0, 0.8], [-0.035 + hemL[0], 0.6 + hemL[1]], [-0.25 + hemL[0], 0.6 + hemL[1]]], BLACK);
    limb([-0.2, 0.98], [-0.225 + hemL[0], 0.63 + hemL[1]], 0.022, WHITE);
    limb([0.2, 0.98], [0.225 + hemR[0], 0.63 + hemR[1]], 0.022, WHITE);
    for (const { side, elbow, hand } of arms) {
      limb([side * 0.3, 1.3], elbow, 0.085, SKIN);
      limb(elbow, hand, 0.075, SKIN);
      oval(hand[0], hand[1], 0.045, 0.055, SKIN);
    }
    limb([0, 1.55], [0, 1.64], 0.12, SKIN);
    shape([[-0.09, 1.57], [0.09, 1.57], [0.27, 1.5], [0.37, 1.22], [0.27, 1.17], [0.22, 1.33],
           [0.215, 0.99], [-0.215, 0.99], [-0.22, 1.33], [-0.27, 1.17], [-0.37, 1.22], [-0.27, 1.5]], WHITE);
    for (const side of [-1, 1]) {
      limb([side * 0.27, 1.19], [side * 0.355, 1.23], 0.045, BLACK);      // cuff
      for (const inset of [0, 0.045]) {                                   // stripes
        limb([side * (0.12 - inset * 0.3), 1.555 - inset * 0.6], [side * (0.335 - inset), 1.29 - inset * 0.5], 0.016, BLACK);
      }
    }
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (logo.complete && logo.naturalWidth) {
      const width = (away ? 0.34 : 0.3) * m, height = (width * logo.naturalHeight) / logo.naturalWidth;
      ctx.drawImage(logo, x - width / 2, y - lifted(away ? 1.45 : 1.37) * m, width, height);
    }
    if (away) {
      ctx.fillStyle = BLACK;
      ctx.font = `800 ${0.2 * m}px system-ui, sans-serif`;
      ctx.fillText("10", x, y - lifted(1.14) * m);
    }
    ctx.restore();
    if (away) {
      shape([[-0.09, 1.57], [-0.05, 1.53], [0.05, 1.53], [0.09, 1.57]], BLACK);
      for (const side of [-1, 1]) oval(side * 0.13, 1.71, 0.025, 0.04, SKIN);
      oval(0, 1.73, 0.13, 0.15, HAIR);
    } else {
      limb([-0.09, 1.57], [0, 1.45], 0.035, BLACK);                       // V-neck
      limb([0.09, 1.57], [0, 1.45], 0.035, BLACK);
      oval(0, 1.72, 0.125, 0.15, SKIN);
      oval(0, 1.76, 0.135, 0.12, HAIR, Math.PI, Math.PI * 2);
      for (const side of [-1, 1]) oval(side * 0.045, 1.72, 0.014, 0.018, BLACK);
      limb([-0.035, 1.645], [0.035, 1.645], 0.012, "#7a3b2e");
    }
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
    drawSoccerBall(ctx, x, y, r, (ball.x + ball.y) / 25);
  }

  function draw({ player, pose, yaw, belt, ball, lit, outside, aimed }) {
    const away = Math.cos(player.face - yaw) >= -0.2;  // we see the player's back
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
    drawStands(performance.now());
    disc(PITCH, "#2f8f3a");
    disc(CIRCLE, null, "#eef6ee", 4);
    disc(0.12 * METRE(), "#eef6ee");  // centre spot
    drawOuter(belt, VIEW.back);
    drawWall(lit, VIEW.back, aimed);
    // Far things first. A held ball is always shown, even behind the player.
    const behind = ball && !ball.held && toCamera(ball.x, ball.y, 0)[2] > VIEW.back;
    if (ball && behind) drawBall(ball);
    if (behind) {  // see through the player when they would hide the ball
      const [bx] = project(toCamera(ball.x, ball.y, ball.h)), [px] = project(toCamera(player.x, player.y, 0));
      if (Math.abs(bx - px) < 0.45 * VIEW.focal / VIEW.back) ctx.globalAlpha = 0.4;
    }
    drawPlayer(player, pose, yaw, outside, away);
    ctx.globalAlpha = 1;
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

  // Where each window is on screen, without drawing: for taps when the
  // graphics-chip view is doing the drawing.
  function locate({ player, yaw }) {
    aim(player, yaw);
    const playerDepth = VIEW.back, cells = [];
    for (let column = 0; column < 28; column++) {
      const p = polar(PITCH, angleOf(column));
      const depth = toCamera(p.x, p.y, 0)[2];
      if (depth >= playerDepth - 0.5) cells.push({ column, depth });
    }
    cells.sort((a, b) => b.depth - a.depth);
    panels = [];
    for (const { column } of cells) {
      for (const level of ["low", "high"]) {
        const [h0, h1] = LEVELS[level], high = level === "high";
        const quad = clip(wallQuad(column, h0 - 0.1, h1 + 0.05));
        if (quad.length < 3) continue;
        panels.push({ points: quad,
                      window: column % 7 === 0 ? null : (Math.floor(column / 7) * 6 + (column % 7) - 1) * 2 + (high ? 2 : 1) });
      }
    }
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

  return { draw, locate, pick, bearing };
}
