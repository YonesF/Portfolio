/**
 * Unified WebGL living-artwork renderer for the native-resolution hero scene.
 *
 * Polished for calm, restrained, dark-fantasy main-menu atmosphere:
 * - Strict motion hierarchy: rigid architecture/moon/rocks/trunk/knight torso = 0 px;
 *   distant clouds & waterfalls = very subtle; branches < cloak < crimson grass = subtle.
 * - Per-region low-pass inertia damping & continuously integrated wave phases prevent
 *   abrupt snaps, phase reversals, synchronized oscillation, and jelly-like pixel shearing.
 * - All textures uploaded ONCE at init with NEAREST artwork filtering and integer pixel snap.
 */
import type { HeroLivingPlate, HeroLivingRegion, HeroWind } from '../generated/hero-art.ts';
import { sampleWind } from './hero-wind.ts';

const BACK_VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const BACK_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uPlate;
uniform sampler2D uFlowMask;
uniform vec2 uSceneSize;
uniform float uTime;
uniform float uCloudPhase;
uniform float uWindDir;

float hash1(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

void main() {
  vec4 base = texture2D(uPlate, vUv);
  vec3 flow = texture2D(uFlowMask, vUv).rgb;
  vec3 col = base.rgb;

  // 1. Distant open sky clouds: very slow, serene drift strictly clear of cathedral spires & moon.
  float cm = flow.r;
  if (cm > 0.02) {
    float p1 = fract(uCloudPhase);
    float p2 = fract(uCloudPhase + 0.5);
    float blend = abs(2.0 * p1 - 1.0);
    // Smooth cosine crossfade eliminates dissolve popping between phases.
    float smoothBlend = blend * blend * (3.0 - 2.0 * blend);
    float span = 19.0 * cm * uWindDir;

    vec2 uv1 = clamp(vUv - vec2((p1 - 0.5) * span / uSceneSize.x, 0.0), 0.0, 1.0);
    vec2 uv2 = clamp(vUv - vec2((p2 - 0.5) * span / uSceneSize.x, 0.0), 0.0, 1.0);

    float m1 = texture2D(uFlowMask, uv1).r;
    float m2 = texture2D(uFlowMask, uv2).r;
    vec3 c1 = m1 > 0.06 ? texture2D(uPlate, uv1).rgb : base.rgb;
    vec3 c2 = m2 > 0.06 ? texture2D(uPlate, uv2).rgb : base.rgb;
    vec3 drifted = mix(c1, c2, smoothBlend);
    col = mix(col, drifted, smoothstep(0.02, 0.35, cm) * 0.85);
  }

  // 2. Original 5 distant waterfalls: calm 8 FPS discrete downward flow with soft moonlit shimmer.
  float wm = flow.g;
  if (wm > 0.03) {
    float ft = floor(uTime * 8.0) / 8.0;
    float colId = floor(vUv.x * uSceneSize.x * 0.5);
    float colOff = hash1(colId) * 0.5;
    float wp1 = fract(ft * 0.42 + colOff);
    float wp2 = fract(ft * 0.42 + 0.5 + colOff);
    float wBlend = abs(2.0 * wp1 - 1.0);

    float dy1 = floor(wp1 * 9.0 + 0.5);
    float dy2 = floor(wp2 * 9.0 + 0.5);
    vec2 wuv1 = clamp(vUv - vec2(0.0, dy1 / uSceneSize.y), 0.0, 1.0);
    vec2 wuv2 = clamp(vUv - vec2(0.0, dy2 / uSceneSize.y), 0.0, 1.0);

    float wm1 = texture2D(uFlowMask, wuv1).g;
    float wm2 = texture2D(uFlowMask, wuv2).g;
    vec3 wc1 = wm1 > 0.08 ? texture2D(uPlate, wuv1).rgb : base.rgb;
    vec3 wc2 = wm2 > 0.08 ? texture2D(uPlate, wuv2).rgb : base.rgb;
    vec3 waterCol = mix(wc1, wc2, wBlend);

    // Subtle soft moonlight shimmer (no harsh strobe bands).
    float py = floor(vUv.y * uSceneSize.y);
    float streak = sin((py - ft * 18.0) * 0.34 + colOff * 10.0) * 0.5 + 0.5;
    float glint = smoothstep(0.68, 0.96, streak) * 0.055 * wm;
    float foamPulse = (0.5 + 0.5 * sin(ft * 3.8 + colOff * 7.0)) * flow.b * 0.065;
    waterCol += vec3(0.68, 0.82, 0.96) * (glint + foamPulse);

    col = mix(col, min(waterCol, vec3(1.0)), smoothstep(0.03, 0.32, wm));
  }

  // 3. Per-window / per-lantern castle candlelight & torch flicker (independent per cluster).
  vec2 px = vUv * uSceneSize;
  vec2 moonD = px - vec2(863.0, 99.0);
  if (px.x >= 350.0 && px.x <= 875.0 && px.y >= 105.0 && px.y <= 425.0 && dot(moonD, moonD) > 7056.0) {
    float warmDiff = col.r - col.b;
    float greenDiff = col.g - col.b;
    float grRatio = col.g / max(col.r, 0.001);
    float lightMask =
      smoothstep(0.06, 0.16, warmDiff) *
      smoothstep(0.015, 0.06, greenDiff) *
      smoothstep(0.52, 0.60, grRatio) *
      smoothstep(0.28, 0.46, col.r) *
      (1.0 - smoothstep(0.05, 0.25, flow.r + flow.g));

    if (lightMask > 0.01) {
      vec2 cell = floor(px / vec2(20.0, 24.0));
      float h1 = hash1(cell.x * 37.0 + cell.y * 91.0);
      float h2 = hash1(cell.x * 73.0 + cell.y * 29.0 + 11.3);
      float phase = h1 * 6.2831853;

      // Irregular organic flame dance: slow ember swell + medium flame wave + subtle draft flutter.
      float slowGlow = sin(uTime * (1.15 + h1 * 0.75) + phase);
      float medDance = sin(uTime * (3.4 + h2 * 2.1) + phase * 2.17);
      float draftEnv = 0.5 + 0.5 * sin(uTime * (0.48 + h2 * 0.35) + h1 * 17.0);
      float fastFlicker = sin(uTime * (7.8 + h1 * 3.6) + phase * 4.3) * draftEnv;

      float f = clamp(0.5 + 0.22 * slowGlow + 0.18 * medDance + 0.14 * fastFlicker, 0.0, 1.0);
      vec3 flickTint = mix(vec3(0.64, 0.54, 0.44), vec3(1.36, 1.26, 1.08), f);
      vec3 flickCol = col * flickTint + vec3(0.11, 0.065, 0.015) * max(0.0, f - 0.55) * lightMask;
      col = mix(col, min(flickCol, vec3(1.0)), lightMask);
    }
  }

  gl_FragColor = vec4(col, 1.0);
}
`;

const REGION_VERT = `
attribute vec2 aPos;
uniform vec4 uRect;
uniform vec2 uSceneSize;
varying vec2 vUv;
void main() {
  vec2 unit = aPos * 0.5 + 0.5;
  vUv = vec2(unit.x, 1.0 - unit.y);
  float px = uRect.x + unit.x * uRect.z;
  float py = uRect.y + (1.0 - unit.y) * uRect.w;
  vec2 ndc = vec2((px / uSceneSize.x) * 2.0 - 1.0, 1.0 - (py / uSceneSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}
`;

const REGION_FRAG = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform vec2 uTexSize;
uniform vec2 uBend;
uniform float uWindForce;
uniform float uGust;
uniform float uDrift;
uniform float uWavePhase;
uniform float uWaveLen;
uniform float uFlutter;
uniform float uClothWave;

void main() {
  // Subtle upwind mask lookup keeps moving blade/leaf tips intact without loosening roots.
  float estDx = (uBend.x * uWindForce * 0.55) / uTexSize.x;
  float w0 = texture2D(uMask, vUv).r;
  float w1 = texture2D(uMask, clamp(vUv - vec2(estDx, 0.0), 0.0, 1.0)).r;
  float w = max(w0, w1);

  if (w < 0.01) {
    gl_FragColor = texture2D(uTex, vUv);
    return;
  }

  float pxX = vUv.x * uTexSize.x;
  float dx = 0.0;
  float dy = 0.0;

  if (uClothWave > 0.5) {
    // Weighted, slow secondary cloth billow strictly on the trailing lower hem.
    // No high-frequency vertical shearing so painted cloak folds preserve solid volume.
    float cw = sin((pxX / uWaveLen) * 6.2831853 - uWavePhase);
    float cw2 = sin((pxX / (uWaveLen * 1.63)) * 6.2831853 - uWavePhase * 0.67 + 1.1);
    float billow = 0.65 * cw + 0.35 * cw2;
    float energy = 0.48 + 0.52 * uGust;

    dx = w * uBend.x * (uWindForce * 0.68 + billow * 0.38 * energy + uDrift * 0.14);
    dy = w * uBend.y * (billow * 0.52 * energy - uGust * 0.28);
  } else {
    // Coherent, wide-wavelength sway for crimson grass and overhanging tree foliage.
    // Preserves cluster silhouettes and avoids rubbery per-pixel distortion.
    float wA = sin((pxX / uWaveLen) * 6.2831853 - uWavePhase);
    float wB = sin((pxX / (uWaveLen * 1.618)) * 6.2831853 - uWavePhase * 0.63 + 1.9);
    float organicWave = 0.62 * wA + 0.38 * wB;
    float gustMod = 0.42 + 0.58 * uGust;
    float gentleBreath = organicWave * (0.30 + 0.34 * uGust);

    dx = w * uBend.x * (uWindForce * 0.68 + gentleBreath + uDrift * uFlutter * gustMod);
    // Subtle natural gravity arc / gentle bough heave without vertical stretching.
    float heave = organicWave * (0.34 + 0.32 * uGust);
    dy = w * (abs(dx) * 0.10 + uBend.y * heave);
  }

  // Clamp strictly within artistic displacement bounds and snap to native art pixels.
  dx = clamp(dx, -uBend.x, uBend.x);
  dy = clamp(dy, -uBend.y - 1.0, uBend.y + 1.0);
  dx = floor(dx + 0.5);
  dy = floor(dy + 0.5);

  vec2 srcUv = vUv - vec2(dx / uTexSize.x, dy / uTexSize.y);
  if (srcUv.x < 0.0 || srcUv.x > 1.0 || srcUv.y < 0.0 || srcUv.y > 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  gl_FragColor = texture2D(uTex, srcUv);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function link(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const p = gl.createProgram();
  if (!p) return null;
  gl.attachShader(p, vs);
  gl.attachShader(p, fs);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

function uploadTex(gl: WebGLRenderingContext, img: HTMLImageElement, filter: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

interface BoundRegion {
  spec: HeroLivingRegion;
  tex: WebGLTexture;
  maskTex: WebGLTexture;
  xNorm: number;
  inertia: number;
  tau: number;
  seedOffset: number;
  /** Low-pass damped wind state (prevents snapping & gives real physical mass). */
  curForce: number;
  curGust: number;
  curDrift: number;
  /** Continuously integrated wave phase (never reverses or resets). */
  wavePhase: number;
}

const ROLE_PHYSICS: Record<HeroLivingRegion['role'], { inertia: number; tau: number; seedOffset: number }> = {
  grass: { inertia: 0.2, tau: 0.65, seedOffset: 1.7 },
  cloak: { inertia: 0.48, tau: 1.35, seedOffset: 4.3 },
  'tree-left': { inertia: 0.65, tau: 2.1, seedOffset: 7.9 },
  'tree-right': { inertia: 0.54, tau: 1.7, seedOffset: 11.4 },
};

export interface LivingSceneRenderer {
  render(t: number, dt: number): void;
  destroy(): void;
}

export async function createLivingSceneRenderer(
  canvas: HTMLCanvasElement,
  sceneW: number,
  sceneH: number,
  living: HeroLivingPlate,
  wind: HeroWind,
  resolveUrl: (url: string) => string,
): Promise<LivingSceneRenderer | null> {
  canvas.width = sceneW;
  canvas.height = sceneH;
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'default',
  });
  if (!gl) return null;

  const backProg = link(gl, BACK_VERT, BACK_FRAG);
  const regProg = link(gl, REGION_VERT, REGION_FRAG);
  if (!backProg || !regProg) return null;

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const [cleanImg, flowImg, regionImgs] = await Promise.all([
    loadImg(resolveUrl(living.cleanPlateUrl)),
    loadImg(resolveUrl(living.flowMaskUrl)),
    Promise.all(
      living.regions.map(async (spec) => ({
        spec,
        img: await loadImg(resolveUrl(spec.url)),
        mask: await loadImg(resolveUrl(spec.maskUrl)),
      })),
    ),
  ]);

  const plateTex = uploadTex(gl, cleanImg, gl.NEAREST);
  const flowTex = uploadTex(gl, flowImg, gl.LINEAR);
  if (!plateTex || !flowTex) return null;

  const regions: BoundRegion[] = [];
  for (const r of regionImgs) {
    const tex = uploadTex(gl, r.img, gl.NEAREST);
    const maskTex = uploadTex(gl, r.mask, gl.LINEAR);
    if (!tex || !maskTex) continue;
    const phys = ROLE_PHYSICS[r.spec.role];
    const xNorm = Math.max(0, Math.min(1, (r.spec.x + r.spec.w * 0.5) / sceneW));
    const initW = sampleWind(xNorm, 0, wind, r.spec.windDelay, phys.inertia, phys.seedOffset);
    regions.push({
      spec: r.spec,
      tex,
      maskTex,
      xNorm,
      inertia: phys.inertia,
      tau: phys.tau,
      seedOffset: phys.seedOffset,
      curForce: initW.force,
      curGust: initW.gust,
      curDrift: initW.drift,
      wavePhase: phys.seedOffset * 1.9,
    });
  }

  const backLoc = {
    aPos: gl.getAttribLocation(backProg, 'aPos'),
    uPlate: gl.getUniformLocation(backProg, 'uPlate'),
    uFlowMask: gl.getUniformLocation(backProg, 'uFlowMask'),
    uSceneSize: gl.getUniformLocation(backProg, 'uSceneSize'),
    uTime: gl.getUniformLocation(backProg, 'uTime'),
    uCloudPhase: gl.getUniformLocation(backProg, 'uCloudPhase'),
    uWindDir: gl.getUniformLocation(backProg, 'uWindDir'),
  };

  const regLoc = {
    aPos: gl.getAttribLocation(regProg, 'aPos'),
    uRect: gl.getUniformLocation(regProg, 'uRect'),
    uSceneSize: gl.getUniformLocation(regProg, 'uSceneSize'),
    uTex: gl.getUniformLocation(regProg, 'uTex'),
    uMask: gl.getUniformLocation(regProg, 'uMask'),
    uTexSize: gl.getUniformLocation(regProg, 'uTexSize'),
    uBend: gl.getUniformLocation(regProg, 'uBend'),
    uWindForce: gl.getUniformLocation(regProg, 'uWindForce'),
    uGust: gl.getUniformLocation(regProg, 'uGust'),
    uDrift: gl.getUniformLocation(regProg, 'uDrift'),
    uWavePhase: gl.getUniformLocation(regProg, 'uWavePhase'),
    uWaveLen: gl.getUniformLocation(regProg, 'uWaveLen'),
    uFlutter: gl.getUniformLocation(regProg, 'uFlutter'),
    uClothWave: gl.getUniformLocation(regProg, 'uClothWave'),
  };

  let cloudPhase = 0.17;

  return {
    render(t: number, dt: number): void {
      gl.viewport(0, 0, sceneW, sceneH);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);

      // Gentle distant cloud drift (~0.67–0.80 px/sec — visibly drifting yet calm night sky).
      const skyWind = sampleWind(0.5, t, wind, 0, 0.72, 19.3);
      cloudPhase += dt * (0.032 + 0.016 * Math.abs(skyWind.force));

      // ── Pass 1: Living backplate (very slow open clouds + calm 8 FPS waterfalls) ──
      gl.disable(gl.BLEND);
      gl.useProgram(backProg);
      gl.enableVertexAttribArray(backLoc.aPos);
      gl.vertexAttribPointer(backLoc.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, plateTex);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, flowTex);

      gl.uniform1i(backLoc.uPlate, 0);
      gl.uniform1i(backLoc.uFlowMask, 1);
      gl.uniform2f(backLoc.uSceneSize, sceneW, sceneH);
      gl.uniform1f(backLoc.uTime, t);
      gl.uniform1f(backLoc.uCloudPhase, cloudPhase);
      gl.uniform1f(backLoc.uWindDir, wind.direction);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      // ── Pass 2: Anchored moving regions with independent inertia & slow rolling phases ──
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(regProg);
      gl.enableVertexAttribArray(regLoc.aPos);
      gl.vertexAttribPointer(regLoc.aPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1i(regLoc.uTex, 0);
      gl.uniform1i(regLoc.uMask, 1);
      gl.uniform2f(regLoc.uSceneSize, sceneW, sceneH);

      for (const r of regions) {
        const s = r.spec;
        const target = sampleWind(r.xNorm, t, wind, s.windDelay, r.inertia, r.seedOffset);
        const alpha = 1 - Math.exp(-dt / Math.max(0.12, r.tau));
        r.curForce += (target.force - r.curForce) * alpha;
        r.curGust += (target.gust - r.curGust) * alpha;
        r.curDrift += (target.drift - r.curDrift) * alpha;

        // Calm, unhurried wave cycle rate (0.12–0.38 cycles/sec depending on element mass).
        const cyclesPerSec = s.windFreq * (0.78 + 0.35 * r.curGust);
        r.wavePhase += dt * cyclesPerSec * Math.PI * 2 * wind.direction;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, r.tex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, r.maskTex);

        gl.uniform4f(regLoc.uRect, s.x, s.y, s.w, s.h);
        gl.uniform2f(regLoc.uTexSize, s.w, s.h);
        gl.uniform2f(regLoc.uBend, s.bendX, s.bendY);
        gl.uniform1f(regLoc.uWindForce, r.curForce);
        gl.uniform1f(regLoc.uGust, r.curGust);
        gl.uniform1f(regLoc.uDrift, r.curDrift);
        gl.uniform1f(regLoc.uWavePhase, r.wavePhase);
        gl.uniform1f(regLoc.uWaveLen, s.waveLen);
        gl.uniform1f(regLoc.uFlutter, s.flutter);
        gl.uniform1f(regLoc.uClothWave, s.clothWave ? 1 : 0);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    },
    destroy(): void {
      gl.deleteTexture(plateTex);
      gl.deleteTexture(flowTex);
      for (const r of regions) {
        gl.deleteTexture(r.tex);
        gl.deleteTexture(r.maskTex);
      }
      if (quad) gl.deleteBuffer(quad);
      gl.deleteProgram(backProg);
      gl.deleteProgram(regProg);
    },
  };
}
