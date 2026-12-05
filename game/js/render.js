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
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.09, h * 0.5);
    ctx.restore();
    bottlePath(ctx, skin, x, y, w, h);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = skin === 'altin' ? '#fbbf24' : skin === 'kristal' ? '#67e8f9' : 'rgba(255,255,255,.85)';
    ctx.stroke();
    if (skin === 'serum' || skin === 'altin' || skin === 'kristal') {
      ctx.fillStyle = skin === 'altin' ? '#f59e0b' : skin === 'kristal' ? '#a5f3fc' : b.wild ? '#e2e8f0' : shade(base, -0.28);
      rr(ctx, x + w * 0.27, y, w * 0.46, h * 0.13, 2.5);
      ctx.fill();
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
      if (!this.off || this.off.width !== game.N) {
        this.off = document.createElement('canvas');
        this.off.width = this.off.height = game.N;
        this.octx = this.off.getContext('2d');
        this.img = this.octx.createImageData(game.N, game.N);
        this.px = new Uint32Array(this.img.data.buffer);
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
        case 'gem': { const s = this.artToScreen(ev.x, ev.y); this.burst(s.x, s.y, '#fde047', 6, 75); this.floatText(s.x, s.y, '+💛', '#fde047', 12); break; }
        case 'done': {
          const x = this.beltScreenX(ev.x), y = this.beltY + this.beltH / 2;
          const col = ev.wild ? '#a7f3d0' : PAL[ev.color].hex;
          const c = ev.combo || 1, mult = Math.min(2, 1 + (c - 1) * 0.18);
          this.burst(x, y, col, Math.round(14 * mult), 120 * mult);
          this.ring(x, y, col, 42 * mult);
          /* Kapak kapanır, şişe parlayarak yukarı uçar */
          this.spawn({ k: 'bottle', x, y, sx: x, sy: y, age: 0, life: calm ? 0.25 : 0.65, b: { id: 0, color: ev.color || 1, wild: ev.wild, cap: 1, fill: 1 } });
          this.floatText(x, y - 20, '+' + ev.pts, '#fff', 15);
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
        case 'bomb': { const s = this.artToScreen(ev.x, ev.y); this.ring(s.x, s.y, '#fde047', 90); this.ring(s.x, s.y, '#fff', 60); this.burst(s.x, s.y, '#fde047', 28, 190); this.shake = calm ? 0 : 8; this.flash = calm ? 0.12 : 0.45; break; }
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
          const healText = this.floatText(W / 2, cy, 'ŞİFA BULDU!', '#a7f3d0', 32, true);
          if (healText) healText.life = 1.65;
          break;
        }
        case 'finale': this.finaleT = 0; this.flash = calm ? 0.1 : 0.4; this.ring(W / 2, this.H * 0.42, '#fde047', 240); this.confetti(calm ? 30 : 120); break;
      }
    }

    updateFx(dt) {
      this.t += dt;
      if (this.winT !== null) this.winT += dt;
      if (this.introT !== null) { this.introT += dt; if (this.introT > 0.9) this.introT = null; }
      if (this.finaleT !== null) {
        this.finaleT += dt;
        if (!this.opts.calm && this.finaleT < 3.6 && Math.random() < dt * 10) this.confetti(2);
        if (this.finaleT > 4.2) this.finaleT = null;
      }
      if (this.bossBanner) { this.bossBanner.age += dt; if (this.bossBanner.age >= this.bossBanner.life) this.bossBanner = null; }
      if (this.edgeWave) { this.edgeWave.age += dt; if (this.edgeWave.age >= this.edgeWave.life) this.edgeWave = null; }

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
        } else if (p.k !== 'curtainSlide' && p.k !== 'keySpin') {
          p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.k === 'spark') p.vy += 260 * dt;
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
      for (let i = 0; i < n; i++) {
        const v = grid[i];
        if (!v) { px[i] = 0; continue; }
        px[i] = (v & GEM) && ((i + twinkle) % 7 === 0) ? 0xffffffff : LUT[v];
      }
      this.octx.putImageData(this.img, 0, 0);

      ctx.save();
      const fx = a.x - 7, fy = a.y - 20, fw = a.s + 14, fh = a.s + 26;
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
      const fg = ctx.createLinearGradient(0, fy, 0, fy + fh);
      fg.addColorStop(0, '#e2e8f0'); fg.addColorStop(1, '#94a3b8');
      ctx.fillStyle = fg; rr(ctx, fx, fy, fw, fh, 12); ctx.fill();
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = '#0b1220'; rr(ctx, a.x - 2, a.y - 15, a.s + 4, a.s + 17, 7); ctx.fill();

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
      ctx.drawImage(this.off, a.x, a.y, a.s, a.s);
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
      ctx.restore();
      ctx.restore();
    }

    drawBelt(ctx) {
      const g = this.g, y = this.beltY, h = this.beltH, a = this.art, o = this.opts;
      const danger = g.belt.length >= g.beltCap;
      ctx.save();
      const by = y + 6, bh = h - 10;
      const bx = a.x - 7, bw = a.s + 14;
      ctx.fillStyle = '#1e293b'; rr(ctx, bx, by - 3, bw, bh + 6, 12); ctx.fill();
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
      const bh2 = 42, bw2 = 30;
      for (const b of g.belt) {
        if (this.flying.has(b.id)) continue;
        const vx = g.beltX(b);
        const pr = this.pour.get(b.id), recent = pr ? Math.max(0, 1 - (this.t - pr.t) / 0.25) : 0;
        for (const shift of [-VIEW, 0, VIEW]) {
          const x = this.beltScreenX(vx + shift);
          if (x < bx - bw2 || x > bx + bw + bw2) continue;
          drawBottle(ctx, x - bw2 / 2, by + (bh - bh2) / 2, bw2, bh2, b, { skin: o.skin, colorblind: o.colorblind, t: this.t, wave: 1 + recent * 2.4 });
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
      ctx.fillStyle = 'rgba(15,23,42,.55)';
      rr(ctx, B.x - 5, B.y - 5, B.w + 10, B.h + 10, 12); ctx.fill();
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
        ctx.fillStyle = 'rgba(148,163,184,.1)';
        rr(ctx, r.x + 2, r.y + 2, r.w - 4, r.h - 4, 7); ctx.fill();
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
        drawBottle(ctx, r.x + (r.w - bw) / 2 + dx, r.y + (r.h - bh) / 2 + dropY, bw, bh, v, { skin: o.skin, colorblind: o.colorblind, preview: true });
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
          /* Kum ince, renkli bir akıntı gibi şişeye akar */
          ctx.globalAlpha = Math.max(0.35, k);
          ctx.strokeStyle = p.color; ctx.lineWidth = p.size; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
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
        ctx.globalAlpha = 1 - x.age / x.life;
        ctx.strokeStyle = x.color; ctx.lineWidth = 3;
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
        ctx.font = `900 ${Math.round(x.size * pop)}px system-ui,sans-serif`;
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(2,6,23,.75)';
        ctx.strokeText(x.text, x.x, x.y);
        ctx.fillStyle = x.color;
        ctx.fillText(x.text, x.x, x.y);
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
