// The 3D view drawn on the graphics chip with Three.js: instanced crowd and
// grass, physically based materials with textures made here in code, glowing
// lights, floodlight beams and colour grading. It uses the same camera as
// view3d.js, which still handles taps and stands in if WebGL is unavailable.
function createViewGL(canvas) {
  const T = SSTHREE;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera((2 * Math.atan(400 / VIEW.focal) * 180) / Math.PI, 1, VIEW.near, 90);
  let high = true, composer = null, scenePass = null, bloom = null, intro = null, frame = 0, size = "", rolled = 0, lastBall = null;
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const metres = (p) => [(p.x - MID) / METRE(), (p.y - MID) / METRE()];

  // ---- textures made in code ------------------------------------------------
  function texture(w, h, paint, { colour = true, repeat = null } = {}) {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    const t = new T.CanvasTexture(c);
    if (colour) t.colorSpace = T.SRGBColorSpace;
    if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
    t.anisotropy = 4;
    return t;
  }
  const speckle = (ctx, w, h, n, colours, long = 2) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = colours[Math.floor(random() * colours.length)];
      ctx.fillRect(random() * w, random() * h, 1.5, 1 + random() * long);
    }
  };
  // A surface's bumps, worked out from the brightness of a painted pattern.
  function normals(paint, w, h, strength, repeat) {
    return texture(w, h, (ctx) => {
      paint(ctx, w, h);
      const src = ctx.getImageData(0, 0, w, h).data, out = ctx.createImageData(w, h);
      const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength;
        const len = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
        out.data.set([(dx / len + 1) * 127.5, (dy / len + 1) * 127.5, (1 / len + 1) * 127.5, 255], i);
      }
      ctx.putImageData(out, 0, 0);
    }, { colour: false, repeat });
  }
  const grain = (ctx, w, h) => {
    ctx.fillStyle = "#808080"; ctx.fillRect(0, 0, w, h);
    speckle(ctx, w, h, w * 9, ["#555", "#777", "#999", "#bbb"], 4);
  };

  const standard = (opts) => new T.MeshStandardMaterial(opts);
  const mesh = (geometry, material, parent = scene) => {
    const m = new T.Mesh(geometry, material);
    parent.add(m);
    return m;
  };
  const flat = (m, y) => { m.rotation.x = -Math.PI / 2; m.position.y = y; return m; };
  const text = (label, colour, w = 128, h = 64, px = 46) => texture(w, h, (ctx) => {
    ctx.font = `800 ${px}px system-ui, sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    ctx.lineWidth = 8; ctx.strokeStyle = "rgba(0,0,0,.75)";
    ctx.strokeText(label, w / 2, h / 2);
    ctx.fillStyle = colour;
    ctx.fillText(label, w / 2, h / 2);
  });
  const decal = (map, w, h, parent, opts = {}) =>
    mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false, ...opts }), parent);

  // The club badge arrives a moment later than everything else.
  const badge = texture(512, 256, () => {});
  const logo = new Image();
  logo.onload = () => {
    const c = badge.image, ctx = c.getContext("2d");
    c.width = logo.naturalWidth; c.height = logo.naturalHeight;
    ctx.drawImage(logo, 0, 0);
    badge.dispose();
    badge.needsUpdate = true;
  };
  logo.src = BADGE;
  const badgeShape = 0.58;  // height over width
  const parts = createParts(T);
  const spinning = [];  // the wheels of each shooter, by its number

  // ---- sky and light ----------------------------------------------------------
  scene.background = texture(4, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, "#03060d"); sky.addColorStop(0.45, "#15263c"); sky.addColorStop(1, "#05080a");
    ctx.fillStyle = sky; ctx.fillRect(0, 0, 4, 256);
  });
  const pmrem = new T.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.22;
  scene.add(new T.HemisphereLight(0xbfd8ff, 0x1c3a22, 0.6));
  for (const [x, y, z, power] of [[8, 14, 6, 0.95], [-9, 12, -7, 0.55]]) {
    const sun = new T.DirectionalLight(0xfff2dd, power);
    sun.position.set(x, y, z);
    scene.add(sun);
  }

  // ---- pitch ------------------------------------------------------------------
  const wall = PITCH / METRE();  // 6.75 m
  const turf = (ctx, w, h) => {
    for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? "#2b8236" : "#35963f"; ctx.fillRect((i * w) / 8, 0, w / 8 + 1, h); }
    speckle(ctx, w, h, 60000, ["#1f6b2a", "#3fa64a", "#57b552", "#256f2e"], 4);
  };
  flat(mesh(new T.CircleGeometry(wall, 96), standard({
    map: texture(1024, 1024, turf), roughness: 0.95,
    normalMap: normals(grain, 256, 256, 2.5, [14, 14]),
  })), 0);
  flat(mesh(new T.CircleGeometry(40, 64), standard({ color: 0x10261a, roughness: 1 })), -0.03);
  // Turf runs on outside the windows, to the channel at the net.
  flat(mesh(new T.RingGeometry(wall, BELT.radius - 0.075, 160), standard({ color: 0x236b2d, roughness: 0.95 })), -0.005);
  const circle = CIRCLE / METRE();
  flat(mesh(new T.RingGeometry(circle - 0.05, circle + 0.05, 96),
            standard({ color: 0xcfd8cf, roughness: 0.9 })), 0.012);
  flat(mesh(new T.CircleGeometry(0.12, 32), standard({ color: 0xcfd8cf, roughness: 0.9 })), 0.012);  // centre spot

  // Blades of grass, all one shape drawn many times.
  const blade = new T.BufferGeometry();
  blade.setAttribute("position", new T.Float32BufferAttribute([-0.008, 0, 0, 0.008, 0, 0, 0, 0.055, 0], 3));
  blade.setAttribute("normal", new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const blades = new T.InstancedMesh(blade, standard({ side: T.DoubleSide, roughness: 1 }), 24000);
  const dummy = new T.Object3D(), tint = new T.Color();
  for (let i = 0; i < blades.count; i++) {
    const r = Math.sqrt(random()) * (wall - 0.1), a = random() * Math.PI * 2;
    dummy.position.set(r * Math.cos(a), 0, r * Math.sin(a));
    dummy.rotation.set((random() - 0.5) * 0.6, random() * Math.PI, (random() - 0.5) * 0.6);
    dummy.scale.setScalar(0.6 + random() * 0.8);
    if (Math.abs(r - circle) < 0.07 || r < 0.14) dummy.scale.setScalar(0.001);  // keep the line clean
    dummy.updateMatrix();
    blades.setMatrixAt(i, dummy.matrix);
    blades.setColorAt(i, tint.setHSL(0.34 + random() * 0.04, 0.6, 0.14 + random() * 0.1));
  }
  scene.add(blades);

  // ---- the wall: 24 pairs of windows and 4 towers ------------------------------
  const brushed = texture(256, 256, (ctx) => {
    ctx.fillStyle = "#777"; ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(${random() > 0.5 ? "255,255,255" : "0,0,0"},.18)`;
      ctx.fillRect(random() * 256, random() * 256, 1, 20 + random() * 60);
    }
  }, { colour: false });
  const chord = 2 * wall * Math.sin(COLUMN / 2);
  const boards = new Map(ADS.map(([name, back, ink]) => [name, texture(512, 160, (ctx) => {
    ctx.fillStyle = back;
    ctx.fillRect(0, 0, 512, 160);
    let px = 104;
    do ctx.font = `italic 900 ${px -= 4}px system-ui, sans-serif`;
    while (ctx.measureText(name).width > 460);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = ink;
    ctx.fillText(name, 256, 84);
  })]));
  const columns = [], glows = new Map(), aims = [], headers = [];
  const box = (w, h, d, material, x, y, z, parent) => {
    const m = mesh(parts.box(w, h, d), material, parent);
    m.position.set(x, y, z);
    return m;
  };
  // A rectangle outline made of four bars.
  function outline(w, y0, y1, thick, material, parent) {
    const g = new T.Group();
    box(w, thick, thick, material, 0, y0, 0, g);
    box(w, thick, thick, material, 0, y1, 0, g);
    box(thick, y1 - y0, thick, material, -w / 2, (y0 + y1) / 2, 0, g);
    box(thick, y1 - y0, thick, material, w / 2, (y0 + y1) / 2, 0, g);
    parent.add(g);
    return g;
  }
  for (let column = 0; column < 28; column++) {
    const a = angleOf(column), tower = column % 7 === 0, k = Math.floor(column / 7);
    const g = new T.Group();  // its x runs along the wall, its z towards the middle
    const r = wall * Math.cos(COLUMN / 2);
    g.position.set(r * Math.cos(a), 0, r * Math.sin(a));
    g.rotation.y = -Math.PI / 2 - a;
    scene.add(g);
    const metal = standard({ color: 0xd5dde3, metalness: 0.85, roughness: 0.9, roughnessMap: brushed });
    const white = standard({ color: 0xd9dee2, roughness: 0.6, metalness: 0.05 });
    for (const x of [-chord / 2, chord / 2]) box(0.045, 3.6, 0.09, metal, x, 1.8, 0, g);
    // The laser beams, fitted behind the posts as on the machine: a yellow bar
    // with a black stripe on each side of the window, low and high, on white
    // brackets, with a white box between them at the middle rail.
    const sensor = standard({ color: 0xe6ae0a, roughness: 0.4, metalness: 0.2 });
    const black = standard({ color: 0x14130f, roughness: 0.5 });
    const fitting = standard({ color: 0xeef0f2, roughness: 0.45, metalness: 0.1 });
    for (const side of [-1, 1]) {
      const x = side * (chord / 2 - 0.066);
      for (const [y0, y1] of [[0.13, 1.51], [1.67, 3.01]]) {
        const y = (y0 + y1) / 2, long = y1 - y0;
        box(0.068, long, 0.045, sensor, x, y, -0.09, g);
        for (const z of [-0.0665, -0.1135]) box(0.021, long - 0.05, 0.004, black, x, y, z, g);
        for (const [end, way] of [[y0, 1], [y1, -1]]) {
          box(0.07, 0.022, 0.047, black, x, end, -0.09, g);                 // end cap
          box(0.078, 0.085, 0.062, fitting, x, end + way * 0.06, -0.09, g);  // bracket
          for (const dy of [-0.02, 0.02]) box(0.018, 0.018, 0.068, black, x, end + way * 0.06 + dy, -0.09, g);
        }
      }
      box(0.085, 0.25, 0.085, fitting, side * (chord / 2 - 0.035), 1.59, -0.08, g);
    }
    for (const y of [0.11, 1.59, 3.08]) box(chord, 0.075, 0.09, metal, 0, y, 0, g);
    const boltMetal = standard({ color: 0x8d979e, metalness: 0.95, roughness: 0.35 });
    const joints = [];
    for (const x of [-chord / 2 + 0.07, chord / 2 - 0.07]) for (const y of [0.11, 1.59, 3.08]) {
      box(0.13, 0.11, 0.012, metal, x, y, 0.045, g);  // a gusset plate over the joint
      for (const dx of [-0.038, 0.038]) joints.push([x + dx, y, 0.057]);
    }
    if (tower) {
      for (const [h0, h1] of [LEVELS.low, LEVELS.high]) for (const x of [-chord / 2 + 0.14, chord / 2 - 0.14]) {
        joints.push([x, h0 + 0.12, 0.025], [x, h1 - 0.12, 0.025]);
      }
    }
    const bolts = new T.InstancedMesh(parts.bolt, boltMetal, joints.length);
    const at = new T.Object3D();
    joints.forEach((p, i) => { at.position.set(...p); at.updateMatrix(); bolts.setMatrixAt(i, at.matrix); });
    g.add(bolts);
    const header = box(chord, 0.5, 0.05, white, 0, 3.36, 0, g);  // the board above the windows
    if (tower) {  // the club's own board, on the line with the sponsors
      const crest = decal(badge, 0.46 / badgeShape, 0.46, g, { map: badge });
      crest.position.set(0, 3.36, 0.05);
      headers[column] = [header, crest];
    } else {
      const map = boards.get(adFor(column)[0]);
      decal(map, chord - 0.07, 0.44, g, { color: 0xdddddd }).position.set(0, 3.36, 0.05);
    }
    for (const level of ["low", "high"]) {
      const up = level === "high", [h0, h1] = LEVELS[level], y = (h0 + h1) / 2;
      const number = tower ? k * 2 + (up ? 2 : 1) : (k * 6 + (column % 7) - 1) * 2 + (up ? 2 : 1);
      if (tower) {
        const hole = SHOOTER_HEIGHT[level], wide = 0.66, tall = 0.42;
        const [foot, head] = [hole - tall / 2, hole + tall / 2];
        // The panel is built round a real opening, with the shooter behind it.
        for (const side of [-1, 1]) box((chord - wide) / 2, h1 - h0, 0.04, white, side * (chord + wide) / 4, y, 0, g);
        box(wide, foot - h0, 0.04, white, 0, (h0 + foot) / 2, 0, g);
        box(wide, h1 - head, 0.04, white, 0, (head + h1) / 2, 0, g);
        const dark = standard({ color: 0x0b0f13, roughness: 0.8, metalness: 0.3 });
        const orange = standard({ color: 0xf07a1a, roughness: 0.45, metalness: 0.1 });
        const red = standard({ color: 0xb4271c, roughness: 0.4, metalness: 0.5 });
        box(wide + 0.1, tall + 0.14, 0.02, dark, 0, hole - 0.02, -0.34, g);
        box(wide, 0.035, 0.3, dark, 0, foot - 0.02, -0.17, g);
        const pair = [];
        for (const side of [-1, 1]) {
          const wheel = parts.wheel(orange, metal, white);
          wheel.position.set(side * 0.2, hole, -0.15);
          const motor = parts.motor(white, metal);
          motor.position.set(side * 0.2, hole - 0.15, -0.16);
          g.add(wheel, motor);
          pair.push({ wheel, side });
          box(0.04, tall + 0.04, 0.05, red, side * (wide / 2 + 0.015), hole, 0.02, g);
        }
        for (const edge of [foot - 0.015, head + 0.015]) box(wide + 0.11, 0.04, 0.05, red, 0, edge, 0.02, g);
        spinning[number] = pair;
        decal(text("S" + number, "#ff6a3d"), 0.6, 0.3, g).position.set(0, hole + 0.38, 0.04);
      } else {
        decal(text(String(number), "#ffffff"), 0.56, 0.28, g).position.set(0, y, 0.03);
      }
      const light = new T.MeshBasicMaterial({ color: 0xffffff });
      const veil = new T.MeshBasicMaterial({ transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide });
      const glow = new T.Group();
      outline(chord - 0.11, h0 + 0.05, h1 - 0.03, 0.055, light, glow);
      mesh(new T.PlaneGeometry(chord - 0.11, h1 - h0 - 0.08), veil, glow).position.y = y + 0.01;
      glow.position.z = 0.06;
      glow.visible = false;
      g.add(glow);
      glows.set(column + level, { glow, light, veil });
    }
    const dashes = new T.Group(), yellow = new T.MeshBasicMaterial({ color: 0xffd21a });
    const [bottom, top] = [LEVELS.low[0], LEVELS.high[1]];
    for (let i = 0; i < 7; i++) for (const y of [bottom, top]) box(chord / 11, 0.035, 0.02, yellow, -chord / 2 + chord * (i + 0.5) / 7, y, 0, dashes);
    for (let i = 0; i < 12; i++) for (const x of [-chord / 2 + 0.04, chord / 2 - 0.04]) box(0.035, 0.14, 0.02, yellow, x, bottom + (top - bottom) * (i + 0.5) / 12, 0, dashes);
    dashes.position.z = 0.09;
    dashes.visible = false;
    g.add(dashes);
    aims.push(dashes);
    const materials = [];
    g.traverse((o) => { if (o.material) materials.push([o.material, o.material.opacity, o.material.transparent]); });
    columns.push({ g, x: g.position.x, z: g.position.z, materials, faint: false });
  }

  // The intro cuts tower 0 open, but leaves its board in place.
  const cutAway = columns[0].g.children.filter((o) => o.visible && !headers[0].includes(o));

  // ---- outer frame and net -----------------------------------------------------
  const netMap = texture(256, 256, (ctx) => {
    ctx.strokeStyle = "rgba(70,165,105,.9)"; ctx.lineWidth = 2.5;
    for (let i = 0; i <= 8; i++) {
      const p = (i * 256) / 8;
      ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 256); ctx.moveTo(0, p); ctx.lineTo(256, p); ctx.stroke();
    }
  }, { repeat: [2, 3] });
  const frameSteel = standard({ color: 0x9aa7b0, metalness: 0.8, roughness: 0.62 });
  const span = 2 * FRAME.radius * Math.sin(Math.PI / 24);
  const bays = Array.from({ length: 24 }, (_, i) => {
    const a = ((i + 0.5) / 24) * Math.PI * 2, r = FRAME.radius * Math.cos(Math.PI / 24);
    const g = new T.Group();
    g.position.set(r * Math.cos(a), 0, r * Math.sin(a));
    g.rotation.y = -Math.PI / 2 - a;
    decal(netMap, span, FRAME.height, g, { side: T.DoubleSide, opacity: 0.45 }).position.y = FRAME.height / 2;
    box(span, 0.06, 0.06, frameSteel, 0, FRAME.height, 0, g);
    box(0.06, FRAME.height, 0.06, frameSteel, -span / 2, FRAME.height / 2, 0, g);
    scene.add(g);
    return g;
  });

  // ---- ball return ------------------------------------------------------------
  // As on the machine: the balls run in a slot between a strip of turf and a
  // paved kerb, held in by a low wire fence at the foot of the net.
  const chain = standard({ color: 0x252c31, metalness: 0.7, roughness: 0.55 });
  const dark = standard({ color: 0x10130f, roughness: 0.9 });
  flat(mesh(new T.RingGeometry(BELT.radius - 0.075, BELT.radius + 0.075, 160), dark), 0.004);
  flat(mesh(new T.RingGeometry(wall + 0.05, wall + 0.075, 128), dark), 0.002);  // the seam in the turf
  const slats = new T.InstancedMesh(new T.BoxGeometry(0.12, 0.006, 0.025),
                                    standard({ color: 0x2b302c, roughness: 0.8 }), 240);
  const paver = standard({ color: 0xa79a92, roughness: 0.95, normalMap: normals(grain, 128, 128, 1.5, [2, 2]) });
  const KERB = BELT.radius + 0.19, FENCE = BELT.radius + 0.27;
  const pavers = new T.InstancedMesh(new T.BoxGeometry(0.215, 0.05, 0.22), paver, 252);
  const clips = new T.InstancedMesh(new T.BoxGeometry(0.075, 0.05, 0.05), frameSteel, 126);
  const lay = (instances, radius, y) => {
    for (let i = 0; i < instances.count; i++) {
      const a = (i / instances.count) * Math.PI * 2;
      dummy.position.set(radius * Math.cos(a), y, radius * Math.sin(a));
      dummy.rotation.set(0, -a - Math.PI / 2, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      instances.setMatrixAt(i, dummy.matrix);
    }
    scene.add(instances);
  };
  lay(pavers, KERB, 0.025);
  lay(clips, FENCE - 0.05, 0.075);
  const wire = texture(64, 64, (ctx) => {  // diamond wire mesh
    ctx.strokeStyle = "#5f8a6c"; ctx.lineWidth = 5;
    for (const [a, b] of [[0, 64], [64, 0]]) { ctx.beginPath(); ctx.moveTo(0, a); ctx.lineTo(64, b); ctx.stroke(); }
  }, { repeat: [420, 4] });
  mesh(new T.CylinderGeometry(FENCE, FENCE, 0.52, 160, 1, true),
       new T.MeshBasicMaterial({ map: wire, transparent: true, side: T.DoubleSide, depthWrite: false })).position.y = 0.31;
  for (const y of [0.3, 0.57]) flat(mesh(new T.TorusGeometry(FENCE, 0.014, 6, 160), frameSteel), y);
  const redSteel = standard({ color: 0x7e3a2c, metalness: 0.45, roughness: 0.5 });
  const lifts = [], rings = [];
  const ringSteel = standard({ color: 0xe0701c, metalness: 0.55, roughness: 0.4 });
  for (let k = 0; k < 4; k++) {  // an elevator behind each tower: posts, sprockets, chains and rings
    const a = -Math.PI / 2 - (k * Math.PI) / 2, g = new T.Group();
    g.position.set((BELT.radius + 0.05) * Math.cos(a), 0, (BELT.radius + 0.05) * Math.sin(a));
    g.rotation.y = -Math.PI / 2 - a;  // x along the wall, z towards the middle
    scene.add(g);
    for (const x of [-0.17, 0.17]) {
      box(0.06, BELT.lift + 0.2, 0.06, redSteel, x, (BELT.lift + 0.2) / 2, -0.03, g);
      box(0.012, BELT.lift, 0.012, chain, x * 0.82, BELT.lift / 2 + 0.05, 0.02, g);
      box(0.14, 0.025, 0.16, frameSteel, x, 0.012, -0.02, g);  // its foot plate
    }
    for (const y of [0.55, 1.45, BELT.lift + 0.18]) box(0.4, 0.035, 0.035, redSteel, 0, y, -0.05, g);
    for (const y of [0.16, BELT.lift + 0.06]) {
      const shaft = mesh(new T.CylinderGeometry(0.018, 0.018, 0.42, 10), frameSteel, g);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.set(0, y, 0.02);
      for (const x of [-0.14, 0.14]) {  // a toothed sprocket
        const wheel = new T.Group();
        wheel.position.set(x, y, 0.02);
        mesh(new T.CylinderGeometry(0.085, 0.085, 0.018, 20), frameSteel, wheel).rotation.z = Math.PI / 2;
        for (let n = 0; n < 10; n++) {
          const b = (n / 10) * Math.PI * 2;
          box(0.016, 0.028, 0.028, frameSteel, 0, 0.095 * Math.cos(b), 0.095 * Math.sin(b), wheel).rotation.x = b;
        }
        g.add(wheel);
      }
    }
    for (let i = 0; i < 5; i++) {
      const ring = mesh(new T.TorusGeometry(0.1, 0.013, 8, 24), ringSteel, g);
      ring.rotation.x = -Math.PI / 2;
      ring.position.z = 0.09;
      rings.push({ ring, i });
    }
    lifts.push(g);
  }

  // ---- stands and crowd ---------------------------------------------------------
  const concrete = standard({ color: 0x55636e, roughness: 0.95, side: T.BackSide,
                              normalMap: normals(grain, 128, 128, 2, [60, 1]) });
  for (let row = 0; row < STANDS.rows; row++) {
    const radius = STANDS.radius + row * STANDS.depth + 0.25, top = STANDS.base + row * STANDS.rise;
    const riser = mesh(new T.CylinderGeometry(radius, radius, STANDS.rise, 72, 1, true), concrete);
    riser.position.y = top - STANDS.rise / 2;
  }
  const people = makeCrowd().flatMap((rowPeople, row) => rowPeople.map((p) => ({
    ...p, r: STANDS.radius + row * STANDS.depth, y: STANDS.base + row * STANDS.rise })));
  const bodies = new T.InstancedMesh(new T.CapsuleGeometry(0.17, 0.3, 2, 8), standard({ roughness: 0.85 }), people.length);
  const heads = new T.InstancedMesh(new T.SphereGeometry(0.12, 8, 6), standard({ roughness: 0.75 }), people.length);
  function seat(time) {
    people.forEach((p, i) => {
      const x = p.r * Math.cos(p.angle), z = p.r * Math.sin(p.angle);
      const y = p.y + 0.06 * Math.max(0, Math.sin(time / 260 + p.phase));
      dummy.rotation.set(0, -p.angle, 0);
      dummy.scale.setScalar(1);
      dummy.position.set(x, y + 0.34, z);
      dummy.updateMatrix();
      bodies.setMatrixAt(i, dummy.matrix);
      dummy.position.y = y + 0.77;
      dummy.updateMatrix();
      heads.setMatrixAt(i, dummy.matrix);
    });
    bodies.instanceMatrix.needsUpdate = heads.instanceMatrix.needsUpdate = true;
  }
  people.forEach((p, i) => {
    bodies.setColorAt(i, tint.set(SHIRTS[p.shirt]).multiplyScalar(0.34));
    heads.setColorAt(i, tint.set(SKINS[p.skin]).multiplyScalar(0.45));
  });
  seat(0);
  for (const crowdMesh of [bodies, heads]) { crowdMesh.frustumCulled = false; scene.add(crowdMesh); }

  // ---- floodlights with visible beams -------------------------------------------
  const beam = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    vertexShader: `varying float along; varying float edge;
      void main() {
        along = uv.y;
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        edge = abs(dot(normalize(normalMatrix * normal), normalize(-view.xyz)));
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `varying float along; varying float edge;
      void main() {  // bright near the lamp, fading out and soft at the sides
        gl_FragColor = vec4(vec3(0.62, 0.74, 1.0) * pow(along, 2.2) * pow(edge, 2.0) * 0.32, 1.0);
      }`,
  });
  const lamp = new T.MeshBasicMaterial({ color: new T.Color(0xfff4d8).multiplyScalar(5) });
  const steel = standard({ color: 0x39444d, metalness: 0.8, roughness: 0.5 });
  const down = new T.Vector3(0, -1, 0);
  for (let i = 0; i < 8; i++) {
    const a = Math.PI / 8 + (i * Math.PI) / 4;
    const from = new T.Vector3(19 * Math.cos(a), 9.2, 19 * Math.sin(a));
    const aim = new T.Vector3(6 * Math.cos(a), 0, 6 * Math.sin(a));
    box(0.2, 9.2, 0.2, steel, from.x, 4.6, from.z, scene);
    const head = box(1.5, 0.55, 0.14, lamp, from.x, from.y + 0.2, from.z, scene);
    head.lookAt(aim);
    const way = aim.clone().sub(from), length = way.length() * 0.8;
    way.normalize();
    const cone = mesh(new T.CylinderGeometry(0.35, 2.8, length, 24, 1, true), beam);
    cone.position.copy(from).addScaledVector(way, length / 2);
    cone.quaternion.setFromUnitVectors(down, way);
  }

  // ---- ball ---------------------------------------------------------------------
  // Black pentagons and white hexagons, painted point by point onto the sphere.
  const ballMap = texture(512, 256, (ctx, w, h) => {
    const f = (1 + Math.sqrt(5)) / 2, unit = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
    const corners = [];
    for (const i of [-1, 1]) for (const j of [-f, f]) corners.push(unit([0, i, j]), unit([i, j, 0]), unit([j, 0, i]));
    const faces = [];
    for (const i of [-1, 1]) for (const j of [-1, 1]) for (const k of [-1, 1]) faces.push(unit([i, j, k]));
    for (const i of [-1 / f, 1 / f]) for (const j of [-f, f]) faces.push(unit([0, i, j]), unit([i, j, 0]), unit([j, 0, i]));
    const patches = [...corners.map((c) => [c, 1.13]), ...faces.map((c) => [c, 1])];
    const out = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const lat = (y / h) * Math.PI, lon = (x / w) * Math.PI * 2;
      const p = [Math.sin(lat) * Math.cos(lon), Math.cos(lat), Math.sin(lat) * Math.sin(lon)];
      let best = 9, next = 9, black = false;
      patches.forEach(([c, weight], n) => {
        const d = Math.acos(Math.min(1, p[0] * c[0] + p[1] * c[1] + p[2] * c[2])) * weight;
        if (d < best) { next = best; best = d; black = n < 12; }
        else if (d < next) next = d;
      });
      const v = next - best < 0.028 ? 110 : black ? 22 : 244;
      out.data.set([v, v, v, 255], (y * w + x) * 4);
    }
    ctx.putImageData(out, 0, 0);
  });
  const ball = mesh(new T.SphereGeometry(0.125, 32, 20),
                    standard({ map: ballMap, roughness: 0.32, envMapIntensity: 1.4 }));
  const shade = texture(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 32);
    g.addColorStop(0, "rgba(0,0,0,.6)"); g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 64);
  });
  const ballShadow = flat(decal(shade, 0.4, 0.4, scene), 0.07);
  const axis = new T.Vector3();
  const returning = new T.InstancedMesh(new T.SphereGeometry(0.13, 16, 12), ball.material, 80);
  returning.frustumCulled = slats.frustumCulled = false;
  scene.add(slats, returning);
  function runBelt(belt, hidden) {
    for (let i = 0; i < slats.count; i++) {
      const a = (i / slats.count) * Math.PI * 2 + belt.travelled;
      dummy.position.set(BELT.radius * Math.cos(a), 0.008, BELT.radius * Math.sin(a));
      dummy.rotation.set(0, -a, 0);
      dummy.scale.setScalar(hidden(dummy.position.x, dummy.position.z) ? 0 : 1);
      dummy.updateMatrix();
      slats.setMatrixAt(i, dummy.matrix);
    }
    returning.count = Math.min(80, belt.balls.length);
    for (let i = 0; i < returning.count; i++) {
      const b = belt.balls[i];
      dummy.position.set(b.radius * Math.cos(b.angle), b.h, b.radius * Math.sin(b.angle));
      dummy.rotation.set(b.roll, -b.angle, 0, "YXZ");
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      returning.setMatrixAt(i, dummy.matrix);
    }
    slats.instanceMatrix.needsUpdate = returning.instanceMatrix.needsUpdate = true;
    for (const { ring, i } of rings) ring.position.y = 0.16 + ((belt.travelled * 4 + i * 0.52) % (5 * 0.52));
  }

  // ---- effects: a streak behind a fast ball, and a window that bursts on a goal ----
  const glowing = () => new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending });
  const trail = new T.InstancedMesh(new T.SphereGeometry(0.11, 12, 8), glowing(), 14);
  const shards = new T.InstancedMesh(new T.BoxGeometry(0.17, 0.17, 0.008), glowing(), 80);
  trail.frustumCulled = shards.frustumCulled = false;
  trail.count = 0;
  shards.visible = false;
  scene.add(trail, shards);
  const path = [];  // where the ball has just been, with the time
  function streak(at, time) {
    const last = path.at(-1);
    // A new ball appears somewhere else: that jump is not a flight.
    if (!at || at.held || (last && Math.hypot(at.x - last[0], at.z - last[2]) > 2)) path.length = 0;
    if (at && !at.held) path.push([at.x, at.y, at.z, time]);
    while (path.length && time - path[0][3] > 160) path.shift();
    let n = 0;
    if (path.length > 1) {
      const [a, b] = [path[0], path.at(-1)];
      const speed = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / Math.max(0.001, (b[3] - a[3]) / 1000);
      if (speed > 3) {  // only a fast ball leaves one
        for (let i = 0; n < 14; n++) {
          const f = (n + 1) / 15, t = b[3] - f * (b[3] - a[3]);
          while (i < path.length - 2 && path[i + 1][3] <= t) i++;
          const [p, q] = [path[i], path[i + 1]], k = Math.min(1, Math.max(0, (t - p[3]) / Math.max(1, q[3] - p[3])));
          dummy.position.set(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(1 - f * 0.75);
          dummy.updateMatrix();
          trail.setMatrixAt(n, dummy.matrix);
          trail.setColorAt(n, tint.setRGB(0.55, 0.75, 1).multiplyScalar(0.5 * (1 - f)));
        }
      }
    }
    trail.count = n;
    if (n) trail.instanceMatrix.needsUpdate = trail.instanceColor.needsUpdate = true;
  }
  // The pieces are placed from their age alone, so nothing has to be kept.
  const piece = (i, n) => { const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return v - Math.floor(v); };
  function burst(shatter) {
    shards.visible = Boolean(shatter) && shatter.age < 1.1;
    if (!shards.visible) return;
    const { column, high: top, colour, age } = shatter, g = columns[column].g;
    const [h0, h1] = LEVELS[top ? "high" : "low"];
    shards.position.copy(g.position);
    shards.rotation.copy(g.rotation);
    const fade = Math.max(0, 1 - age / 1.1);
    for (let i = 0; i < shards.count; i++) {
      const x = (piece(i, 1) - 0.5) * (chord - 0.2), y = h0 + piece(i, 2) * (h1 - h0);
      dummy.position.set(x + x * age * 1.4 + (piece(i, 3) - 0.5) * age,
                         Math.max(0.02, y + (piece(i, 4) * 2.4 - 0.6) * age - 3.2 * age * age),
                         0.08 + (piece(i, 5) * 2.6 - 0.5) * age);  // most of them fly into the pitch
      dummy.rotation.set(age * 9 * piece(i, 6), age * 7 * piece(i, 7), age * 8 * piece(i, 8));
      dummy.scale.set(0.5 + piece(i, 9), 0.5 + piece(i, 10), 1);
      dummy.updateMatrix();
      shards.setMatrixAt(i, dummy.matrix);
      shards.setColorAt(i, tint.set(colour).multiplyScalar(fade * (i % 4 ? 1.8 : 3.6)));
    }
    shards.instanceMatrix.needsUpdate = shards.instanceColor.needsUpdate = true;
  }

  // ---- confetti, for the end of a round ------------------------------------------
  const confetti = new T.InstancedMesh(new T.PlaneGeometry(0.14, 0.09),
                                       new T.MeshBasicMaterial({ side: T.DoubleSide }), 420);
  confetti.frustumCulled = false;
  confetti.visible = false;
  for (let i = 0; i < confetti.count; i++) {
    confetti.setColorAt(i, tint.set(["#ff3b30", "#ffffff", "#ffd21a", "#22e04a", "#b04cff"][i % 5]));
  }
  scene.add(confetti);
  function shower(t) {
    confetti.visible = t !== null;
    if (t === null) return;
    for (let i = 0; i < confetti.count; i++) {
      const a = piece(i, 1) * Math.PI * 2, r = Math.sqrt(piece(i, 2)) * 6.4;
      const fall = piece(i, 3) * 9 + t * (0.9 + piece(i, 4));  // each falls, then starts again at the top
      dummy.position.set(r * Math.cos(a) + 0.2 * Math.sin(t * 2 + i), 9 - (fall % 9), r * Math.sin(a));
      dummy.rotation.set(t * 4 * piece(i, 5) + i, t * 3 * piece(i, 6), i);
      dummy.scale.setScalar(t * 3 < piece(i, 3) ? 0 : 1);
      dummy.updateMatrix();
      confetti.setMatrixAt(i, dummy.matrix);
    }
    confetti.instanceMatrix.needsUpdate = true;
  }

  // ---- player ---------------------------------------------------------------------
  // Built facing +x: x is forward, y up and z to the player's right.
  const figure = new T.Group(), upper = new T.Group();
  scene.add(figure);
  figure.add(upper);
  const cloth = normals(grain, 128, 128, 0.8, [4, 4]);
  const kit = {
    white: standard({ color: 0xf4f4f1, roughness: 0.75, normalMap: cloth }),
    black: standard({ color: 0x17130f, roughness: 0.6, normalMap: cloth }),
    skin: standard({ color: 0xc68a63, roughness: 0.6 }),
    hair: standard({ color: 0x2b1d16, roughness: 0.85 }),
    boot: standard({ color: 0x121212, roughness: 0.25, metalness: 0.3 }),
    lime: standard({ color: 0xd8f23a, roughness: 0.4 }),
  };
  const tube = (top, bottom, material, parent) => mesh(new T.CylinderGeometry(top, bottom, 1, 14, 1, true), material, parent);
  const ballJoint = (r, material, parent) => mesh(new T.SphereGeometry(r, 14, 10), material, parent);
  const torso = mesh(new T.CylinderGeometry(0.235, 0.19, 0.56, 24), kit.white, upper);
  torso.position.y = 1.27;
  torso.scale.x = 0.62;
  const shoulders = ballJoint(0.235, kit.white, upper);
  shoulders.position.y = 1.53;
  shoulders.scale.set(0.62, 0.34, 1.12);
  const hips = mesh(new T.CylinderGeometry(0.196, 0.205, 0.2, 24), kit.black, upper);
  hips.position.y = 0.94;
  hips.scale.x = 0.66;
  const up = new T.Vector3(0, 1, 0), va = new T.Vector3(), vb = new T.Vector3();
  function between(part, a, b, from = 0, to = 1) {  // stretch a tube along a limb
    va.set(...a); vb.set(...b).sub(va);
    const length = vb.length();
    part.position.copy(va).addScaledVector(vb, (from + to) / 2);
    part.scale.y = length * (to - from);
    part.quaternion.setFromUnitVectors(up, vb.normalize());
  }
  // Stripes lying along the top of the shoulders.
  const over = (x, z) => 1.533 + 0.08 * Math.sqrt(Math.max(0, 1 - (x / 0.146) ** 2 - (z / 0.263) ** 2));
  for (const side of [-1, 1]) for (const x of [-0.08, -0.035, 0.035, 0.08]) {
    const [inner, outer] = [0.07, 0.2];
    between(tube(0.008, 0.008, kit.black, upper), [x, over(x, inner), side * inner], [x, over(x, outer), side * outer]);
  }
  const number = decal(text("10", "#17130f", 128, 128, 84), 0.27, 0.27, upper);
  number.position.set(-0.146, 1.22, 0);
  number.rotation.y = -Math.PI / 2;
  for (const [x, y, w, turn] of [[-0.152, 1.43, 0.27, -1], [0.152, 1.4, 0.25, 1]]) {
    const crest = decal(badge, w, w * badgeShape, upper);
    crest.position.set(x, y, 0);
    crest.rotation.y = (turn * Math.PI) / 2;
  }
  tube(0.052, 0.06, kit.skin, upper).position.y = 1.62;
  upper.children.at(-1).scale.y = 0.1;
  const head = ballJoint(0.125, kit.skin, upper);
  head.position.y = 1.76;
  head.scale.y = 1.12;
  const hair = mesh(new T.SphereGeometry(0.133, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), kit.hair, upper);
  hair.position.set(-0.008, 1.782, 0);
  hair.rotation.z = 0.18;
  for (const side of [-1, 1]) ballJoint(0.015, kit.black, upper).position.set(0.118, 1.77, side * 0.045);
  const legs = [-1, 1].map((side) => ({
    side, thigh: tube(0.082, 0.062, kit.skin, figure), short: tube(0.108, 0.09, kit.black, figure),
    knee: ballJoint(0.062, kit.skin, figure), shin: tube(0.068, 0.05, kit.white, figure),
    band: tube(0.072, 0.07, kit.black, figure), boot: new T.Group(),
  }));
  for (const leg of legs) {
    const sole = mesh(new T.CapsuleGeometry(0.055, 0.13, 3, 10), kit.boot, leg.boot);
    sole.rotation.z = Math.PI / 2;
    sole.position.x = 0.05;
    box(0.11, 0.018, 0.116, kit.lime, 0.05, 0.012, 0, leg.boot);
    figure.add(leg.boot);
  }
  const arms = [-1, 1].map((side) => ({
    side, upperArm: tube(0.055, 0.045, kit.skin, upper), sleeve: tube(0.082, 0.066, kit.white, upper),
    cuff: tube(0.069, 0.068, kit.black, upper), elbow: ballJoint(0.045, kit.skin, upper),
    forearm: tube(0.044, 0.034, kit.skin, upper), hand: ballJoint(0.047, kit.skin, upper),
  }));
  const figureShadow = flat(decal(shade, 1, 1, scene), 0.068);
  const offside = flat(mesh(new T.TorusGeometry(0.46, 0.022, 8, 48),
                            new T.MeshBasicMaterial({ color: new T.Color(0xff9f1a).multiplyScalar(1.6) })), 0.08);
  const skins = [...Object.values(kit)];
  figure.traverse((o) => { if (o.material && !skins.includes(o.material)) skins.push(o.material); });

  function pose(state) {
    const { run, stride, kick, cheer } = state, swung = Math.sin(Math.PI * kick);
    const { hipY, legs: now } = legPose(state);
    const lean = 0.22 * run;  // into the sprint, bending at the hips
    upper.rotation.z = -lean;
    upper.position.set(-0.93 * Math.sin(lean), hipY - 0.93 * Math.cos(lean), 0);
    legs.forEach((leg, i) => {
      const { across, toe } = now[i], z = leg.side;
      const hip = [now[i].hip[0], now[i].hip[1], z * 0.11];
      const knee = [now[i].knee[0], now[i].knee[1], z * 0.12];
      const foot = [now[i].foot[0], now[i].foot[1], z * across];
      between(leg.thigh, hip, knee);
      between(leg.short, hip, knee, -0.04, 0.62);
      between(leg.shin, knee, foot);
      between(leg.band, knee, foot, 0.04, 0.13);
      leg.knee.position.set(...knee);
      leg.boot.position.set(foot[0], foot[1] - 0.03, foot[2]);
      leg.boot.rotation.z = toe;
    });
    for (const arm of arms) {
      // Each arm drives opposite to its leg, with the elbow bent.
      const drive = -arm.side * run * Math.cos(stride), bend = 0.15 + 1.45 * run;
      const a = drive * (drive > 0 ? 0.8 : 1.05), b = a + bend;
      const shoulder = [0, 1.51, arm.side * 0.255];
      const elbow = [0.3 * Math.sin(a), 1.51 - 0.3 * Math.cos(a) + 0.08 * swung,
                     arm.side * (0.34 + 0.16 * swung)];
      const hand = [elbow[0] + 0.27 * Math.sin(b), elbow[1] - 0.27 * Math.cos(b) + 0.16 * swung,
                    arm.side * (0.37 - 0.07 * run + 0.34 * swung)];
      if (cheer) {  // both arms up
        elbow.splice(0, 3, 0.02, 1.7, arm.side * 0.42);
        hand.splice(0, 3, 0.06, 1.96, arm.side * (0.5 + 0.04 * Math.sin(cheer * 9)));
      }
      between(arm.upperArm, shoulder, elbow);
      between(arm.sleeve, shoulder, elbow, -0.06, 0.6);
      between(arm.cuff, shoulder, elbow, 0.52, 0.64);
      between(arm.forearm, elbow, hand);
      arm.elbow.position.set(...elbow);
      arm.hand.position.set(...hand);
    }
  }

  // ---- finishing: bloom, then colour grading --------------------------------------
  const grade = {
    uniforms: { tDiffuse: { value: null }, flash: { value: 0 } },
    vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 at;
      void main() {  // a televised night match: richer, cool shadows, warm lights
        vec3 c = texture2D(tDiffuse, at).rgb;
        float light = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(light), c, 1.14);
        c = (c - 0.5) * 1.08 + 0.5;
        c *= mix(vec3(0.93, 0.99, 1.09), vec3(1.07, 1.01, 0.93), smoothstep(0.15, 0.8, light));
        c *= 1.0 - 0.3 * smoothstep(0.35, 0.85, distance(at, vec2(0.5)));
        gl_FragColor = vec4(c, 1.0);
      }`,
  };
  function effects(width, height) {
    composer?.dispose();
    const target = new T.WebGLRenderTarget(width, height, { type: T.HalfFloatType, samples: 4 });
    composer = new T.EffectComposer(renderer, target);
    scenePass = new T.RenderPass(scene, camera);
    composer.addPass(scenePass);
    bloom = new T.UnrealBloomPass(new T.Vector2(width, height), 0.42, 0.4, 1.15);
    composer.addPass(bloom);
    composer.addPass(new T.OutputPass());
    composer.addPass(new T.ShaderPass(grade));
  }

  // Low quality: fewer pixels and no grass blades, bloom or grading pass.
  function setQuality(value) {
    high = value;
    size = "";
    blades.visible = high;
    canvas.style.filter = high ? "" : "saturate(1.12) contrast(1.05)";
  }

  function resize(width) {
    const shown = (canvas.clientHeight || VIEW.height) * (window.devicePixelRatio || 1);
    const height = Math.round(high ? Math.min(Math.max(shown, VIEW.height), 1000) : VIEW.height * 0.85);
    const key = `${width}x${height}`;
    if (key === size) return;
    size = key;
    const across = Math.round((width * height) / VIEW.height);
    renderer.setSize(across, height, false);
    // The horizon sits at the same height as in the flat view.
    camera.aspect = width / 800;
    camera.setViewOffset(width, 800, 0, 400 - VIEW.horizon, width, VIEW.height);
    if (high) effects(across, height);
  }

  function fade(c, faint) {
    if (faint === c.faint) return;
    c.faint = faint;
    for (const [m, opacity, transparent] of c.materials) {
      m.opacity = faint ? opacity * 0.12 : opacity;
      m.transparent = faint || transparent;
      m.depthWrite = !faint && !transparent;
      m.needsUpdate = true;
    }
  }
  function light(column, high_, colour) {
    const g = glows.get(column + (high_ ? "high" : "low"));
    g.glow.visible = true;
    g.light.color.set(colour).multiplyScalar(colour === COLOURS.white ? 1.8 : 2.6);
    g.veil.color.set(colour);
  }
  // What the opening animation borrows from the game, and gives back after it.
  function staging(on) {
    if (intro) intro.group.visible = on;
    for (const o of cutAway) o.visible = !on;
    lifts[0].visible = returning.visible = !on;
  }

  function draw({ player, pose: body, yaw, belt, ball: at, lit, outside, aimed, shatter }, width, time) {
    resize(width);
    staging(false);
    shower(null);
    if (bloom) bloom.threshold = 1.15;
    const fx = Math.cos(yaw), fz = Math.sin(yaw), [px, pz] = metres(player);
    camera.position.set(px - fx * VIEW.back, VIEW.eye, pz - fz * VIEW.back);
    camera.lookAt(camera.position.x + fx, VIEW.eye, camera.position.z + fz);
    const depth = (x, z) => (x - camera.position.x) * fx + (z - camera.position.z) * fz;

    columns.forEach((c, i) => {
      aims[i].visible = i === aimed;
      fade(c, depth(c.x, c.z) < VIEW.back - 0.5);  // between camera and player
    });
    // The net, like the wall, never stands between the camera and the player.
    for (const bay of bays) bay.visible = depth(bay.position.x, bay.position.z) >= VIEW.back;
    runBelt(belt, (x, z) => depth(x, z) < VIEW.near);
    for (const g of glows.values()) g.glow.visible = false;
    for (const { cell, colour } of lit) light(cell.column, cell.high, colour);

    // A shooter's wheels turn while its tower is lit.
    for (const { cell, colour } of lit) {
      if (cell.column % 7 || colour !== COLOURS.red) continue;
      for (const { wheel, side } of spinning[(cell.column / 7) * 2 + (cell.high ? 2 : 1)]) wheel.rotation.y = (side * time) / 45;
    }
    burst(shatter);

    pose(body);
    figure.position.set(px, 0, pz);
    figure.rotation.y = -player.face;
    figureShadow.position.set(px, figureShadow.position.y, pz);
    offside.position.set(px, offside.position.y, pz);
    offside.visible = outside;

    ball.visible = ballShadow.visible = Boolean(at);
    let hiding = false;
    if (at) {
      const [bx, bz] = metres(at);
      ball.position.set(bx, Math.max(0.125, at.h), bz);
      ballShadow.position.set(bx, ballShadow.position.y, bz);
      if (lastBall) {  // roll it by the distance it travelled
        const dx = bx - lastBall[0], dz = bz - lastBall[1], moved = Math.hypot(dx, dz);
        if (moved > 1e-4 && moved < 1.5) ball.rotateOnWorldAxis(axis.set(dz, 0, -dx).normalize(), moved / 0.125);
      }
      lastBall = [bx, bz];
      streak({ x: bx, y: ball.position.y, z: bz, held: at.held }, time);
      // See through the player when they would hide the ball.
      const side = (x, z) => ((z - camera.position.z) * fx - (x - camera.position.x) * fz) / depth(x, z);
      hiding = !at.held && depth(bx, bz) > VIEW.back && Math.abs(side(bx, bz) - side(px, pz)) < 0.45 / VIEW.back;
    } else {
      lastBall = null;
      streak(null, time);
    }
    for (const m of skins) {
      const transparent = hiding || Boolean(m.map);
      if (m.transparent !== transparent) m.needsUpdate = true;
      m.transparent = transparent;
      m.opacity = hiding ? 0.4 : 1;
    }

    if (high && frame++ % 2 === 0) seat(time);
    present(scene, camera);
  }

  function present(shown, through) {
    if (!high) return renderer.render(shown, through);
    scenePass.scene = shown;
    scenePass.camera = through;
    composer.render();
  }

  // The opening animation, at `t` seconds, built the first time it is shown.
  function drawIntro(t, width) {
    resize(width);
    if (!intro) {
      intro = createIntro(T, ball.material, wall);
      scene.add(intro.group);
    }
    staging(true);
    shower(null);
    if (bloom) bloom.threshold = 2.4;  // from high up, only the lights themselves glow
    intro.camera.aspect = width / VIEW.height;
    intro.camera.updateProjectionMatrix();
    const state = intro.update(t);
    columns.forEach((c, i) => { aims[i].visible = false; fade(c, state.open && [26, 27, 1, 2].includes(i)); });
    for (const bay of bays) bay.visible = true;
    for (const g of glows.values()) g.glow.visible = false;
    if (state.lit) light(state.lit.column, state.lit.high, state.lit.colour);
    runBelt({ travelled: state.travelled, balls: [] }, () => false);
    pose({ run: 0, stride: 0, kick: state.kick });
    figure.position.set(0, 0, 0);
    figure.rotation.y = -state.face;
    figureShadow.position.set(0, figureShadow.position.y, 0);
    offside.visible = ball.visible = ballShadow.visible = false;
    streak(null, 0);
    burst(null);
    for (const m of skins) {
      if (m.transparent !== Boolean(m.map)) m.needsUpdate = true;
      m.transparent = Boolean(m.map);
      m.opacity = 1;
    }
    if (high && frame++ % 2 === 0) seat(t * 1000);
    present(scene, intro.camera);
  }

  // The end of a round, `t` seconds in: the camera leaves the player, climbs
  // over the machine and circles it, while the windows chase and confetti falls.
  const sky = new T.PerspectiveCamera(55, 2, 0.1, 200);
  const from = new T.Vector3(), to = new T.Vector3(), aim = new T.Vector3();
  function drawFinale(t, width, belt, player, happy) {
    resize(width);
    staging(false);
    if (bloom) bloom.threshold = 1.8;
    const [px, pz] = metres(player), fx = Math.cos(player.face), fz = Math.sin(player.face);
    const rise = Math.min(1, t / 4.5), s = rise * rise * (3 - 2 * rise);
    const around = player.face + Math.PI + 0.3 * t;
    from.set(px - fx * VIEW.back, VIEW.eye, pz - fz * VIEW.back);
    to.set(9 * Math.cos(around), 10.5 + 1.5 * Math.sin(t * 0.35), 9 * Math.sin(around));
    sky.position.lerpVectors(from, to, s);
    aim.set(px * (1 - s), 1.2 - 0.6 * s, pz * (1 - s));
    sky.lookAt(aim);
    sky.aspect = width / VIEW.height;
    sky.updateProjectionMatrix();

    columns.forEach((c, i) => { aims[i].visible = false; fade(c, false); });
    for (const bay of bays) bay.visible = true;
    runBelt(belt, () => false);
    for (const g of glows.values()) g.glow.visible = false;
    const step = Math.floor(t * 8);
    for (let column = 0; column < columns.length; column++) {
      if (column % 7 === 0 || (column + step) % 4) continue;
      const colour = [COLOURS.green, COLOURS.purple, COLOURS.red][Math.floor((column + step) / 4) % 3];
      light(column, false, colour);
      light(column, true, colour);
    }
    burst(null);
    streak(null, 0);
    shower(happy ? t : null);  // confetti and raised arms only for a score
    pose({ run: 0, stride: 0, kick: 1, cheer: happy ? t + 0.01 : 0 });
    figure.position.set(px, 0, pz);
    figure.rotation.y = -player.face;
    figureShadow.position.set(px, figureShadow.position.y, pz);
    offside.visible = ball.visible = ballShadow.visible = false;
    for (const m of skins) {
      if (m.transparent !== Boolean(m.map)) m.needsUpdate = true;
      m.transparent = Boolean(m.map);
      m.opacity = 1;
    }
    if (high && frame++ % 2 === 0) seat(t * 1000);
    present(scene, sky);
  }

  function dispose() {
    composer?.dispose();
    pmrem.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  }

  setQuality(true);
  return { draw, drawIntro, drawFinale, setQuality, dispose };
}
