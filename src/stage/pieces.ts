import { PIECE_FRAGMENT, PIECE_VERTEX } from './shader';

/** One small picture to draw. Lengths are in CSS pixels. */
export interface Sprite {
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  alpha: number;
  cell: number;
}

interface Flying {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  angle: number;
  spin: number;
  /** Turning over in the air, like a coin. */
  flip: number;
  flipSpeed: number;
  cell: number;
}

const FLOATS = 11;
const MOST = 72;

/** Draws many small pictures from one sheet with four in a row. */
export function createSprites(gl: WebGL2RenderingContext) {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, PIECE_VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, PIECE_FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'The pieces did not start');

  const layout = gl.createVertexArray();
  gl.bindVertexArray(layout);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'a');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const each = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, each);
  gl.bufferData(gl.ARRAY_BUFFER, MOST * FLOATS * 4, gl.DYNAMIC_DRAW);
  let offset = 0;
  for (const [name, count] of [['place', 4], ['turn', 4], ['cell', 3]] as const) {
    const where = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, count, gl.FLOAT, false, FLOATS * 4, offset);
    gl.vertexAttribDivisor(where, 1);
    offset += count * 4;
  }
  gl.bindVertexArray(null);
  const screen = gl.getUniformLocation(program, 'R');
  const sheet = gl.getUniformLocation(program, 'Z');
  const data = new Float32Array(MOST * FLOATS);

  return (sprites: Sprite[], picture: WebGLTexture, rows: number, width: number, height: number) => {
    const count = Math.min(sprites.length, MOST);
    if (!count) return;
    for (let i = 0; i < count; i += 1) {
      const { x, y, width: w, height: h, angle, alpha, cell } = sprites[i];
      data.set([x, y, w, h, angle, alpha, 0, 0, cell % 4, Math.floor(cell / 4), 1 / rows], i * FLOATS);
    }
    gl.useProgram(program);
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, each);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, count * FLOATS);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.uniform1i(sheet, 7);
    gl.uniform2f(screen, width, height);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}

/** Ingredients thrown in the air, which tumble and fall off the screen. */
export function createBurst() {
  let flying: Flying[] = [];
  return {
    /** Throws `count` pieces from a point. `unit` is the short measure everything scales with. */
    throwFrom(x: number, y: number, cells: number[], count: number, unit: number, power = 1) {
      for (let i = 0; i < count && flying.length < MOST; i += 1) {
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.7;
        const speed = unit * (0.75 + Math.random() * 1.05) * power;
        flying.push({
          x: x + (Math.random() - 0.5) * unit * 0.2,
          y: y + (Math.random() - 0.5) * unit * 0.12,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: unit * (0.05 + Math.random() ** 2 * 0.13),
          angle: Math.random() * 6.28,
          spin: (Math.random() - 0.5) * 9,
          flip: Math.random() * 6.28,
          flipSpeed: 3 + Math.random() * 7,
          cell: cells[Math.floor(Math.random() * cells.length)],
        });
      }
    },
    step(seconds: number, unit: number, bottom: number) {
      for (const piece of flying) {
        piece.vy += unit * 2.1 * seconds;
        piece.vx *= 1 - 0.35 * seconds;
        piece.x += piece.vx * seconds;
        piece.y += piece.vy * seconds;
        piece.angle += piece.spin * seconds;
        piece.flip += piece.flipSpeed * seconds;
      }
      flying = flying.filter(piece => piece.y < bottom + piece.size);
    },
    sprites: (): Sprite[] => flying.map(({ x, y, size, angle, flip, cell }) => ({
      x, y, angle, cell, alpha: 1, width: size, height: size * (0.35 + 0.65 * Math.abs(Math.cos(flip))),
    })),
  };
}
