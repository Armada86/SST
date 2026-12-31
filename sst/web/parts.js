// Machine parts with real edges: bevelled boxes, turned wheels and bolt heads,
// built in code and shared by the game and its opening animation.
function createParts(T) {
  const box = (w, h, d, edge = 0.008) =>
    new T.RoundedBoxGeometry(w, h, d, 2, Math.min(edge, Math.min(w, h, d) * 0.45));
  const bolt = new T.CylinderGeometry(0.014, 0.014, 0.012, 6);
  bolt.rotateX(Math.PI / 2);  // the head faces along z

  // A part of a wheel turned on a lathe: a tyre with rounded shoulders.
  const profile = (r, half) => [[0.05, -half], [r - 0.028, -half], [r - 0.008, -half + 0.008],
    [r, -half + 0.026], [r, -0.012], [r - 0.007, 0], [r, 0.012],  // and a groove
    [r, half - 0.026], [r - 0.008, half - 0.008], [r - 0.028, half], [0.05, half]]
    .map(([x, y]) => new T.Vector2(x, y));
  const tyre = new T.LatheGeometry(profile(0.135, 0.055), 36);
  const hub = new T.CylinderGeometry(0.048, 0.055, 0.135, 20);
  const spoke = box(0.19, 0.118, 0.022, 0.006);
  const nut = new T.CylinderGeometry(0.012, 0.012, 0.142, 6);

  // Turns about y. `rim` colours the tyre, `metal` the hub and nuts.
  function wheel(rim, metal, spokes) {
    const g = new T.Group();
    const add = (geometry, material, x = 0, z = 0, turn = 0) => {
      const m = new T.Mesh(geometry, material);
      m.position.set(x, 0, z);
      m.rotation.y = turn;
      g.add(m);
    };
    add(tyre, rim);
    add(hub, metal);
    for (let i = 0; i < 3; i++) add(spoke, spokes, 0, 0, (i * Math.PI) / 3);
    for (let i = 0; i < 6; i++) add(nut, metal, 0.075 * Math.cos((i * Math.PI) / 3 + 0.5), 0.075 * Math.sin((i * Math.PI) / 3 + 0.5));
    return g;
  }

  // A motor under a wheel: a rounded housing with cooling fins and a cap.
  function motor(body, metal) {
    const g = new T.Group();
    const add = (geometry, material, x, y, z) => {
      const m = new T.Mesh(geometry, material);
      m.position.set(x, y, z);
      g.add(m);
    };
    add(box(0.2, 0.1, 0.17, 0.035), body, 0, 0, 0);
    const fin = box(0.008, 0.108, 0.182, 0.003);
    for (let i = -2; i <= 2; i++) add(fin, metal, i * 0.028, 0, 0);
    add(new T.CylinderGeometry(0.038, 0.038, 0.03, 16), metal, 0, 0.062, 0);
    return g;
  }

  return { box, bolt, wheel, motor };
}
