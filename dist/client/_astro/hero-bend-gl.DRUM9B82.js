import{t as e}from"./hero-env.Cu4S9KG_.js";var t=`
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`,n=`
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
`,r={bottom:0,top:1,left:2,right:3,"top-left":4,"top-right":5};function i(e){return new Promise((t,n)=>{let r=new Image;r.decoding=`async`,r.onload=()=>t(r),r.onerror=()=>n(Error(`Failed to load foliage texture: ${e}`)),r.src=e})}function a(e,t,n){let r=e.createShader(t);return r?(e.shaderSource(r,n),e.compileShader(r),e.getShaderParameter(r,e.COMPILE_STATUS)?r:(e.deleteShader(r),null)):null}function o(e,t){let n=e.createTexture();return n?(e.bindTexture(e.TEXTURE_2D,n),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.NEAREST),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,0),e.texImage2D(e.TEXTURE_2D,0,e.RGBA,e.RGBA,e.UNSIGNED_BYTE,t),n):null}async function s(s,c,l,u,d){let f=l.filter(e=>e.kind===`foliage`&&e.bend);if(!f.length)return null;let p=document.createElement(`canvas`),m=p.getContext(`webgl`,{alpha:!0,antialias:!1,depth:!1,stencil:!1,premultipliedAlpha:!1,preserveDrawingBuffer:!0,powerPreference:`default`});if(!m)return null;let h=a(m,m.VERTEX_SHADER,t),g=a(m,m.FRAGMENT_SHADER,n);if(!h||!g)return null;let _=m.createProgram();if(!_||(m.attachShader(_,h),m.attachShader(_,g),m.linkProgram(_),!m.getProgramParameter(_,m.LINK_STATUS)))return null;m.useProgram(_);let v=m.createBuffer();m.bindBuffer(m.ARRAY_BUFFER,v),m.bufferData(m.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),m.STATIC_DRAW);let y=m.getAttribLocation(_,`aPos`);m.enableVertexAttribArray(y),m.vertexAttribPointer(y,2,m.FLOAT,!1,0,0);let b=m.createTexture();m.bindTexture(m.TEXTURE_2D,b),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_WRAP_S,m.CLAMP_TO_EDGE),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_WRAP_T,m.CLAMP_TO_EDGE),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_MIN_FILTER,m.NEAREST),m.texParameteri(m.TEXTURE_2D,m.TEXTURE_MAG_FILTER,m.NEAREST),m.texImage2D(m.TEXTURE_2D,0,m.RGBA,1,1,0,m.RGBA,m.UNSIGNED_BYTE,new Uint8Array([255,255,255,255]));let x={uTex:m.getUniformLocation(_,`uTex`),uMask:m.getUniformLocation(_,`uMask`),uHasMask:m.getUniformLocation(_,`uHasMask`),uTexSize:m.getUniformLocation(_,`uTexSize`),uAnchor:m.getUniformLocation(_,`uAnchor`),uAnchorLock:m.getUniformLocation(_,`uAnchorLock`),uBendPx:m.getUniformLocation(_,`uBendPx`),uWindForce:m.getUniformLocation(_,`uWindForce`),uGust:m.getUniformLocation(_,`uGust`),uTime:m.getUniformLocation(_,`uTime`),uWavePhase:m.getUniformLocation(_,`uWavePhase`),uWaveLen:m.getUniformLocation(_,`uWaveLen`),uFlutter:m.getUniformLocation(_,`uFlutter`),uPixelSnap:m.getUniformLocation(_,`uPixelSnap`)};m.uniform1i(x.uTex,0),m.uniform1i(x.uMask,1);let S=[];for(let e of f){let t=s.querySelector(`[data-hero-layer="${e.id}"]`),n=t?.querySelector(`canvas.ha-foliage-cv`),r=n?.getContext(`2d`);if(t&&n&&r)try{let[a,s]=await Promise.all([i(d(e.url)),e.bend?.maskUrl?i(d(e.bend.maskUrl)):Promise.resolve(null)]),l=o(m,a);if(!l)continue;let u=s?o(m,s):null;n.width=e.w,n.height=e.h,r.imageSmoothingEnabled=!1,S.push({layer:e,host:t,canvas:n,ctx2d:r,tex:l,maskTex:u,xNorm:Math.max(0,Math.min(1,(e.x+e.w*.5)/c)),ready:!1})}catch{}}return S.length?{render(t){m.useProgram(_);for(let n of S){let i=n.layer.bend,a=n.layer.w,o=n.layer.h;(p.width!==a||p.height!==o)&&(p.width=a,p.height=o),m.viewport(0,0,a,o),m.clearColor(0,0,0,0),m.clear(m.COLOR_BUFFER_BIT);let s=e(n.xNorm,t,u,i.windDelay,.42,n.xNorm*9.7),c=(t-i.windDelay)*i.windFreq*Math.PI*2*u.direction;m.activeTexture(m.TEXTURE0),m.bindTexture(m.TEXTURE_2D,n.tex),m.activeTexture(m.TEXTURE1),m.bindTexture(m.TEXTURE_2D,n.maskTex??b),m.uniform1f(x.uHasMask,+!!n.maskTex),m.uniform2f(x.uTexSize,a,o),m.uniform1f(x.uAnchor,r[i.anchor]),m.uniform1f(x.uAnchorLock,i.anchorLock),m.uniform1f(x.uBendPx,i.bendPx*i.windScale),m.uniform1f(x.uWindForce,s.force),m.uniform1f(x.uGust,s.gust),m.uniform1f(x.uTime,s.drift),m.uniform1f(x.uWavePhase,c),m.uniform1f(x.uWaveLen,i.waveLen),m.uniform1f(x.uFlutter,i.flutter),m.uniform1f(x.uPixelSnap,+!!i.pixelSnap),m.drawArrays(m.TRIANGLE_STRIP,0,4),n.ctx2d.clearRect(0,0,a,o),n.ctx2d.drawImage(p,0,0),n.ready||(n.ready=!0,n.host.classList.add(`is-gl`))}},destroy(){for(let e of S)m.deleteTexture(e.tex),e.maskTex&&m.deleteTexture(e.maskTex),e.host.classList.remove(`is-gl`);b&&m.deleteTexture(b),v&&m.deleteBuffer(v),m.deleteProgram(_),m.deleteShader(h),m.deleteShader(g)}}:null}export{s as createFoliageRenderer};