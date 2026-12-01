import{t as e}from"./hero-env.BWDrjetS.js";var t=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,n=`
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
`,r=`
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
`,i=`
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
`;function a(e,t,n){let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:(e.deleteShader(r),null)):null}function o(e,t,n){let r=a(e,e.VERTEX_SHADER,t),i=a(e,e.FRAGMENT_SHADER,n);if(!r||!i)return null;let o=e.createProgram();return o?(e.attachShader(o,r),e.attachShader(o,i),e.linkProgram(o),e.deleteShader(r),e.deleteShader(i),e.getProgramParameter(o,e.LINK_STATUS)?o:(e.deleteProgram(o),null)):null}function s(e){return new Promise((t,n)=>{let r=new Image;r.decoding=`async`,r.onload=()=>t(r),r.onerror=()=>n(Error(`Failed to load ${e}`)),r.src=e})}function c(e,t,n){let r=e.createTexture();return r?(e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t),r):null}var l={grass:{inertia:.2,tau:.65,seedOffset:1.7},cloak:{inertia:.48,tau:1.35,seedOffset:4.3},"tree-left":{inertia:.65,tau:2.1,seedOffset:7.9},"tree-right":{inertia:.54,tau:1.7,seedOffset:11.4}};async function u(a,u,d,f,p,m){a.width=u,a.height=d;let h=a.getContext(`webgl`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,preserveDrawingBuffer:!0,powerPreference:`default`});if(!h)return null;let g=o(h,t,n),_=o(h,r,i);if(!g||!_)return null;let v=h.createBuffer();h.bindBuffer(h.ARRAY_BUFFER,v),h.bufferData(h.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),h.STATIC_DRAW);let[y,b,x]=await Promise.all([s(m(f.cleanPlateUrl)),s(m(f.flowMaskUrl)),Promise.all(f.regions.map(async e=>({spec:e,img:await s(m(e.url)),mask:await s(m(e.maskUrl))})))]),S=c(h,y,h.NEAREST),C=c(h,b,h.LINEAR);if(!S||!C)return null;let w=[];for(let t of x){let n=c(h,t.img,h.NEAREST),r=c(h,t.mask,h.LINEAR);if(!n||!r)continue;let i=l[t.spec.role],a=Math.max(0,Math.min(1,(t.spec.x+t.spec.w*.5)/u)),o=e(a,0,p,t.spec.windDelay,i.inertia,i.seedOffset);w.push({spec:t.spec,tex:n,maskTex:r,xNorm:a,inertia:i.inertia,tau:i.tau,seedOffset:i.seedOffset,curForce:o.force,curGust:o.gust,curDrift:o.drift,wavePhase:i.seedOffset*1.9})}let T={aPos:h.getAttribLocation(g,`aPos`),uPlate:h.getUniformLocation(g,`uPlate`),uFlowMask:h.getUniformLocation(g,`uFlowMask`),uSceneSize:h.getUniformLocation(g,`uSceneSize`),uTime:h.getUniformLocation(g,`uTime`),uCloudPhase:h.getUniformLocation(g,`uCloudPhase`),uWindDir:h.getUniformLocation(g,`uWindDir`)},E={aPos:h.getAttribLocation(_,`aPos`),uRect:h.getUniformLocation(_,`uRect`),uSceneSize:h.getUniformLocation(_,`uSceneSize`),uTex:h.getUniformLocation(_,`uTex`),uMask:h.getUniformLocation(_,`uMask`),uTexSize:h.getUniformLocation(_,`uTexSize`),uBend:h.getUniformLocation(_,`uBend`),uWindForce:h.getUniformLocation(_,`uWindForce`),uGust:h.getUniformLocation(_,`uGust`),uDrift:h.getUniformLocation(_,`uDrift`),uWavePhase:h.getUniformLocation(_,`uWavePhase`),uWaveLen:h.getUniformLocation(_,`uWaveLen`),uFlutter:h.getUniformLocation(_,`uFlutter`),uClothWave:h.getUniformLocation(_,`uClothWave`)},D=.17;return{render(t,n){h.viewport(0,0,u,d),h.bindBuffer(h.ARRAY_BUFFER,v);let r=e(.5,t,p,0,.72,19.3);D+=n*(.032+.016*Math.abs(r.force)),h.disable(h.BLEND),h.useProgram(g),h.enableVertexAttribArray(T.aPos),h.vertexAttribPointer(T.aPos,2,h.FLOAT,!1,0,0),h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,S),h.activeTexture(h.TEXTURE1),h.bindTexture(h.TEXTURE_2D,C),h.uniform1i(T.uPlate,0),h.uniform1i(T.uFlowMask,1),h.uniform2f(T.uSceneSize,u,d),h.uniform1f(T.uTime,t),h.uniform1f(T.uCloudPhase,D),h.uniform1f(T.uWindDir,p.direction),h.drawArrays(h.TRIANGLE_STRIP,0,4),h.enable(h.BLEND),h.blendFunc(h.SRC_ALPHA,h.ONE_MINUS_SRC_ALPHA),h.useProgram(_),h.enableVertexAttribArray(E.aPos),h.vertexAttribPointer(E.aPos,2,h.FLOAT,!1,0,0),h.uniform1i(E.uTex,0),h.uniform1i(E.uMask,1),h.uniform2f(E.uSceneSize,u,d);for(let r of w){let i=r.spec,a=e(r.xNorm,t,p,i.windDelay,r.inertia,r.seedOffset),o=1-Math.exp(-n/Math.max(.12,r.tau));r.curForce+=(a.force-r.curForce)*o,r.curGust+=(a.gust-r.curGust)*o,r.curDrift+=(a.drift-r.curDrift)*o;let s=i.windFreq*(.78+.35*r.curGust);r.wavePhase+=n*s*Math.PI*2*p.direction,h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,r.tex),h.activeTexture(h.TEXTURE1),h.bindTexture(h.TEXTURE_2D,r.maskTex),h.uniform4f(E.uRect,i.x,i.y,i.w,i.h),h.uniform2f(E.uTexSize,i.w,i.h),h.uniform2f(E.uBend,i.bendX,i.bendY),h.uniform1f(E.uWindForce,r.curForce),h.uniform1f(E.uGust,r.curGust),h.uniform1f(E.uDrift,r.curDrift),h.uniform1f(E.uWavePhase,r.wavePhase),h.uniform1f(E.uWaveLen,i.waveLen),h.uniform1f(E.uFlutter,i.flutter),h.uniform1f(E.uClothWave,+!!i.clothWave),h.drawArrays(h.TRIANGLE_STRIP,0,4)}},destroy(){h.deleteTexture(S),h.deleteTexture(C);for(let e of w)h.deleteTexture(e.tex),h.deleteTexture(e.maskTex);v&&h.deleteBuffer(v),h.deleteProgram(g),h.deleteProgram(_)}}}export{u as createLivingSceneRenderer};