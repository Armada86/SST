// The ball return: a conveyor on the ground behind the wall. Balls sit on it,
// without rolling, and it carries them round, and a tower that is not full lifts the next one that reaches it.
// Only for show: it never changes the score. Distances are metres.
// `rest` is the height of a ball's middle when it sits on the belt.
const BELT = { radius: 8.42, speed: 0.65, top: 0.05, rest: 0.175, balls: 30, full: 5, lift: 2.6 };
const FRAME = { radius: 8.82, height: 3.1 };  // the outer frame that holds the net

function createConveyor(random = Math.random) {
  const turn = Math.PI * 2;
  // Tower k (shooters 2k+1 and 2k+2) stands on wall column 7k.
  const towerAngle = (k) => -Math.PI / 2 - (k * Math.PI) / 2;
  const ahead = (from, to) => (((to - from) % turn) + turn) % turn;  // the way the belt runs
  const riding = (angle) => ({ state: "belt", angle, radius: BELT.radius, h: BELT.rest, roll: random() * turn });
  const c = { balls: [], stock: [2, 4, 1, 3], travelled: 0 };
  for (let i = 0; i < BELT.balls; i++) c.balls.push(riding(((i + random() * 0.6) / BELT.balls) * turn));

  // A shooter fired: its tower holds one ball fewer.
  c.fire = (shooter) => {
    const k = Math.floor((shooter - 1) / 2);
    c.stock[k] = Math.max(0, c.stock[k] - 1);
  };
  // A kicked ball went through a window and falls onto the belt.
  c.drop = (angle, h) => c.balls.push({ ...riding(angle), state: "drop", radius: 6.95, h, fall: 0 });

  const climbing = (k) => c.balls.filter((b) => b.state === "climb" && b.tower === k).length;

  c.update = (dt) => {
    const step = (BELT.speed * dt) / BELT.radius;
    c.travelled += step;
    for (let i = c.balls.length - 1; i >= 0; i--) {
      const b = c.balls[i];
      if (b.state === "drop") {  // outwards and down, speeding up like a fall
        b.fall += dt;
        b.radius = Math.min(BELT.radius, b.radius + 2.4 * dt);
        b.h = Math.max(BELT.rest, b.h - 5 * b.fall * dt);
        if (b.h <= BELT.rest && b.radius >= BELT.radius) b.state = "belt";
      } else if (b.state === "climb") {
        b.h += 1.5 * dt;
        if (b.h >= BELT.lift) {
          c.stock[b.tower] = Math.min(BELT.full, c.stock[b.tower] + 1);
          c.balls.splice(i, 1);
        }
      } else {
        const before = b.angle;
        b.angle = (b.angle + step) % turn;
        for (let k = 0; k < 4; k++) {
          if (ahead(before, towerAngle(k)) > step || c.stock[k] + climbing(k) >= BELT.full) continue;
          Object.assign(b, { state: "climb", tower: k, angle: towerAngle(k) });
          break;
        }
      }
    }
  };
  return c;
}
