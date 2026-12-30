// The opening animation, about seven seconds: a cutaway of one tower. Balls drop
// off the ground conveyor into the rings of a vertical conveyor, are tipped onto
// the top of a spiral wire track, and the spiral feeds both shooters.
// Seen from the side: the pitch is to the left (-x), the conveyor to the right.
const INTRO_SECONDS = 6.9;
const INTRO_CAPTIONS = [[0, "Balls drop from the conveyor into the rising rings"],
                        [2.1, "The vertical conveyor tips them onto the top of the spiral"],
                        [3.9, "One spiral holds the balls and feeds both shooters"],
                        [5.3, "A ball drops between the wheels and is fired"]];

function createIntro(T, ballMaterial, environment) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x1d3050);
  scene.environment = environment;
  scene.environmentIntensity = 0.3;
  const camera = new T.PerspectiveCamera(44, 1, 0.1, 60);
  scene.add(new T.HemisphereLight(0xcfe0ff, 0x20301f, 0.95));
  for (const [x, y, z, power, colour] of [[-2, 6, 5, 1.35, 0xfff0d8], [5, 3, 2, 0.65, 0x9fc0ff]]) {
    const light = new T.DirectionalLight(colour, power);
    light.position.set(x, y, z);
    scene.add(light);
  }

  const standard = (opts) => new T.MeshStandardMaterial(opts);
  const steel = standard({ color: 0xc3ccd3, metalness: 0.9, roughness: 0.36 });
  const wire = standard({ color: 0xaeb6bc, metalness: 0.85, roughness: 0.32 });
  const frame = standard({ color: 0x7e3a2c, metalness: 0.45, roughness: 0.5 });
  const orange = standard({ color: 0xf08a1e, metalness: 0.1, roughness: 0.45 });
  const white = standard({ color: 0xe9edf0, roughness: 0.55 });
  const dark = standard({ color: 0x20262b, metalness: 0.6, roughness: 0.55 });
  const red = standard({ color: 0xc8281e, roughness: 0.45, metalness: 0.3 });
  const green = ballMaterial.clone();  // the machine's own balls are green
  green.color = new T.Color(0x86d934);
  const mesh = (geometry, material, x = 0, y = 0, z = 0, parent = scene) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  const box = (w, h, d, material, x, y, z, parent) => mesh(new T.BoxGeometry(w, h, d), material, x, y, z, parent);
  const up = new T.Vector3(0, 1, 0);
  function rod(a, b, radius, material) {  // a bar between two points
    const from = new T.Vector3(...a), way = new T.Vector3(...b).sub(from), length = way.length();
    const m = mesh(new T.CylinderGeometry(radius, radius, length, 10), material);
    m.position.copy(from).addScaledVector(way, 0.5);
    m.quaternion.setFromUnitVectors(up, way.normalize());
    return m;
  }
  const path = (points, radius, material) => {
    for (let i = 1; i < points.length; i++) rod(points[i - 1], points[i], radius, material);
  };

  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

  // Ground: turf on the pitch side, concrete outside, a pit under the elevator.
  box(5, 0.1, 6, standard({ color: 0x2c8038, roughness: 0.95 }), -2.5, -0.05, 0);
  const concrete = standard({ color: 0x39434b, roughness: 0.95 });
  box(0.85, 0.1, 6, concrete, 0.425, -0.06, 0);
  box(2.2, 0.1, 6, concrete, 2.8, -0.06, 0);
  box(0.85, 0.1, 3.3, concrete, 1.275, -0.06, -1.35);
  box(0.85, 0.1, 1.95, concrete, 1.275, -0.06, 2.02);
  box(0.85, 0.05, 0.75, dark, 1.275, -0.42, 0.68);

  // Tower frame in square tube, open on the side we look into.
  const [back, half, top] = [1.8, 0.92, 3.1];
  for (const x of [0, back]) for (const z of [-half, half]) box(0.05, top, 0.05, steel, x, top / 2, z);
  for (const y of [1.55, 2.5, top]) {
    box(back, 0.05, 0.05, steel, back / 2, y, -half);
    for (const x of [0, back]) box(0.05, 0.05, half * 2, steel, x, y, 0);
  }
  box(back, 0.05, 0.05, steel, back / 2, top, half);

  // The front of the tower faces the pitch, with a hole for each shooter.
  const panel = standard({ color: 0xdfe4e8, roughness: 0.6, transparent: true, opacity: 0.3, depthWrite: false });
  for (const [y0, y1] of [[0.05, 0.45], [0.85, 1.7], [2.12, top]]) box(0.03, y1 - y0, half * 2, panel, 0, (y0 + y1) / 2, 0);
  for (const y of [0.65, 1.91]) mesh(new T.TorusGeometry(0.19, 0.018, 8, 36), red, 0, y, 0).rotation.y = Math.PI / 2;

  // Two shooters, one above the other: a pair of wide orange wheels each.
  const wheels = [];
  for (const y of [0.65, 1.91]) {
    for (const side of [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(0.32, y, side * 0.245);
      mesh(new T.CylinderGeometry(0.135, 0.135, 0.11, 36), orange, 0, 0, 0, wheel);
      mesh(new T.CylinderGeometry(0.045, 0.045, 0.13, 20), steel, 0, 0, 0, wheel);
      for (let n = 0; n < 3; n++) box(0.2, 0.114, 0.012, white, 0, 0, 0, wheel).rotation.y = (n * Math.PI) / 3;
      scene.add(wheel);
      wheels.push({ wheel, side, upper: y > 1 });
      mesh(new T.CylinderGeometry(0.035, 0.035, 0.08, 16), steel, 0.32, y - 0.09, side * 0.245);
      box(0.34, 0.12, 0.26, white, 0.34, y - 0.19, side * 0.245);       // motor housing
      box(0.14, 0.24, 0.015, white, 0.34, y - 0.01, side * 0.108);      // ball guard
    }
    box(0.46, 0.035, 0.2, white, 0.36, y - 0.14, 0);
  }

  // The spiral: two rails the balls sit on, a guard rail and upright wires.
  const spiral = { x: 0.86, r: 0.39, top: 2.95, pitch: 0.34, a0: 1.0 };
  const ds = 0.228 / (2 * Math.PI * spiral.r);  // one ball along it, in turns
  const [UPPER, LOWER] = [2.341, 5.341];        // turns down to each outlet
  const helix = (s, r = spiral.r, lift = 0) => {
    const a = spiral.a0 + 2 * Math.PI * s;
    return [spiral.x + r * Math.cos(a), spiral.top - s * spiral.pitch + lift, r * Math.sin(a)];
  };
  const rails = [[-0.075, -0.09], [0.075, -0.09], [0.135, 0.02]];
  const STEPS = Math.ceil(LOWER * 28);
  const track = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, 8), wire, STEPS * rails.length);
  const piece = new T.Object3D(), from = new T.Vector3(), way = new T.Vector3();
  let n = 0;
  for (const [dr, lift] of rails) {
    for (let i = 0; i < STEPS; i++) {
      from.set(...helix((LOWER * i) / STEPS, spiral.r + dr, lift));
      way.set(...helix((LOWER * (i + 1)) / STEPS, spiral.r + dr, lift)).sub(from);
      piece.position.copy(from).addScaledVector(way, 0.5);
      piece.scale.set(0.009, way.length() + 0.004, 0.009);
      piece.quaternion.setFromUnitVectors(up, way.normalize());
      piece.updateMatrix();
      track.setMatrixAt(n++, piece.matrix);
    }
  }
  scene.add(track);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + 0.2, r = spiral.r + 0.145;
    const x = spiral.x + r * Math.cos(a), z = r * Math.sin(a);
    rod([x, 0.92, z], [x, 3.0, z], 0.008, wire);
  }
  // From the spiral to each shooter.
  const chutes = [[UPPER, 1.91], [LOWER, 0.65]].map(([s, y]) => {
    const start = helix(s);
    const way = [start, [0.41, y + 0.19, 0], [0.32, y, 0]];
    for (const z of [-0.075, 0.075]) path(way.slice(0, 2).map(([px, py]) => [px, py - 0.09, z]), 0.01, wire);
    return way;
  });

  // Vertical conveyor: two chains carrying rings up beside the spiral.
  const lift = { up: 1.3, down: 0.98, z: 0.68, bottom: -0.22, top: 3.3, gap: 0.6, speed: 1.9 };
  const radius = (lift.up - lift.down) / 2, middle = (lift.up + lift.down) / 2;
  const straight = lift.top - lift.bottom, bend = Math.PI * radius;
  const loop = 2 * straight + 2 * bend;
  const onLoop = (d) => {  // the point `d` metres along the chain
    d = ((d % loop) + loop) % loop;
    if (d < straight) return [lift.up, lift.bottom + d];
    if ((d -= straight) < bend) return [middle + radius * Math.cos(d / radius), lift.top + radius * Math.sin(d / radius)];
    if ((d -= bend) < straight) return [lift.down, lift.top - d];
    const a = Math.PI + (d - straight) / radius;
    return [middle + radius * Math.cos(a), lift.bottom + radius * Math.sin(a)];
  };
  for (const z of [lift.z - 0.2, lift.z + 0.2]) {
    box(0.06, 3.35, 0.045, frame, middle, 1.45, z);
    for (const x of [lift.up, lift.down]) rod([x, lift.bottom, z * 0.985 + lift.z * 0.015], [x, lift.top, z * 0.985 + lift.z * 0.015], 0.011, dark);
    for (const y of [lift.bottom, lift.top]) {
      mesh(new T.CylinderGeometry(radius * 0.8, radius * 0.8, 0.035, 28), steel, middle, y, z).rotation.x = Math.PI / 2;
    }
  }
  for (const y of [lift.bottom, lift.top]) rod([middle, y, lift.z - 0.26], [middle, y, lift.z + 0.26], 0.028, steel);
  const count = Math.round(loop / lift.gap);
  const gap = loop / count;
  const rings = Array.from({ length: count }, () => {
    const ring = new T.Group();
    mesh(new T.TorusGeometry(0.105, 0.012, 8, 32), orange, 0, 0, 0, ring).rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) box(0.022, 0.022, 0.1, orange, 0, 0, side * 0.15, ring);
    scene.add(ring);
    return ring;
  });
  // The guide that takes a ball out of its ring at the top and into the spiral.
  const mouth = helix(0, spiral.r, 0);
  const tip = [middle - radius * 0.3, lift.top + radius + 0.06, lift.z];
  for (const dz of [-0.07, 0.07]) {
    path([[tip[0] + 0.05, tip[1] - 0.1, tip[2] + dz], [mouth[0], mouth[1] - 0.09, mouth[2] + dz]], 0.01, wire);
  }

  // The conveyor on the ground, running past the foot of the elevator.
  const belt = { x: 1.62, y: 0.2, speed: 1.1 };
  box(0.3, 0.03, 6, dark, belt.x, belt.y - 0.03, 0);
  for (const x of [-0.16, 0.16]) rod([belt.x + x, belt.y, -3], [belt.x + x, belt.y, 3], 0.018, steel);
  for (let z = -2.8; z <= 2.8; z += 0.7) box(0.05, belt.y - 0.05, 0.05, frame, belt.x, (belt.y - 0.05) / 2, z);
  const slats = Array.from({ length: 30 }, () => box(0.28, 0.012, 0.045, steel, belt.x, belt.y - 0.008, 0));

  const R = 0.11;
  const shape = new T.SphereGeometry(R, 24, 16);
  const ball = () => mesh(shape, green);
  const place = (m, p, roll) => {
    m.position.set(p[0], p[1], p[2]);
    m.rotation.set(roll, 0, roll * 0.6);
    m.visible = true;
  };

  // Every ring catches one ball, `period` seconds after the ring before it.
  const catchAt = 0.14, caught = catchAt - lift.bottom;
  const period = gap / lift.speed;
  const firstCatch = 0.2;
  const release = straight + bend * 0.62;       // where the ball leaves its ring
  const ride = (release - caught) / lift.speed; // seconds from catch to release
  const slide = 0.3, fall = 0.28;
  const feeds = [];
  for (let k = Math.floor(-(firstCatch + ride) / period) - 1; k < (INTRO_SECONDS - firstCatch) / period + 8; k++) {
    feeds.push({ k, at: firstCatch + k * period });
  }
  const arriving = feeds.filter((f) => f.at + ride >= 0).map((f, order) => ({ ...f, order, mesh: ball() }));

  // Balls already on the spiral: from the bottom outlet up to the upper one.
  const stored = [];
  for (let s = LOWER; s > UPPER - ds / 2; s -= ds) stored.push({ s, mesh: ball() });
  const shots = [{ at: 5.55, chute: chutes[0], y: 1.91, mesh: ball() },
                 { at: 6.15, chute: chutes[1], y: 0.65, mesh: ball() }];

  function fired(shot, t) {
    const since = t - shot.at, m = shot.mesh;
    if (since < -0.55) return void (m.visible = false);
    if (since < 0) {  // down the chute and in between the wheels
      const f = smooth(clamp((since + 0.55) / 0.45));
      const p = f < 0.6 ? mix3(shot.chute[0], shot.chute[1], f / 0.6) : mix3(shot.chute[1], shot.chute[2], (f - 0.6) / 0.4);
      return place(m, p, f * 8);
    }
    place(m, [0.32 - since * 5.5, shot.y + since * 0.5 - since * since * 2, 0], since * 20);
    m.visible = m.position.x > -3.5;
  }

  // Camera: time, where it is, what it looks at.
  const views = [[0, [3.5, 1.9, 2.5], [1.3, 0.45, 0.5]], [1.3, [3.4, 2.1, 2.6], [1.25, 0.75, 0.5]],
                 [2.4, [2.7, 4.3, 2.8], [1.05, 2.95, 0.3]], [3.6, [2.3, 4.0, 3.1], [0.95, 2.75, 0.2]],
                 [4.5, [-0.3, 2.6, 4.6], [0.75, 1.75, 0]], [5.2, [0.04, 2.92, 0.82], [0.38, 1.9, 0]],
                 [5.9, [0.03, 3.0, 0.92], [0.24, 1.82, 0]], [INTRO_SECONDS, [-0.4, 1.9, 4.6], [0.25, 1.35, 0]]];
  function film(t) {
    let i = 0;
    while (i < views.length - 2 && views[i + 1][0] <= t) i++;
    const [a, b] = [views[i], views[i + 1]];
    const f = smooth(clamp((t - a[0]) / (b[0] - a[0])));
    camera.position.set(...mix3(a[1], b[1], f));
    camera.lookAt(...mix3(a[2], b[2], f));
  }

  function update(t) {
    film(t);
    slats.forEach((s, i) => { s.position.z = ((i * 0.2 + t * belt.speed) % 6) - 3; });
    rings.forEach((ring, i) => {
      const [x, y] = onLoop(caught + (t - firstCatch) * lift.speed + i * gap);
      ring.position.set(x, y, lift.z);
    });

    for (const a of arriving) {
      const since = t - a.at, m = a.mesh;
      const onBelt = [belt.x, belt.y + R, lift.z];
      if (since < -fall) {  // coming along the conveyor
        place(m, [belt.x, belt.y + R, lift.z + (since + fall) * belt.speed], t * 10);
        m.visible = m.position.z > -2.9;
      } else if (since < 0) {  // dropping off it into the ring rising below
        const f = 1 + since / fall;
        const p = mix3(onBelt, [lift.up, catchAt + 0.07, lift.z], f);
        p[1] = mix(onBelt[1], catchAt + 0.07, f * f);
        place(m, p, t * 10);
      } else if (since < ride) {  // carried up in its ring
        const [x, y] = onLoop(caught + since * lift.speed);
        place(m, [x, y + 0.07, lift.z], 0);
      } else {  // tipped onto the spiral, then rolling down to the queue
        const gone = since - ride;
        const rest = Math.max(0, UPPER - ds * (a.order + 1));
        const [x, y] = onLoop(release);
        if (gone < slide) {
          const p = mix3([x, y + 0.07, lift.z], mouth, gone / slide);
          p[1] += Math.sin((gone / slide) * Math.PI) * 0.08;
          place(m, p, gone * 14);
        } else {
          const s = Math.min(rest, (gone - slide) * 2.4);
          const shift = s === rest ? ds * smooth(clamp((t - shots[0].at) / 0.3)) : 0;
          place(m, helix(s + shift), s * 26);
        }
      }
    }
    // The stored balls move along as the ones below them are fired.
    for (const b of stored) {
      const gate = b.s > UPPER + ds / 2 ? shots[1] : shots[0];
      const moved = ds * smooth(clamp((t - gate.at + 0.4) / 0.35));
      const s = b.s + moved;
      place(b.mesh, helix(Math.min(s, gate === shots[0] ? UPPER : LOWER)), s * 26);
      b.mesh.visible = s <= (gate === shots[0] ? UPPER : LOWER) + 1e-6;  // the one that left is the shot
    }
    for (const shot of shots) fired(shot, t);
    const spin = Math.max(0, t - 4.0) * clamp(t - 4.0) * 22;
    for (const w of wheels) w.wheel.rotation.y = w.side * spin;
  }

  return { scene, camera, update };
}
