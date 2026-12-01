import{t as e}from"./hero-env.DBR2DHWa.js";var t=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,n=`
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uPlate;
uniform sampler2D uPlateLinear;
uniform sampler2D uFlowMask;
uniform vec2 uSceneSize;
uniform float uTime;
uniform float uCloudPhase;
uniform float uCloudDrift;
uniform float uWindDir;

float hash1(float n) {
  return fract(sin(n * 12.9898) * 43758.5453);
}

// Tileable 2D value noise (period 64) for seamless, infinite-scrolling cloud wisps.
float hash2(vec2 p) {
  vec2 q = mod(p, 64.0);
  return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453123);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash2(i);
  float b = hash2(i + vec2(1.0, 0.0));
  float c = hash2(i + vec2(0.0, 1.0));
  float d = hash2(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float amp = 0.52;
  for (int i = 0; i < 4; i++) {
    v += amp * vnoise(p);
    p *= 2.0;
    amp *= 0.5;
  }
  return v;
}

void main() {
  vec4 base = texture2D(uPlate, vUv);
  vec3 flow = texture2D(uFlowMask, vUv).rgb;
  vec3 col = base.rgb;
  vec2 px = vUv * uSceneSize;

  // 1. Distant open sky clouds: silky gl.LINEAR sub-pixel advection + continuous seamless wisps.
  float cm = flow.r;
  if (cm > 0.01) {
    float skyMask = smoothstep(0.04, 0.52, cm);
    float p1 = fract(uCloudPhase);
    float p2 = fract(uCloudPhase + 0.5);
    // C-infinity cosine bell hits exact 0 weight & 0 slope whenever either phase wraps.
    float w1 = 0.5 - 0.5 * cos(p1 * 6.2831853);
    float w2 = 1.0 - w1;
    float span = 28.0 * uWindDir;

    vec2 uv1 = clamp(vUv - vec2((p1 - 0.5) * span / uSceneSize.x, 0.0), 0.0, 1.0);
    vec2 uv2 = clamp(vUv - vec2((p2 - 0.5) * span / uSceneSize.x, 0.0), 0.0, 1.0);

    // Smooth feathered mask guard avoids hard pops or spire/moon edge bleeding.
    float m1 = smoothstep(0.14, 0.62, texture2D(uFlowMask, uv1).r);
    float m2 = smoothstep(0.14, 0.62, texture2D(uFlowMask, uv2).r);
    vec3 baseLin = texture2D(uPlateLinear, vUv).rgb;
    vec3 c1 = mix(baseLin, texture2D(uPlateLinear, uv1).rgb, m1);
    vec3 c2 = mix(baseLin, texture2D(uPlateLinear, uv2).rgb, m2);
    vec3 drifted = c1 * w1 + c2 * w2;

    // Continuous, infinite-scrolling moonlit cloud wisps (exact period-64 tile multiples = zero wrap jump).
    vec2 skyPos = vec2(px.x / 160.0, px.y / 64.0);
    float n1 = fbm(skyPos - vec2(uCloudDrift * 0.0625 * uWindDir, 0.0));
    float n2 = fbm(skyPos * 1.5 - vec2(uCloudDrift * 0.125 * uWindDir, -0.35));
    float wisp = smoothstep(0.45, 0.84, n1 * 0.62 + n2 * 0.38);

    // Subtly brighter silver-blue near the moon (863, 99), deeper midnight slate across the sky.
    float moonDist = length(px - vec2(863.0, 99.0));
    float moonLit = exp(-moonDist / 290.0);
    vec3 wispTint = mix(vec3(0.24, 0.34, 0.52), vec3(0.68, 0.80, 0.96), moonLit);
    float wispAlpha = wisp * (0.10 + 0.13 * moonLit) * smoothstep(0.18, 0.72, cm);
    drifted = mix(drifted, max(drifted, wispTint), wispAlpha);

    col = mix(col, drifted, skyMask * 0.92);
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

  // 3. Knight subtle living idle (slow watchful head turn to the right + left arm/gauntlet sway + calm breath).
  //    Strictly masks out the back sword hilt, bridge lantern, torso seam, and planted boots.
  if (px.x >= 895.0 && px.x <= 964.0 && px.y >= 304.0 && px.y <= 416.0) {
    float breath = sin(uTime * 0.78) * 0.65 + sin(uTime * 0.39 + 1.1) * 0.35;
    // Slow, watchful gaze cycle biased toward slowly turning his head to the right (toward the moon)
    float glanceWave = sin(uTime * 0.48 + 0.5) * 0.72 + sin(uTime * 0.24 + 2.4) * 0.28;
    float lookRight = clamp(glanceWave * 0.78 + 0.34, -0.45, 1.05);

    // 3a. Horned helmet & head pivoted at neck collar (934, 336)
    float swordSep = 917.5 + (px.y - 317.0) * 0.38;
    float wHead =
      smoothstep(339.0, 331.0, px.y) *
      smoothstep(305.0, 315.0, px.y) *
      smoothstep(swordSep - 1.0, swordSep + 3.2, px.x) *
      smoothstep(962.0, 950.0, px.x);

    // 3b. Left arm, elbow, gauntlet & hanging hip blade pivoted at shoulder (920, 344)
    float wArmArea =
      smoothstep(335.5, 346.0, px.y) *
      smoothstep(413.0, 400.0, px.y) *
      smoothstep(897.0, 904.5, px.x) *
      smoothstep(932.0, 922.0, px.x);
    // Rotation ramps smoothly from 0 at the shoulder socket to 1 down the forearm/hand
    float wArmSwing = wArmArea * smoothstep(340.0, 366.0, px.y);

    float kAmt = max(wHead, wArmArea);
    if (kAmt > 0.001) {
      vec2 kOff = vec2(0.0);

      if (wHead > 0.001) {
        float headAngle = lookRight * 0.072 + sin(uTime * 0.58 + 1.8) * 0.028;
        float crownTurn = max(0.0, 336.0 - px.y) * 0.045 * lookRight;
        float headTurnX = lookRight * 2.45 + crownTurn;
        float headLiftY = -0.9 * breath + lookRight * 0.35;

        vec2 hp = px - vec2(934.0, 336.0);
        float c = cos(headAngle);
        float s = sin(headAngle);
        // Forward rotated position minus original position gives pixel displacement
        vec2 rotDelta = vec2(hp.x * c - hp.y * s, hp.x * s + hp.y * c) - hp;
        kOff += (rotDelta + vec2(headTurnX, headLiftY)) * wHead;
      }

      if (wArmArea > 0.001) {
        float armWave = sin(uTime * 0.62 + 2.1) * 0.66 + sin(uTime * 0.32 + 0.5) * 0.34;
        float armAngle = armWave * 0.074 + lookRight * 0.018;
        vec2 ap = px - vec2(920.0, 344.0);
        float c = cos(armAngle);
        float s = sin(armAngle);
        vec2 armRotDelta = vec2(ap.x * c - ap.y * s, ap.x * s + ap.y * c) - ap;
        // Subtle breathing shoulder lift + weighted slow pendulum arm sway
        kOff += armRotDelta * wArmSwing + vec2(0.0, -0.85 * breath) * wArmArea;
      }

      vec2 kUv = clamp(vUv - kOff / uSceneSize, 0.0, 1.0);
      vec3 kCol = texture2D(uPlateLinear, kUv).rgb;
      col = mix(col, kCol, smoothstep(0.0, 0.22, kAmt));
    }
  }

  // 4. Per-window / per-lantern castle candlelight & torch flicker (independent per cluster).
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
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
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
uniform float uTime;

void main() {
  // Subtle upwind mask lookup keeps moving blade/leaf tips intact without loosening roots.
  float estDx = (uBend.x * uWindForce * 0.55) / uTexSize.x;
  float w0 = texture2D(uMask, vUv).r;
  float w1 = texture2D(uMask, clamp(vUv - vec2(estDx, 0.0), 0.0, 1.0)).r;
  float w = max(w0, w1);

  if (w < 0.01 && uClothWave < 0.5) {
    gl_FragColor = texture2D(uTex, vUv);
    return;
  }

  float pxX = vUv.x * uTexSize.x;
  float pxY = vUv.y * uTexSize.y;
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

    // Subtle right-shoulder & draped-right-arm idle shift synced with the knight's breathing & look-right turn.
    float breath = sin(uTime * 0.78) * 0.65 + sin(uTime * 0.39 + 1.1) * 0.35;
    float glanceWave = sin(uTime * 0.48 + 0.5) * 0.72 + sin(uTime * 0.24 + 2.4) * 0.28;
    float lookRight = clamp(glanceWave * 0.78 + 0.34, -0.45, 1.05);
    float rArmSway = sin(uTime * 0.56 + 4.4) * 0.65 + sin(uTime * 0.29 + 1.7) * 0.35;
    float shoulderMask =
      smoothstep(58.0, 18.0, pxY) *
      smoothstep(62.0, 26.0, pxX);
    float rightArmMask =
      smoothstep(10.0, 24.0, pxY) *
      smoothstep(60.0, 34.0, pxY) *
      smoothstep(16.0, 28.0, pxX) *
      smoothstep(58.0, 40.0, pxX);

    dx = clamp(dx, -uBend.x, uBend.x) + rightArmMask * (rArmSway * 1.65 + lookRight * 0.75);
    dy = clamp(dy, -uBend.y - 1.0, uBend.y + 1.0) + shoulderMask * (-0.85 * breath) + rightArmMask * (rArmSway * 0.85 + lookRight * 0.45);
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

    // Clamp strictly within artistic displacement bounds and snap to native art pixels.
    dx = clamp(dx, -uBend.x, uBend.x);
    dy = clamp(dy, -uBend.y - 1.0, uBend.y + 1.0);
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
`;function a(e,t,n){let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:(e.deleteShader(r),null)):null}function o(e,t,n){let r=a(e,e.VERTEX_SHADER,t),i=a(e,e.FRAGMENT_SHADER,n);if(!r||!i)return null;let o=e.createProgram();return o?(e.attachShader(o,r),e.attachShader(o,i),e.linkProgram(o),e.deleteShader(r),e.deleteShader(i),e.getProgramParameter(o,e.LINK_STATUS)?o:(e.deleteProgram(o),null)):null}function s(e){return new Promise((t,n)=>{let r=new Image;r.decoding=`async`,r.onload=()=>t(r),r.onerror=()=>n(Error(`Failed to load ${e}`)),r.src=e})}function c(e,t,n){let r=e.createTexture();return r?(e.bindTexture(e.TEXTURE_2D,r),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,n),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t),r):null}var l={grass:{inertia:.2,tau:.65,seedOffset:1.7},cloak:{inertia:.48,tau:1.35,seedOffset:4.3},"tree-left":{inertia:.65,tau:2.1,seedOffset:7.9},"tree-right":{inertia:.54,tau:1.7,seedOffset:11.4}};async function u(a,u,d,f,p,m){a.width=u,a.height=d;let h=a.getContext(`webgl`,{alpha:!1,antialias:!1,depth:!1,stencil:!1,preserveDrawingBuffer:!0,powerPreference:`default`});if(!h)return null;let g=o(h,t,n),_=o(h,r,i);if(!g||!_)return null;let v=h.createBuffer();h.bindBuffer(h.ARRAY_BUFFER,v),h.bufferData(h.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),h.STATIC_DRAW);let[y,b,x]=await Promise.all([s(m(f.cleanPlateUrl)),s(m(f.flowMaskUrl)),Promise.all(f.regions.map(async e=>({spec:e,img:await s(m(e.url)),mask:await s(m(e.maskUrl))})))]),S=c(h,y,h.NEAREST),C=c(h,y,h.LINEAR),w=c(h,b,h.LINEAR);if(!S||!C||!w)return null;let T=[];for(let t of x){let n=c(h,t.img,t.spec.clothWave?h.LINEAR:h.NEAREST),r=c(h,t.mask,h.LINEAR);if(!n||!r)continue;let i=l[t.spec.role],a=Math.max(0,Math.min(1,(t.spec.x+t.spec.w*.5)/u)),o=e(a,0,p,t.spec.windDelay,i.inertia,i.seedOffset);T.push({spec:t.spec,tex:n,maskTex:r,xNorm:a,inertia:i.inertia,tau:i.tau,seedOffset:i.seedOffset,curForce:o.force,curGust:o.gust,curDrift:o.drift,wavePhase:i.seedOffset*1.9})}let E={aPos:h.getAttribLocation(g,`aPos`),uPlate:h.getUniformLocation(g,`uPlate`),uPlateLinear:h.getUniformLocation(g,`uPlateLinear`),uFlowMask:h.getUniformLocation(g,`uFlowMask`),uSceneSize:h.getUniformLocation(g,`uSceneSize`),uTime:h.getUniformLocation(g,`uTime`),uCloudPhase:h.getUniformLocation(g,`uCloudPhase`),uCloudDrift:h.getUniformLocation(g,`uCloudDrift`),uWindDir:h.getUniformLocation(g,`uWindDir`)},D={aPos:h.getAttribLocation(_,`aPos`),uRect:h.getUniformLocation(_,`uRect`),uSceneSize:h.getUniformLocation(_,`uSceneSize`),uTex:h.getUniformLocation(_,`uTex`),uMask:h.getUniformLocation(_,`uMask`),uTexSize:h.getUniformLocation(_,`uTexSize`),uBend:h.getUniformLocation(_,`uBend`),uWindForce:h.getUniformLocation(_,`uWindForce`),uGust:h.getUniformLocation(_,`uGust`),uDrift:h.getUniformLocation(_,`uDrift`),uWavePhase:h.getUniformLocation(_,`uWavePhase`),uWaveLen:h.getUniformLocation(_,`uWaveLen`),uFlutter:h.getUniformLocation(_,`uFlutter`),uClothWave:h.getUniformLocation(_,`uClothWave`),uTime:h.getUniformLocation(_,`uTime`)},O=.17,k=0;return{render(t,n){h.viewport(0,0,u,d),h.bindBuffer(h.ARRAY_BUFFER,v);let r=e(.5,t,p,0,.72,19.3),i=1+.22*Math.abs(r.force);O=(O+n*.095*i)%1,k=(k+n*.55*i)%1024,h.disable(h.BLEND),h.useProgram(g),h.enableVertexAttribArray(E.aPos),h.vertexAttribPointer(E.aPos,2,h.FLOAT,!1,0,0),h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,S),h.activeTexture(h.TEXTURE1),h.bindTexture(h.TEXTURE_2D,w),h.activeTexture(h.TEXTURE2),h.bindTexture(h.TEXTURE_2D,C),h.uniform1i(E.uPlate,0),h.uniform1i(E.uFlowMask,1),h.uniform1i(E.uPlateLinear,2),h.uniform2f(E.uSceneSize,u,d),h.uniform1f(E.uTime,t),h.uniform1f(E.uCloudPhase,O),h.uniform1f(E.uCloudDrift,k),h.uniform1f(E.uWindDir,p.direction),h.drawArrays(h.TRIANGLE_STRIP,0,4),h.enable(h.BLEND),h.blendFunc(h.SRC_ALPHA,h.ONE_MINUS_SRC_ALPHA),h.useProgram(_),h.enableVertexAttribArray(D.aPos),h.vertexAttribPointer(D.aPos,2,h.FLOAT,!1,0,0),h.uniform1i(D.uTex,0),h.uniform1i(D.uMask,1),h.uniform2f(D.uSceneSize,u,d);for(let r of T){let i=r.spec,a=e(r.xNorm,t,p,i.windDelay,r.inertia,r.seedOffset),o=1-Math.exp(-n/Math.max(.12,r.tau));r.curForce+=(a.force-r.curForce)*o,r.curGust+=(a.gust-r.curGust)*o,r.curDrift+=(a.drift-r.curDrift)*o;let s=i.windFreq*(.78+.35*r.curGust);r.wavePhase+=n*s*Math.PI*2*p.direction,h.activeTexture(h.TEXTURE0),h.bindTexture(h.TEXTURE_2D,r.tex),h.activeTexture(h.TEXTURE1),h.bindTexture(h.TEXTURE_2D,r.maskTex),h.uniform4f(D.uRect,i.x,i.y,i.w,i.h),h.uniform2f(D.uTexSize,i.w,i.h),h.uniform2f(D.uBend,i.bendX,i.bendY),h.uniform1f(D.uWindForce,r.curForce),h.uniform1f(D.uGust,r.curGust),h.uniform1f(D.uDrift,r.curDrift),h.uniform1f(D.uWavePhase,r.wavePhase),h.uniform1f(D.uWaveLen,i.waveLen),h.uniform1f(D.uFlutter,i.flutter),h.uniform1f(D.uClothWave,+!!i.clothWave),h.uniform1f(D.uTime,t),h.drawArrays(h.TRIANGLE_STRIP,0,4)}},destroy(){h.deleteTexture(S),h.deleteTexture(C),h.deleteTexture(w);for(let e of T)h.deleteTexture(e.tex),h.deleteTexture(e.maskTex);v&&h.deleteBuffer(v),h.deleteProgram(g),h.deleteProgram(_)}}}export{u as createLivingSceneRenderer};