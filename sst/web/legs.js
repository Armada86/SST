// Where the player's legs are, worked out from where the feet must be (inverse
// kinematics). A foot on the ground stays where it is while the body moves over
// it, and the kicking foot goes to the ball. Metres: x forward, y up.
const THIGH = 0.43, SHIN = 0.43, HIP_HEIGHT = 0.93, ANKLE = 0.09;
// A sprint in short, quick steps.
const CYCLE = 1.2;           // metres the body covers in two steps
const STANCE = 0.36;         // share of that each foot is down; the rest it flies
const FOOT_SPAN = (CYCLE * STANCE) / 2;  // how far ahead and behind it touches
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

// Where in the two steps a leg is, from 0 (its foot just landed) to 1.
function legPhase(stride, side) {
  const u = stride / (Math.PI * 2) + (side > 0 ? 0 : 0.5);
  return u - Math.floor(u);
}

// One foot: back along the ground at the body's own speed, then the heel flicks
// up behind and the knee drives it forwards.
function stepFoot(stride, side, amount) {
  const u = legPhase(stride, side);
  if (u < STANCE) return { x: FOOT_SPAN * (1 - (2 * u) / STANCE) * amount, lift: 0, planted: true };
  const f = (u - STANCE) / (1 - STANCE);
  const x = FOOT_SPAN * (-1 + 2 * f * f * (3 - 2 * f)) - 0.13 * Math.sin(Math.PI * 2 * f);
  return { x: x * amount, lift: 0.36 * Math.sin(Math.PI * f ** 0.8) * amount, planted: false };
}

// Both legs for a pose {run, stride, kick}. Side +1 is the right, which kicks.
function legPose({ run, stride, kick }) {
  const amount = Math.min(1, run * 2.5);  // a full step soon after setting off
  const steps = [-1, 1].map((side) => ({ side, ...stepFoot(stride, side, amount) }));
  // The hips sit a little low at speed, and rise while both feet are in the air.
  const air = Math.max(0, (legPhase(stride, 1) % 0.5) - STANCE) / (0.5 - STANCE);
  const hipY = HIP_HEIGHT + amount * (0.06 * Math.sin(Math.PI * air) - 0.045);
  return { hipY, legs: steps.map(({ side, x, lift }) => {
    let foot = [x, ANKLE + lift], across = 0.13, toe = -2.2 * lift;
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
