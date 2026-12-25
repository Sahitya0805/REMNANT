export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  angle: number;
  spin: number;
}

const STEPS = 6;
const BOUNCE = 0.42;

/** Round things that fall, roll, bump and settle. Sizes and speeds are in pixels and seconds. */
export function createPile() {
  const balls: Ball[] = [];
  const pull = { x: 0, y: 2200 };
  let width = 1;
  let height = 1;
  let held: { ball: Ball; x: number; y: number } | null = null;

  const wall = (ball: Ball, axis: 'x' | 'y', limit: number, side: 1 | -1) => {
    const over = (ball[axis] - limit) * side;
    if (over <= 0) return 0;
    ball[axis] = limit;
    const [into, along] = axis === 'x' ? ['vx', 'vy'] as const : ['vy', 'vx'] as const;
    const hit = ball[into] * side;
    if (hit > 0) ball[into] *= hit > 90 ? -BOUNCE : 0;
    // It rolls along whatever it touches.
    const roll = (ball[along] / ball.radius) * (axis === 'y' ? side : -side);
    ball.spin += (roll - ball.spin) * 0.12;
    ball[along] *= 0.996;
    return Math.max(0, hit);
  };

  const bump = (a: Ball, b: Ball) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const reach = a.radius + b.radius;
    const far = Math.hypot(dx, dy) || 0.01;
    if (far >= reach) return 0;
    const [nx, ny] = [dx / far, dy / far];
    const [wa, wb] = [held?.ball === a ? 0 : b.radius ** 2, held?.ball === b ? 0 : a.radius ** 2];
    const all = wa + wb || 1;
    const push = (reach - far) * 0.6;
    a.x -= nx * push * (wa / all);
    a.y -= ny * push * (wa / all);
    b.x += nx * push * (wb / all);
    b.y += ny * push * (wb / all);
    const hit = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (hit <= 0) return 0;
    const turn = hit * (hit > 90 ? 1 + BOUNCE : 1);
    a.vx -= nx * turn * (wa / all);
    a.vy -= ny * turn * (wa / all);
    b.vx += nx * turn * (wb / all);
    b.vy += ny * turn * (wb / all);
    // Rubbing past each other turns both.
    const rub = ((b.vx - a.vx) * -ny + (b.vy - a.vy) * nx) * 0.04;
    a.spin += rub / a.radius;
    b.spin += rub / b.radius;
    return hit;
  };

  return {
    balls,
    pull,
    resize(w: number, h: number) {
      width = w;
      height = h;
    },
    hold(ball: Ball | null, x = 0, y = 0) {
      held = ball && { ball, x, y };
    },
    /** Moves everything on, and returns how hard the hardest knock was. */
    step(seconds: number): number {
      const slice = seconds / STEPS;
      let hardest = 0;
      for (let i = 0; i < STEPS && slice > 0; i += 1) {
        for (const ball of balls) {
          if (held?.ball === ball) {
            ball.vx = Math.max(-3500, Math.min(3500, (held.x - ball.x) * 22));
            ball.vy = Math.max(-3500, Math.min(3500, (held.y - ball.y) * 22));
          } else {
            ball.vx += pull.x * slice;
            ball.vy += pull.y * slice;
          }
          ball.x += ball.vx * slice;
          ball.y += ball.vy * slice;
          ball.angle += ball.spin * slice;
          ball.spin *= 1 - 0.5 * slice;
        }
        for (let a = 0; a < balls.length; a += 1) for (let b = a + 1; b < balls.length; b += 1) hardest = Math.max(hardest, bump(balls[a], balls[b]));
        for (const ball of balls) {
          hardest = Math.max(hardest, wall(ball, 'y', height - ball.radius, 1), wall(ball, 'x', width - ball.radius, 1), wall(ball, 'x', ball.radius, -1));
          // They come in from above, so the top only holds them once the phone is upside down.
          if (pull.y < 0) hardest = Math.max(hardest, wall(ball, 'y', ball.radius, -1));
        }
      }
      return hardest;
    },
    /** Throws everything away from a place. */
    blast(x: number, y: number, power: number) {
      for (const ball of balls) {
        const [dx, dy] = [ball.x - x, ball.y - y];
        const far = Math.hypot(dx, dy) || 1;
        const force = power / (1 + far / 260);
        ball.vx += (dx / far) * force;
        ball.vy += (dy / far) * force - force * 0.55;
        ball.spin += (dx / far) * force * 0.008;
      }
    },
    at: (x: number, y: number) => balls.findLast(ball => Math.hypot(ball.x - x, ball.y - y) < ball.radius),
  };
}
