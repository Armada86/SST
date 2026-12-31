// Where the player's legs are, worked out from where the feet must be (inverse
// kinematics). A foot on the ground stays where it is while the body moves over
// it, and the kicking foot goes to the ball. Metres: x forward, y up.
const THIGH = 0.43, SHIN = 0.43, HIP_HEIGHT = 0.93, ANKLE = 0.09;
const STRIDE = 0.375;        // half a step: the body covers 1.5 m in two of them
const CONTACT = 0.25;        // how far into the swing the foot meets the ball

// The knee of a leg from `hip` to `foot`, bent forwards. A foot out of reach is
// pulled in along the same line.
function solveLeg(hip, foot) {
  const dx = foot[0] - hip[0], dy = foot[1] - hip[1];
  const far = Math.hypot(dx, dy) || 1e-6, reach = Math.min(far, (THIGH + SHIN) * 0.999);
  const ux = dx / far, uy = dy / far;
  const along = (THIGH ** 2 - SHIN ** 2 + reach ** 2) / (2 * reach);
  const out = Math.sqrt(Math.max(0, THIGH ** 2 - along ** 2));
  return {
    foot: [hip[0] + ux * reach, hip[1] + uy * reach],
    knee: [hip[0] + ux * along - uy * out, hip[1] + uy * along + ux * out],
  };
}

// One foot during a walk: back along the ground at the body's own speed, then
// lifted forwards through the air.
function stepFoot(stride, side, amount) {
  const turn = Math.PI * 2;
  const phase = (((stride + (side > 0 ? 0 : Math.PI)) % turn) + turn) % turn;
  if (phase < Math.PI) return { x: (STRIDE - (phase / Math.PI) * STRIDE * 2) * amount, lift: 0, planted: true };
  const f = (phase - Math.PI) / Math.PI;
  return { x: STRIDE * (-1 + 2 * f * f * (3 - 2 * f)) * amount, lift: Math.sin(Math.PI * f) * amount,
           planted: false };
}

// Both legs for a pose {run, stride, kick}. Side +1 is the right, which kicks.
function legPose({ run, stride, kick }) {
  const amount = Math.min(1, run * 2.5);  // a full step soon after setting off
  const steps = [-1, 1].map((side) => ({ side, ...stepFoot(stride, side, amount) }));
  const under = Math.abs(steps.find((s) => s.planted)?.x ?? 0);
  // The hips drop just enough for the foot on the ground to reach.
  const hipY = Math.min(HIP_HEIGHT, ANKLE + Math.sqrt(((THIGH + SHIN) * 0.998) ** 2 - under ** 2));
  return { hipY, legs: steps.map(({ side, x, lift }) => {
    let foot = [x, ANKLE + 0.24 * lift], across = 0.13, toe = -0.6 * lift;
    if (side > 0 && kick < 1) {  // back, through the ball, up, and home again
      const keys = [[0, foot, 0.13, toe], [0.13, [-0.36, 0.3], 0.13, -0.7],
                    [CONTACT, [0.14, 0.12], 0.08, 0.15], [0.55, [0.6, 0.55], 0.1, 0.75], [1, foot, 0.13, toe]];
      let i = 0;
      while (i < keys.length - 2 && keys[i + 1][0] <= kick) i++;
      const [a, b] = [keys[i], keys[i + 1]], f = (kick - a[0]) / (b[0] - a[0]);
      foot = [a[1][0] + (b[1][0] - a[1][0]) * f, a[1][1] + (b[1][1] - a[1][1]) * f];
      across = a[2] + (b[2] - a[2]) * f;
      toe = a[3] + (b[3] - a[3]) * f;
    }
    const hip = [0, hipY];
    return { side, hip, across, toe, ...solveLeg(hip, foot) };
  }) };
}
