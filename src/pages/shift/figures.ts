import { meshBuffers, softwareStage } from './software-stage';
import {
  type Guard, type Game,
} from '../../entities/shift';
import { project, type DepthPass, type Point } from './projection';
import { Motion } from './motion';
import runner from '../../../art/shift/runner.bin?url';
import sentinel from '../../../art/shift/sentinel.bin?url';

const vertex = `#version 300 es
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in float joint;
layout(location=3) in vec3 color;
layout(location=4) in float finish;
uniform mat4 bones[26];
uniform vec2 turn;
uniform vec3 anchor;
out vec3 n;
out vec3 base;
out vec3 location;
out float height;
flat out float surface;
flat out float badge;
vec3 rotate(vec3 a) {
  return vec3(turn.x*a.x+turn.y*a.y,turn.x*a.y-turn.y*a.x,a.z);
}
void main() {
  mat4 bone=bones[int(joint)];
  if (bone[3].w==0.) {gl_Position=vec4(3.,3.,3.,1.);return;}
  vec3 p=rotate((bone*vec4(point*.01,1.)).xyz)*.0119;
  vec2 uv=vec2(96.*(p.x-p.y),48.*(p.x+p.y)-117.5755*p.z);
  float near=dot(p,vec3(.612372,.612372,.5));
  gl_Position=vec4(uv.x/192.,(-112.-uv.y)/192.,-near*.31,1.);
  location=anchor+vec3(uv,-near);
  height=p.z;
  n=rotate(mat3(bone)*normal);
  // Soft contact shadow under the collar, tied to the jacket through bends.
  float collar=joint==1. ? smoothstep(3350.,4750.,point.z)*(1.-smoothstep(4750.,5200.,point.z)) : 0.;
  base=color*(1.-.19*collar);
  surface=finish;
  badge=joint==25. ? 1. : 0.;
}`;
const fragment = `#version 300 es
precision highp float;
in vec3 n;
in vec3 base;
in vec3 location;
in float height;
flat in float surface;
flat in float badge;
uniform sampler2D room;
uniform float night;
uniform bool attendant;
uniform float cloak;
uniform float reveal;
uniform float occlusion;
out vec4 pixel;
void main(){
  float z=32.+texture(room,location.xy/vec2(textureSize(room,0))).r*15.9375;
  bool covered=z+.07<location.z;
  if(covered && reveal==0. && occlusion==1.)discard;
  vec3 eye=vec3(.612372,.612372,.5),N=normalize(n);
  // Keep the large planes readable when a sleeve is only a few pixels wide.
  vec3 light=normalize(vec3(-.21,.78,.96));
  float facing=max(0.,dot(N,eye));
  float key=dot(N,light);
  float shade=smoothstep(-.26,.04,key);
  float sun=smoothstep(.43,.64,key);
  vec3 fill=mix(vec3(.34,.45,.61),vec3(.77,.88,.98),shade);
  fill=mix(fill,vec3(1.16,1.08,.96),sun);
  if(surface==4.) fill=mix(fill,vec3(1.08,.96,.91),.54);
  vec3 col=base*fill*(.83+.17*smoothstep(.08,1.32,height));
  float edge=smoothstep(.03,.16,facing)*(1.-smoothstep(.25,.51,facing));
  float cold=max(0.,dot(N,vec3(-.7,.3,.64)));
  float warm=max(0.,dot(N,vec3(.58,-.73,.34)));
  col+=edge*(cold*vec3(.23,.66,.76)+warm*vec3(.81,.37,.15));
  col=mix(vec3(.04,.065,.11),col,smoothstep(.01,.12,facing));
  float reflection=dot(N,normalize(light+eye));
  if(surface==1.) col+=.12*smoothstep(.90,.99,reflection);
  if(surface==3.) col+=vec3(.12,.25,.32)*smoothstep(.74,.87,reflection);
  if(attendant && base.r>base.b*1.35 && base.r>base.g*1.25)
    col=vec3(.09,.84,1.)*max(col.r,.28);
  col=mix(col,col*vec3(.46,.69,.88)+warm*vec3(.20,.025,.02),night);
  if(surface==2.)col=base*1.35;
  if(attendant && badge==1. && base.r>.35)col=vec3(.32,.87,.97);
  if (cloak>0.) {
    float scan = smoothstep(.87,1.,cos(height*39.+cloak*22.));
    col = col*.47 + vec3(.14,.96,.89)*(.27+.66*(1.-facing)+.32*scan);
  }
  // Keep the feet behind the foreground even when revealing the torso.
  float alpha=covered ? mix(1.,reveal * mix(.32,1.,smoothstep(.05,1.,height)),occlusion) : 1.;
  pixel=vec4(col*alpha,alpha);
}`;

