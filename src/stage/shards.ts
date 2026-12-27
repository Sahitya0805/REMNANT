import { link } from './link';

/** The dish as a few hundred loose triangles, each still carrying its bit of the picture. */

/** How a dish comes apart: bursting, caught in a whirlwind, or dropping away while the next one lands. */
export const SHARD_STYLES = 3;

const VERTEX = `#version 300 es
in vec2 q;
in vec2 c;
in vec3 s;
uniform vec2 R,I,F,C;
uniform float t,K,X,tall;
uniform int style;
out vec2 uv;
out float shine;
out float back;
// from the picture to the screen, in screen heights from the middle, the same way the whole dish is placed
vec2 put(vec2 p) {
  float asp=R.x/R.y,ia=I.x/I.y;
  vec2 u=asp>ia?vec2(p.x,(p.y-.47)*asp/ia+.47):vec2((p.x-.5)*ia/asp+.5,p.y);
  u=(u-vec2(.5,.47))*(1.+.008*sin(t*.5))+vec2(.5,.47);
  return (u-.5)*vec2(asp,1.);
}
mat3 turn(vec3 n,float a) {
  float c0=cos(a),s0=sin(a);
  return mat3(c0)+(1.-c0)*outerProduct(n,n)+s0*mat3(0.,n.z,-n.y,-n.z,0.,n.x,n.y,-n.x,0.);
}
void main() {
  float wide=tall>.5?R.x/R.y:1.;
  vec2 m=put(c),mid=vec2(0.,tall>.5?-.045:-.075),r=m-mid;
  float far=length(r)/wide;
  // pieces near the edge leave first and come home last
  float k=smoothstep(0.,1.,clamp(K*1.5-s.x*.3*K-(1.-min(far*2.,1.))*.2*K,0.,1.));
  vec3 w=vec3(m,0.);
  float spin=(s.y-.5)*6.4*k;
  if(style==1) {
    float a=k*(2.6+1.8*s.x)*(1.-.35*min(far*1.6,1.)),grow=1.+k*(.25+.9*s.z);
    w.xy=mid+mat2(cos(a),sin(a),-sin(a),cos(a))*r*grow;
    w.y+=k*(s.x-.5)*.35*wide;
    w.z=(s.z-.45)*k*.9;
  } else if(style==2) {
    w.x+=k*(s.x-.5)*.5*wide;
    w.y+=(X<.5?1.:-1.)*k*k*(1.+.7*s.y);
    w.z=(s.z-.5)*k*.5;
  } else {
    vec2 to=r/max(length(r),.001)+vec2(s.x-.5,s.y-.5)*1.1;
    w.xy+=to*k*(.08+.34*s.z)*wide;
    w.y+=sin(t*1.3+s.x*20.)*.012*k;
    w.z=(s.z*1.25-.35)*k;
    spin+=sin(t*.9+s.y*20.)*.35*k;
  }
  if(style!=2)w.x-=.28*wide*sin(X*6.2832)*k;
  // a finger pushes them out of its way
  vec2 e=w.xy-F;
  w.xy+=e/max(length(e),.01)*exp(-dot(e,e)*60./(wide*wide))*.10*wide*k;
  mat3 b=turn(normalize(vec3(s.x-.5,s.y-.5,(s.z-.5)*2.4)+.001),spin);
  w+=b*vec3(put(q)-m,0.);
  vec3 n=b[2];
  back=step(n.z,0.);
  shine=(pow(clamp(dot(abs(n),normalize(vec3(.35,.5,.75))),0.,1.),28.)*.55+(abs(n.z)-1.)*.35)*min(k*4.,1.);
  uv=q;
  float p=1.-w.z*.55;
  gl_Position=vec4(w.x*2.*R.y/R.x*C.x,-w.y*2.*C.x+(1.-C.x-2.*C.y)*p,-w.z*.4*p,p);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec2 uv;
in float shine;
in float back;
uniform sampler2D P0,A0,P1,A1;
uniform float X;
uniform vec2 shown;
out vec4 o;
vec4 bit(sampler2D P,sampler2D A) {
  float a=clamp((texture(A,uv).g-.07)/.9,0.,1.);
  return vec4(texture(P,uv).rgb*smoothstep(0.,.02,a),a);
}
void main() {
  float x=smoothstep(.36,.64,X);
  vec4 c=bit(P0,A0)*shown.x*(1.-x)+bit(P1,A1)*shown.y*x;
  if(c.a<.04)discard;
  c.rgb=c.rgb*(1.+min(shine,0.))*(1.-back*.25)+max(shine,0.)*c.a;
  o=vec4(min(c.rgb,c.a),c.a);
}`;

