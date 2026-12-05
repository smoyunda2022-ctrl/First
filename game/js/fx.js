/* Kum Ustası · arayüz efektleri: arka plan ışıkları, dokunma dalgası, skor sıçraması,
   sonuç penceresinde yıldız kıvılcımları ve sayaç animasyonları.
   Oyun mantığına dokunmaz; yalnızca DOM'u izler. "Animasyonları azalt" açıkken susar. */
(function (root) {
  'use strict';
  const doc = root.document;
  const calm = () => doc.body.classList.contains('calm') || (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const $ = id => doc.getElementById(id);

  /* ---------- Arka plan: menülerde süzülen ışık kabarcıkları ve artılar ---------- */
  function ambient() {
    const cv = doc.createElement('canvas');
    cv.id = 'amb';
    doc.body.insertBefore(cv, doc.body.firstChild);
    const ctx = cv.getContext('2d');
    let W = 0, H = 0, dpr = 1, last = 0;
    const items = [];
    const cols = ['45,212,191', '96,165,250', '167,243,208', '253,224,71'];
    const resize = () => {
      dpr = Math.min(root.devicePixelRatio || 1, 2);
      W = root.innerWidth; H = root.innerHeight;
      cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    };
    resize();
    root.addEventListener('resize', resize);
    for (let i = 0; i < 26; i++) items.push({
      x: Math.random(), y: Math.random(), r: 10 + Math.random() * 34, v: 0.008 + Math.random() * 0.02,
      ph: Math.random() * 6.28, c: cols[i % 4], a: 0.05 + Math.random() * 0.09, cross: i % 5 === 0
    });
    /* Önceden çizilmiş yumuşak ışık lekeleri */
    const sprites = {};
    for (const c of cols) {
      const s = doc.createElement('canvas'); s.width = s.height = 64;
      const x = s.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, `rgba(${c},1)`); g.addColorStop(0.35, `rgba(${c},.45)`); g.addColorStop(1, `rgba(${c},0)`);
      x.fillStyle = g; x.fillRect(0, 0, 64, 64);
      sprites[c] = s;
    }
    const tick = t => {
      root.requestAnimationFrame(tick);
      const game = $('s-game');
      /* Oyun ekranında, arka planda ya da sakin modda çizim yok: pil dostu */
      if ((game && game.classList.contains('on')) || doc.hidden || calm()) { last = t; return; }
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016);
      if (t - last < 30) return; /* ~30 kare/sn yeter */
      last = t;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      const time = t / 1000;
      for (const it of items) {
        it.y -= it.v * dt * 2;
        if (it.y < -0.1) { it.y = 1.1; it.x = Math.random(); }
        const x = it.x * W + Math.sin(time * 0.5 + it.ph) * 18, y = it.y * H;
        ctx.globalAlpha = it.a * (0.75 + Math.sin(time * 1.3 + it.ph) * 0.25);
        if (it.cross) {
          ctx.fillStyle = `rgba(${it.c},1)`;
          const s = it.r * 0.32, w = s * 0.34;
          ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(time * 0.4 + it.ph) * 0.4);
          ctx.fillRect(-s, -w, s * 2, w * 2); ctx.fillRect(-w, -s, w * 2, s * 2);
          ctx.restore();
        } else ctx.drawImage(sprites[it.c], x - it.r, y - it.r, it.r * 2, it.r * 2);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    };
    root.requestAnimationFrame(tick);
  }

  /* ---------- Giriş ekranı: kalp ritmi çizgisi ---------- */
  function ecg() {
    const brand = doc.querySelector('.brand');
    if (!brand || brand.querySelector('.ecg')) return;
    const d = 'M2 20 H62 L70 20 L76 8 L84 32 L92 2 L100 34 L106 20 H128 L134 14 L142 20 H208';
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ecg'); svg.setAttribute('viewBox', '0 0 210 36'); svg.setAttribute('aria-hidden', 'true');
    for (const cls of ['bg', '']) {
      const p = doc.createElementNS(ns, 'path');
      p.setAttribute('d', d);
      if (cls) p.setAttribute('class', cls);
      svg.appendChild(p);
    }
    brand.appendChild(svg);
  }

  /* ---------- Dokunma dalgası ---------- */
  function ripples() {
    doc.addEventListener('pointerdown', e => {
      if (calm()) return;
      const el = e.target.closest && e.target.closest('.btn,.bst,.nav-btn,.mini-card,.lv.open,.user-card,.ava-pick,.floor,.skin,.chip.gold');
      if (!el || el.disabled) return;
      const r = el.getBoundingClientRect();
      const host = doc.createElement('span');
      host.className = 'fx-rip';
      const dot = doc.createElement('i');
      const size = Math.max(r.width, r.height) * 2.2;
      dot.style.width = dot.style.height = size + 'px';
      dot.style.left = (e.clientX - r.left - size / 2) + 'px';
      dot.style.top = (e.clientY - r.top - size / 2) + 'px';
      host.appendChild(dot);
      const pos = root.getComputedStyle(el).position;
      if (pos === 'static') el.style.position = 'relative';
      el.appendChild(host);
      setTimeout(() => host.remove(), 600);
    }, { capture: true, passive: true });
  }

  /* ---------- Skor sıçraması ---------- */
  function scoreBump() {
    const el = $('g-score');
    if (!el) return;
    let prev = el.textContent, lastBump = 0;
    new MutationObserver(() => {
      const now = el.textContent;
      if (now === prev) return;
      const grew = parseInt(now.replace(/\D/g, ''), 10) > parseInt((prev || '0').replace(/\D/g, '') || '0', 10);
      prev = now;
      const t = performance.now();
      if (!grew || calm() || t - lastBump < 260) return;
      lastBump = t;
      el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }

  /* ---------- Sonuç penceresi ---------- */
  const fmt = n => Math.floor(n).toLocaleString('tr-TR');
  function countUp(el, delay) {
    const txt = el.textContent, m = txt.match(/^([^\d]*)([\d.]+)(.*)$/);
    if (!m) return;
    const value = parseInt(m[2].replace(/\./g, ''), 10);
    if (!value || value < 2) return;
    el.textContent = m[1] + '0' + m[3];
    setTimeout(() => {
      const t0 = performance.now(), dur = 800;
      const step = t => {
        /* Başka bir kod (altın sayacı) metni değiştirdiyse karışma */
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = m[1] + fmt(value * (1 - Math.pow(1 - k, 3))) + m[3];
        if (k < 1) root.requestAnimationFrame(step);
      };
      root.requestAnimationFrame(step);
    }, delay);
  }
  function sparks(host, n) {
    for (let i = 0; i < n; i++) {
      const s = doc.createElement('i');
      s.className = 'fx-spark' + (i % 3 === 0 ? ' w' : '');
      const a = Math.random() * Math.PI * 2, d = 26 + Math.random() * 34;
      s.style.setProperty('--dx', Math.cos(a) * d + 'px');
      s.style.setProperty('--dy', Math.sin(a) * d + 'px');
      s.style.animationDelay = Math.random() * 0.08 + 's';
      host.appendChild(s);
      setTimeout(() => s.remove(), 900);
    }
  }
  function onModal(box) {
    if (!box || calm()) return;
    const starsEl = box.querySelector('.stars');
    if (box.classList.contains('result') && starsEl) {
      const art = box.querySelector('.res-art');
      if (art) art.classList.add('burst');
      box.querySelectorAll('.star.on').forEach(st => {
        const delay = parseFloat(st.style.animationDelay) || 0;
        setTimeout(() => { if (st.isConnected) sparks(st, 12); }, (delay + 0.22) * 1000);
      });
      /* Skor ve XP sayarak artar (altın zaten sayılıyor) */
      const bs = box.querySelectorAll('.res-row b');
      if (bs[0]) countUp(bs[0], 250);
      if (bs[2]) countUp(bs[2], 450);
    }
  }
  function modalWatch() {
    const host = $('modals');
    if (!host) return;
    new MutationObserver(list => {
      for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n.classList.contains('modal')) onModal(n.querySelector('.modal-box'));
    }).observe(host, { childList: true });
  }

  function init() {
    ambient();
    ecg();
    ripples();
    scoreBump();
    modalWatch();
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init);
  else init();
})(window);
