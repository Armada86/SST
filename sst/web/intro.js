// The opening animation, about six seconds: a cutaway of one tower showing the
// conveyor, the elevator, the basket at the top and a ball going into a shooter.
// Seen from the side: the pitch is to the left (-x), the conveyor to the right.
const INTRO_SECONDS = 6.6;
const INTRO_CAPTIONS = [[0, "Balls ride the conveyor to the tower and up the elevator"],
                        [2.4, "They fill the basket at the top of the tower"],
                        [4.1, "A ball rolls into the shooter and is fired onto the pitch"]];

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
  const orange = standard({ color: 0xe0691c, metalness: 0.55, roughness: 0.4 });
  const dark = standard({ color: 0x20262b, metalness: 0.6, roughness: 0.55 });
  const rubber = standard({ color: 0x1c1c1c, roughness: 0.85 });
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

  // Ground: turf on the pitch side, concrete outside.
  box(5, 0.1, 6, standard({ color: 0x2c8038, roughness: 0.95 }), -2.5, -0.05, 0);
  box(4, 0.1, 6, standard({ color: 0x39434b, roughness: 0.95 }), 2, -0.06, 0);

  // Tower frame in square tube, open on the side we look into.
  const [front, back, half, top] = [0, 1.98, 0.74, 3.1];
  for (const x of [front, back]) for (const z of [-half, half]) box(0.05, top, 0.05, steel, x, top / 2, z);
  for (const y of [0.42, 1.55, 2.42, top]) {
    box(back, 0.05, 0.05, steel, back / 2, y, -half);
    for (const x of [front, back]) box(0.05, 0.05, half * 2, steel, x, y, 0);
  }
  box(back, 0.05, 0.05, steel, back / 2, top, half);

  // The front of the tower faces the pitch, with a hole for each shooter.
  const panel = standard({ color: 0xdfe4e8, roughness: 0.6, transparent: true, opacity: 0.35, depthWrite: false });
  for (const [y0, y1] of [[0.05, 0.45], [0.85, 1.7], [2.12, top]]) box(0.03, y1 - y0, half * 2, panel, front, (y0 + y1) / 2, 0);
  for (const y of [0.65, 1.91]) mesh(new T.TorusGeometry(0.19, 0.018, 8, 36), red, front, y, 0).rotation.y = Math.PI / 2;

  // Two shooters, each a pair of wheels with their motors.
  const wheels = [];
  for (const y of [0.65, 1.91]) {
    box(0.55, 0.04, 0.8, dark, 0.4, y - 0.17, 0);
    for (const side of [-1, 1]) {
      const wheel = new T.Group();
      wheel.position.set(0.32, y, side * 0.228);
      mesh(new T.CylinderGeometry(0.12, 0.12, 0.09, 32), rubber, 0, 0, 0, wheel);
      mesh(new T.CylinderGeometry(0.05, 0.05, 0.1, 20), steel, 0, 0, 0, wheel);
      for (let n = 0; n < 3; n++) box(0.19, 0.096, 0.018, orange, 0, 0, 0, wheel).rotation.y = (n * Math.PI) / 3;
      scene.add(wheel);
      wheels.push({ wheel, side, y });
      mesh(new T.CylinderGeometry(0.07, 0.07, 0.2, 20), dark, 0.32, y - 0.29, side * 0.228);
    }
  }

  // Ramp from the basket down to the upper shooter.
  const chute = [[1.02, 2.46], [0.72, 2.14], [0.52, 1.93], [0.32, 1.9]];
  for (const z of [-0.085, 0.085]) {
    for (let i = 0; i < 3; i++) rod([chute[i][0], chute[i][1] - 0.1, z], [chute[i + 1][0], chute[i + 1][1] - 0.1, z], 0.014, steel);
  }

  // The basket: a wire tray at the top of the tower.
  const [b0, b1, floor, rim] = [0.82, 1.52, 2.46, 2.86];
  for (let i = 0; i <= 6; i++) {
    const x = b0 + ((b1 - b0) * i) / 6;
    rod([x, floor - 0.02 + (x - b0) * 0.12, -0.45], [x, floor - 0.02 + (x - b0) * 0.12, 0.45], 0.008, steel);
    for (const z of [-0.45, 0.45]) rod([x, floor, z], [x, rim, z], 0.006, steel);
  }
  for (const z of [-0.45, 0.45]) { rod([b0, floor, z], [b1, floor + 0.08, z], 0.012, orange); rod([b0, rim, z], [b1, rim, z], 0.012, orange); }
  for (const x of [b0, b1]) rod([x, rim, -0.45], [x, rim, 0.45], 0.012, orange);

  // Elevator at the back of the tower, its chain carrying cups upwards.
  const lift = { x: 1.76, top: 3.34 };
  for (const z of [-0.2, 0.2]) {
    box(0.04, lift.top, 0.04, orange, lift.x + 0.14, lift.top / 2, z);
    rod([lift.x + 0.08, 0.1, z], [lift.x + 0.08, lift.top, z], 0.012, dark);
  }
  for (const y of [0.14, lift.top]) rod([lift.x + 0.08, y, -0.24], [lift.x + 0.08, y, 0.24], 0.06, dark);
  const cups = Array.from({ length: 7 }, () => {
    const cup = new T.Group();
    box(0.2, 0.025, 0.3, orange, -0.02, 0, 0, cup);
    box(0.025, 0.09, 0.3, orange, 0.08, 0.04, 0, cup);
    scene.add(cup);
    return cup;
  });
  // Ramp from the top of the elevator into the basket.
  for (const z of [-0.1, 0.1]) rod([lift.x - 0.08, lift.top - 0.12, z], [b1 - 0.04, rim + 0.02, z], 0.012, steel);

  // The conveyor, running past behind the tower.
  box(0.42, 0.03, 6, dark, lift.x, 0.02, 0);
  for (const x of [-0.23, 0.23]) rod([lift.x + x, 0.06, -3], [lift.x + x, 0.06, 3], 0.022, steel);
  const slats = Array.from({ length: 30 }, () => box(0.38, 0.015, 0.05, steel, lift.x, 0.04, 0));

  const R = 0.11;
  const ball = () => mesh(new T.SphereGeometry(R, 28, 18), ballMaterial);
  // Where the arriving balls come to rest, on top of those already there.
  const slot = (i) => [b0 + 0.13 + (i % 3) * 0.22, floor + 0.13 + Math.floor(i / 6) * 0.2 + (i % 3) * 0.028, i % 6 < 3 ? -0.14 : 0.14];
  const waiting = [0, 1, 2, 3].map((i) => { const m = ball(); m.position.set(...slot(i)); return m; });
  const arriving = Array.from({ length: 6 }, (_, i) => ({ mesh: ball(), at: 0.25 + i * 0.55, rest: slot(i + 4) }));
  const shot = ball(), next = ball();

  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (v) => v * v * (3 - 2 * v);
  const mix = (a, b, t) => a + (b - a) * t;
  function along(points, t) {  // a point part of the way along a path
    const i = Math.min(points.length - 2, Math.floor(t * (points.length - 1)));
    const f = t * (points.length - 1) - i;
    return [mix(points[i][0], points[i + 1][0], f), mix(points[i][1], points[i + 1][1], f)];
  }
  // Camera: time, where it is, what it looks at.
  const shots = [[0, [4.6, 2.2, 6.0], [1.0, 1.45, 0]], [2.0, [3.6, 3.1, 4.4], [1.2, 2.15, 0]],
                 [3.4, [1.9, 3.7, 2.8], [1.2, 2.65, 0]], [4.6, [0.7, 2.5, 2.3], [0.45, 1.95, 0]],
                 [INTRO_SECONDS, [0.3, 2.4, 3.1], [-0.2, 1.85, 0]]];
  function film(t) {
    const i = Math.max(0, shots.findIndex((s) => s[0] > t) - 1);
    const a = shots[t >= INTRO_SECONDS ? shots.length - 2 : i], b = shots[t >= INTRO_SECONDS ? shots.length - 1 : i + 1];
    const f = smooth(clamp((t - a[0]) / (b[0] - a[0])));
    camera.position.set(mix(a[1][0], b[1][0], f), mix(a[1][1], b[1][1], f), mix(a[1][2], b[1][2], f));
    camera.lookAt(mix(a[2][0], b[2][0], f), mix(a[2][1], b[2][1], f), mix(a[2][2], b[2][2], f));
  }

  function update(t) {
    film(t);
    slats.forEach((s, i) => { s.position.z = ((i * 0.2 + t * 1.1) % 6) - 3; });
    cups.forEach((c, i) => c.position.set(lift.x - 0.04, 0.02 + ((i * 0.48 + t * 1.5) % 3.3), 0));
    for (const a of arriving) {
      const since = t - a.at, m = a.mesh;
      if (since < 0) {  // still on the belt
        m.position.set(lift.x, R + 0.05, since * 1.3);
        m.rotation.set(t * 11, 0, 0);
      } else if (since < 1.5) {  // going up
        m.position.set(lift.x - 0.03, mix(R + 0.05, lift.top + 0.06, since / 1.5), 0);
      } else {  // over the top and down into the basket
        const f = clamp((since - 1.5) / 0.5);
        m.position.set(mix(lift.x - 0.03, a.rest[0], f), mix(lift.top + 0.06, a.rest[1], f * f),
                       mix(0, a.rest[2], f));
        m.rotation.z = f * 6;
      }
      m.visible = m.position.z > -2.9;
    }
    // A ball leaves the basket, waits between the wheels and is fired.
    const roll = clamp((t - 3.9) / 1.1), fire = t - 5.45;
    if (fire < 0) {
      const [x, y] = along(chute, smooth(roll));
      shot.position.set(x, y, 0);
      shot.rotation.z = roll * 9;
    } else {
      shot.position.set(0.32 - fire * 5.5, 1.9 + fire * 0.5 - fire * fire * 2, 0);
      shot.rotation.z = fire * 20;
    }
    shot.visible = shot.position.x > -3.5;
    next.visible = t > 5.6;  // the following ball takes its place
    const [nx, ny] = along(chute, smooth(clamp((t - 5.6) / 0.9)));
    next.position.set(nx, ny, 0);
    next.rotation.z = t * 6;
    const spin = Math.max(0, t - 3.6) * Math.min(1, Math.max(0, t - 3.6)) * 22;
    for (const w of wheels) w.wheel.rotation.y = w.y > 1 ? w.side * spin : 0;
  }

  return { scene, camera, update };
}
