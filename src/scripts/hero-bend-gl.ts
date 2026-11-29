/**
 * Localized, anchored, pixel-snapped WebGL foliage & cloak displacement renderer.
 *
 * Design principles:
 * - Never renders or distorts the static background plate.
 * - Uses ONE shared offscreen WebGL context and blits crisply (imageSmoothingEnabled = false)
 *   into per-layer DOM canvases so every foliage layer keeps its exact z-order & parallax depth.
 * - Uploads each layer texture (and optional grayscale bend mask) ONCE at init — zero per-frame uploads.
 * - Uses NEAREST texture filtering + discrete whole-pixel UV displacement so pixel art stays razor-sharp.
 * - Locks grass roots & tree trunks via anchor edge + anchorLock dead-zone or artist-supplied mask.
 */
import type { HeroArtLayer, HeroBendAnchor, HeroWind } from '../generated/hero-art.ts';
import { sampleWind } from './hero-wind.ts';

const VERT_SRC = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform sampler2D uMask;
uniform float uHasMask;
uniform vec2 uTexSize;
uniform float uAnchor;
uniform float uAnchorLock;
uniform float uBendPx;
uniform float uWindForce;
uniform float uGust;
uniform float uTime;
uniform float uWavePhase;
uniform float uWaveLen;
uniform float uFlutter;
uniform float uPixelSnap;

float anchorWeight(vec2 uv) {
  if (uHasMask > 0.5) {
    return texture2D(uMask, uv).r;
  }
  float raw = 0.0;
  if (uAnchor < 0.5) {
    raw = 1.0 - uv.y;
  } else if (uAnchor < 1.5) {
    raw = uv.y;
  } else if (uAnchor < 2.5) {
    raw = uv.x;
  } else if (uAnchor < 3.5) {
    raw = 1.0 - uv.x;
  } else if (uAnchor < 4.5) {
    raw = clamp(length(uv) * 0.78, 0.0, 1.0);
  } else {
    raw = clamp(length(vec2(1.0 - uv.x, uv.y)) * 0.78, 0.0, 1.0);
  }
  float t = clamp((raw - uAnchorLock) / max(0.001, 1.0 - uAnchorLock), 0.0, 1.0);
  return t * t;
}

void main() {
  float w = anchorWeight(vUv);
  if (w < 0.01) {
    gl_FragColor = texture2D(uTex, vUv);
    return;
  }
  float pxX = vUv.x * uTexSize.x;

  float wA = sin((pxX / uWaveLen) * 6.2831853 - uWavePhase);
  float wB = sin((pxX / (uWaveLen * 1.618)) * 6.2831853 - uWavePhase * 0.63 + 1.9);
  float organicWave = 0.62 * wA + 0.38 * wB;
  float gustMod = 0.42 + 0.58 * uGust;

  float dx = w * uBendPx * (uWindForce * (0.64 + 0.36 * organicWave) + uTime * uFlutter * gustMod * 0.25);
  dx = clamp(dx, -uBendPx, uBendPx);
  float dy = abs(dx) * 0.12 * w;

  if (uPixelSnap > 0.5) {
    dx = floor(dx + 0.5);
    dy = floor(dy + 0.5);
  }

  vec2 srcUv = vUv - vec2(dx / uTexSize.x, dy / uTexSize.y);
  if (srcUv.x < 0.0 || srcUv.x > 1.0 || srcUv.y < 0.0 || srcUv.y > 1.0) {
    gl_FragColor = vec4(0.0);
    return;
  }
  gl_FragColor = texture2D(uTex, srcUv);
}
`;

const ANCHOR_ID: Record<HeroBendAnchor, number> = {
  bottom: 0,
  top: 1,
  left: 2,
  right: 3,
  'top-left': 4,
  'top-right': 5,
};

interface BoundFoliage {
  layer: HeroArtLayer;
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  ctx2d: CanvasRenderingContext2D;
  tex: WebGLTexture;
  maskTex: WebGLTexture | null;
  xNorm: number;
  ready: boolean;
}

function loadImg(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load foliage texture: ${url}`));
    img.src = url;
  });
}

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

function createNearestTexture(gl: WebGLRenderingContext, img: HTMLImageElement): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 0);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  return tex;
}

export interface FoliageRenderer {
  render(t: number): void;
  destroy(): void;
}