/** Never the same twice, but the same pieces for as long as the page is open. */
function pieces(isTall: boolean): Float32Array {
  const [columns, rows] = isTall ? [11, 11] : [15, 11];
  const [left, right, top, bottom] = isTall ? [-0.02, 1.02, 0.16, 0.78] : [0.14, 0.86, 0.02, 0.9];
  const corner = (x: number, y: number): [number, number] => {
    const isEdge = x === 0 || y === 0 || x === columns || y === rows;
    const [jx, jy] = isEdge ? [0, 0] : [(Math.random() - 0.5) * 0.75, (Math.random() - 0.5) * 0.75];
    return [left + ((x + jx) / columns) * (right - left), top + ((y + jy) / rows) * (bottom - top)];
  };
  const corners = Array.from({ length: rows + 1 }, (_, y) => Array.from({ length: columns + 1 }, (__, x) => corner(x, y)));
  const data: number[] = [];
  const add = (...points: [number, number][]) => {
    const middle = [0, 1].map(axis => (points[0][axis] + points[1][axis] + points[2][axis]) / 3);
    const seed = [Math.random(), Math.random(), Math.random()];
    for (const point of points) data.push(...point, ...middle, ...seed);
  };
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < columns; x += 1) {
      const [a, b, c, d] = [corners[y][x], corners[y][x + 1], corners[y + 1][x], corners[y + 1][x + 1]];
      if (Math.random() < 0.5) {
        add(a, b, c);
        add(b, d, c);
      } else {
        add(a, b, d);
        add(a, d, c);
      }
    }
  }
  return new Float32Array(data);
}

export interface ShardState {
  isTall: boolean;
  /** The size of the canvas and of the picture. */
  screen: [number, number];
  picture: [number, number];
  /** How big the whole picture is drawn, and how far down it starts. */
  view: [number, number];
  /** Where the finger is, in screen heights from the middle. */
  finger: [number, number];
  time: number;
  /** 0 is a whole dish, 1 is fully in pieces. */
  apart: number;
  /** How far from the first dish to the second. */
  between: number;
  shown: [number, number];
  style: number;
}

/** Draws with the two dishes already bound to texture units 0 to 3. */
export function createShards(gl: WebGL2RenderingContext) {
  const program = link(gl, VERTEX, FRAGMENT);
  const at = (name: string) => gl.getUniformLocation(program, name);
  const places = Object.fromEntries(['R', 'I', 'F', 'C', 't', 'K', 'X', 'tall', 'style', 'shown'].map(name => [name, at(name)]));
  gl.useProgram(program);
  ['P0', 'A0', 'P1', 'A1'].forEach((name, unit) => gl.uniform1i(at(name), unit));

  const [wide, tall] = [false, true].map(isTall => {
    const data = pieces(isTall);
    const layout = gl.createVertexArray();
    gl.bindVertexArray(layout);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    let offset = 0;
    for (const [name, size] of [['q', 2], ['c', 2], ['s', 3]] as const) {
      const place = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(place);
      gl.vertexAttribPointer(place, size, gl.FLOAT, false, 28, offset);
      offset += size * 4;
    }
    gl.bindVertexArray(null);
    return { layout, count: data.length / 7 };
  });

  return (state: ShardState) => {
    const { layout, count } = state.isTall ? tall : wide;
    gl.useProgram(program);
    gl.bindVertexArray(layout);
    gl.uniform2f(places.R, ...state.screen);
    gl.uniform2f(places.I, ...state.picture);
    gl.uniform2f(places.F, ...state.finger);
    gl.uniform2f(places.C, ...state.view);
    gl.uniform2f(places.shown, ...state.shown);
    gl.uniform1f(places.t, state.time);
    gl.uniform1f(places.K, state.apart);
    gl.uniform1f(places.X, state.between);
    gl.uniform1f(places.tall, state.isTall ? 1 : 0);
    gl.uniform1i(places.style, state.style);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  };
}