async function load(url: string, signal?: AbortSignal) {
  const request = await fetch(url, { signal });
  if (!request.ok) throw Error('Missing model: ' + url);
  return request.arrayBuffer();
}

// One indexed draw per character. The room depth pass stays resident on GPU,
// so even fingers and the scarf can pass behind the railing without readback.
export async function createStage(urls: string[], depth?: DepthPass, resolution = 384, ventDepth?: DepthPass, receivingDepth?: DepthPass, signal?: AbortSignal) {
  const surface = document.createElement('canvas');
  surface.width = surface.height = resolution;
  const gl = surface.getContext('webgl2', { alpha: true, antialias: true });
  const meshes = await Promise.all(urls.map(url => load(url, signal)));
  signal?.throwIfAborted();
  const fallback = () => softwareStage(meshes, depth, ventDepth, receivingDepth);
  if (!gl) return fallback();
  signal?.addEventListener('abort', () => gl.getExtension('WEBGL_lose_context')?.loseContext(), { once: true });

  function setup(g: WebGL2RenderingContext) {
    const program = g.createProgram()!;
    for (const [type, body] of [
      [g.VERTEX_SHADER, vertex],
      [g.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = g.createShader(type)!;
      g.shaderSource(shader, body);
      g.compileShader(shader);
      if (!g.getShaderParameter(shader, g.COMPILE_STATUS))
        throw Error(g.getShaderInfoLog(shader) ?? 'shader');
      g.attachShader(program, shader);
      g.deleteShader(shader);
    }
    g.linkProgram(program);
    if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(program) ?? 'link');
    g.useProgram(program);
    g.enable(g.DEPTH_TEST);
    const uniform = (name: string) => g.getUniformLocation(program, name);
    const turn = uniform('turn'),
      anchor = uniform('anchor'),
      bones = uniform('bones[0]'),
      attendant = uniform('attendant'),
      night = uniform('night'),
      cloak = uniform('cloak'),
      occlusion = uniform('occlusion'),
      reveal = uniform('reveal');
    // Bind one depth map per actor. The clear border of the cropped map
    // extends outwards, so it cannot repeat over Ren on the freight lift.
    function upload(pass?: DepthPass) {
      const texture = g.createTexture();
      g.bindTexture(g.TEXTURE_2D, texture);
      g.texImage2D(
        g.TEXTURE_2D,
        0,
        g.R8,
        pass?.width ?? 1,
        pass?.height ?? 1,
        0,
        g.RED,
        g.UNSIGNED_BYTE,
        pass ? new Uint8Array(pass.pixels.buffer) : new Uint8Array([255]),
      );
      for (const param of [g.TEXTURE_MIN_FILTER, g.TEXTURE_MAG_FILTER])
        g.texParameteri(g.TEXTURE_2D, param, g.NEAREST);
      for (const param of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, param, g.CLAMP_TO_EDGE);
      return { texture, u: pass?.u ?? 0, v: pass?.v ?? 0 };
    }
    const empty = upload(),
      bay = receivingDepth ? upload(receivingDepth) : empty,
      slab = upload(depth),
      vent = ventDepth ? upload(ventDepth) : slab;
    let active = vent;
    const models = meshes.map((data) => {
      const vao = g.createVertexArray();
      g.bindVertexArray(vao);
      const { count, indices } = meshBuffers(data);
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ARRAY_BUFFER, new Uint8Array(data, 4, count * 14), g.STATIC_DRAW);
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer());
      g.bufferData(g.ELEMENT_ARRAY_BUFFER, indices, g.STATIC_DRAW);
      for (const [i, n, type, offset] of [
        [0, 3, g.SHORT, 0],
        [1, 3, g.BYTE, 6],
        [2, 1, g.UNSIGNED_BYTE, 9],
        [3, 3, g.UNSIGNED_BYTE, 10],
        [4, 1, g.UNSIGNED_BYTE, 13],
      ]) {
        g.enableVertexAttribArray(i);
        g.vertexAttribPointer(i, n, type, i === 1 || i === 3, 14, offset);
      }
      return { vao, count: indices.length };
    });
    return (
      i: number,
      pose: Float32Array,
      yaw: number,
      a = { u: 0, v: 0, depth: 40 },
      below: boolean = false,
      dark = false,
      blink = 0,
      throughCover = 0,
      receiving = false,
      second = false,
      obstruction = 1,
    ) => {
      const mesh = models[i];
      g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
      g.bindVertexArray(mesh.vao);
      const pass = receiving ? bay : below ? vent : slab;
      if (active !== pass) {
        g.bindTexture(g.TEXTURE_2D, pass.texture);
        active = pass;
      }
      g.uniform3f(anchor, a.u - pass.u, a.v - pass.v, a.depth);
      g.uniform2f(turn, Math.cos(yaw), Math.sin(yaw));
      g.uniformMatrix4fv(bones, false, pose);
      g.uniform1i(attendant, +second);
      g.uniform1f(night, +dark);
      g.uniform1f(cloak, blink);
      g.uniform1f(reveal, throughCover * 0.8);
      g.uniform1f(occlusion, obstruction);
      g.drawElements(g.TRIANGLES, mesh.count, g.UNSIGNED_SHORT, 0);
      return surface;
    };
  }
  function initialize(g: WebGL2RenderingContext) {
    try { return setup(g); }
    catch (error) {
      console.warn(error);
      return fallback();
    }
  }
  let draw = initialize(gl);
  surface.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    draw = fallback();
  }, { signal });
  surface.addEventListener('webglcontextrestored', () => {
    draw = initialize(gl);
  }, { signal });
  return (...args: Parameters<typeof draw>) => draw(...args);
}

