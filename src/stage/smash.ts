interface Piece {
  corners: [number, number][];
  middle: [number, number];
  vx: number;
  vy: number;
  spin: number;
}

/** Breaks a round plate into triangles that fly off and fall. Lengths are in plate widths. */
export function smash(across = 7): Piece[] {
  const corner = (x: number, y: number): [number, number] => [
    x / across - 0.5 + (x % across ? (Math.random() - 0.5) * 0.09 : 0),
    y / across - 0.5 + (y % across ? (Math.random() - 0.5) * 0.09 : 0),
  ];
  const corners = Array.from({ length: across + 1 }, (_, y) => Array.from({ length: across + 1 }, (__, x) => corner(x, y)));
  const pieces: Piece[] = [];
  for (let y = 0; y < across; y += 1) {
    for (let x = 0; x < across; x += 1) {
      const [a, b, c, d] = [corners[y][x], corners[y][x + 1], corners[y + 1][x + 1], corners[y + 1][x]];
      for (const points of [[a, b, c], [a, c, d]]) {
        const middle = [0, 1].map(axis => (points[0][axis] + points[1][axis] + points[2][axis]) / 3) as [number, number];
        // The corners of the square have no plate in them.
        if (Math.hypot(...middle) > 0.5) continue;
        const force = 1.2 + Math.random() * 3;
        pieces.push({ corners: points, middle, vx: middle[0] * force * 3 + (Math.random() - 0.5), vy: middle[1] * force * 3 - 1.2 * Math.random(), spin: (Math.random() - 0.5) * 16 });
      }
    }
  }
  return pieces;
}

export function drawSmashed(pen: CanvasRenderingContext2D, picture: CanvasImageSource, pieces: Piece[], x: number, y: number, size: number, age: number) {
  for (const { corners, middle, vx, vy, spin } of pieces) {
    pen.save();
    pen.translate(x + (middle[0] + vx * age) * size, y + (middle[1] + vy * age + 3.6 * age * age) * size);
    pen.rotate(spin * age);
    pen.beginPath();
    corners.forEach(([cx, cy]) => pen.lineTo((cx - middle[0]) * size, (cy - middle[1]) * size));
    pen.clip();
    pen.drawImage(picture, (-0.5 - middle[0]) * size, (-0.5 - middle[1]) * size, size, size);
    pen.restore();
  }
}
