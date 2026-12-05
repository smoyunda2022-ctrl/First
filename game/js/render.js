/* Oyun sahnesi: monitör çerçevesinde kum resmi, bant, triaj panosu, parçacık efektleri. */
(function (root) {
  'use strict';
  const { VIEW, GEM, ROCK, CMASK, SHADE_SHIFT } = root.KumEngine;
  const PAL = root.KumLevels.PALETTE;
  const W = 360;
  const RAINBOW = ['#ef4444', '#fb923c', '#facc15', '#22c55e', '#3b82f6', '#a855f7'];

  /* Renk + gölge -> hızlı piksel tablosu */
  const LUT = new Uint32Array(256);
  const SHADES = [1.1, 1.0, 0.92, 0.84];
  for (let v = 0; v < 256; v++) {
    const color = v & CMASK, shade = SHADES[(v >> SHADE_SHIFT) & 3];
    let rgb;
    if (v & ROCK) { const g = 104 + ((v >> SHADE_SHIFT) & 3) * 12; rgb = [g, g + 6, g + 16]; }
    else if (!color || !PAL[color]) { LUT[v] = 0; continue; }
    else if (v & GEM) rgb = [255, 215 + (shade > 1 ? 30 : 0), 70];
    else rgb = PAL[color].rgb.map(x => Math.min(255, x * shade));
    LUT[v] = (255 << 24) | (Math.round(rgb[2]) << 16) | (Math.round(rgb[1]) << 8) | Math.round(rgb[0]);
  }

  /* ---------- Gerçekçi kum: her hücre 4x4 alt pikselli, ışık alan bir kum tanesi ----------
     Işık sol üstten gelir. Komşu hücre boşsa (yığının yüzeyi) o kenar parlar ya da gölgelenir,
     böylece resim düz piksel yerine hacimli bir kum yığını gibi görünür. */
  const K = 4;
  const GRAIN = new Uint32Array(256 * 4 * 16 * 16); /* [değer][derinlik][kenar maskesi][alt piksel] */
  const DEPTH = [1.08, 1.02, 0.95, 0.9];
  (function buildGrain() {
    /* Dört farklı düzensiz kum dokusu (gölge bitine göre); doku tane ile birlikte hareket eder */
    const pat = [];
    let seed = 0x2f6b9a1;
    const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
    for (let vI = 0; vI < 4; vI++) {
      const arr = new Float32Array(16);
      for (let k = 0; k < 16; k++) {
        const sx = k % K, sy = (k / K) | 0;
        let b = 1 + (rnd() - 0.5) * 0.3;                  /* tane tane farklı parlaklık */
        b += (1.5 - sx + 1.5 - sy) * 0.012;                /* çok hafif sol üst ışığı */
        if (rnd() < 0.07) b += 0.22;                       /* kuvars kırıntısı */
        else if (rnd() < 0.08) b -= 0.16;                  /* koyu tane */
        arr[k] = b;
      }
      pat.push(arr);
    }
    const SH = [1.1, 1.0, 0.92, 0.84];
    for (let v = 0; v < 256; v++) {
      const color = v & CMASK, vI = (v >> SHADE_SHIFT) & 3;
      let rgb;
      if (v & ROCK) { const g0 = 96 + vI * 10; rgb = [g0, g0 + 6, g0 + 16]; }
      else if (!color || !PAL[color]) continue;
      else if (v & GEM) rgb = [255, 212, 70];
      else rgb = PAL[color].rgb.map(x => x * SH[vI]);
      for (let dp = 0; dp < 4; dp++) for (let m = 0; m < 16; m++) {
        for (let k = 0; k < 16; k++) {
          const sx = k % K, sy = (k / K) | 0;
          let b = pat[vI][k] * DEPTH[dp];
          if (v & ROCK) b = 1 + ((sx * 7 + sy * 13 + vI * 5) % 5 - 2) * 0.06 - (sx + sy - 3) * 0.04;
          if (v & GEM) b = 0.9 + pat[vI][k] * 0.35;
          /* Kenar maskesi: 1 üst boş, 2 sol boş, 4 alt boş, 8 sağ boş */
          if ((m & 1) && sy === 0) b *= 1.5;
          else if ((m & 1) && sy === 1) b *= 1.22;
          else if ((m & 1) && sy === 2) b *= 1.08;
          if ((m & 2) && sx === 0) b *= 1.2;
          if ((m & 4) && sy === K - 1) b *= 0.5;
          else if ((m & 4) && sy === K - 2) b *= 0.78;
          if ((m & 8) && sx === K - 1) b *= 0.66;
          else if ((m & 8) && sx === K - 2) b *= 0.88;
          /* Beyaz kumda parlamalar kaybolmasın: renk doygunluğu ışığa göre */
          const c = rgb.map(x => {
            const y = b > 1 ? x + (255 - x) * (b - 1) * 0.9 : x * b;
            return Math.max(0, Math.min(255, Math.round(y)));
          });
          GRAIN[(v << 10) | (dp << 8) | (m << 4) | k] = (255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0];
        }
      }
    }
  })();
  /* Boş hücreye düşen gölge: üstünde / solunda kum varsa */
  const SHADOW_A = [0x90, 0x60, 0x34, 0x14];

  /* ---------- Ekran kartında kum (WebGL) ----------
     Kum ızgarası küçük bir dokuya yüklenir; gölgelendirici her ekran pikselinde:
     yuvarlak hatlı kum kümeleri, ince taneler, ışık yönüne göre kabartma, gölge ve parıltı hesaplar.
     WebGL yoksa ya da hata verirse 2B çizime dönülür. */
  const SAND_VS = 'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}';
  const SAND_FS = [
    'precision highp float;',
    'uniform sampler2D T;uniform vec2 N;uniform float t;uniform float G;varying vec2 v;',
    'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'float o(vec2 u){return texture2D(T,u).a;}',
    'void main(){',
    ' vec2 tx=1./N, cf=v*N, c=floor(cf), f=cf-c;',
    ' float a=o(v);',
    ' float sh=smoothstep(.36,.62,a);',
    /* Gölge: ışık sol üstten, kum boşluğa sağ alta gölge düşürür */
    ' float sd=o(v-vec2(tx.x*.9,tx.y*1.3));',
    ' float shA=(1.-sh)*sd*.55;',
    ' if(sh<.003){gl_FragColor=vec4(0.,0.,0.,shA);return;}',
    ' vec4 nc=texture2D(T,(c+.5)*tx);',
    ' vec3 col=nc.a>.5?nc.rgb:texture2D(T,v).rgb/max(a,.05);',
    /* Kabartma: doluluk alanının eğiminden yüzey normali */
    ' float gx=o(v+vec2(tx.x,0.))-o(v-vec2(tx.x,0.));',
    ' float gy=o(v+vec2(0.,tx.y))-o(v-vec2(0.,tx.y));',
    ' float gx2=o(v+vec2(tx.x*2.5,0.))-o(v-vec2(tx.x*2.5,0.));',
    ' float gy2=o(v+vec2(0.,tx.y*2.5))-o(v-vec2(0.,tx.y*2.5));',
    ' vec3 n=normalize(vec3(-(gx*.8+gx2*.9),-(gy*.8+gy2*.9),.38));',
    ' vec3 L=normalize(vec3(-.5,-.75,.55));',
    ' float d=dot(n,L);',
    ' float lit=1.04+.62*(d-.57);',
    ' float sp=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),18.)*.45;',
    /* Taneler: hücre başına GxG tane, tane rengi hücreyle birlikte hareket eder */
    ' float sd0=dot(nc.rgb,vec3(17.1,31.7,53.3));',
    ' vec2 gp=floor(f*G), q=fract(f*G)-.5;',
    ' float r1=h(gp+sd0), r2=h(gp*1.7+sd0+3.1);',
    ' float bump=1.-dot(q,q)*1.6;',
    ' float gr=.88+.16*bump+(r1-.5)*.24;',
    ' if(r2>.93)gr+=.18; else if(r2<.05)gr-=.14;',
    /* Parıltı: bazı taneler ışığı yakalar */
    ' float gl=step(.982,h(gp+c*.37+sd0*.11))*pow(max(sin(t*2.6+r1*40.),0.),24.)*(.6+d);',
    ' float Y=dot(col,vec3(.299,.587,.114));col=clamp(mix(vec3(Y),col,1.22),0.,1.);',
    ' vec3 outc=col*lit*gr+sp*vec3(1.,.98,.9)+gl*vec3(1.,.97,.85)*1.3;',
    
    ' float A=sh+shA*(1.-sh);',
    ' gl_FragColor=vec4(min(outc,1.)*sh,A);',
    '}'
  ].join('\n');
  class SandGL {
    constructor() {
      this.ok = false;
      try {
        const c = document.createElement('canvas');
        const gl = c.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: false }) || c.getContext('experimental-webgl');
        if (!gl) return;
        const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, SAND_VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, SAND_FS));
        gl.linkProgram(pr);
        if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
        gl.useProgram(pr);
        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(pr, 'p');
        gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        this.tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        this.u = { N: gl.getUniformLocation(pr, 'N'), t: gl.getUniformLocation(pr, 't'), G: gl.getUniformLocation(pr, 'G') };
        gl.uniform1i(gl.getUniformLocation(pr, 'T'), 0);
        c.addEventListener('webglcontextlost', e => { e.preventDefault(); this.ok = false; });
        this.c = c; this.gl = gl; this.texN = 0; this.ok = true;
      } catch (e) { this.ok = false; }
    }
    upload(data, N) {
      const gl = this.gl;
      gl.bindTexture(gl.TEXTURE_2D, this.tex);
      if (this.texN !== N) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data); this.texN = N; }
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, N, N, gl.RGBA, gl.UNSIGNED_BYTE, data);
    }
    render(N, px, t) {
      const gl = this.gl, c = this.c;
      px = Math.max(64, Math.min(1400, Math.round(px)));
      if (c.width !== px) { c.width = c.height = px; }
      gl.viewport(0, 0, px, px);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(this.u.N, N, N); gl.uniform1f(this.u.t, t);
      /* Tane boyu ekran pikseline göre: bir tane yaklaşık 2-3 piksel */
      gl.uniform1f(this.u.G, Math.max(2, Math.min(4, Math.round(px / N / 2.4))));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      if (gl.getError() !== gl.NO_ERROR) { this.ok = false; return null; }
      return c;
    }
  }
  let sandGL = null;
  function getSandGL() {
    if (sandGL === null) sandGL = typeof document !== 'undefined' ? new SandGL() : { ok: false };
    return sandGL.ok ? sandGL : null;
  }

  function rr(ctx, x, y, w, h, r) {
    w = Math.max(0, w); h = Math.max(0, h);
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Renk tonu bir kez hesaplanır: her karede onlarca şişe için yeni metin üretilmez */
  const shadeCache = new Map();
  function shade(hex, k) {
    const key = hex + k;
    let out = shadeCache.get(key);
    if (out) return out;
    const n = parseInt(hex.slice(1), 16);
    const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))));
    out = `rgb(${c[0]},${c[1]},${c[2]})`;
    shadeCache.set(key, out);
    return out;
  }

  /* ---------- Görsel cila: önceden çizilen ışık sprite'ları (her karede gradyan üretilmez) ---------- */
  const glowCache = new Map();
  function glowDot(color) {
    let c = glowCache.get(color);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = 32;
    const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.22, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    /* Kenarı tamamen saydam yap: renk tonu gradyanın son durağında kalmasın */
    x.globalCompositeOperation = 'destination-in';
    const m = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.55, 'rgba(0,0,0,.45)'); m.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = m; x.fillRect(0, 0, 32, 32);
    glowCache.set(color, c);
    return c;
  }
  /* Dört köşeli parıltı yıldızı */
  function sparklePath(ctx, x, y, r, rot) {
    const c = Math.cos(rot), s = Math.sin(rot), q = r * 0.22;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = k * Math.PI / 4, rr0 = k % 2 ? q : r;
      const px = Math.cos(a) * rr0, py = Math.sin(a) * rr0;
      const X = x + px * c - py * s, Y = y + px * s + py * c;
      if (k) ctx.lineTo(X, Y); else ctx.moveTo(X, Y);
    }
    ctx.closePath();
  }
  function spriteCanvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  /* Monitör camı: köşe kararması ve tarama çizgileri */
  const VIGNETTE = typeof document !== 'undefined' ? spriteCanvas(128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, w * 0.3, w / 2, w / 2, w * 0.72);
    g.addColorStop(0, 'rgba(2,6,23,0)'); g.addColorStop(1, 'rgba(2,6,23,.32)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  }) : null;
  const frac = v => v - Math.floor(v);

  function bottlePath(ctx, skin, x, y, w, h) {
    const cx = x + w / 2;
    if (skin === 'kapsul') { rr(ctx, x + w * 0.1, y + h * 0.04, w * 0.8, h * 0.92, w * 0.4); return; }
    if (skin === 'kalp') {
      const top = y + h * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx, y + h * 0.98);
      ctx.bezierCurveTo(x - w * 0.12, y + h * 0.62, x + w * 0.02, top - h * 0.28, cx, top);
      ctx.bezierCurveTo(x + w * 0.98, top - h * 0.28, x + w * 1.12, y + h * 0.62, cx, y + h * 0.98);
      ctx.closePath();
      return;
    }
    const neck = w * 0.2, sh = y + h * 0.26;
    ctx.beginPath();
    ctx.moveTo(cx - neck, y + h * 0.1);
    ctx.lineTo(cx + neck, y + h * 0.1);
    ctx.lineTo(cx + neck, sh - h * 0.05);
    ctx.quadraticCurveTo(x + w * 0.92, sh, x + w * 0.92, sh + h * 0.14);
    ctx.lineTo(x + w * 0.92, y + h * 0.86);
    ctx.quadraticCurveTo(x + w * 0.92, y + h * 0.98, x + w * 0.78, y + h * 0.98);
    ctx.lineTo(x + w * 0.22, y + h * 0.98);
    ctx.quadraticCurveTo(x + w * 0.08, y + h * 0.98, x + w * 0.08, y + h * 0.86);
    ctx.lineTo(x + w * 0.08, sh + h * 0.14);
    ctx.quadraticCurveTo(x + w * 0.08, sh, cx - neck, sh - h * 0.05);
    ctx.closePath();
  }

  /* Şişe çizimi: renk, doluluk, gizli / kilitli / joker durumları */
  function drawBottle(ctx, x, y, w, h, b, o) {
    o = o || {};
    const skin = o.skin || 'serum';
    const base = b.wild ? '#f8fafc' : b.hidden ? '#64748b' : PAL[b.color].hex;
    const fill = b.cap ? b.fill / b.cap : 0;
    ctx.save();
    ctx.shadowColor = 'rgba(2,6,23,.45)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
    bottlePath(ctx, skin, x, y, w, h);
    ctx.fillStyle = 'rgba(226,240,250,.26)';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.save();
    bottlePath(ctx, skin, x, y, w, h);
    ctx.clip();
    const level = o.preview ? 0.72 : Math.max(0.1, fill);
    const ly = y + h * (1 - level * 0.86) - 1;
    const wave = o.t ? Math.sin(o.t * (o.wave > 1.2 ? 14 : 5) + b.id) * 1.6 * (o.wave || 1) : 0;
    let g;
    if (b.wild) {
      g = ctx.createLinearGradient(x, y, x + w, y + h);
      RAINBOW.forEach((c, i) => g.addColorStop(i / (RAINBOW.length - 1), c));
    } else {
      g = ctx.createLinearGradient(x, ly, x, y + h);
      g.addColorStop(0, shade(base, 0.22)); g.addColorStop(1, shade(base, -0.2));
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - 2, ly + wave);
    ctx.quadraticCurveTo(x + w / 2, ly - wave * 1.5, x + w + 2, ly + wave);
    ctx.lineTo(x + w + 2, y + h + 2);
    ctx.lineTo(x - 2, y + h + 2);
    ctx.closePath();
    ctx.fill();
    /* Sıvı yüzeyi: ince parlak çizgi */
    ctx.strokeStyle = 'rgba(255,255,255,.45)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, ly + wave + 1);
    ctx.quadraticCurveTo(x + w / 2, ly - wave * 1.5 + 1, x + w, ly + wave + 1);
    ctx.stroke();
    /* Bantta dolan şişede kabarcıklar yükselir */
    if (o.t && !o.calm && level > 0.18) {
      ctx.fillStyle = 'rgba(255,255,255,.55)';
      const depth = (y + h) - ly;
      for (let k = 0; k < 3; k++) {
        const ph = frac(o.t * (0.45 + k * 0.12) + k / 3 + b.id * 0.37);
        const bx = x + w * (0.3 + 0.4 * frac(Math.sin(b.id * 12.9 + k * 7.1) * 43758.5)) + Math.sin(o.t * 3 + k * 2) * 1.2;
        const byy = y + h - 3 - ph * (depth - 4);
        ctx.globalAlpha = 0.25 + (1 - ph) * 0.5;
        ctx.beginPath(); ctx.arc(bx, byy, 0.8 + k * 0.35 + ph * 0.6, 0, 7); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    /* Silindir gölgelemesi: kenarlar koyu, sol üçte birde parlak bant; şişe 3B görünür */
    const cyl = ctx.createLinearGradient(x, 0, x + w, 0);
    cyl.addColorStop(0, 'rgba(2,6,23,.42)'); cyl.addColorStop(0.16, 'rgba(2,6,23,.06)');
    cyl.addColorStop(0.3, 'rgba(255,255,255,.26)'); cyl.addColorStop(0.42, 'rgba(255,255,255,0)');
    cyl.addColorStop(0.74, 'rgba(2,6,23,.06)'); cyl.addColorStop(1, 'rgba(2,6,23,.48)');
    ctx.fillStyle = cyl; ctx.fillRect(x, y, w, h);
    /* Dip yansıması */
    ctx.fillStyle = 'rgba(255,255,255,.16)';
    ctx.beginPath(); ctx.ellipse(x + w / 2, y + h * 0.93, w * 0.3, h * 0.035, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.42)';
    rr(ctx, x + w * 0.2, y + h * 0.3, w * 0.08, h * 0.5, w * 0.04); ctx.fill();
    /* Cam parlaması: sağ kenarda ince kavisli yansıma */
    ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = Math.max(1, w * 0.05); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x + w * 0.76, y + h * 0.42); ctx.quadraticCurveTo(x + w * 0.82, y + h * 0.62, x + w * 0.74, y + h * 0.84); ctx.stroke();
    ctx.lineCap = 'butt';
    ctx.restore();
    /* Dolmak üzere olan şişe parlayarak "neredeyse tamam" der */
    if (o.t && !o.calm && fill >= 0.8 && !b.wild) {
      const p = (Math.sin(o.t * 9 + b.id) + 1) / 2;
      bottlePath(ctx, skin, x, y, w, h);
      ctx.strokeStyle = shade(base, 0.3); ctx.globalAlpha = 0.25 + p * 0.3; ctx.lineWidth = 6;
      ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = shade(base, 0.55); ctx.lineWidth = 2;
      ctx.stroke();
    }
    /* Kalın cam: koyu dış hat + açık iç hat */
    bottlePath(ctx, skin, x, y, w, h);
    ctx.lineWidth = 2.8; ctx.strokeStyle = 'rgba(2,6,23,.55)'; ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = skin === 'altin' ? '#fbbf24' : skin === 'kristal' ? '#67e8f9' : 'rgba(241,245,249,.92)';
    ctx.stroke();
    if (skin === 'serum' || skin === 'altin' || skin === 'kristal') {
      /* Metalik kapak: degrade, parlama çizgisi ve tırtıllar */
      const capC = skin === 'altin' ? '#f59e0b' : skin === 'kristal' ? '#67e8f9' : b.wild ? '#cbd5e1' : base;
      const dk = skin === 'serum' && !b.wild ? -0.2 : 0;
      const cx0 = x + w * 0.25, cw = w * 0.5, ch = h * 0.14;
      const cg2 = ctx.createLinearGradient(cx0, 0, cx0 + cw, 0);
      cg2.addColorStop(0, shade(capC, dk - 0.42)); cg2.addColorStop(0.35, shade(capC, dk ? 0.18 : 0.35)); cg2.addColorStop(0.6, shade(capC, dk)); cg2.addColorStop(1, shade(capC, dk - 0.48));
      ctx.fillStyle = cg2; rr(ctx, cx0, y - h * 0.01, cw, ch, 2.5); ctx.fill();
      ctx.strokeStyle = 'rgba(2,6,23,.35)'; ctx.lineWidth = 0.8;
      for (let k = 1; k < 4; k++) { const lx = cx0 + cw * k / 4; ctx.beginPath(); ctx.moveTo(lx, y + ch * 0.25); ctx.lineTo(lx, y + ch * 0.85); ctx.stroke(); }
      ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(cx0 + 2, y + h * 0.005, cw - 4, Math.max(1, ch * 0.16));
    }
    const tx = x + w / 2, ty = y + h * 0.62;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (b.hidden) {
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(h * 0.42)}px system-ui,sans-serif`;
      ctx.fillText('?', tx, ty);
    } else if (b.wild) {
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(h * 0.34)}px system-ui,sans-serif`;
      ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
      /* Joker simgesi parıltı: kırmızılı zemin üstünde beyaz artı korumalı ambleme benzeyebilirdi */
      ctx.fillText('✦', tx, ty);
    } else if (o.colorblind) {
      ctx.fillStyle = '#fff'; ctx.font = `800 ${Math.round(h * 0.34)}px system-ui,sans-serif`;
      ctx.shadowColor = '#000'; ctx.shadowBlur = 3;
      ctx.fillText(PAL[b.color].sym, tx, ty);
    }
    ctx.shadowColor = 'transparent';
    if (b.frozen) {
      bottlePath(ctx, skin, x, y, w, h);
      ctx.fillStyle = 'rgba(15,23,42,.62)';
      ctx.fill();
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(tx, ty, h * 0.23, 0, 7); ctx.fill();
      ctx.fillStyle = '#422006'; ctx.font = `900 ${Math.round(h * 0.28)}px system-ui,sans-serif`;
      ctx.fillText(String(b.frozen), tx, ty + 1);
    }
    if (b.locked) {
      bottlePath(ctx, skin, x, y, w, h);
      ctx.fillStyle = 'rgba(15,23,42,.66)';
      ctx.fill();
      const s = h * 0.17;
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tx, ty - s * 0.55, s * 0.72, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#fde047';
      rr(ctx, tx - s, ty - s * 0.55, s * 2, s * 1.5, 2); ctx.fill();
      ctx.fillStyle = '#422006'; ctx.font = `900 ${Math.round(s * 1.25)}px system-ui,sans-serif`;
      ctx.fillText(String(b.lockId), tx, ty + s * 0.22);
    }
    if (b.keyId) {
      const kx = x + w * 0.86, ky = y + h * 0.22, kr = h * 0.17;
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(kx, ky, kr, 0, 7); ctx.fill();
      ctx.strokeStyle = '#854d0e'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#422006'; ctx.font = `900 ${Math.round(kr * 1.25)}px system-ui,sans-serif`;
      ctx.fillText('🔑', kx, ky + 0.5);
      ctx.font = `900 ${Math.round(kr * 0.85)}px system-ui,sans-serif`;
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#000'; ctx.shadowBlur = 2;
      ctx.fillText(String(b.keyId), kx + kr * 0.75, ky + kr * 0.8);
      ctx.shadowColor = 'transparent';
    }
    ctx.restore();
  }

  class Renderer {
    constructor(canvas) {
      this.cv = canvas;
      this.ctx = canvas.getContext('2d');
      this.parts = [];
      this.texts = [];
      this.rings = [];
      this.shake = 0;
      this.flash = 0;
      this.t = 0;
      this.beat = 0;
      this.flying = new Map();
      this.pour = new Map();
      this.opts = { skin: 'serum', beltA: '#475569', beltB: '#334155', colorblind: false, calm: false };
      this.highlight = null;
      this.bombMode = false;
      this.boardAnim = new Map();
      this.spriteCache = new Map();
      /* Gemini efektleri için durum */
      this.cellGlow = new Map();
      this.edgeWave = null;
      this.bossBanner = null;
      this.introT = null;
      this.finaleT = null;
      this.dangerLevel = 0;
      this.reliefT = 0;
      this.glowSprite = null;
      this.dangerGrad = null;
      this._lastDangerH = 0;
      this._initGlowSprite();
      /* Arka planda süzülen ışık zerrecikleri */
      this.motes = [];
      for (let i = 0; i < 22; i++) this.motes.push({ x: Math.random() * W, y: Math.random() * 640, r: 5 + Math.random() * 14, v: 4 + Math.random() * 10, ph: Math.random() * 6.28, c: i % 3 === 0 ? '#5eead4' : i % 3 === 1 ? '#60a5fa' : '#a7f3d0', a: 0.08 + Math.random() * 0.14 });
    }

    /* Altın / beyaz parıltı yıldızları */
    stars(x, y, n, spread, color) {
      if (this.opts.calm) n = Math.ceil(n / 3);
      for (let i = 0; i < n; i++) {
        const t = Math.random() * 6.28, v = (0.3 + Math.random()) * (spread || 70);
        this.spawn({ k: 'star', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - 20, rot: Math.random() * 3, vr: (Math.random() - 0.5) * 6, size: 3 + Math.random() * 4, color: color || '#fde68a', age: 0, life: 0.6 + Math.random() * 0.4 });
      }
    }

    /* Sahne arkası: monitör arkasında yumuşak ışık, süzülen zerrecikler, iyileşmede dönen ışınlar */
    drawAmbient(ctx, dt) {
      const calm = this.opts.calm, a = this.art;
      ctx.save();
      /* Monitör arkasındaki yumuşak ışık CSS'te (.g-stage) çizilir: her karede büyük alan boyanmaz */
      ctx.globalCompositeOperation = 'lighter';
      for (const m of this.motes) {
        if (!calm) {
          m.y -= m.v * dt;
          m.x += Math.sin(this.t * 0.6 + m.ph) * 6 * dt;
          if (m.y < -20) { m.y = this.H + 20; m.x = Math.random() * W; }
        }
        ctx.globalAlpha = m.a * (0.7 + Math.sin(this.t * 1.7 + m.ph) * 0.3);
        ctx.drawImage(glowDot(m.c), m.x - m.r, m.y - m.r, m.r * 2, m.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      /* İyileşme: resmin arkasından dönen ışınlar */
      if (this.winT !== null && this.winT < 3.2) {
        const k = Math.min(1, this.winT / 0.5) * Math.min(1, (3.2 - this.winT) / 0.8);
        const cx = a.x + a.s / 2, cy = a.y + a.s / 2, R = a.s * 1.15;
        ctx.translate(cx, cy); ctx.rotate(this.t * 0.5);
        const g = ctx.createRadialGradient(0, 0, a.s * 0.2, 0, 0, R);
        g.addColorStop(0, 'rgba(253,224,71,.55)'); g.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = g; ctx.globalAlpha = k * (calm ? 0.3 : 0.6);
        ctx.beginPath();
        for (let i = 0; i < 12; i++) { const t0 = i * Math.PI / 6; ctx.moveTo(0, 0); ctx.arc(0, 0, R, t0, t0 + Math.PI / 14); ctx.closePath(); }
        ctx.fill();
      }
      ctx.restore();
    }

    setGame(game, world) {
      this.g = game;
      this.world = world;
      this.parts.length = 0; this.texts.length = 0; this.rings.length = 0;
      this.boardAnim.clear();
      this.flying.clear();
      this.pour.clear();
      this.winT = null;
      this.coachCell = null;
      this.milestone = 0; this.msFlash = 0;
      this.cellGlow.clear(); this.edgeWave = null; this.bossBanner = null; this.introT = null; this.finaleT = null; this.dangerLevel = 0; this.reliefT = 0;
      /* Renk takibi: her rengin başlangıç miktarı */
      this.colorTotals = new Float64Array(16);
      for (const v of game.def.cells) if (v && !(v & ROCK)) this.colorTotals[v & CMASK]++;
      /* Final anı için resmin tam hali */
      const full = document.createElement('canvas');
      full.width = full.height = game.N;
      const fctx = full.getContext('2d'), fimg = fctx.createImageData(game.N, game.N), fpx = new Uint32Array(fimg.data.buffer);
      for (let i = 0; i < game.def.cells.length; i++) { const v = game.def.cells[i]; fpx[i] = v && !(v & ROCK) ? LUT[v | (((i * 7) % 4) << SHADE_SHIFT)] : 0; }
      fctx.putImageData(fimg, 0, 0);
      this.fullArt = full;
      if (this.prevGrid && this.prevGrid.length === game.N * game.N) this.prevGrid.fill(255);
      if (!this.off || this.off.width !== game.N * K) {
        this.off = document.createElement('canvas');
        this.off.width = this.off.height = game.N * K;
        this.octx = this.off.getContext('2d');
        this.img = this.octx.createImageData(game.N * K, game.N * K);
        this.px = new Uint32Array(this.img.data.buffer);
        this.prevGrid = new Uint8Array(game.N * game.N);
      }
      this.resize();
    }

    resize() {
      const cv = this.cv, rect = cv.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      cv.width = Math.round(rect.width * dpr);
      cv.height = Math.round(rect.height * dpr);
      /* Geniş ekran ve tablette sahne ortalanır, oranı bozulmaz */
      this.scale = Math.min(cv.width / W, cv.height / 600);
      this.H = cv.height / this.scale;
      this.ox = (cv.width / this.scale - W) / 2;
      this.spriteCache.clear();
      this.layout();
    }

    layout() {
      const g = this.g;
      if (!g) return;
      const H = this.H, rows = g.boardH, beltH = 58, gap = 16;
      const avail = H - 22 - 6 - beltH - gap - 10;
      const maxCell = Math.min(64, (W - 28) / g.boardW);
      /* Parmakla rahat dokunulsun: hücreye öncelik verilir, resim gerekirse küçülür */
      const want = Math.min(maxCell, 58);
      const artSize = Math.max(160, Math.min(W - 24, avail - rows * want));
      const cell = Math.max(38, Math.min(maxCell, (avail - artSize) / rows));
      this.art = { x: (W - artSize) / 2, y: 22, s: artSize };
      this.beltY = this.art.y + artSize + 6;
      this.beltH = beltH;
      const bw = cell * g.boardW, top = this.beltY + beltH + gap + 2;
      const by = top + Math.max(0, (H - top - cell * rows - 6) / 2);
      this.board = { x: (W - bw) / 2, y: by, cell, w: bw, h: cell * rows };
    }

    /* Panodaki şişe durağandır: bir kez çizilip önbellekten basılır */
    drawBottleCached(ctx, x, y, w, h, b) {
      const o = this.opts, k = this.scale, pad = 6;
      const key = [o.skin, b.color, b.wild ? 1 : 0, b.hidden ? 1 : 0, b.frozen || 0, b.locked ? 1 : 0, b.lockId || 0, b.keyId || 0, o.colorblind ? 1 : 0, w.toFixed(1), k.toFixed(2)].join('|');
      const cache = this.bottleCache || (this.bottleCache = new Map());
      let c = cache.get(key);
      if (!c) {
        if (cache.size > 160) cache.clear();
        c = document.createElement('canvas');
        c.width = Math.ceil((w + pad * 2) * k); c.height = Math.ceil((h + pad * 2) * k);
        const x2 = c.getContext('2d');
        x2.scale(k, k);
        drawBottle(x2, pad, pad, w, h, b, { skin: o.skin, colorblind: o.colorblind, preview: true });
        cache.set(key, c);
      }
      ctx.drawImage(c, x - pad, y - pad, w + pad * 2, h + pad * 2);
    }

    /* Pano yuvası: içe gömülü raf gözü (üstte iç gölge, altta ışık kenarı), bir kez çizilir */
    slotSprite(cw) {
      const k = this.scale, key = cw + '@' + k;
      if (this._slot && this._slot.key === key) return this._slot.c;
      const px = Math.ceil(cw * k), c = document.createElement('canvas');
      c.width = c.height = px;
      const x = c.getContext('2d');
      x.scale(px / cw, px / cw);
      const s0 = cw - 4;
      x.save(); x.translate(2, 2);
      const bg = x.createLinearGradient(0, 0, 0, s0);
      bg.addColorStop(0, 'rgba(2,6,23,.55)'); bg.addColorStop(0.35, 'rgba(15,30,50,.45)'); bg.addColorStop(1, 'rgba(40,70,100,.35)');
      x.fillStyle = bg; rr(x, 0, 0, s0, s0, 8); x.fill();
      x.save(); rr(x, 0, 0, s0, s0, 8); x.clip();
      const sh = x.createLinearGradient(0, 0, 0, s0 * 0.3);
      sh.addColorStop(0, 'rgba(0,0,0,.5)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = sh; x.fillRect(0, 0, s0, s0 * 0.3);
      const sl = x.createLinearGradient(0, 0, s0 * 0.18, 0);
      sl.addColorStop(0, 'rgba(0,0,0,.28)'); sl.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = sl; x.fillRect(0, 0, s0 * 0.18, s0);
      x.restore();
      x.strokeStyle = 'rgba(148,197,230,.22)'; x.lineWidth = 1;
      x.beginPath(); x.moveTo(6, s0 - 0.5); x.lineTo(s0 - 6, s0 - 0.5); x.stroke();
      x.strokeStyle = 'rgba(2,6,23,.6)';
      rr(x, 0.5, 0.5, s0 - 1, s0 - 1, 8); x.stroke();
      x.restore();
      this._slot = { c, key };
      return c;
    }

    /* Monitör gövdesi: boyut değişince bir kez çizilir (gölge bulanıklığı her karede hesaplanmaz) */
    bezelLayer(fx, fy, fw, fh) {
      const m = 20, k = this.scale, key = fw + 'x' + fh + '@' + k;
      if (this._bezel && this._bezel.key === key) return this._bezel;
      const c = document.createElement('canvas');
      c.width = Math.ceil((fw + m * 2) * k); c.height = Math.ceil((fh + m * 2) * k);
      const x = c.getContext('2d');
      x.scale(c.width / (fw + m * 2), c.height / (fh + m * 2));
      x.translate(m, m);
      const a = this.art, ox = a.x - fx, oy = a.y - fy;
      x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 12 * k; x.shadowOffsetY = 4 * k;
      const fg = x.createLinearGradient(0, 0, 0, fh);
      fg.addColorStop(0, '#f8fafc'); fg.addColorStop(0.08, '#e2e8f0'); fg.addColorStop(0.55, '#b6c2d1'); fg.addColorStop(1, '#7c8a9e');
      x.fillStyle = fg; rr(x, 0, 0, fw, fh, 12); x.fill();
      x.shadowColor = 'transparent'; x.shadowBlur = 0; x.shadowOffsetY = 0;
      x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1;
      rr(x, 0.5, 0.5, fw - 1, fh - 1, 12); x.stroke();
      for (const [sx, sy] of [[6, fh - 6], [fw - 6, fh - 6]]) {
        x.fillStyle = '#64748b'; x.beginPath(); x.arc(sx, sy, 2.2, 0, 7); x.fill();
        x.strokeStyle = '#e2e8f0'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(sx - 1.4, sy - 1.4); x.lineTo(sx + 1.4, sy + 1.4); x.stroke();
      }
      x.fillStyle = '#334155'; x.beginPath(); x.arc(fw - 8, 7, 2.8, 0, 7); x.fill();
      x.fillStyle = '#0b1220'; rr(x, ox - 2, oy - 15, a.s + 4, a.s + 17, 7); x.fill();
      this._bezel = { c, m, key };
      return this._bezel;
    }

    /* Monitör camı katmanı: boyut değişince bir kez üretilir */
    glassLayer() {
      if (!VIGNETTE || !this.art) return null;
      const px = Math.max(64, Math.round(this.art.s * this.scale));
      if (this._glass && this._glass.width === px) return this._glass;
      const c = document.createElement('canvas');
      c.width = c.height = px;
      const x = c.getContext('2d'), k = px / this.art.s;
      x.fillStyle = 'rgba(0,0,0,.075)';
      for (let y = 2 * k; y < px; y += 3 * k) x.fillRect(0, Math.round(y), px, Math.max(1, Math.round(k * 0.8)));
      x.drawImage(VIGNETTE, 0, 0, px, px);
      const gl = x.createLinearGradient(0, 0, px * 0.6, px * 0.6);
      gl.addColorStop(0, 'rgba(255,255,255,.10)'); gl.addColorStop(0.45, 'rgba(255,255,255,.03)'); gl.addColorStop(0.46, 'rgba(255,255,255,0)');
      x.fillStyle = gl; x.fillRect(0, 0, px, px);
      this._glass = c;
      return c;
    }

    cellRect(i) {
      const g = this.g, b = this.board, c = i % g.boardW, r = Math.floor(i / g.boardW);
      return { x: b.x + c * b.cell, y: b.y + r * b.cell, w: b.cell, h: b.cell };
    }

    hit(clientX, clientY) {
      const rect = this.cv.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width * (this.cv.width / this.scale) - this.ox, y = (clientY - rect.top) / rect.height * this.H;
      const a = this.art;
      if (x >= a.x && x <= a.x + a.s && y >= a.y && y <= a.y + a.s) {
        return { type: 'art', x: (x - a.x) / a.s * VIEW, y: (y - a.y) / a.s * VIEW };
      }
      if (y >= this.beltY && y <= this.beltY + this.beltH) {
        let best = null, dist = 34;
        /* Bant kenarından dönen şişenin iki yarısı da dokunulabilir */
        for (const bk of this.g.belt) {
          const vx = this.g.beltX(bk);
          for (const shift of [-VIEW, 0, VIEW]) {
            const d = Math.abs(this.beltScreenX(vx + shift) - x);
            if (d < dist) { dist = d; best = bk; }
          }
        }
        return best ? { type: 'belt', id: best.id } : null;
      }
      /* Pano kenarına biraz taşan dokunuşlar da en yakın hücreye gider */
      const b = this.board, pad = 14;
      if (x >= b.x - pad && x < b.x + b.w + pad && y >= b.y - pad && y < b.y + b.h + pad) {
        const c = Math.max(0, Math.min(this.g.boardW - 1, Math.floor((x - b.x) / b.cell)));
        const r = Math.max(0, Math.min(this.g.boardH - 1, Math.floor((y - b.y) / b.cell)));
        return { type: 'cell', i: r * this.g.boardW + c };
      }
      return null;
    }

    artToScreen(x, y) { const a = this.art; return { x: a.x + x / VIEW * a.s, y: a.y + y / VIEW * a.s }; }
    beltScreenX(vx) { const a = this.art; return a.x + vx / VIEW * a.s; }

    /* ---------- efektler ---------- */
    /* Görsel efektler Gemini ile tasarlandı; sakin modda parçacık 1/4, sarsıntı ve dalga yok */
    spawn(p) {
      const limit = this.opts.calm ? 105 : 420;
      if (this.parts.length < limit) this.parts.push(p);
    }
    burst(x, y, color, n, pow) {
      const count = this.opts.calm ? Math.max(1, Math.round(n * 0.25)) : n;
      for (let i = 0; i < count; i++) {
        const t = Math.random() * 6.28, v = (0.4 + Math.random()) * (pow || 90);
        this.spawn({ k: 'spark', x, y, vx: Math.cos(t) * v, vy: Math.sin(t) * v - 30, life: 0.45 + Math.random() * 0.35, age: 0, size: 1.6 + Math.random() * 2.2, color });
      }
    }
    _initGlowSprite() {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const gctx = c.getContext('2d');
      const gr = gctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)');
      gr.addColorStop(0.4, 'rgba(167,243,208,0.45)');
      gr.addColorStop(1, 'rgba(167,243,208,0)');
      gctx.fillStyle = gr;
      gctx.fillRect(0, 0, 64, 64);
      this.glowSprite = c;
    }
    confetti(n) {
      const cols = ['#ef4444', '#facc15', '#22c55e', '#3b82f6', '#f472b6', '#14b8a6', '#fff'];
      for (let i = 0; i < n; i++) {
        this.spawn({ k: 'conf', x: Math.random() * W, y: -10 - Math.random() * 120, vx: (Math.random() - 0.5) * 50, vy: 70 + Math.random() * 120, life: 3, age: 0, size: 3 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9, color: i % 4 === 0 ? '#22c55e' : cols[i % cols.length], cross: i % 4 === 0 });
      }
    }
    floatText(x, y, text, color, size, force) {
      /* Yazı ekran kenarından taşmasın; önemli yazı (force) sınır doluysa en eskisinin yerine geçer */
      const half = Math.min(W * 0.46, text.length * (size || 15) * 0.32 + 6);
      x = Math.max(half, Math.min(W - half, x));
      if (this.texts.length >= 14) { if (!force) return null; this.texts.shift(); }
      const item = { x, y, text, color: color || '#fff', size: size || 15, age: 0, life: 1.1 };
      this.texts.push(item);
      return item;
    }
    ring(x, y, color, max) { this.rings.push({ x, y, color, r: 4, max: max || 60, age: 0, life: 0.45 }); }

    handle(ev) {
      const g = this.g;
      const calm = this.opts.calm;
      switch (ev.t) {
        case 'grain': {
          const s = this.artToScreen(ev.x, ev.y), b = g.belt.find(x => x.id === ev.b);
          if (b) this.spawn({ k: 'grain', x: s.x, y: s.y, px: s.x, py: s.y, b: b.id, age: 0, life: 0.26 + Math.random() * 0.1, sx: s.x, sy: s.y, color: PAL[ev.color].hex, size: 2.2 + Math.random() });
          this.pour.set(ev.b, { t: this.t, color: PAL[ev.color].hex });
          break;
        }
        case 'gem': { const s = this.artToScreen(ev.x, ev.y); this.burst(s.x, s.y, '#fde047', 6, 75); this.stars(s.x, s.y, 2, 50, '#fef08a'); this.floatText(s.x, s.y, '+💛', '#fde047', 12); break; }
        case 'done': {
          const x = this.beltScreenX(ev.x), y = this.beltY + this.beltH / 2;
          const col = ev.wild ? '#a7f3d0' : PAL[ev.color].hex;
          const c = ev.combo || 1, mult = Math.min(2, 1 + (c - 1) * 0.18);
          this.burst(x, y, col, Math.round(14 * mult), 120 * mult);
          this.ring(x, y, col, 42 * mult);
          /* Kapak kapanır, şişe parlayarak yukarı uçar */
          this.spawn({ k: 'bottle', x, y, sx: x, sy: y, age: 0, life: calm ? 0.25 : 0.65, b: { id: 0, color: ev.color || 1, wild: ev.wild, cap: 1, fill: 1 } });
          this.floatText(x, y - 20, '+' + ev.pts, '#fff', 15);
          /* Tamamlanan şişenin üstünde kısa bir ışık sütunu ve parıltılar */
          if (!calm) this.spawn({ k: 'beam', x, y, color: col, age: 0, life: 0.5, w: 26 * mult });
          this.stars(x, y - 8, Math.round(4 * mult), 80 * mult, c >= 5 ? '#fbcfe8' : '#fde68a');
          /* Kombo yazısı tektir: yenisi eskisinin yerine geçer, üst üste binmez */
          if (c > 1) {
            this.texts = this.texts.filter(t => !t.combo);
            const tier0 = c >= 8 ? 3 : c >= 5 ? 2 : c >= 3 ? 1 : 0;
            const ct = this.floatText(W / 2, this.art.y + this.art.s * 0.42, c + (tier0 ? 'x KOMBO!' : 'x KOMBO'), ['#fde047', '#fde047', '#fb923c', '#f472b6'][tier0], tier0 ? 22 + tier0 * 4 : 20, true);
            if (ct) ct.combo = true;
          }
          /* 3x, 5x, 8x eşiklerinde kombo patlaması */
          if (c >= 3) {
            const tier = c >= 8 ? 3 : c >= 5 ? 2 : 1;
            const cCol = tier === 3 ? '#f472b6' : tier === 2 ? '#fb923c' : '#fde047';
            if (!calm) {
              this.edgeWave = { color: cCol, age: 0, life: 0.42, tier };
              this.ring(W / 2, this.art.y + this.art.s * 0.42, cCol, 70 + tier * 35);
              if (tier >= 3) this.shake = Math.max(this.shake, 3.2);
            }
          }
          break;
        }
        case 'merge': {
          const x = this.beltScreenX(ev.x), y = this.beltY + this.beltH / 2, col = PAL[ev.color].hex;
          this.burst(x, y, col, 22, 150);
          this.ring(x, y, '#fff', 68);
          this.ring(x, y, col, 96);
          this.floatText(x, y - 24, 'BİRLEŞTİ!', '#fff', 16);
          this.stars(x, y, 8, 120, '#fff');
          if (!calm) for (const d of [-42, 42]) this.spawn({ k: 'ghost', x: x + d, y, sx: x + d, tx: x, age: 0, life: 0.24, b: { id: 0, color: ev.color, cap: 1, fill: 1 } });
          this.flash = Math.max(this.flash, calm ? 0.04 : 0.14);
          break;
        }
        case 'launch': {
          const r = this.cellRect(ev.cell);
          this.cellGlow.set(ev.cell, { age: 0, life: 0.35 });
          this.ring(r.x + r.w / 2, r.y + r.h / 2, '#fff', 28);
          if (ev.id !== undefined) this.flying.set(ev.id, { sx: r.x + r.w / 2, sy: r.y + r.h / 2, w0: r.w * 0.66, age: 0, life: calm ? 0.12 : 0.32, landed: false });
          break;
        }
        case 'blocked': if (ev.cell !== undefined && g.board[ev.cell]) this.boardAnim.set(ev.cell, { shake: 0.3 }); break;
        case 'castHit': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#e2e8f0', 5, 55); break; }
        case 'castBreak': {
          const r = this.cellRect(ev.cell), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          this.ring(cx, cy, '#fff', 38);
          /* Alçı parçaları dönerek düşer */
          for (let i = 0, n = calm ? 3 : 10; i < n; i++) this.spawn({ k: 'shard', x: cx + (Math.random() - 0.5) * 18, y: cy + (Math.random() - 0.5) * 18, vx: (Math.random() - 0.5) * 130, vy: -50 - Math.random() * 80, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, size: 4 + Math.random() * 4, color: '#e2e8f0', age: 0, life: 0.65 });
          break;
        }
        case 'cabinetEmpty': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#e2e8f0', 16, 110); this.ring(r.x + r.w / 2, r.y + r.h / 2, '#fff', 36); break; }
        case 'dispense': { const r = this.cellRect(ev.cell); this.ring(r.x + r.w / 2, r.y + r.h / 2, '#4ade80', 30); break; }
        case 'curtain': {
          /* Paravan iki yana çekilerek kalkar */
          const r = this.cellRect(ev.r * g.boardW + ev.c), w = this.board.cell * 2 - 4;
          this.spawn({ k: 'curtainSlide', x: r.x + 2, y: r.y + 2, w, h: w, age: 0, life: 0.38 });
          this.burst(r.x + w / 2, r.y + w / 2, '#67e8f9', 16, 110);
          break;
        }
        case 'dose': { const x = this.beltScreenX(ev.x), y = this.beltY + this.beltH / 2; this.burst(x, y, PAL[ev.color].hex, 12, 95); this.floatText(x, y - 22, '2. DOZ', '#fff', 13); break; }
        case 'unlock': {
          const r = this.cellRect(ev.cell), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
          this.spawn({ k: 'keySpin', x: cx, y: cy, age: 0, life: 0.45 });
          this.burst(cx, cy, '#fde047', 12, 85);
          this.ring(cx, cy, '#fde047', 34);
          this.stars(cx, cy, 5, 70, '#fde047');
          break;
        }
        case 'thaw': case 'evict': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#fde047', 12, 90); this.ring(r.x + r.w / 2, r.y + r.h / 2, '#fde047', 34); break; }
        case 'reveal': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#e2e8f0', 8, 60); break; }
        case 'purge': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#94a3b8', 6, 50); break; }
        case 'blast': {
          /* Patlama merkezi arayüzden gelir; gelmezse resmin ortası kullanılır (NaN parçacık olmaz) */
          const s = this.artToScreen(ev.x, ev.y);
          const cx = this._bx !== undefined ? this._bx : this.art.x + this.art.s / 2, cy = this._by !== undefined ? this._by : this.art.y + this.art.s / 2;
          this.spawn({ k: 'spark', x: s.x, y: s.y, vx: (s.x - cx) * 3, vy: (s.y - cy) * 3, life: 0.55, age: 0, size: 2.4, color: PAL[ev.color].hex });
          break;
        }
        case 'bomb': { const s = this.artToScreen(ev.x, ev.y); this.ring(s.x, s.y, '#fde047', 90); this.ring(s.x, s.y, '#fff', 60); this.burst(s.x, s.y, '#fde047', 28, 190); this.stars(s.x, s.y, 10, 160, '#fff7ae'); this.shake = calm ? 0 : 8; this.flash = calm ? 0.12 : 0.45; break; }
        case 'rock': { const s = this.artToScreen(ev.x, ev.y); this.spawn({ k: 'shard', x: s.x, y: s.y, vx: (Math.random() - 0.5) * 95, vy: -30 - Math.random() * 60, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, size: 3.2, color: '#94a3b8', age: 0, life: 0.65 }); break; }
        case 'crumble': this.shake = calm ? 0 : Math.max(this.shake, 2.5); break;
        case 'urgentSave': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#fb923c', 18, 115); this.ring(r.x + r.w / 2, r.y + r.h / 2, '#fde047', 44); this.floatText(r.x + r.w / 2, r.y - 4, 'ACİL VAKA +15💛', '#fdba74', 14); break; }
        case 'urgentMiss': { const r = this.cellRect(ev.cell); this.burst(r.x + r.w / 2, r.y + r.h / 2, '#94a3b8', 8, 50); break; }
        case 'unlink': { const r = this.cellRect(Math.min(ev.cell, ev.mate)); this.burst(r.x + r.w, r.y + r.h / 2, '#e2e8f0', 12, 90); break; }
        case 'magnet': { const x = this.beltScreenX(ev.x); this.ring(x, this.beltY + 28, '#60a5fa', 110); break; }
        case 'revive': this.flash = calm ? 0.12 : 0.45; this.ring(W / 2, this.art.y + this.art.s / 2, '#22c55e', 190); break;
        case 'levelStart': this.introT = 0; break;
        case 'bossStart': this.introT = 0; this.bossBanner = { age: 0, life: 1.9 }; if (this.art) this.ring(W / 2, this.art.y + this.art.s / 2, '#fbbf24', 150); break;
        case 'heal':
        case 'win': {
          if (this.winT !== null) break;
          this.winT = 0;
          this.texts = this.texts.filter(t => !t.combo);
          this.flash = calm ? 0.08 : 0.3;
          const cx = this.art.x + this.art.s / 2, cy = this.art.y + this.art.s / 2;
          this.ring(cx, cy, '#a7f3d0', this.art.s * 0.78);
          /* Yükselen kalpçikler ve yeşil artılar */
          for (let i = 0, hn = calm ? 6 : 18; i < hn; i++) this.spawn({ k: 'healIcon', x: this.art.x + Math.random() * this.art.s, y: this.art.y + this.art.s * (0.4 + Math.random() * 0.6), vx: (Math.random() - 0.5) * 18, vy: -38 - Math.random() * 42, size: 8 + Math.random() * 6, heart: i % 2 === 0, color: i % 2 === 0 ? '#f472b6' : '#34d399', age: 0, life: 1.4 + Math.random() * 0.5 });
          this.confetti(calm ? 24 : 96);
          for (let i = 0; i < (calm ? 4 : 16); i++) this.stars(this.art.x + Math.random() * this.art.s, this.art.y + Math.random() * this.art.s, 1, 40, i % 2 ? '#fff' : '#a7f3d0');
          const healText = this.floatText(W / 2, cy, 'ŞİFA BULDU!', '#a7f3d0', 32, true);
          if (healText) healText.life = 1.65;
          break;
        }
        case 'finale': this.finaleT = 0; this.flash = calm ? 0.1 : 0.4; this.ring(W / 2, this.H * 0.42, '#fde047', 240); this.confetti(calm ? 30 : 120); break;
      }
    }

    updateFx(dt) {
      this.t += dt;
      if (this.winT !== null) {
        this.winT += dt;
        if (!this.opts.calm && this.winT < 2 && Math.random() < dt * 14 && this.art) this.stars(this.art.x + Math.random() * this.art.s, this.art.y + Math.random() * this.art.s, 1, 25, Math.random() < 0.5 ? '#fff' : '#fde68a');
      }
      if (this.introT !== null) { this.introT += dt; if (this.introT > 0.9) this.introT = null; }
      if (this.finaleT !== null) {
        this.finaleT += dt;
        if (!this.opts.calm && this.finaleT < 3.6 && Math.random() < dt * 10) this.confetti(2);
        if (this.finaleT > 4.2) this.finaleT = null;
      }
      if (this.bossBanner) { this.bossBanner.age += dt; if (this.bossBanner.age >= this.bossBanner.life) this.bossBanner = null; }
      if (this.edgeWave) { this.edgeWave.age += dt; if (this.edgeWave.age >= this.edgeWave.life) this.edgeWave = null; }

      /* İyileşme kilometre taşları: %25, %50, %75 */
      {
        const gg = this.g, healed = gg.sandTotal ? 1 - gg.sandLeft / gg.sandTotal : 0;
        const ms = healed >= 0.75 ? 3 : healed >= 0.5 ? 2 : healed >= 0.25 ? 1 : 0;
        if (ms > (this.milestone || 0) && !gg.over && this.art) {
          this.milestone = ms;
          this.msFlash = 1;
          const cx = W / 2, cy = this.art.y + this.art.s * 0.62;
          const t = this.floatText(cx, cy, `%${ms * 25} İYİLEŞTİ`, '#86efac', 20, true);
          if (t) t.life = 1.3;
          this.ring(cx, this.art.y + this.art.s / 2, '#4ade80', this.art.s * 0.7);
          this.stars(cx, cy, 6, 110, '#bbf7d0');
        } else if (ms < (this.milestone || 0)) this.milestone = ms; /* geri alındıysa */
        if (this.msFlash > 0) this.msFlash = Math.max(0, this.msFlash - dt * 1.6);
      }
      /* Bant doldukça kırmızı nabız yavaşça artar, boşalınca yeşil bir "nefes" ile söner */
      const g = this.g;
      const ratio = g.beltCap ? g.belt.length / g.beltCap : 0;
      const targetDanger = !g.over && ratio >= 0.75 ? Math.min(1, (ratio - 0.65) / 0.35) : 0;
      if (this.dangerLevel > 0.5 && targetDanger === 0) this.reliefT = 0.7;
      this.dangerLevel += (targetDanger - this.dangerLevel) * Math.min(1, dt * 5);
      if (this.reliefT > 0) this.reliefT = Math.max(0, this.reliefT - dt);

      const onBelt = id => g.belt.find(b => b.id === id);
      /* Parçacıklar: sırası önemsiz, son elemanla yer değiştirip silinir */
      for (let i = this.parts.length - 1; i >= 0; i--) {
        const p = this.parts[i];
        p.age += dt;
        if (p.age >= p.life) { this.parts[i] = this.parts[this.parts.length - 1]; this.parts.pop(); continue; }
        if (p.k === 'grain') {
          const b = onBelt(p.b);
          const tx = b ? this.beltScreenX(g.beltX(b)) : p.x, ty = this.beltY + 26, k = p.age / p.life, e = k * k;
          p.px = p.x; p.py = p.y;
          p.x = p.sx + (tx - p.sx) * e; p.y = p.sy + (ty - p.sy) * e;
        } else if (p.k === 'bottle') {
          const k = p.age / p.life;
          p.y = p.sy - 72 * k * k;
          if (!this.opts.calm && Math.random() < 0.45) this.spawn({ k: 'spark', x: p.x + (Math.random() - 0.5) * 16, y: p.y, vx: (Math.random() - 0.5) * 28, vy: -18, life: 0.3, age: 0, size: 1.6, color: '#fef9c3' });
        } else if (p.k === 'ghost') {
          const k = p.age / p.life;
          p.x = p.sx + (p.tx - p.sx) * k * k;
        } else if (p.k === 'shard') {
          p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.rot += p.vr * dt;
        } else if (p.k === 'healIcon') {
          p.x += p.vx * dt + Math.sin(this.t * 4 + i) * 10 * dt;
          p.y += p.vy * dt;
        } else if (p.k !== 'curtainSlide' && p.k !== 'keySpin' && p.k !== 'beam') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.k === 'spark') p.vy += 260 * dt;
          if (p.k === 'star') { p.rot += p.vr * dt; p.vx *= 1 - dt * 2.2; p.vy = p.vy * (1 - dt * 2.2) + 40 * dt; }
          if (p.k === 'conf') { p.rot += p.vr * dt; p.vx += Math.sin(this.t * 3 + i) * 12 * dt; }
        }
      }
      for (let i = this.texts.length - 1; i >= 0; i--) {
        const x = this.texts[i]; x.age += dt; x.y -= 30 * dt;
        if (x.age >= x.life) { this.texts[i] = this.texts[this.texts.length - 1]; this.texts.pop(); }
      }
      for (let i = this.rings.length - 1; i >= 0; i--) {
        const x = this.rings[i]; x.age += dt;
        x.r = 4 + (x.max - 4) * Math.sqrt(x.age / x.life);
        if (x.age >= x.life) { this.rings[i] = this.rings[this.rings.length - 1]; this.rings.pop(); }
      }
      for (const [k, gl] of this.cellGlow) { gl.age += dt; if (gl.age >= gl.life) this.cellGlow.delete(k); }
      this.shake = this.opts.calm ? 0 : Math.max(0, this.shake - dt * 18);
      this.flash = Math.max(0, this.flash - dt * 1.4);
      for (const [k, a] of this.boardAnim) { a.shake -= dt; if (a.shake <= 0) this.boardAnim.delete(k); }
      /* Uçan şişe banda inince küçük bir toz bulutu */
      for (const [id, f] of this.flying) {
        f.age += dt;
        const b = onBelt(id);
        if (!b) { this.flying.delete(id); continue; }
        if (f.age >= f.life) {
          if (!f.landed) { f.landed = true; this.burst(this.beltScreenX(g.beltX(b)), this.beltY + this.beltH / 2 + 12, '#e2e8f0', 6, 55); }
          this.flying.delete(id);
        }
      }

      /* Bant dolunca alarm sesi bu ritimle çalar */
      const beatNow = Math.floor(this.t / 0.6);
      this.justBeat = beatNow !== this.beat;
      this.beat = beatNow;
    }

    /* ---------- çizim ---------- */
    drawArt(ctx) {
      const g = this.g, a = this.art, grid = g.grid, px = this.px, n = grid.length;
      const twinkle = Math.floor(this.t * 6);
      const glints = this._glints || (this._glints = []);
      glints.length = 0;
      /* Kum değişmediyse yeniden boyama yok; mücevher parıltısı ayrı katmanda */
      const prev = this.prevGrid;
      let changed = false;
      for (let i = 0; i < n; i++) {
        const v = grid[i];
        if (v !== prev[i]) { changed = true; prev[i] = v; }
        if ((v & GEM) && ((i + twinkle) % 7 === 0) && glints.length < 7 && (i * 13 + twinkle) % 5 === 0) glints.push(i);
      }
      const sgl = this.opts.sandHQ !== false ? getSandGL() : null;
      if (sgl) {
        if (changed || this._glN !== g.N) {
          const N = g.N, tex = this._texU32 && this._texU32.length === N * N ? this._texU32 : (this._texU32 = new Uint32Array(N * N));
          for (let i = 0; i < N * N; i++) tex[i] = LUT[grid[i]];
          sgl.upload(new Uint8Array(tex.buffer), N);
          this._glN = N;
        }
      } else if (changed) {
        const N = g.N, row = N * K, row4 = row * K;
        /* Her sütunda yüzeyden aşağı kaç tane kum var: yığının içi daha gölgeli */
        const dep = this._dep && this._dep.length === N ? this._dep : (this._dep = new Int16Array(N));
        dep.fill(-1);
        const surf = this._surf || (this._surf = []);
        surf.length = 0;
        for (let y = 0, i = 0; y < N; y++) {
          for (let x = 0; x < N; x++, i++) {
            const v = grid[i];
            let o = y * row4 + x * K;
            dep[x] = v ? dep[x] + 1 : -1;
            if (!v) {
              /* Boş hücre: üstündeki / solundaki kumun gölgesi düşer */
              const up = y > 0 && grid[i - N], lf = x > 0 && grid[i - 1], ul = y > 0 && x > 0 && grid[i - N - 1];
              if (!up && !lf && !ul) { px[o] = px[o + 1] = px[o + 2] = px[o + 3] = 0; o += row; px[o] = px[o + 1] = px[o + 2] = px[o + 3] = 0; o += row; px[o] = px[o + 1] = px[o + 2] = px[o + 3] = 0; o += row; px[o] = px[o + 1] = px[o + 2] = px[o + 3] = 0; continue; }
              for (let sy = 0; sy < K; sy++, o += row) {
                for (let sx = 0; sx < K; sx++) {
                  let a2 = 0;
                  if (up) a2 = Math.max(a2, SHADOW_A[sy] || 0);
                  if (lf) a2 = Math.max(a2, (SHADOW_A[sx] || 0) * 0.8);
                  if (ul && !up && !lf) a2 = Math.max(a2, sx + sy < 2 ? 0x30 : 0);
                  px[o + sx] = (a2 << 24) >>> 0 | 0x0a0a12;
                }
              }
              continue;
            }
            const m = (y === 0 || !grid[i - N] ? 1 : 0) | (x === 0 || !grid[i - 1] ? 2 : 0) | (y === N - 1 || !grid[i + N] ? 4 : 0) | (x === N - 1 || !grid[i + 1] ? 8 : 0);
            /* Kenarlar resmin çerçevesi sayılmaz: yalnızca iç boşluklar parlar */
            const mm = m & ((y === 0 ? ~1 : 15) & (x === 0 ? ~2 : 15) & (y === N - 1 ? ~4 : 15) & (x === N - 1 ? ~8 : 15));
            if ((mm & 1) && surf.length < 900) surf.push(i);
            const d0 = dep[x], db = d0 < 2 ? 0 : d0 < 6 ? 1 : d0 < 14 ? 2 : 3;
            const base = (v << 10) | (db << 8) | (mm << 4);
            px[o] = GRAIN[base]; px[o + 1] = GRAIN[base + 1]; px[o + 2] = GRAIN[base + 2]; px[o + 3] = GRAIN[base + 3]; o += row;
            px[o] = GRAIN[base + 4]; px[o + 1] = GRAIN[base + 5]; px[o + 2] = GRAIN[base + 6]; px[o + 3] = GRAIN[base + 7]; o += row;
            px[o] = GRAIN[base + 8]; px[o + 1] = GRAIN[base + 9]; px[o + 2] = GRAIN[base + 10]; px[o + 3] = GRAIN[base + 11]; o += row;
            px[o] = GRAIN[base + 12]; px[o + 1] = GRAIN[base + 13]; px[o + 2] = GRAIN[base + 14]; px[o + 3] = GRAIN[base + 15];
          }
        }
        this.octx.putImageData(this.img, 0, 0);
      }

      ctx.save();
      const fx = a.x - 7, fy = a.y - 20, fw = a.s + 14, fh = a.s + 26;
      /* Tıbbi monitör çerçevesi (gölge, metalik gövde, vidalar, ekran) önbellekten tek seferde basılır */
      const bz = this.bezelLayer(fx, fy, fw, fh);
      ctx.drawImage(bz.c, fx - bz.m, fy - bz.m, fw + bz.m * 2, fh + bz.m * 2);
      /* Tehlikede çerçeve kırmızı nabızla parlar */
      /* Parıltı bulanıklık (shadowBlur) yerine üst üste ince çizgilerle: telefonda çok daha ucuz */
      const halo3 = (rgb, k) => {
        for (const [lw, al] of [[9, 0.12], [5, 0.25], [2.2, 0.9]]) {
          ctx.strokeStyle = `rgba(${rgb},${al * k})`; ctx.lineWidth = lw;
          rr(ctx, fx, fy, fw, fh, 12); ctx.stroke();
        }
      };
      if (this.dangerLevel > 0.05 && !this.opts.calm) halo3('248,113,113', this.dangerLevel * (0.6 + Math.sin(this.t * 8) * 0.35));
      if (this.msFlash > 0 && !this.opts.calm) halo3('134,239,172', this.msFlash);
      /* Durum ışığı: normalde yeşil nabız, bant dolarken kırmızı yanıp söner */
      {
        const lx = fx + fw - 8, ly2 = fy + 7;
        const danger = this.dangerLevel > 0.4;
        const on = danger ? Math.sin(this.t * 10) > -0.2 : true;
        const beat = (this.t * 1.25) % 1, glow = danger ? 1 : beat < 0.12 ? 1 : beat < 0.3 ? 0.5 : 0.25;
        const lc = danger ? '#f87171' : '#4ade80';
        if (on) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = glow;
          ctx.drawImage(glowDot(lc), lx - 8, ly2 - 8, 16, 16);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          ctx.fillStyle = lc; ctx.beginPath(); ctx.arc(lx, ly2, 1.9, 0, 7); ctx.fill();
        }
      }

      /* Renk takibi: her rengin ne kadar kaldığı küçük çubuklarla görünür */
      const ey = a.y - 12;
      if (this.winT !== null) {
        ctx.fillStyle = '#4ade80'; ctx.font = '800 10px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('✔ SAĞLIKLI', a.x + a.s / 2, ey + 4);
      } else {
        const cols = [];
        for (let c = 1; c < 16; c++) if (this.colorTotals[c]) cols.push(c);
        const gapC = 4, pw = Math.min(44, (a.s - 6 - gapC * (cols.length - 1)) / Math.max(1, cols.length)), ph = 10;
        let px0 = a.x + (a.s - (pw * cols.length + gapC * (cols.length - 1))) / 2;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        for (const c of cols) {
          const left = g.counts[c] / this.colorTotals[c];
          ctx.fillStyle = 'rgba(148,163,184,.18)'; rr(ctx, px0, ey - 1, pw, ph, 5); ctx.fill();
          if (left > 0) {
            ctx.fillStyle = PAL[c].hex; rr(ctx, px0, ey - 1, Math.max(ph, pw * left), ph, 5); ctx.fill();
            /* Renk körü modunda çubukta da şişedeki simge görünür */
            if (this.opts.colorblind) { ctx.font = '900 8px system-ui,sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(2,6,23,.9)'; ctx.lineWidth = 2; ctx.strokeText(PAL[c].sym, px0 + 6, ey + 4.5); ctx.fillText(PAL[c].sym, px0 + 6, ey + 4.5); }
          } else {
            ctx.fillStyle = PAL[c].hex; ctx.font = '900 10px system-ui,sans-serif';
            ctx.fillText('✔', px0 + pw / 2, ey + 4.5);
          }
          px0 += pw + gapC;
        }
      }

      ctx.save();
      rr(ctx, a.x, a.y, a.s, a.s, 4); ctx.clip();
      const bg = ctx.createRadialGradient(a.x + a.s / 2, a.y + a.s / 2, 10, a.x + a.s / 2, a.y + a.s / 2, a.s * 0.75);
      bg.addColorStop(0, '#1e293b'); bg.addColorStop(1, '#0f172a');
      ctx.fillStyle = bg; ctx.fillRect(a.x, a.y, a.s, a.s);
      ctx.strokeStyle = 'rgba(74,222,128,.06)'; ctx.lineWidth = 1;
      for (let i = 1; i < 8; i++) {
        const d = a.s / 8 * i;
        ctx.beginPath(); ctx.moveTo(a.x + d, a.y); ctx.lineTo(a.x + d, a.y + a.s); ctx.moveTo(a.x, a.y + d); ctx.lineTo(a.x + a.s, a.y + d); ctx.stroke();
      }
      ctx.imageSmoothingEnabled = false;
      /* Sağlıklı resmin soluk gölgesi: kum azaldıkça arkadan hastanın iyileşmiş hali belirir */
      ctx.globalAlpha = 0.17;
      ctx.drawImage(this.fullArt, a.x, a.y, a.s, a.s);
      ctx.globalAlpha = 1;
      const sandCv = sgl ? sgl.render(g.N, a.s * this.scale, this.t) : null;
      if (sandCv) { ctx.imageSmoothingEnabled = true; ctx.drawImage(sandCv, a.x, a.y, a.s, a.s); ctx.imageSmoothingEnabled = false; }
      else {
        if (sgl) this.prevGrid.fill(255); /* WebGL bu karede çizemedi: bir sonraki karede 2B dokuyu yeniden üret */
        ctx.drawImage(this.off, a.x, a.y, a.s, a.s);
      }
      if (this.winT !== null) {
        /* Final: hasta alttan üste doğru yeniden canlanır */
        const k = Math.min(1, this.winT / 0.85), e = 1 - Math.pow(1 - k, 2), hh = a.s * e, y0 = a.y + a.s - hh;
        ctx.save();
        ctx.beginPath(); ctx.rect(a.x, y0, a.s, hh); ctx.clip();
        ctx.drawImage(this.fullArt, a.x, a.y, a.s, a.s);
        ctx.restore();
        if (k < 1) {
          const sg = ctx.createLinearGradient(0, y0 - 18, 0, y0 + 4);
          sg.addColorStop(0, 'rgba(74,222,128,0)'); sg.addColorStop(1, 'rgba(167,243,208,.95)');
          ctx.fillStyle = sg; ctx.fillRect(a.x, y0 - 18, a.s, 22);
        }
      }
      if (this.bombMode) {
        ctx.fillStyle = `rgba(250,204,21,${0.1 + Math.sin(this.t * 7) * 0.05})`;
        ctx.fillRect(a.x, a.y, a.s, a.s);
      }
      /* Mücevher kumu: küçük parıltı yıldızları */
      if (glints.length) {
        ctx.globalCompositeOperation = 'lighter';
        const cs = a.s / g.N;
        for (const i of glints) {
          const gx = a.x + (i % g.N + 0.5) * cs, gy = a.y + (Math.floor(i / g.N) + 0.5) * cs, gr = Math.max(3, cs * 2.4);
          ctx.globalAlpha = 0.8;
          ctx.drawImage(glowDot('#fde047'), gx - gr, gy - gr, gr * 2, gr * 2);
          ctx.fillStyle = '#fff';
          sparklePath(ctx, gx, gy, gr * 0.9, this.t * 2 + i);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      /* Kum yüzeyinde ışığı yakalayıp parlayan taneler */
      const surf = this._surf;
      if (!sandCv && surf && surf.length && !this.opts.calm) {
        const cs = a.s / g.N, tt = this.t;
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = '#fff';
        for (let k = 0; k < 14; k++) {
          const ph = tt * 1.7 + k * 0.618, slot = Math.floor(ph), life = ph - slot;
          const i = surf[(slot * 7919 + k * 104729) % surf.length];
          if (!grid[i]) continue;
          const al = Math.sin(life * Math.PI);
          const gx = a.x + (i % g.N + 0.5) * cs, gy = a.y + (Math.floor(i / g.N) + 0.25) * cs, gr = cs * (1.2 + al * 1.6);
          ctx.globalAlpha = al * 0.9;
          ctx.drawImage(glowDot('#fff7d6'), gx - gr, gy - gr, gr * 2, gr * 2);
          sparklePath(ctx, gx, gy, gr * 0.9, tt + k);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
      /* Cam efekti: tarama çizgileri, köşe kararması ve üst parlama tek katmanda önceden çizilir */
      const glass = this.glassLayer();
      if (glass) ctx.drawImage(glass, a.x, a.y, a.s, a.s);
      if (!this.opts.calm) {
        /* Ara sıra camın üstünden bir ışık yansıması geçer (yalnızca bant genişliğinde çizilir) */
        const cyc = (this.t % 7) / 7;
        if (cyc < 0.3) {
          const sx = a.x - a.s * 0.3 + (cyc / 0.3) * a.s * 1.6, bw3 = 46;
          const sw = ctx.createLinearGradient(sx - bw3, 0, sx + bw3, 0);
          sw.addColorStop(0, 'rgba(255,255,255,0)'); sw.addColorStop(0.5, 'rgba(255,255,255,.12)'); sw.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = sw;
          ctx.beginPath(); ctx.moveTo(sx - bw3, a.y); ctx.lineTo(sx + bw3, a.y); ctx.lineTo(sx + bw3 - a.s * 0.35, a.y + a.s); ctx.lineTo(sx - bw3 - a.s * 0.35, a.y + a.s); ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.restore();
    }

    drawBelt(ctx) {
      const g = this.g, y = this.beltY, h = this.beltH, a = this.art, o = this.opts;
      const danger = g.belt.length >= g.beltCap;
      ctx.save();
      const by = y + 6, bh = h - 10;
      const bx = a.x - 7, bw = a.s + 14;
      const fr = ctx.createLinearGradient(0, by - 3, 0, by + bh + 3);
      fr.addColorStop(0, '#334155'); fr.addColorStop(0.5, '#1e293b'); fr.addColorStop(1, '#0f172a');
      ctx.fillStyle = fr; rr(ctx, bx, by - 3, bw, bh + 6, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(148,163,184,.35)'; ctx.lineWidth = 1; rr(ctx, bx + 0.5, by - 2.5, bw - 1, bh + 5, 12); ctx.stroke();
      ctx.save();
      rr(ctx, bx + 2, by, bw - 4, bh, 10); ctx.clip();
      const grad = ctx.createLinearGradient(0, by, 0, by + bh);
      grad.addColorStop(0, o.beltA); grad.addColorStop(1, o.beltB);
      ctx.fillStyle = grad; ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(255,255,255,.1)';
      const off = (g.phase * a.s) % 22;
      for (let x = bx - 22 + off; x < bx + bw; x += 22) { ctx.beginPath(); ctx.moveTo(x, by); ctx.lineTo(x + 10, by); ctx.lineTo(x + 18, by + bh / 2); ctx.lineTo(x + 10, by + bh); ctx.lineTo(x, by + bh); ctx.lineTo(x + 8, by + bh / 2); ctx.closePath(); ctx.fill(); }
      if (danger) { ctx.fillStyle = `rgba(239,68,68,${0.14 + Math.sin(this.t * 8) * 0.1})`; ctx.fillRect(bx, by, bw, bh); }
      if (this.evictMode) { ctx.fillStyle = `rgba(250,204,21,${0.2 + Math.sin(this.t * 7) * 0.1})`; ctx.fillRect(bx, by, bw, bh); }
      /* Bandın üst ve alt kenarında hafif gölge: derinlik hissi */
      const sh = ctx.createLinearGradient(0, by, 0, by + bh);
      sh.addColorStop(0, 'rgba(2,6,23,.45)'); sh.addColorStop(0.18, 'rgba(2,6,23,0)'); sh.addColorStop(0.82, 'rgba(2,6,23,0)'); sh.addColorStop(1, 'rgba(2,6,23,.5)');
      ctx.fillStyle = sh; ctx.fillRect(bx, by, bw, bh);
      const bh2 = 42, bw2 = 30;
      /* Şişelerin bant üstündeki gölgeleri */
      ctx.fillStyle = 'rgba(2,6,23,.35)';
      for (const b of g.belt) {
        if (this.flying.has(b.id)) continue;
        const x = this.beltScreenX(g.beltX(b));
        ctx.beginPath(); ctx.ellipse(x + 2, by + (bh + bh2) / 2 - 1, bw2 * 0.42, 3.2, 0, 0, 7); ctx.fill();
      }
      for (const b of g.belt) {
        if (this.flying.has(b.id)) continue;
        const vx = g.beltX(b);
        const pr = this.pour.get(b.id), recent = pr ? Math.max(0, 1 - (this.t - pr.t) / 0.25) : 0;
        for (const shift of [-VIEW, 0, VIEW]) {
          const x = this.beltScreenX(vx + shift);
          if (x < bx - bw2 || x > bx + bw + bw2) continue;
          drawBottle(ctx, x - bw2 / 2, by + (bh - bh2) / 2, bw2, bh2, b, { skin: o.skin, colorblind: o.colorblind, t: this.t, wave: 1 + recent * 2.4, calm: o.calm });
          /* Kalan miktar okunaklı olsun: kalın, çerçeveli, daha büyük yazı */
          ctx.font = '900 11px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(2,6,23,.9)'; ctx.fillStyle = '#fff';
          const left = String(Math.max(0, b.cap - b.fill));
          ctx.strokeText(left, x, by + bh / 2 + 9); ctx.fillText(left, x, by + bh / 2 + 9);
          if (b.n > 1) { ctx.fillStyle = '#fde047'; ctx.strokeText('×' + b.n, x, by + 7); ctx.fillText('×' + b.n, x, by + 7); }
          ctx.shadowColor = 'transparent';
        }
      }
      ctx.restore();
      /* Bant uçlarında dönen metal silindirler */
      for (const side of [0, 1]) {
        const rw = 11, rx = side ? bx + bw - rw - 1 : bx + 1;
        const cg = ctx.createLinearGradient(rx, 0, rx + rw, 0);
        cg.addColorStop(0, side ? '#94a3b8' : '#475569'); cg.addColorStop(0.45, '#e2e8f0'); cg.addColorStop(1, side ? '#475569' : '#94a3b8');
        ctx.fillStyle = cg; rr(ctx, rx, by - 2, rw, bh + 4, 5); ctx.fill();
        ctx.save(); rr(ctx, rx, by - 2, rw, bh + 4, 5); ctx.clip();
        ctx.strokeStyle = 'rgba(15,23,42,.35)'; ctx.lineWidth = 1.2;
        const so = (g.phase * a.s * 0.9) % 7;
        for (let yy = by - 9 + so; yy < by + bh + 4; yy += 7) { ctx.beginPath(); ctx.moveTo(rx, yy); ctx.lineTo(rx + rw, yy + 2); ctx.stroke(); }
        ctx.restore();
        /* Uyarı lambası */
        const warnOn = danger && Math.sin(this.t * 10 + side * 3) > 0;
        const lc = warnOn ? '#f87171' : '#5eead4';
        const lx = rx + rw / 2, ly = by + bh / 2;
        ctx.fillStyle = '#0f172a'; ctx.beginPath(); ctx.arc(lx, ly, 3.2, 0, 7); ctx.fill();
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = warnOn ? 1 : 0.45 + Math.sin(this.t * 2 + side) * 0.15;
        ctx.drawImage(glowDot(lc), lx - 9, ly - 9, 18, 18);
        ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
        ctx.fillStyle = lc; ctx.beginPath(); ctx.arc(lx, ly, 1.8, 0, 7); ctx.fill();
      }
      /* Kum, resmin altından şişeye ince bir akış halinde dökülür */
      if (!o.calm) for (const b of g.belt) {
        const pr = this.pour.get(b.id);
        if (!pr || this.flying.has(b.id)) continue;
        const k = 1 - (this.t - pr.t) / 0.18;
        if (k <= 0) continue;
        const x = this.beltScreenX(g.beltX(b));
        ctx.globalAlpha = Math.min(0.85, k);
        ctx.fillStyle = pr.color;
        const top = a.y + a.s - 2, bot = by + (bh - bh2) / 2 + 4;
        for (let yy = top; yy < bot; yy += 3) ctx.fillRect(x - 1 + Math.sin(yy * 0.9 + this.t * 30) * 0.8, yy, 2, 2);
        ctx.globalAlpha = 1;
      }
      /* Banttaki şişe sayısı: bandın altında düz sayı */
      const n = g.belt.length, cap = g.beltCap, warn = n === cap - 1 && !g.over, full = n >= cap;
      const label = `${n} / ${cap}`, pulse = full && !o.calm ? 1 + Math.sin(this.t * 8) * 0.06 : 1;
      ctx.save();
      ctx.translate(a.x + a.s / 2, by + bh + 6);
      ctx.scale(pulse, pulse);
      ctx.font = '900 12px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const lw = ctx.measureText(label).width + 18;
      ctx.fillStyle = full ? '#dc2626' : warn ? '#d97706' : '#0f172a';
      rr(ctx, -lw / 2, -8, lw, 16, 8); ctx.fill();
      ctx.strokeStyle = full ? '#fecaca' : warn ? '#fde68a' : 'rgba(148,163,184,.5)'; ctx.lineWidth = 1; ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.fillText(label, 0, 0.5);
      if ((full || warn) && !o.calm && Math.sin(this.t * (full ? 10 : 6)) > 0) {
        ctx.fillStyle = full ? '#f87171' : '#fbbf24';
        ctx.beginPath(); ctx.arc(-lw / 2 - 7, 0, 3.5, 0, 7); ctx.arc(lw / 2 + 7, 0, 3.5, 0, 7); ctx.fill();
      }
      ctx.restore();
      ctx.restore();
    }

    drawBoard(ctx) {
      const g = this.g, B = this.board, o = this.opts, cell = B.cell;
      ctx.save();
      const pg = ctx.createLinearGradient(0, B.y - 5, 0, B.y + B.h + 5);
      pg.addColorStop(0, 'rgba(30,58,90,.62)'); pg.addColorStop(1, 'rgba(11,18,32,.62)');
      ctx.fillStyle = pg;
      rr(ctx, B.x - 5, B.y - 5, B.w + 10, B.h + 10, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(94,234,212,.14)'; ctx.lineWidth = 1;
      rr(ctx, B.x - 4.5, B.y - 4.5, B.w + 9, B.h + 9, 12); ctx.stroke();
      ctx.fillStyle = 'rgba(74,222,128,.75)';
      rr(ctx, B.x + 4, B.y - 5, B.w - 8, 2.5, 1.2); ctx.fill();
      for (let i = 0; i < g.board.length; i++) {
        const r = this.cellRect(i), v = g.board[i];
        if (v && v.kind === 'gate') {
          ctx.save();
          rr(ctx, r.x + 1, r.y + r.h * 0.26, r.w - 2, r.h * 0.48, 4); ctx.clip();
          ctx.fillStyle = '#facc15'; ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.fillStyle = '#1c1917';
          for (let k = -r.h; k < r.w + r.h; k += 14) { ctx.beginPath(); ctx.moveTo(r.x + k, r.y + r.h); ctx.lineTo(r.x + k + 7, r.y + r.h); ctx.lineTo(r.x + k + 7 + r.h, r.y); ctx.lineTo(r.x + k + r.h, r.y); ctx.closePath(); ctx.fill(); }
          ctx.restore();
          continue;
        }
        if (v && v.kind === 'cast') {
          ctx.fillStyle = '#e2e8f0'; rr(ctx, r.x + 3, r.y + 3, r.w - 6, r.h - 6, 8); ctx.fill();
          ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.2;
          for (let k = 1; k < 4; k++) { const yy = r.y + r.h * k / 4; ctx.beginPath(); ctx.moveTo(r.x + 5, yy - 3); ctx.lineTo(r.x + r.w - 5, yy + 3); ctx.stroke(); }
          ctx.fillStyle = '#0f172a'; ctx.font = `900 ${Math.round(cell * 0.4)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(v.n), r.x + r.w / 2, r.y + r.h / 2 + 1);
          continue;
        }
        if (v && v.kind === 'cabinet') {
          const cg = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          cg.addColorStop(0, '#f8fafc'); cg.addColorStop(1, '#94a3b8');
          ctx.fillStyle = cg; rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 6); ctx.fill();
          const nx = v.stack[0];
          ctx.fillStyle = nx ? (nx.wild ? '#fff' : PAL[nx.color].hex) : '#475569';
          ctx.beginPath(); ctx.arc(r.x + r.w / 2, r.y + r.h * 0.38, r.w * 0.2, 0, 7); ctx.fill();
          /* Renk körü modunda dolaptaki sıradaki rengin simgesi; normalde yeşil eczane artısı */
          if (o.colorblind && nx && !nx.wild) {
            ctx.font = `900 ${Math.round(cell * 0.22)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 2.5; ctx.strokeStyle = '#0f172a'; ctx.fillStyle = '#fff';
            ctx.strokeText(PAL[nx.color].sym, r.x + r.w / 2, r.y + r.h * 0.38 + 1); ctx.fillText(PAL[nx.color].sym, r.x + r.w / 2, r.y + r.h * 0.38 + 1);
          } else { ctx.fillStyle = '#16a34a'; ctx.fillRect(r.x + r.w / 2 - 1.5, r.y + r.h * 0.26, 3, r.h * 0.24); ctx.fillRect(r.x + r.w / 2 - r.w * 0.12, r.y + r.h * 0.38 - 1.5, r.w * 0.24, 3); }
          ctx.fillStyle = '#0f172a'; ctx.font = `900 ${Math.round(cell * 0.26)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('×' + v.stack.length, r.x + r.w / 2, r.y + r.h * 0.76);
          const tr = this.cellRect(v.target), ang = Math.atan2(tr.y - r.y, tr.x - r.x);
          ctx.save(); ctx.translate(r.x + r.w / 2 + Math.cos(ang) * r.w * 0.42, r.y + r.h / 2 + Math.sin(ang) * r.h * 0.42); ctx.rotate(ang);
          ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-3, -5); ctx.lineTo(-3, 5); ctx.closePath(); ctx.fill(); ctx.restore();
          continue;
        }
        if (v && v.wall) {
          const w = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
          w.addColorStop(0, '#64748b'); w.addColorStop(1, '#334155');
          ctx.fillStyle = w; rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 5); ctx.fill();
          /* Tuğla dokusu: duvarın dokunulabilir düğme sanılmasını önler */
          ctx.strokeStyle = 'rgba(15,23,42,.55)'; ctx.lineWidth = 1;
          const rows3 = 3, bh3 = (r.h - 4) / rows3;
          for (let k = 0; k < rows3; k++) {
            const yy = r.y + 2 + k * bh3;
            if (k) { ctx.beginPath(); ctx.moveTo(r.x + 2, yy); ctx.lineTo(r.x + r.w - 2, yy); ctx.stroke(); }
            const off3 = k % 2 ? r.w / 4 : r.w / 2;
            for (let xx = r.x + off3; xx < r.x + r.w - 3; xx += r.w / 2) { ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx, yy + bh3); ctx.stroke(); }
          }
          continue;
        }
        ctx.drawImage(this.slotSprite(r.w), r.x, r.y, r.w, r.h);
        if (!v) continue;
        const open = g.isOpen(i);
        let dx = 0;
        const an = this.boardAnim.get(i);
        if (an) dx = Math.sin(an.shake * 60) * 3;
        const bw = cell * 0.66, bh = cell * 0.9;
        if (open && !g.over) {
          ctx.fillStyle = `rgba(74,222,128,${0.16 + Math.sin(this.t * 3.4 + i) * 0.07})`;
          rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7); ctx.fill();
        }
        ctx.globalAlpha = open || v.frozen ? 1 : 0.62;
        const dropY = this.introT !== null && !o.calm ? Math.min(0, (1 - Math.min(1, Math.max(0, (this.introT - i * 0.025) / 0.28))) * -28) : 0;
        /* Alınabilir şişeler hafifçe süzülür: "beni seç" der */
        const bob = open && !g.over && !o.calm ? Math.sin(this.t * 2.6 + i * 0.9) * 1.6 - 0.8 : 0;
        ctx.fillStyle = 'rgba(2,6,23,.3)';
        ctx.beginPath(); ctx.ellipse(r.x + r.w / 2 + dx, r.y + (r.h + bh) / 2 - 1, bw * (0.42 - bob * 0.02), 2.6, 0, 0, 7); ctx.fill();
        this.drawBottleCached(ctx, r.x + (r.w - bw) / 2 + dx, r.y + (r.h - bh) / 2 + dropY + bob, bw, bh, v);
        ctx.globalAlpha = 1;
        if (!v.hidden && !v.frozen && !v.locked) {
          ctx.font = `800 ${Math.max(8, Math.round(cell * 0.2))}px system-ui,sans-serif`;
          ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(2,6,23,.85)'; ctx.fillStyle = '#fff';
          const tx = r.x + r.w / 2 + dx, ty = r.y + r.h * 0.76;
          ctx.strokeText(String(v.cap), tx, ty);
          ctx.fillText(String(v.cap), tx, ty);
        }
        if (v.gateKey) {
          const gx = r.x + r.w * 0.82, gy = r.y + r.h * 0.22, gs = cell * 0.13;
          ctx.fillStyle = '#facc15'; ctx.strokeStyle = '#1c1917'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(gx, gy, gs, 0, 7); ctx.fill(); ctx.stroke();
          ctx.fillStyle = '#1c1917'; ctx.fillRect(gx - gs * 0.6, gy - 1, gs * 1.2, 2);
        }
        if (v.dose) {
          ctx.fillStyle = PAL[v.dose.color].hex; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(r.x + r.w * 0.2, r.y + r.h * 0.24, cell * 0.12, 0, 7); ctx.fill(); ctx.stroke();
          if (o.colorblind) {
            ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(cell * 0.15)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(PAL[v.dose.color].sym, r.x + r.w * 0.2, r.y + r.h * 0.24 + 0.5);
          }
        }
        /* Acil vaka: turuncu siren rozeti ve kalan şişe sayısı */
        if (v.urgent > 0) {
          const pulse = o.calm ? 0 : (Math.sin(this.t * 6) + 1) / 2;
          ctx.strokeStyle = `rgba(251,146,60,${0.55 + pulse * 0.45})`; ctx.lineWidth = 2.5;
          rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7); ctx.stroke();
          const ux = r.x + r.w * 0.8, uy = r.y + r.h * 0.2, us = cell * 0.17;
          ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(ux, uy, us + pulse * 1.5, 0, 7); ctx.fill();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(cell * 0.22)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(String(v.urgent), ux, uy + 1);
        }
      }
      /* Kelepçe: yan yana bağlı iki şişenin arasında metal bağ */
      for (let i = 0; i < g.board.length; i++) {
        const v = g.board[i];
        if (!v || v.wall || !v.link) continue;
        const j = i + 1, m = g.board[j];
        if (!m || m.wall || m.id !== v.link || Math.floor(j / g.boardW) !== Math.floor(i / g.boardW)) continue;
        const r = this.cellRect(i), cx = r.x + r.w, cy = r.y + r.h * 0.5, hw = cell * 0.3, hh = cell * 0.16;
        /* İki hücreyi saran ince çerçeve: çiftin birlikte çıkacağı ilk bakışta anlaşılır */
        ctx.strokeStyle = 'rgba(203,213,225,.7)'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
        rr(ctx, r.x + 3, r.y + 3, r.w * 2 - 6, r.h - 6, 9); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#e2e8f0'; ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 2;
        rr(ctx, cx - hw, cy - hh, hw * 2, hh * 2, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#475569'; ctx.fillRect(cx - hw + 3, cy - 1.5, hw * 2 - 6, 3);
        ctx.fillStyle = '#1e293b';
        ctx.beginPath(); ctx.arc(cx - hw * 0.62, cy, 2.4, 0, 7); ctx.arc(cx + hw * 0.62, cy, 2.4, 0, 7); ctx.fill();
      }
      if (this.coachCell !== null && this.coachCell !== undefined && g.board[this.coachCell]) {
        const r = this.cellRect(this.coachCell), p = (Math.sin(this.t * 5) + 1) / 2;
        ctx.strokeStyle = '#fde047'; ctx.lineWidth = 3;
        rr(ctx, r.x + 1 - p * 2, r.y + 1 - p * 2, r.w - 2 + p * 4, r.h - 2 + p * 4, 9); ctx.stroke();
        ctx.save();
        ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 5;
        ctx.font = '30px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('👆', r.x + r.w * 0.68, r.y + r.h * 0.86 + p * 7);
        ctx.restore();
      }
      for (const cur of g.curtains) {
        if (cur.n <= 0) continue;
        const a = this.cellRect(cur.r * g.boardW + cur.c), x = a.x + 2, y = a.y + 2, w = cell * 2 - 4, hh = cell * 2 - 4;
        ctx.save();
        rr(ctx, x, y, w, hh, 8); ctx.clip();
        ctx.fillStyle = '#0e7490'; ctx.fillRect(x, y, w, hh);
        ctx.fillStyle = 'rgba(255,255,255,.14)';
        for (let k = 0; k < 8; k += 2) ctx.fillRect(x + w * k / 8, y, w / 8, hh);
        ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x, y, w, 4);
        ctx.fillStyle = '#fff'; ctx.font = `900 ${Math.round(cell * 0.56)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
        ctx.fillText(String(cur.n), x + w / 2, y + hh / 2 + 2);
        ctx.restore();
      }
      ctx.restore();
    }

    /* Banda uçan şişeler: esneyerek kalkar, kavis çizer, bantta yerine oturur */
    drawFlying(ctx) {
      const g = this.g, o = this.opts;
      for (const [id, f] of this.flying) {
        const b = g.belt.find(x => x.id === id);
        if (!b) continue;
        const k = Math.min(1, f.age / f.life), e = 1 - Math.pow(1 - k, 3);
        /* Hedef yuva bant kenarından dönerse şişe ekranın öbür ucuna ışınlanmaz, aynı yönde süzülür */
        const vx = g.beltX(b);
        if (f.lastVx !== undefined && Math.abs(vx - f.lastVx) > VIEW / 2) f.wrap = (f.wrap || 0) + (vx < f.lastVx ? VIEW : -VIEW);
        f.lastVx = vx;
        const tx = this.beltScreenX(vx + (f.wrap || 0)), ty = this.beltY + this.beltH / 2 + 2;
        const x = f.sx + (tx - f.sx) * e, y = f.sy + (ty - f.sy) * e - Math.sin(Math.PI * k) * 46;
        const w = f.w0 + (30 - f.w0) * e, hh = w * 1.4;
        const sq = k < 0.18 ? 1 - Math.sin(k / 0.18 * Math.PI) * 0.22 : k > 0.86 ? 1 - Math.sin((k - 0.86) / 0.14 * Math.PI) * 0.16 : 1;
        ctx.save();
        ctx.translate(x, y + hh / 2);
        ctx.scale(1 / sq, sq);
        drawBottle(ctx, -w / 2, -hh, w, hh, b, { skin: o.skin, colorblind: o.colorblind, preview: true });
        ctx.restore();
      }
    }

    drawFx(ctx) {
      /* Bölüm başlangıcı: resim kısa bir ışık geçişiyle belirir */
      if (this.introT !== null && this.introT < 0.6) {
        const k = 1 - this.introT / 0.6;
        ctx.globalAlpha = k * (this.opts.calm ? 0.4 : 0.85);
        ctx.fillStyle = '#0b1a2b';
        rr(ctx, this.art.x, this.art.y, this.art.s, this.art.s, 6); ctx.fill();
        ctx.globalAlpha = 1;
        /* Monitör açılıyor: parlak tarama çizgisi yukarıdan aşağı iner */
        if (!this.opts.calm) {
          const sy = this.art.y + this.art.s * Math.min(1, this.introT / 0.55);
          const sg = ctx.createLinearGradient(0, sy - 26, 0, sy + 2);
          sg.addColorStop(0, 'rgba(94,234,212,0)'); sg.addColorStop(1, 'rgba(204,251,241,.85)');
          ctx.fillStyle = sg; ctx.fillRect(this.art.x, sy - 26, this.art.s, 28);
        }
      }
      /* Boşalan hücre kısa bir süre parlar */
      for (const [cell, gl] of this.cellGlow) {
        const r = this.cellRect(cell), a = (1 - gl.age / gl.life) * 0.45;
        ctx.fillStyle = `rgba(167,243,208,${a})`;
        rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7); ctx.fill();
      }
      /* İyileşme anı: resmin etrafında yumuşak hale (önceden çizilmiş sprite) */
      if (this.winT !== null && this.winT < 1.8 && this.glowSprite) {
        const k = Math.sin(Math.min(1, this.winT / 1.8) * Math.PI), s = this.art.s * (1.05 + k * 0.25);
        ctx.globalAlpha = k * (this.opts.calm ? 0.35 : 0.75);
        ctx.drawImage(this.glowSprite, this.art.x + this.art.s / 2 - s / 2, this.art.y + this.art.s / 2 - s / 2, s, s);
        ctx.globalAlpha = 1;
      }
      for (const p of this.parts) {
        const k = 1 - p.age / p.life;
        if (p.k === 'grain') {
          /* Kum taneleri: ince iz bırakan, ışık alan yuvarlak taneler */
          ctx.strokeStyle = p.color; ctx.lineCap = 'round';
          ctx.globalAlpha = 0.35; ctx.lineWidth = p.size * 0.8;
          ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
          ctx.globalAlpha = 1;
          const gr = p.size * 0.62;
          ctx.fillStyle = p.color;
          ctx.beginPath(); ctx.arc(p.x, p.y, gr, 0, 7); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,.55)';
          ctx.beginPath(); ctx.arc(p.x - gr * 0.3, p.y - gr * 0.3, gr * 0.42, 0, 7); ctx.fill();
          continue;
        }
        if (p.k === 'bottle' || p.k === 'ghost') {
          const s = p.k === 'bottle' ? 1 + (1 - k) * 0.35 : 1;
          ctx.globalAlpha = p.k === 'bottle' ? Math.min(1, k * 1.6) : 0.85;
          drawBottle(ctx, p.x - 15 * s, p.y - 21 * s, 30 * s, 42 * s, p.b, { skin: this.opts.skin, preview: p.k === 'ghost' });
          continue;
        }
        if (p.k === 'curtainSlide') {
          const slide = (p.age / p.life) * (p.w * 0.55);
          ctx.globalAlpha = k; ctx.fillStyle = '#0e7490';
          ctx.fillRect(p.x - slide, p.y, p.w / 2, p.h);
          ctx.fillRect(p.x + p.w / 2 + slide, p.y, p.w / 2, p.h);
          continue;
        }
        if (p.k === 'keySpin') {
          const prog = p.age / p.life;
          ctx.save(); ctx.translate(p.x, p.y - prog * 18); ctx.rotate(prog * Math.PI * 2);
          ctx.globalAlpha = k; ctx.font = '900 18px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText('🔑', 0, 0);
          ctx.restore();
          continue;
        }
        if (p.k === 'beam') {
          const hgt = p.y - (this.art.y + this.art.s);
          ctx.globalAlpha = Math.sin(Math.min(1, p.age / p.life) * Math.PI) * 0.55;
          const bg2 = ctx.createLinearGradient(0, p.y - hgt, 0, p.y);
          bg2.addColorStop(0, 'rgba(255,255,255,0)'); bg2.addColorStop(1, p.color);
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = bg2; ctx.fillRect(p.x - p.w / 2, p.y - hgt, p.w, hgt);
          ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(p.x - p.w / 8, p.y - hgt, p.w / 4, hgt);
          ctx.globalCompositeOperation = 'source-over';
          continue;
        }
        if (p.k === 'star') {
          const sc = Math.sin(Math.min(1, p.age / p.life) * Math.PI);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = sc * 0.7;
          const gs = p.size * 4;
          ctx.drawImage(glowDot(p.color), p.x - gs / 2, p.y - gs / 2, gs, gs);
          ctx.globalAlpha = sc;
          ctx.fillStyle = p.color;
          sparklePath(ctx, p.x, p.y, p.size * (0.6 + sc * 0.6), p.rot);
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
          continue;
        }
        if (p.k === 'spark' && !this.opts.calm) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = Math.max(0.15, k) * 0.6;
          const gs = p.size * 4.5;
          ctx.drawImage(glowDot(p.color), p.x - gs / 2, p.y - gs / 2, gs, gs);
          ctx.globalCompositeOperation = 'source-over';
        }
        if (p.k === 'healIcon') {
          ctx.globalAlpha = Math.min(1, k * 1.8); ctx.fillStyle = p.color;
          ctx.font = `900 ${Math.round(p.size)}px system-ui,sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          ctx.fillText(p.heart ? '♥' : '✚', p.x, p.y);
          continue;
        }
        ctx.globalAlpha = p.k === 'conf' ? Math.min(1, k * 3) : Math.max(0.2, k);
        ctx.fillStyle = p.color;
        if (p.k === 'conf' || p.k === 'shard') {
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          if (p.cross) { ctx.fillRect(-p.size, -p.size * 0.32, p.size * 2, p.size * 0.64); ctx.fillRect(-p.size * 0.32, -p.size, p.size * 0.64, p.size * 2); }
          else ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
          ctx.restore();
        } else ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;
      for (const x of this.rings) {
        const ka = 1 - x.age / x.life;
        ctx.strokeStyle = x.color;
        if (!this.opts.calm) {
          ctx.globalAlpha = ka * 0.25; ctx.lineWidth = 9;
          ctx.beginPath(); ctx.arc(x.x, x.y, x.r, 0, 7); ctx.stroke();
        }
        ctx.globalAlpha = ka; ctx.lineWidth = 3 * (0.4 + ka * 0.6);
        ctx.beginPath(); ctx.arc(x.x, x.y, x.r, 0, 7); ctx.stroke();
      }
      /* Kombo: ekran kenarında renk dalgası */
      if (this.edgeWave) {
        const k = 1 - this.edgeWave.age / this.edgeWave.life;
        ctx.globalAlpha = k * 0.55; ctx.strokeStyle = this.edgeWave.color; ctx.lineWidth = 6 + this.edgeWave.tier * 3;
        ctx.strokeRect(3, 3, W - 6, this.H - 6);
      }
      /* Başhekim Vizitesi bandı ve altın resim çerçevesi */
      if (this.bossBanner) {
        const b = this.bossBanner, p = b.age / b.life;
        const slide = p < 0.18 ? (1 - Math.pow(1 - p / 0.18, 3)) : p > 0.8 ? (1 - (p - 0.8) / 0.2) : 1;
        ctx.globalAlpha = slide;
        ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3;
        rr(ctx, this.art.x - 4, this.art.y - 4, this.art.s + 8, this.art.s + 8, 8); ctx.stroke();
        const by = this.art.y + this.art.s * 0.5 - 22;
        ctx.fillStyle = 'rgba(15,23,42,0.88)';
        ctx.fillRect((1 - slide) * -W, by, W, 44);
        ctx.fillStyle = '#fbbf24'; ctx.font = '900 17px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('BAŞHEKİM VİZİTESİ', W / 2 + (1 - slide) * -W, by + 22);
      }
      /* 400. bölüm finali: dönen ışınlar ve rozet */
      if (this.finaleT !== null) {
        const ft = this.finaleT, cx = W / 2, cy = this.H * 0.42, pop = ft < 0.4 ? Math.min(1.12, ft / 0.35) : 1;
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(ft * 0.6);
        ctx.globalAlpha = this.opts.calm ? 0.18 : 0.35; ctx.fillStyle = '#fde047';
        for (let i = 0; i < 8; i++) { ctx.rotate(Math.PI / 4); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-14, -140); ctx.lineTo(14, -140); ctx.closePath(); ctx.fill(); }
        ctx.restore();
        ctx.save(); ctx.translate(cx, cy); ctx.scale(pop, pop);
        ctx.globalAlpha = 1; ctx.fillStyle = '#fde047'; ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 5;
        ctx.font = '900 26px system-ui,sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.strokeText('400. BÖLÜM TAMAM!', 0, 0); ctx.fillText('400. BÖLÜM TAMAM!', 0, 0);
        ctx.restore();
      }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      for (const x of this.texts) {
        const k = x.age / x.life, pop = k < 0.15 ? 0.6 + (k / 0.15) * 0.55 : 1.15 - Math.min(0.15, k - 0.15);
        ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        const fs = Math.round(x.size * pop);
        ctx.font = `900 ${fs}px system-ui,sans-serif`;
        ctx.lineWidth = x.size >= 20 ? 7 : 4; ctx.strokeStyle = x.size >= 20 ? 'rgba(2,6,23,.92)' : 'rgba(2,6,23,.8)';
        ctx.lineJoin = 'round';
        ctx.strokeText(x.text, x.x, x.y);
        if (x.size >= 20 && !this.opts.calm) {
          /* Büyük yazılar: renkli parıltı ve üstten beyaza dönen gradyan */
          const tg = ctx.createLinearGradient(0, x.y - fs / 2, 0, x.y + fs / 2);
          tg.addColorStop(0, '#fff'); tg.addColorStop(0.45, x.color); tg.addColorStop(1, shade(x.color.length === 7 ? x.color : '#fde047', -0.42));
          ctx.fillStyle = tg;
          ctx.fillText(x.text, x.x, x.y);
        } else {
          ctx.fillStyle = x.color;
          ctx.fillText(x.text, x.x, x.y);
        }
      }
      ctx.globalAlpha = 1;
    }

    frame(dt) {
      const g = this.g;
      if (!g || !this.scale) return;
      this.updateFx(dt);
      const ctx = this.ctx;
      ctx.setTransform(this.scale, 0, 0, this.scale, this.ox * this.scale, 0);
      ctx.clearRect(-this.ox, 0, W + this.ox * 2, this.H);
      ctx.save();
      this.drawAmbient(ctx, dt);
      if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
      this.drawArt(ctx);
      this.drawBelt(ctx);
      this.drawBoard(ctx);
      this.drawFlying(ctx);
      this.drawFx(ctx);
      ctx.restore();
      /* Bant doldukça artan kırmızı nabız; rahatlayınca yeşil nefes (gradyan bir kez üretilir) */
      if (this.dangerLevel > 0.02 && !g.over) {
        if (!this.dangerGrad || this._lastDangerH !== this.H) {
          this._lastDangerH = this.H;
          this.dangerGrad = ctx.createRadialGradient(W / 2, this.H / 2, W * 0.45, W / 2, this.H / 2, this.H * 0.72);
          this.dangerGrad.addColorStop(0, 'rgba(239,68,68,0)');
          this.dangerGrad.addColorStop(1, 'rgba(239,68,68,1)');
        }
        const pulse = this.opts.calm ? 0 : Math.sin(this.t * 4.5) * 0.06;
        ctx.globalAlpha = Math.max(0, this.dangerLevel * 0.22 + pulse);
        ctx.fillStyle = this.dangerGrad;
        ctx.fillRect(-this.ox, 0, W + this.ox * 2, this.H);
        ctx.globalAlpha = 1;
      } else if (this.reliefT > 0) {
        ctx.globalAlpha = (this.reliefT / 0.7) * 0.14;
        ctx.fillStyle = '#34d399';
        ctx.fillRect(-this.ox, 0, W + this.ox * 2, this.H);
        ctx.globalAlpha = 1;
      }
      if (this.flash > 0) { ctx.fillStyle = `rgba(255,255,255,${this.flash * (this.opts.calm ? 0.18 : 0.55)})`; ctx.fillRect(-this.ox, 0, W + this.ox * 2, this.H); }
    }
  }

  /* Albüm ve harita için küçük resim */
  /* Küçük resim pikselleri bir kez hesaplanır: 400 resimlik albüm her açılışta yeniden çizilmez */
  const thumbCache = new Map();
  function artThumb(index, size, revealed) {
    const n = 48, c = document.createElement('canvas');
    c.width = c.height = n;
    const x = c.getContext('2d'), key = index + (revealed ? 'r' : 'h');
    let img = thumbCache.get(key);
    if (!img) {
      const cells = root.KumLevels.rasterArt(index, n);
      img = x.createImageData(n, n);
      for (let i = 0; i < cells.length; i++) {
        const v = cells[i];
        if (!v) continue;
        const rgb = revealed ? PAL[v].rgb : [71, 85, 105], p = i * 4;
        img.data[p] = rgb[0]; img.data[p + 1] = rgb[1]; img.data[p + 2] = rgb[2]; img.data[p + 3] = 255;
      }
      thumbCache.set(key, img);
    }
    x.putImageData(img, 0, 0);
    c.style.width = c.style.height = size + 'px';
    c.style.imageRendering = 'pixelated';
    return c;
  }

  root.KumRender = { Renderer, drawBottle, artThumb, rr };
})(typeof window !== 'undefined' ? window : globalThis);