export async function makeFigures(depth: DepthPass, ventDepth: DepthPass, receivingDepth?: DepthPass, signal?: AbortSignal) {
  const stage = await createStage([runner, sentinel], depth, 384, ventDepth, receivingDepth, signal);
  const runnerMotion = new Motion(false);
  const guards = new WeakMap<Guard, Motion>();
  return (
    ctx: CanvasRenderingContext2D,
    game: Game,
    npc: Guard | undefined,
    p: Point,
    _dir: number,
    standby: boolean,
    previewTime: number,
    reveal = 0,
    obstruction = 1,
    below: boolean = !npc && game.ventilation.inside,
  ) => {
    let motion = runnerMotion;
    if (npc) {
      motion = guards.get(npc) ?? new Motion(true);
      guards.set(npc, motion);
    }
    motion.update(game, previewTime, npc);
    const a = project(p);
    const frame = stage(
      Number(!!npc),
      motion.bones,
      motion.yaw,
      a,
      below,
      standby,
      npc ? 0 : game.equipment.cloakLeft,
      reveal,
      npc?.inside ?? (!below && (game.door10.inside || game.passages.transit?.id === 'duct') && game.door10.progress === 1),
      !!npc && npc === game.watch,
      obstruction,
    );
    ctx.drawImage(frame, a.u - 192, a.v - 304);
    return {frame, x:a.u-192, y:a.v-304};
  };
}