export async function createFoliageRenderer(
  stage: HTMLElement,
  sceneW: number,
  layers: HeroArtLayer[],
  wind: HeroWind,
  resolveUrl: (url: string) => string,
): Promise<FoliageRenderer | null> {
  const foliageLayers = layers.filter((l) => l.kind === 'foliage' && l.bend);
  if (!foliageLayers.length) return null;

  const glCanvas = document.createElement('canvas');
  const gl = glCanvas.getContext('webgl', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: false,
    preserveDrawingBuffer: true,
    powerPreference: 'default',
  });
  if (!gl) return null;

  const vs = compile(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'aPos');
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  // Dummy 1×1 white texture bound to unit 1 when a layer has no custom mask.
  const dummyMask = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, dummyMask);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));

  const loc = {
    uTex: gl.getUniformLocation(prog, 'uTex'),
    uMask: gl.getUniformLocation(prog, 'uMask'),
    uHasMask: gl.getUniformLocation(prog, 'uHasMask'),
    uTexSize: gl.getUniformLocation(prog, 'uTexSize'),
    uAnchor: gl.getUniformLocation(prog, 'uAnchor'),
    uAnchorLock: gl.getUniformLocation(prog, 'uAnchorLock'),
    uBendPx: gl.getUniformLocation(prog, 'uBendPx'),
    uWindForce: gl.getUniformLocation(prog, 'uWindForce'),
    uGust: gl.getUniformLocation(prog, 'uGust'),
    uTime: gl.getUniformLocation(prog, 'uTime'),
    uWavePhase: gl.getUniformLocation(prog, 'uWavePhase'),
    uWaveLen: gl.getUniformLocation(prog, 'uWaveLen'),
    uFlutter: gl.getUniformLocation(prog, 'uFlutter'),
    uPixelSnap: gl.getUniformLocation(prog, 'uPixelSnap'),
  };
  gl.uniform1i(loc.uTex, 0);
  gl.uniform1i(loc.uMask, 1);

  const bound: BoundFoliage[] = [];
  for (const layer of foliageLayers) {
    const host = stage.querySelector<HTMLElement>(`[data-hero-layer="${layer.id}"]`);
    const canvas = host?.querySelector<HTMLCanvasElement>('canvas.ha-foliage-cv');
    const ctx2d = canvas?.getContext('2d');
    if (!host || !canvas || !ctx2d) continue;

    try {
      const [img, maskImg] = await Promise.all([
        loadImg(resolveUrl(layer.url)),
        layer.bend?.maskUrl ? loadImg(resolveUrl(layer.bend.maskUrl)) : Promise.resolve(null),
      ]);
      const tex = createNearestTexture(gl, img);
      if (!tex) continue;
      const maskTex = maskImg ? createNearestTexture(gl, maskImg) : null;
      canvas.width = layer.w;
      canvas.height = layer.h;
      ctx2d.imageSmoothingEnabled = false;
      bound.push({
        layer,
        host,
        canvas,
        ctx2d,
        tex,
        maskTex,
        xNorm: Math.max(0, Math.min(1, (layer.x + layer.w * 0.5) / sceneW)),
        ready: false,
      });
    } catch {
      // Static HTML <img> fallback stays visible cleanly if a texture fails to load.
    }
  }

  if (!bound.length) return null;

  return {
    render(t: number): void {
      gl.useProgram(prog);
      for (const b of bound) {
        const bend = b.layer.bend!;
        const w = b.layer.w;
        const h = b.layer.h;
        if (glCanvas.width !== w || glCanvas.height !== h) {
          glCanvas.width = w;
          glCanvas.height = h;
        }
        gl.viewport(0, 0, w, h);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);

        const sample = sampleWind(b.xNorm, t, wind, bend.windDelay, 0.42, b.xNorm * 9.7);
        const wavePhase = (t - bend.windDelay) * bend.windFreq * Math.PI * 2 * wind.direction;

        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, b.tex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, b.maskTex ?? dummyMask);

        gl.uniform1f(loc.uHasMask, b.maskTex ? 1 : 0);
        gl.uniform2f(loc.uTexSize, w, h);
        gl.uniform1f(loc.uAnchor, ANCHOR_ID[bend.anchor]);
        gl.uniform1f(loc.uAnchorLock, bend.anchorLock);
        gl.uniform1f(loc.uBendPx, bend.bendPx * bend.windScale);
        gl.uniform1f(loc.uWindForce, sample.force);
        gl.uniform1f(loc.uGust, sample.gust);
        gl.uniform1f(loc.uTime, sample.drift);
        gl.uniform1f(loc.uWavePhase, wavePhase);
        gl.uniform1f(loc.uWaveLen, bend.waveLen);
        gl.uniform1f(loc.uFlutter, bend.flutter);
        gl.uniform1f(loc.uPixelSnap, bend.pixelSnap ? 1 : 0);

        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        b.ctx2d.clearRect(0, 0, w, h);
        b.ctx2d.drawImage(glCanvas, 0, 0);
        if (!b.ready) {
          b.ready = true;
          b.host.classList.add('is-gl');
        }
      }
    },
    destroy(): void {
      for (const b of bound) {
        gl.deleteTexture(b.tex);
        if (b.maskTex) gl.deleteTexture(b.maskTex);
        b.host.classList.remove('is-gl');
      }
      if (dummyMask) gl.deleteTexture(dummyMask);
      if (buf) gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    },
  };
}
