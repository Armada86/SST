// The opening animation, ten seconds, set in the real stadium: a ball is kicked
// through a window, rolls to the channel at the outer net, rides to a tower, is
// lifted by the rings of a vertical conveyor onto the top of a spiral wire track
// and is fired back to the player. Tower 0 is shown cut away.
const INTRO_SECONDS = 10;
const INTRO_CAPTIONS = [[0, "Kick through a window and the ball lands outside the wall"],
                        [1.9, "It rides the channel at the net round to a tower"],
                        [3.6, "The rings of the vertical conveyor pick it up"],
                        [5.1, "They tip it onto the top of the spiral"],
                        [6.3, "One spiral holds the balls and feeds both shooters"],
                        [7.5, "The shooter fires it back to you"]];

function createIntro(T, ballMaterial, wall) {
  // Built in the tower's own terms: x outwards from the wall, y up, z along it.
  const scene = new T.Group();
  scene.position.set(0, 0, -wall);
  scene.rotation.y = Math.PI / 2;
  const camera = new T.PerspectiveCamera(46, 1, 0.1, 90);
  const world = (x, y, z) => [z, y, -(wall + x)];
  const local = ([x, y, z]) => [-z - wall, y, x];
  // A point by the angle from this tower, the distance from the centre and height.
  const around = (angle, radius, y) => [radius * Math.sin(angle), y, -radius * Math.cos(angle)];

  const standard = (opts) => new T.MeshStandardMaterial(opts);
  const steel = standard({ color: 0xc3ccd3, metalness: 0.9, roughness: 0.36 });
  const wire = standard({ color: 0xaeb6bc, metalness: 0.85, roughness: 0.32 });
  const frame = standard({ color: 0x7e3a2c, metalness: 0.45, roughness: 0.5 });
  const orange = standard({ color: 0xf08a1e, metalness: 0.1, roughness: 0.45 });
  const white = standard({ color: 0xe9edf0, roughness: 0.55 });
  const dark = standard({ color: 0x20262b, metalness: 0.6, roughness: 0.55 });
  const red = standard({ color: 0xc8281e, roughness: 0.45, metalness: 0.3 });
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

  box(0.62, 0.02, 0.5, dark, 1.3, 0.02, 0.78);  // the pit under the vertical conveyor

  // Tower frame in square tube, open on the side we look into.
  const [back, half, top] = [1.8, 0.9, 3.1];
  for (const x of [0, back]) for (const z of [-half, half]) box(0.05, top, 0.05, steel, x, top / 2, z);
  for (const y of [1.55, 2.5, top]) {
    box(back, 0.05, 0.05, steel, back / 2, y, -half);
    for (const x of [0, back]) box(0.05, 0.05, half * 2, steel, x, y, 0);
  }
  box(back, 0.05, 0.05, steel, back / 2, top, half);

  // The front of the tower faces the pitch, with a hole for each shooter.
  const panel = standard({ color: 0xdfe4e8, roughness: 0.6, transparent: true, opacity: 0.3, depthWrite: false });
  for (const [y0, y1] of [[0.05, 0.45], [0.85, 1.7], [2.12, top]]) box(0.03, y1 - y0, 1.5, panel, 0, (y0 + y1) / 2, 0);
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
  const spiral = { x: 1.08, r: 0.48, top: 2.95, pitch: 0.34, a0: 0.9 };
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
  const lift = { up: 1.3, down: 0.98, z: 0.78, bottom: -0.22, top: 3.3, gap: 0.6, speed: 1.9 };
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
  for (const z of [lift.z - 0.14, lift.z + 0.14]) {
    box(0.06, 3.35, 0.045, frame, middle, 1.45, z);
    for (const x of [lift.up, lift.down]) rod([x, lift.bottom, z * 0.985 + lift.z * 0.015], [x, lift.top, z * 0.985 + lift.z * 0.015], 0.011, dark);
    for (const y of [lift.bottom, lift.top]) {
      mesh(new T.CylinderGeometry(radius * 0.8, radius * 0.8, 0.035, 28), steel, middle, y, z).rotation.x = Math.PI / 2;
    }
  }
  for (const y of [lift.bottom, lift.top]) rod([middle, y, lift.z - 0.19], [middle, y, lift.z + 0.19], 0.028, steel);
  const count = Math.round(loop / lift.gap);
  const gap = loop / count;
  const rings = Array.from({ length: count }, () => {
    const ring = new T.Group();
    mesh(new T.TorusGeometry(0.105, 0.012, 8, 32), orange, 0, 0, 0, ring).rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) box(0.022, 0.022, 0.05, orange, 0, 0, side * 0.12, ring);
    scene.add(ring);
    return ring;
  });
  // The guide that takes a ball out of its ring at the top and into the spiral.
  const mouth = helix(0, spiral.r, 0);
  const tip = [middle - radius * 0.3, lift.top + radius + 0.06, lift.z];
  for (const dz of [-0.07, 0.07]) {
    path([[tip[0] + 0.05, tip[1] - 0.1, tip[2] + dz], [mouth[0], mouth[1] - 0.09, mouth[2] + dz]], 0.01, wire);
  }

  const R = 0.12;
  const shape = new T.SphereGeometry(R, 24, 16);
  const ball = () => mesh(shape, ballMaterial);
  const place = (m, p, roll) => {
    m.position.set(p[0], p[1], p[2]);
    m.rotation.set(roll, 0, roll * 0.6);
    m.visible = true;
  };

  // A glowing ring marks the ball the story follows.
  const marker = mesh(new T.TorusGeometry(0.2, 0.014, 8, 40),
                      new T.MeshBasicMaterial({ color: new T.Color(0xff9f1a).multiplyScalar(2.2) }));
  const hero = () => arriving.find((a) => a.hero).mesh;

  // The ring conveyor round the machine brings a ball to each rising ring.
  const speed = 2.4;                         // metres a second
  const reach = Math.asin(lift.z / BELT.radius);  // the angle of the elevator
  const onBeltAt = (seconds) => local(around(reach - (seconds * speed) / BELT.radius, BELT.radius, 0.13));
  const catchAt = 0.06, caught = catchAt - lift.bottom;
  const period = gap / lift.speed;
  const heroCatch = 3.7;                     // when the kicked ball reaches the elevator
  const release = straight + bend * 0.62;    // where a ball leaves its ring
  const ride = (release - caught) / lift.speed;
  const slide = 0.3, fall = 0.25;
  const arriving = [];
  for (let k = Math.ceil((-ride - heroCatch) / period); heroCatch + k * period < INTRO_SECONDS + 4; k++) {
    arriving.push({ at: heroCatch + k * period, hero: k === 0, order: arriving.length, mesh: ball() });
  }
  // A few more on the far side, on their way to the other towers.
  const passing = Array.from({ length: 14 }, (_, i) => ({ angle: 0.5 + i * 0.37, mesh: ball() }));

  // The kicked ball: from the player's foot, through a window, to the channel.
  const target = -2 * COLUMN;                // two windows along from the tower
  const [kickAt, throughAt, landAt] = [0.7, 1.4, 1.85];
  const foot = around(target, 0.45, 0.13), through = around(target, wall, 0.86);
  function kicked(m, t, landing) {
    if (t < kickAt) return place(m, local(foot), 0);
    if (t < throughAt) {
      const f = (t - kickAt) / (throughAt - kickAt);
      const p = mix3(foot, through, f);
      p[1] += Math.sin(Math.PI * f) * 0.35;
      return place(m, local(p), t * 16);
    }
    const f = (t - throughAt) / (landAt - throughAt);
    const p = mix3(local(through), landing, f);
    p[1] = mix(through[1], landing[1], f * f);
    place(m, p, t * 12);
  }

  // Balls already on the spiral: from the bottom outlet up to the upper one.
  const stored = [];
  for (let s = LOWER; s > UPPER - ds / 2; s -= ds) stored.push({ s, mesh: ball() });
  const shot = { at: 7.75, flight: 1.25, mesh: ball() };
  const muzzle = world(0.32, 1.91, 0), trap = around(0, 0.45, 0.13);
  function fired(t) {
    const since = t - shot.at, m = shot.mesh, way = chutes[0];
    if (since < -0.55) return place(m, helix(UPPER), 0);
    if (since < 0) {  // down the chute and in between the wheels
      const f = smooth(clamp((since + 0.55) / 0.45));
      const p = f < 0.6 ? mix3(way[0], way[1], f / 0.6) : mix3(way[1], way[2], (f - 0.6) / 0.4);
      return place(m, p, f * 8);
    }
    const f = clamp(since / shot.flight);
    const p = mix3(muzzle, trap, f);
    p[1] += Math.sin(Math.PI * f) * 0.55;
    place(m, local(p), Math.min(since, shot.flight) * 14);
  }

  // Camera: time, where it is, what it looks at (in the stadium's terms).
  const views = [
    [0, [1.5, 13.5, 9], [-0.6, 0, -2.5]],
    [1.2, [0.6, 8.6, 1.6], [-2.2, 0.3, -5.8]],
    [2.2, around(-0.56, 10.1, 2.5), around(-0.32, 8.3, 0.15)],
    [3.3, around(-0.26, 10.6, 2.3), around(0.0, 8.35, 0.25)],
    [3.95, world(3.5, 1.7, 2.9), world(1.3, 0.5, 0.55)],
    [4.5, world(3.5, 2.0, 3.0), world(1.25, 0.9, 0.55)],
    [5.4, world(2.9, 4.3, 2.9), world(1.05, 2.95, 0.3)],
    [6.1, world(2.7, 4.0, 3.1), world(1.0, 2.75, 0.2)],
    [6.75, world(3.4, 2.7, 4.2), world(0.9, 1.8, 0)],
    [7.35, world(0.04, 2.92, 0.82), world(0.38, 1.9, 0)],
    [8.0, world(0.03, 3.0, 0.92), world(0.24, 1.82, 0)],
    [8.85, [3.4, 4.0, -1.2], [-0.2, 0.6, -2.4]],
    [INTRO_SECONDS, [1.2, 6.0, 7.2], [0, 0.8, -3]],
  ];
  function film(t) {
    let i = 0;
    while (i < views.length - 2 && views[i + 1][0] <= t) i++;
    const [a, b] = [views[i], views[i + 1]];
    const f = smooth(clamp((t - a[0]) / (b[0] - a[0])));
    camera.position.set(...mix3(a[1], b[1], f));
    camera.lookAt(...mix3(a[2], b[2], f));
  }

  // Moves everything on to `t` and says what the stadium should be doing.
  function update(t) {
    film(t);
    rings.forEach((ring, i) => {
      const [x, y] = onLoop(caught + (t - heroCatch) * lift.speed + i * gap);
      ring.position.set(x, y, lift.z);
    });

    for (const a of arriving) {
      const since = t - a.at, m = a.mesh;
      if (a.hero && t < landAt) kicked(m, t, onBeltAt(a.at - landAt));
      else if (since < -fall) {  // coming round on the conveyor
        place(m, onBeltAt(-since), t * 10);
        m.visible = -since * speed < 12;
      } else if (since < 0) {  // off it and into the ring rising below
        const f = 1 + since / fall;
        place(m, mix3(onBeltAt(fall), [lift.up, catchAt + 0.07, lift.z], f), t * 10);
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
          const shift = s === rest ? ds * smooth(clamp((t - shot.at) / 0.3)) : 0;
          place(m, helix(s + shift), s * 26);
        }
      }
    }
    for (const p of passing) place(p.mesh, local(around(p.angle + (t * speed) / BELT.radius, BELT.radius, 0.13)), t * 10);
    // The stored balls move along once the lowest of them leaves for the chute.
    for (const b of stored) {
      const s = b.s + ds * smooth(clamp((t - shot.at + 0.4) / 0.35));
      place(b.mesh, helix(Math.min(s, UPPER)), s * 26);
      b.mesh.visible = s <= UPPER + 1e-6 || b.s > UPPER + ds / 2;
      if (b.s > UPPER + ds / 2) place(b.mesh, helix(b.s), b.s * 26);
    }
    fired(t);
    marker.visible = t < heroCatch + ride + 0.8;
    marker.position.copy(hero().position);
    marker.lookAt(camera.position);
    const spin = Math.max(0, t - 6.2) * clamp(t - 6.2) * 22;
    for (const w of wheels) w.wheel.rotation.y = w.side * spin;

    const receiving = t > 3;  // the player turns to the tower for the pass
    return {
      face: receiving ? -Math.PI / 2 : -Math.PI / 2 + target,
      kick: receiving ? 1 : clamp((t - kickAt + 0.27) / SWING_SECONDS),
      lit: t < landAt ? { column: -target / COLUMN, high: false, colour: COLOURS.green } : null,
      travelled: (t * speed) / BELT.radius,
      open: t > 3.4 && t < 8.6,  // see through the walls beside the tower
    };
  }

  return { group: scene, camera, update };
}
