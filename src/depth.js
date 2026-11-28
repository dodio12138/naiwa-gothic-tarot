// 大图弹窗的深度视差（参考 holo-card-3d 的浮雕映射，做了大幅简化）
// 只在：高画质 + 支持 WebGL2 + 这张牌有深度图（public/cards/depth/<id>.webp，近处白、远处黑）时启用；
// 只有一个画布，盖在弹窗的画面层上；弹窗关闭就停。其余情况保持原来的 CSS 视差。
import gsap from 'gsap';
import { CARDS } from './cards.js';

const DEPTH_IDS = new Set(CARDS.map((c) => c.id));   // 78 张都有深度图（public/cards/depth/）
const VS = `#version 300 es
in vec2 p; out vec2 uv;
void main() { uv = vec2(p.x * .5 + .5, .5 - p.y * .5); gl_Position = vec4(p, 0., 1.); }`;
// 两种取样方式（u_mode）：
//   0 浮雕步进：沿视线 10 步 + 2 步二分（深度突变处会拉出「墙」，边缘易拖拉）
//   1 反向位移：用膨胀过的深度图直接算位移，迭代两次（前景边缘干净，被挡住的背景轻微压缩）
// 焦平面 u_focus：这个深度的像素不动（取画面中央主体的深度），更近的往一边、更远的往另一边
const FS = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D u_art, u_depth;
uniform vec2 u_off;          // 倾斜带来的最大位移（UV）
uniform float u_scale;       // 画面放大量（给位移留边，对应 CSS 的 scale(1.04)）
uniform float u_focus;
uniform int u_mode;
void main() {
  vec2 base = (uv - .5) / u_scale + .5;
  vec2 dir = u_off;
  vec2 cur;
  if (u_mode == 1) {
    float d = texture(u_depth, base).r;
    cur = base + dir * (u_focus - d);
    d = texture(u_depth, cur).r;
    cur = base + dir * (u_focus - d);
  } else {
    float layer = 1.0, step = 1.0 / 10.0;
    cur = base + dir * (u_focus - 1.0);
    float d = texture(u_depth, cur).r;
    for (int i = 0; i < 10; i++) {
      if (layer <= d) break;
      layer -= step; cur += dir * step;
      d = texture(u_depth, cur).r;
    }
    vec2 prev = cur - dir * step;
    for (int i = 0; i < 2; i++) {
      vec2 mid = (cur + prev) * .5;
      float dm = texture(u_depth, mid).r;
      float lm = layer + step * .5;
      if (lm <= dm) cur = mid; else prev = mid;
      step *= .5;
    }
  }
  o = texture(u_art, clamp(cur, 0., 1.));
}`;

/** 焦平面：画面中央（主体常在的区域）深度的中位数 */
function focusOf(img) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 96;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, 64, 96);
  const px = x.getImageData(19, 24, 26, 48).data;   // 宽 30%~70%、高 25%~75%
  const v = [];
  for (let i = 0; i < px.length; i += 4) v.push(px[i]);
  v.sort((a, b) => a - b);
  return v[v.length >> 1] / 255;
}

let gl, prog, canvas, raf = 0, state = null;

function setup() {
  canvas = document.createElement('canvas');
  canvas.className = 'depth-canvas';
  gl = canvas.getContext('webgl2', { premultipliedAlpha: false, antialias: false, preserveDrawingBuffer: !!window.__depthDebug });   // 调试截图时保留画面
  if (!gl) return false;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  return true;
}

function texture(img, unit) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return t;
}

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

/** 弹窗打开后调用：artWrap = 弹窗里的 .art-wrap，tiltEl = 带 --px / --py 的倾斜元素 */
export async function startDepth({ id, artSrc, depthSrc, artWrap, tiltEl, reversed }) {
  stopDepth();
  if (document.documentElement.dataset.q !== 'high' || (!DEPTH_IDS.has(id) && !window.__depthDebug)) return false;
  if (!gl && !setup()) return false;
  const token = {};
  state = token;
  let art, depth;
  try { [art, depth] = await Promise.all([load(artSrc), load(depthSrc)]); } catch { return false; }
  if (state !== token) return false;
  const dpr = Math.min(devicePixelRatio || 1, 2);   // 用布局尺寸（不受弹窗放大动画的缩放影响），否则画布分辨率会偏低发糊
  canvas.width = Math.round(artWrap.offsetWidth * dpr); canvas.height = Math.round(artWrap.offsetHeight * dpr);
  gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(prog);
  const tArt = texture(art, 0), tDep = texture(depth, 1);
  gl.uniform1i(gl.getUniformLocation(prog, 'u_art'), 0);
  gl.uniform1i(gl.getUniformLocation(prog, 'u_depth'), 1);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_scale'), 1.04);
  gl.uniform1f(gl.getUniformLocation(prog, 'u_focus'), window.__depthFocus ?? focusOf(depth));
  gl.uniform1i(gl.getUniformLocation(prog, 'u_mode'), window.__depthMode ?? 1);
  const uOff = gl.getUniformLocation(prog, 'u_off');
  artWrap.insertBefore(canvas, artWrap.querySelector('.art').nextSibling);   // 盖住平面画面，但留在光效层下面
  artWrap.classList.add('has-depth');
  const dir = reversed ? -1 : 1;
  const STRENGTH = window.__depthStrength ?? 0.022;   // 最大位移约为画面的 2.2%；调试时可覆盖（2.8% 时主体边缘拖拉明显）
  const frame = () => {
    if (state !== token) return;
    const px = +gsap.getProperty(tiltEl, '--px') || 0, py = +gsap.getProperty(tiltEl, '--py') || 0;
    gl.uniform2f(uOff, -px * dir * STRENGTH, -py * dir * STRENGTH);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    raf = requestAnimationFrame(frame);
  };
  frame();
  token.cleanup = () => { gl.deleteTexture(tArt); gl.deleteTexture(tDep); artWrap.classList.remove('has-depth'); canvas.remove(); };
  return true;
}

export function stopDepth() {
  cancelAnimationFrame(raf);
  if (state?.cleanup) state.cleanup();
  state = null;
}
