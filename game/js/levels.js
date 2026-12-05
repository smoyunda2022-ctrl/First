/* Hastane temalı bölümler: resimler basit şekil katmanlarından çizilir (x, y: -1..1, y aşağı). */
(function (root) {
  'use strict';
  const ROCK = 0x20;
  const CODE = { r: 1, o: 2, y: 3, g: 4, t: 5, b: 6, p: 7, k: 8, w: 9, n: 10, d: 11, s: 12 };
  const PALETTE = [
    null,
    { name: 'Kırmızı', hex: '#ef4444', rgb: [239, 68, 68], sym: '✖' },
    { name: 'Turuncu', hex: '#fb923c', rgb: [251, 146, 60], sym: '▲' },
    { name: 'Sarı', hex: '#facc15', rgb: [250, 204, 21], sym: '★' },
    { name: 'Yeşil', hex: '#22c55e', rgb: [34, 197, 94], sym: '●' },
    { name: 'Turkuaz', hex: '#14b8a6', rgb: [20, 184, 166], sym: '◆' },
    { name: 'Mavi', hex: '#3b82f6', rgb: [59, 130, 246], sym: '■' },
    { name: 'Mor', hex: '#a855f7', rgb: [168, 85, 247], sym: '♠' },
    { name: 'Pembe', hex: '#f472b6', rgb: [244, 114, 182], sym: '♥' },
    { name: 'Beyaz', hex: '#f1f5f9', rgb: [241, 245, 249], sym: '○' },
    { name: 'Kahve', hex: '#a16207', rgb: [161, 98, 7], sym: '♣' },
    { name: 'Lacivert', hex: '#3730a3', rgb: [55, 48, 163], sym: '▼' },
    { name: 'Ten', hex: '#fdba8c', rgb: [253, 186, 140], sym: '◇' }
  ];

  /* ---------- şekil ilkelleri ---------- */
  const C = (x, y, r, c) => ({ c, f: (a, b) => (a - x) ** 2 + (b - y) ** 2 <= r * r });
  const A = (x, y, ro, ri, c) => ({ c, f: (a, b) => { const d = (a - x) ** 2 + (b - y) ** 2; return d <= ro * ro && d >= ri * ri; } });
  const E = (x, y, rx, ry, c, rot) => {
    const co = Math.cos(rot || 0), si = Math.sin(rot || 0);
    return { c, f: (a, b) => { const u = (a - x) * co + (b - y) * si, v = -(a - x) * si + (b - y) * co; return (u / rx) ** 2 + (v / ry) ** 2 <= 1; } };
  };
  const B = (x0, y0, x1, y1, c) => ({ c, f: (a, b) => a >= x0 && a <= x1 && b >= y0 && b <= y1 });
  const RB = (x0, y0, x1, y1, r, c) => {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2 - r, hy = (y1 - y0) / 2 - r;
    return { c, f: (a, b) => { const dx = Math.max(Math.abs(a - cx) - hx, 0), dy = Math.max(Math.abs(b - cy) - hy, 0); return dx * dx + dy * dy <= r * r; } };
  };
  const L = (x0, y0, x1, y1, w, c) => {
    const dx = x1 - x0, dy = y1 - y0, l2 = dx * dx + dy * dy || 1;
    return { c, f: (a, b) => { const t = Math.max(0, Math.min(1, ((a - x0) * dx + (b - y0) * dy) / l2)); return (a - x0 - t * dx) ** 2 + (b - y0 - t * dy) ** 2 <= w * w; } };
  };
  const P = (pts, c) => ({ c, f: (a, b) => {
    let inside = false;
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const xi = pts[i], yi = pts[i + 1], xj = pts[j], yj = pts[j + 1];
      if ((yi > b) !== (yj > b) && a < (xj - xi) * (b - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  } });
  const X = (x, y, l, w, c) => ({ c, f: (a, b) => (Math.abs(a - x) < w && Math.abs(b - y) < l) || (Math.abs(b - y) < w && Math.abs(a - x) < l) });
  const H = (x, y, s, c) => ({ c, f: (a, b) => { const u = (a - x) / s * 1.15, v = -(b - y) / s * 1.15 + 0.1; return Math.pow(u * u + v * v - 1, 3) - u * u * v * v * v <= 0; } });
  const S = (x, y, ro, ri, n, c, rot) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? ri : ro, t = (rot === undefined ? -Math.PI / 2 : rot) + i * Math.PI / n;
      pts.push(x + Math.cos(t) * r, y + Math.sin(t) * r);
    }
    return P(pts, c);
  };
  const eyes = (y, g) => [C(-0.26, y, 0.075, 'd'), C(0.26, y, 0.075, 'd'), C(-0.235, y - 0.025, 0.025, 'w'), C(0.285, y - 0.025, 0.025, 'w')].concat(g ? [A(-0.26, y, 0.17, 0.135, g), A(0.26, y, 0.17, 0.135, g), B(-0.1, y - 0.02, 0.1, y + 0.02, g)] : []);
  const smile = (y) => [E(0, y, 0.2, 0.13, 'r'), B(-0.25, y - 0.15, 0.25, y, 's')];
  const coat = (c) => [P([-0.9, 1, -0.72, 0.5, -0.25, 0.32, 0.25, 0.32, 0.72, 0.5, 0.9, 1], c), P([-0.2, 0.32, 0, 0.72, 0.2, 0.32], 'b')];

  /* ---------- 40 servis x 10 resim ---------- */
  /* fon: o servisin fon renkleri (tercih sırasıyla, PALETTE indeksleri) */
  const WORLDS = [
    { id: 'poliklinik', name: 'Poliklinik', icon: '🩺', bg: ['#0f766e', '#134e4a'], desc: 'Şifa yolculuğu burada başlıyor.' },
    { id: 'acil', name: 'Acil Servis', icon: '🚑', bg: ['#b91c1c', '#7f1d1d'], desc: 'Her saniye değerli. Kilitli şişelere dikkat!' },
    { id: 'eczane', name: 'Eczane', icon: '💊', bg: ['#15803d', '#14532d'], desc: 'Gizli reçeteler ve gökkuşağı şişesi.' },
    { id: 'lab', name: 'Laboratuvar', icon: '🔬', bg: ['#6d28d9', '#3b0764'], desc: 'Kum içindeki taşlar akışı engeller.' },
    { id: 'cocuk', name: 'Pediatri', icon: '🧸', bg: ['#db2777', '#831843'], desc: 'Renk çok, bant dar. Sabır lazım.' },
    { id: 'ameliyat', name: 'Ameliyathane', icon: '⚕️', bg: ['#1d4ed8', '#1e1b4b'], desc: 'Uzman cerrahlara özel durak.' },
    { id: 'kardiyoloji', name: 'Kardiyoloji', icon: '❤️', bg: ['#be123c', '#4c0519'], desc: 'Kalp ve damar sağlığı. Kilitler çoğalıyor.', fon: [11, 7, 6, 5] },
    { id: 'dis', name: 'Diş Kliniği', icon: '🦷', bg: ['#0891b2', '#164e63'], desc: 'Gülüşler burada parlıyor. Alçılara dikkat!', fon: [5, 6, 11, 4] },
    { id: 'goz', name: 'Göz Kliniği', icon: '👁️', bg: ['#2563eb', '#172554'], desc: 'Net görmek için sabırlı ol. Dolaplar kalabalık.', fon: [6, 11, 7, 4] },
    { id: 'kbb', name: 'Kulak Burun Boğaz', icon: '👂', bg: ['#c2410c', '#431407'], desc: 'Dinle, kokla, nefes al. Dozlu şişeler geliyor.', fon: [11, 6, 4, 7] },
    { id: 'ortopedi', name: 'Ortopedi', icon: '🦴', bg: ['#475569', '#0f172a'], desc: 'Sağlam kemikler, güçlü adımlar. Paravanlar kapalı.', fon: [6, 11, 5, 7] },
    { id: 'fizik', name: 'Fizik Tedavi', icon: '🤸', bg: ['#16a34a', '#052e16'], desc: 'Adım adım iyileşme. Taşlar yolu kesiyor.', fon: [4, 5, 11, 6] },
    { id: 'radyoloji', name: 'Radyoloji', icon: '📷', bg: ['#334155', '#020617'], desc: 'İçini görmeden teşhis olmaz.', fon: [11, 6, 7, 5] },
    { id: 'kadindogum', name: 'Kadın Doğum', icon: '🤰', bg: ['#db2777', '#500724'], desc: 'Yeni hayatlara hazırlık.', fon: [8, 7, 6, 5] },
    { id: 'yenidogan', name: 'Yenidoğan', icon: '👶', bg: ['#0ea5e9', '#082f49'], desc: 'Minik hastalar, büyük özen.', fon: [6, 8, 5, 11] },
    { id: 'beslenme', name: 'Beslenme ve Diyet', icon: '🥗', bg: ['#65a30d', '#1a2e05'], desc: 'Tabağın ilacın olsun.', fon: [4, 5, 6, 11] },
    { id: 'cilt', name: 'Dermatoloji', icon: '🧴', bg: ['#ea580c', '#431407'], desc: 'Cildini güneşten koru.', fon: [5, 6, 11, 7] },
    { id: 'noroloji', name: 'Nöroloji', icon: '🧠', bg: ['#7c3aed', '#2e1065'], desc: 'Beyin ve sinirlerin dünyası.', fon: [7, 11, 6, 5] },
    { id: 'gogus', name: 'Göğüs Hastalıkları', icon: '🌬️', bg: ['#0284c7', '#0c4a6e'], desc: 'Derin nefes, temiz hava.', fon: [6, 5, 11, 4] },
    { id: 'yogunbakim', name: 'Yoğun Bakım', icon: '🛏️', bg: ['#0f766e', '#042f2e'], desc: 'Her ayrıntı hayati.', fon: [5, 11, 6, 7] },
    { id: 'kan', name: 'Kan Merkezi', icon: '🅰️', bg: ['#dc2626', '#450a0a'], desc: 'Kan ver, hayat kurtar.', fon: [11, 7, 6, 5] },
    { id: 'asi', name: 'Aşı Merkezi', icon: '💉', bg: ['#0d9488', '#134e4a'], desc: 'Aşı ol, kalkan kuşan.', fon: [5, 6, 11, 4] },
    { id: 'hijyen', name: 'Hijyen', icon: '🧼', bg: ['#06b6d4', '#083344'], desc: 'Temiz eller, sağlıklı yarınlar.', fon: [6, 5, 7, 11] },
    { id: 'spor', name: 'Spor Hekimliği', icon: '🏃', bg: ['#f59e0b', '#451a03'], desc: 'Hareket et, formda kal.', fon: [6, 11, 4, 5] },
    { id: 'ruh', name: 'Ruh Sağlığı', icon: '🧘', bg: ['#8b5cf6', '#2e1065'], desc: 'İç huzur da sağlıktır.', fon: [7, 6, 11, 5] },
    { id: 'uyku', name: 'Uyku Kliniği', icon: '😴', bg: ['#4338ca', '#1e1b4b'], desc: 'İyi uyku, güçlü beden.', fon: [11, 7, 6, 5] },
    { id: 'diyabet', name: 'Diyabet Okulu', icon: '📈', bg: ['#2563eb', '#1e3a8a'], desc: 'Şekerini tanı, dengede kal.', fon: [6, 11, 5, 4] },
    { id: 'bobrek', name: 'Böbrek ve Üroloji', icon: '💧', bg: ['#0369a1', '#082f49'], desc: 'Bol su iç, böbreklerini koru.', fon: [6, 5, 11, 7] },
    { id: 'sindirim', name: 'Sindirim Sistemi', icon: '🍎', bg: ['#ca8a04', '#422006'], desc: 'Mide ve bağırsak dostu yaşam.', fon: [4, 5, 6, 11] },
    { id: 'geriatri', name: 'Yaşlı Bakımı', icon: '👵', bg: ['#a16207', '#422006'], desc: 'Büyüklerimize şefkatle.', fon: [5, 6, 11, 7] },
    { id: 'evdebakim', name: 'Evde Bakım', icon: '🏠', bg: ['#059669', '#022c22'], desc: 'Sağlık kapına geliyor.', fon: [4, 6, 11, 5] },
    { id: 'saha', name: '112 Saha Ekibi', icon: '🚨', bg: ['#e11d48', '#4c0519'], desc: 'Dakikalarla yarış.', fon: [11, 6, 7, 5] },
    { id: 'afet', name: 'Afet ve Kurtarma', icon: '🆘', bg: ['#ea580c', '#431407'], desc: 'Hazırlıklı ol, birlikte güçlüyüz.', fon: [6, 11, 5, 7] },
    { id: 'mutfak', name: 'Hastane Mutfağı', icon: '🍲', bg: ['#d97706', '#451a03'], desc: 'Şifalı tarifler, dengeli öğünler.', fon: [5, 4, 6, 11] },
    { id: 'halk', name: 'Halk Sağlığı', icon: '🌍', bg: ['#0d9488', '#042f2e'], desc: 'Toplum sağlıklıysa hepimiz sağlıklıyız.', fon: [6, 5, 7, 11] },
    { id: 'fakulte', name: 'Tıp Fakültesi', icon: '🎓', bg: ['#1e40af', '#172554'], desc: 'Hekimler burada yetişir.', fon: [11, 6, 7, 5] },
    { id: 'anatomi', name: 'Anatomi Müzesi', icon: '🏛️', bg: ['#78350f', '#1c0a00'], desc: 'İnsan bedeninin harikaları.', fon: [11, 6, 5, 7] },
    { id: 'teknoloji', name: 'Tıbbi Teknoloji', icon: '🤖', bg: ['#0f172a', '#020617'], desc: 'Geleceğin hastanesi.', fon: [6, 5, 7, 11] },
    { id: 'park', name: 'Sağlıklı Yaşam Parkı', icon: '🌳', bg: ['#15803d', '#052e16'], desc: 'Yeşil, güneş ve hareket.', fon: [6, 4, 5, 11] },
    { id: 'bashekimlik', name: 'Başhekimlik', icon: '🏆', bg: ['#b45309', '#1c1917'], desc: 'Şifa yolculuğunun zirvesi.', fon: [11, 7, 6, 5] }
  ];

  const BASE_ARTS = [
    /* Poliklinik */
    { n: 'Sağlık Artısı', p: [C(0, 0, 0.95, 't'), X(0, 0, 0.64, 0.22, 'w')] },
    { n: 'Sağlıklı Kalp', p: [H(0, 0, 0.95, 'r'), E(-0.38, -0.3, 0.16, 0.24, 'k', 0.6)] },
    { n: 'Kapsül', p: [L(-0.52, 0.52, 0.52, -0.52, 0.38, 'r'), L(0, 0, 0.52, -0.52, 0.38, 'w'), L(0.1, -0.32, 0.42, -0.62, 0.05, 'k')] },
    { n: 'Termometre', p: [RB(-0.2, -0.95, 0.2, 0.5, 0.2, 'w'), C(0, 0.62, 0.34, 'w'), B(-0.08, -0.5, 0.08, 0.5, 'r'), C(0, 0.62, 0.24, 'r'), B(0.02, -0.75, 0.16, -0.7, 'd'), B(0.02, -0.5, 0.16, -0.45, 'd'), B(0.02, -0.25, 0.16, -0.2, 'd'), B(0.02, 0, 0.16, 0.05, 'd')] },
    { n: 'Yara Bandı', p: [L(-0.6, 0.6, 0.6, -0.6, 0.36, 'o'), L(-0.22, 0.22, 0.22, -0.22, 0.34, 'w'), C(-0.1, -0.1, 0.05, 'o'), C(0.1, 0.1, 0.05, 'o'), C(0.1, -0.1, 0.05, 'o'), C(-0.1, 0.1, 0.05, 'o')] },
    { n: 'Hemşire Kepi', p: [P([-0.9, 0.5, -0.65, -0.45, 0, -0.75, 0.65, -0.45, 0.9, 0.5], 'w'), B(-0.9, 0.35, 0.9, 0.62, 'b'), X(0, -0.14, 0.3, 0.1, 't')] },
    { n: 'Stetoskop', p: [A(0, -0.25, 0.62, 0.5, 'd'), B(-0.7, -0.95, 0.7, -0.3, 0), L(-0.56, -0.3, -0.42, -0.85, 0.06, 'd'), L(0.56, -0.3, 0.42, -0.85, 0.06, 'd'), C(-0.42, -0.88, 0.08, 'w'), C(0.42, -0.88, 0.08, 'w'), L(0, 0.37, 0, 0.5, 0.06, 'd'), C(0, 0.68, 0.26, 'b'), C(0, 0.68, 0.15, 'w')] },
    { n: 'Doktor Çantası', p: [A(0, -0.42, 0.34, 0.2, 'n'), RB(-0.9, -0.42, 0.9, 0.8, 0.14, 'n'), B(-0.9, -0.1, 0.9, 0, 'y'), X(0, 0.38, 0.3, 0.1, 'w'), C(0, -0.05, 0.09, 'y')] },
    { n: 'Şırınga', p: [L(-0.72, 0.72, 0.5, -0.5, 0.2, 'w'), L(-0.48, 0.48, 0.2, -0.2, 0.15, 'g'), L(-0.92, 0.92, -0.72, 0.72, 0.03, 'd'), L(0.34, -0.66, 0.66, -0.34, 0.06, 'b'), L(0.5, -0.5, 0.86, -0.86, 0.07, 'b'), L(0.72, -0.98, 0.98, -0.72, 0.06, 'b')] },
    { n: 'Doktor Bey', p: [...coat('w'), C(0, -0.25, 0.58, 's'), E(0, -0.68, 0.56, 0.3, 'n'), ...eyes(-0.28, 'd'), ...smile(0.0), A(0, 0.5, 0.42, 0.34, 'd'), B(-0.45, 0.3, 0.45, 0.48, 0), C(0.3, 0.86, 0.1, 'b')] },

    /* Acil Servis */
    { n: 'Ambulans', p: [RB(-0.95, -0.4, 0.3, 0.55, 0.08, 'w'), P([0.3, -0.2, 0.68, -0.2, 0.95, 0.15, 0.95, 0.55, 0.3, 0.55], 'w'), P([0.42, -0.1, 0.63, -0.1, 0.82, 0.14, 0.42, 0.14], 'b'), B(-0.95, 0.22, 0.95, 0.32, 'r'), X(-0.35, -0.08, 0.22, 0.08, 'b'), B(-0.2, -0.56, 0.08, -0.4, 'b'), C(-0.5, 0.58, 0.2, 'd'), C(0.55, 0.58, 0.2, 'd'), C(-0.5, 0.58, 0.08, 'w'), C(0.55, 0.58, 0.08, 'w')] },
    { n: 'Siren', p: [B(-0.7, 0.55, 0.7, 0.85, 'd'), P([-0.5, 0.55, -0.5, -0.1, -0.3, -0.5, 0.3, -0.5, 0.5, -0.1, 0.5, 0.55], 'r'), E(-0.2, 0, 0.09, 0.3, 'k', 0.2), L(0, -0.68, 0, -0.92, 0.05, 'y'), L(-0.55, -0.5, -0.78, -0.72, 0.05, 'y'), L(0.55, -0.5, 0.78, -0.72, 0.05, 'y'), L(-0.68, -0.05, -0.95, -0.1, 0.05, 'y'), L(0.68, -0.05, 0.95, -0.1, 0.05, 'y')] },
    { n: 'Kalp Ritmi', p: [H(0, 0, 0.95, 'r'), L(-0.9, 0, -0.35, 0, 0.05, 'w'), L(-0.35, 0, -0.2, -0.4, 0.05, 'w'), L(-0.2, -0.4, 0, 0.45, 0.05, 'w'), L(0, 0.45, 0.16, -0.15, 0.05, 'w'), L(0.16, -0.15, 0.28, 0, 0.05, 'w'), L(0.28, 0, 0.9, 0, 0.05, 'w')] },
    { n: 'Sedye', p: [RB(-0.95, -0.2, 0.95, 0.02, 0.05, 't'), E(-0.62, -0.32, 0.25, 0.14, 'w'), RB(-0.35, -0.42, 0.85, -0.18, 0.1, 'b'), L(-0.7, 0.02, 0.5, 0.6, 0.04, 'd'), L(0.7, 0.02, -0.5, 0.6, 0.04, 'd'), C(-0.55, 0.72, 0.13, 'd'), C(0.55, 0.72, 0.13, 'd'), C(-0.55, 0.72, 0.05, 'w'), C(0.55, 0.72, 0.05, 'w')] },
    { n: 'Oksijen Tüpü', p: [RB(-0.42, -0.5, 0.42, 0.95, 0.3, 'g'), B(-0.42, -0.1, 0.42, 0.02, 'w'), B(-0.14, -0.75, 0.14, -0.45, 'd'), RB(-0.3, -0.92, 0.3, -0.72, 0.06, 'w'), C(0.5, -0.82, 0.11, 'y'), L(0.2, -0.82, 0.42, -0.82, 0.04, 'd'), E(-0.22, 0.45, 0.06, 0.32, 't')] },
    { n: 'İlk Yardım', p: [A(0, -0.55, 0.3, 0.18, 'd'), RB(-0.9, -0.55, 0.9, 0.85, 0.16, 'g'), B(-0.9, -0.3, 0.9, -0.22, 't'), RB(-0.42, -0.1, 0.42, 0.72, 0.1, 'w'), X(0, 0.31, 0.3, 0.1, 'g')] },
    { n: 'Serum Askısı', p: [L(0, -0.95, 0, 0.9, 0.04, 'd'), L(-0.4, 0.9, 0.4, 0.9, 0.05, 'd'), L(-0.32, -0.88, 0.32, -0.88, 0.04, 'd'), RB(-0.62, -0.82, -0.02, -0.08, 0.16, 'w'), RB(-0.56, -0.5, -0.08, -0.14, 0.12, 't'), L(-0.32, -0.08, -0.32, 0.25, 0.03, 'b'), L(-0.32, 0.25, 0.6, 0.55, 0.03, 'b'), C(-0.32, 0.32, 0.08, 'y'), C(0.66, 0.58, 0.09, 'r')] },
    { n: 'Acil Hattı', p: [RB(-0.9, -0.9, 0.9, 0.9, 0.22, 'r'), A(-0.62, 0.62, 1.3, 1.2, 'y'), A(-0.62, 0.62, 1.05, 0.95, 'y'), A(-0.62, 0.62, 0.8, 0.7, 'y'), B(-0.9, -0.9, -0.62, 0.9, 'r'), B(-0.9, 0.62, 0.9, 0.9, 'r'), L(-0.5, -0.34, 0.34, 0.5, 0.11, 'w'), E(-0.5, -0.26, 0.17, 0.3, 'w', 0.5), E(0.26, 0.5, 0.3, 0.17, 'w', 0.5)] },
    { n: 'Ambulans Helikopteri', p: [B(-0.95, -0.72, 0.95, -0.65, 'd'), B(-0.04, -0.68, 0.04, -0.42, 'd'), E(-0.2, 0, 0.62, 0.45, 'w'), L(0.3, -0.08, 0.92, -0.2, 0.09, 'r'), S(0.92, -0.2, 0.2, 0.05, 4, 'd', 0.4), E(-0.5, -0.08, 0.2, 0.2, 'b'), X(0, 0, 0.2, 0.07, 'g'), L(-0.55, 0.62, 0.3, 0.62, 0.04, 'd'), L(-0.35, 0.42, -0.4, 0.62, 0.03, 'd'), L(0.1, 0.42, 0.15, 0.62, 0.03, 'd')] },
    { n: 'Hemşire Hanım', p: [C(0, -0.08, 0.72, 'n'), B(-0.72, -0.08, 0.72, 0.55, 'n'), ...coat('b'), C(0, -0.22, 0.55, 's'), E(0, -0.62, 0.52, 0.22, 'n'), P([-0.5, -0.62, -0.38, -0.98, 0.38, -0.98, 0.5, -0.62], 'w'), X(0, -0.8, 0.12, 0.045, 't'), ...eyes(-0.24), E(-0.38, -0.05, 0.1, 0.06, 'k'), E(0.38, -0.05, 0.1, 0.06, 'k'), ...smile(0.03)] },

    /* Eczane */
    { n: 'İlaç Şişesi', p: [RB(-0.55, -0.45, 0.55, 0.95, 0.14, 'o'), RB(-0.62, -0.92, 0.62, -0.52, 0.08, 'w'), RB(-0.55, -0.1, 0.55, 0.55, 0.02, 'w'), X(0, 0.22, 0.22, 0.08, 'g')] },
    { n: 'Hap Kutusu', p: [RB(-0.92, -0.72, 0.92, 0.72, 0.12, 'b'), ...[-0.56, 0, 0.56].flatMap(x => [C(x, -0.3, 0.22, 'w'), C(x, 0.3, 0.22, 'w'), L(x - 0.1, -0.3, x + 0.1, -0.3, 0.02, 'd'), L(x - 0.1, 0.3, x + 0.1, 0.3, 0.02, 'd')]), C(0.56, 0.3, 0.22, 'd')] },
    { n: 'Şurup', p: [P([-0.2, -0.55, 0.2, -0.55, 0.52, -0.22, 0.52, 0.95, -0.52, 0.95, -0.52, -0.22], 'n'), B(-0.22, -0.95, 0.22, -0.55, 'w'), B(-0.52, 0.05, 0.52, 0.6, 'y'), H(0, 0.33, 0.22, 'r')] },
    { n: 'Havan', p: [L(0.1, -0.1, 0.72, -0.88, 0.1, 'n'), P([-0.82, -0.08, 0.82, -0.08, 0.58, 0.55, -0.58, 0.55], 'w'), B(-0.9, -0.16, 0.9, -0.06, 't'), B(-0.45, 0.55, 0.45, 0.68, 'w'), RB(-0.62, 0.68, 0.62, 0.86, 0.05, 't'), X(0, 0.22, 0.2, 0.07, 'g')] },
    { n: 'Yılanlı Asa', p: [L(0, -0.95, 0, 0.95, 0.08, 'n'), ...[0, 1, 2, 3].map(i => E(0, -0.42 + i * 0.36, 0.42, 0.1, 'g', i % 2 ? -0.45 : 0.45)), C(0.3, -0.72, 0.14, 'g'), L(-0.32, -0.56, 0.24, -0.7, 0.07, 'g'), C(0.36, -0.75, 0.03, 'd'), L(0.44, -0.72, 0.58, -0.7, 0.02, 'r')] },
    { n: 'Tablet', p: [C(-0.25, -0.15, 0.68, 'k'), C(-0.25, -0.15, 0.56, 'w'), B(-0.8, -0.19, 0.3, -0.11, 'k'), E(0.45, 0.48, 0.45, 0.32, 'b', -0.6), L(0.15, 0.68, 0.72, 0.28, 0.025, 'w')] },
    { n: 'Merhem', p: [P([-0.72, -0.62, 0.72, -0.62, 0.42, 0.62, -0.42, 0.62], 't'), B(-0.72, -0.72, 0.72, -0.6, 'w'), B(-0.22, 0.62, 0.22, 0.92, 'w'), RB(-0.38, -0.34, 0.38, 0.28, 0.08, 'w'), X(0, -0.03, 0.2, 0.07, 'g')] },
    { n: 'C Vitamini', p: [C(0, 0.08, 0.84, 'o'), A(0, 0.08, 0.84, 0.72, 'y'), ...[0, 1, 2, 3, 4, 5].map(i => L(0, 0.08, Math.cos(i * Math.PI / 3) * 0.66, 0.08 + Math.sin(i * Math.PI / 3) * 0.66, 0.025, 'y')), E(0.32, -0.82, 0.3, 0.13, 'g', -0.4), L(0, -0.74, 0.05, -0.92, 0.04, 'n')] },
    { n: 'Göz Damlası', p: [P([0, -0.96, 0.52, 0.12, 0.3, 0.62, -0.3, 0.62, -0.52, 0.12], 'b'), C(0, 0.3, 0.55, 'b'), E(-0.22, 0.28, 0.1, 0.22, 't', 0.2), X(0.08, 0.3, 0.2, 0.07, 'w')] },
    { n: 'Eczacı', p: [...coat('w'), C(0, -0.25, 0.58, 's'), E(0, -0.7, 0.58, 0.28, 'd'), ...eyes(-0.28, 'g'), ...smile(0.02), X(-0.48, 0.72, 0.13, 0.05, 'g')] },

    /* Laboratuvar */
    { n: 'Mikroskop', p: [RB(-0.75, 0.72, 0.75, 0.92, 0.05, 'd'), A(0.08, 0.1, 0.62, 0.48, 'b'), B(-0.7, -0.5, 0.08, 0.72, 0), L(-0.42, -0.72, -0.08, 0.05, 0.14, 'w'), L(-0.5, -0.92, -0.42, -0.72, 0.1, 'd'), L(-0.08, 0.05, -0.02, 0.2, 0.07, 'd'), B(-0.5, 0.28, 0.25, 0.36, 'd'), B(-0.14, 0.36, 0.1, 0.72, 'b'), C(-0.46, 0.22, 0.05, 'y')] },
    { n: 'Erlen', p: [B(-0.2, -0.92, 0.2, -0.3, 'w'), P([-0.2, -0.32, 0.2, -0.32, 0.78, 0.9, -0.78, 0.9], 'w'), P([-0.42, 0.18, 0.42, 0.18, 0.7, 0.82, -0.7, 0.82], 'p'), C(-0.18, 0.5, 0.09, 'k'), C(0.2, 0.62, 0.06, 'k'), C(0.1, 0.35, 0.05, 'k'), B(-0.28, -0.98, 0.28, -0.88, 'd')] },
    { n: 'Deney Tüpleri', p: [...[-0.56, 0, 0.56].flatMap((x, i) => [RB(x - 0.2, -0.75, x + 0.2, 0.9, 0.19, 'w'), RB(x - 0.15, -0.1 - i * 0.16, x + 0.15, 0.84, 0.14, ['g', 'y', 'r'][i])]), B(-0.95, -0.42, 0.95, -0.32, 'n'), B(-0.95, 0.38, 0.95, 0.48, 'n')] },
    { n: 'DNA Sarmalı', p: Array.from({ length: 24 }, (_, i) => { const y = -0.92 + i * 0.08, x = Math.sin(i * 0.56) * 0.5; return [C(x, y, 0.09, 'b'), C(-x, y, 0.09, 'r')].concat(i % 3 === 0 ? [L(-x, y, x, y, 0.03, i % 2 ? 'y' : 'g')] : []); }).flat() },
    { n: 'Hücre', p: [E(0, 0, 0.95, 0.78, 'k'), E(0, 0, 0.86, 0.69, 'y'), C(0.1, -0.05, 0.3, 'p'), C(0.05, -0.08, 0.12, 'd'), E(-0.52, 0.2, 0.17, 0.08, 'o', 0.4), E(0.52, 0.25, 0.15, 0.07, 'o', -0.5), E(-0.35, -0.38, 0.15, 0.07, 'g', -0.3), C(0.45, -0.35, 0.07, 'g'), C(-0.2, 0.45, 0.06, 'r')] },
    { n: 'Virüs Avı', p: [...Array.from({ length: 12 }, (_, i) => { const t = i * Math.PI / 6; return [L(0, 0, Math.cos(t) * 0.84, Math.sin(t) * 0.84, 0.035, 'g'), C(Math.cos(t) * 0.86, Math.sin(t) * 0.86, 0.09, 'r')]; }).flat(), C(0, 0, 0.62, 'g'), C(-0.2, -0.18, 0.1, 'y'), C(0.25, 0.12, 0.13, 'y'), C(-0.12, 0.3, 0.07, 'y')] },
    { n: 'Bakteri', p: [L(-0.5, -0.1, 0.5, 0.1, 0.34, 't'), L(-0.5, -0.1, 0.5, 0.1, 0.25, 'g'), ...[-0.42, 0, 0.42].map((x, i) => C(x, x * 0.2, 0.09, 'y')), ...[-0.5, -0.17, 0.17, 0.5].flatMap(x => [L(x, x * 0.2 - 0.3, x - 0.12, x * 0.2 - 0.7, 0.025, 't'), L(x, x * 0.2 + 0.3, x + 0.12, x * 0.2 + 0.7, 0.025, 't')])] },
    { n: 'Kan Damlası', p: [P([0, -0.96, 0.55, 0.05, -0.55, 0.05], 'r'), C(0, 0.28, 0.66, 'r'), E(-0.3, 0.22, 0.09, 0.26, 'k', 0.3), C(0.14, 0.42, 0.14, 'o'), C(0.28, 0.1, 0.09, 'o')] },
    { n: 'Petri Kabı', p: [C(0, 0, 0.95, 'w'), C(0, 0, 0.84, 'y'), C(-0.32, -0.3, 0.2, 'g'), C(0.34, -0.2, 0.15, 'p'), C(0.1, 0.38, 0.24, 'r'), C(-0.45, 0.32, 0.1, 'b'), C(0.5, 0.35, 0.08, 'g'), C(0.02, -0.52, 0.08, 'r')] },
    { n: 'Laborant', p: [...coat('t'), C(0, -0.25, 0.58, 's'), E(0, -0.68, 0.56, 0.28, 'o'), ...eyes(-0.28, 'b'), ...smile(0.04), RB(-0.62, 0.6, -0.32, 0.86, 0.04, 'w'), B(-0.52, 0.5, -0.42, 0.62, 'p')] },

    /* Çocuk Servisi */
    { n: 'Oyuncak Ayı', p: [C(-0.56, -0.62, 0.26, 'n'), C(0.56, -0.62, 0.26, 'n'), C(-0.56, -0.62, 0.13, 'k'), C(0.56, -0.62, 0.13, 'k'), C(0, -0.22, 0.68, 'n'), E(0, 0.05, 0.3, 0.24, 'y'), C(0, -0.05, 0.09, 'd'), C(-0.26, -0.34, 0.08, 'd'), C(0.26, -0.34, 0.08, 'd'), E(0, 0.75, 0.55, 0.26, 'n'), H(0.3, 0.72, 0.16, 'r')] },
    { n: 'Biberon', p: [P([-0.1, -0.95, 0.1, -0.95, 0.2, -0.56, -0.2, -0.56], 'y'), RB(-0.42, -0.56, 0.42, -0.36, 0.05, 'k'), RB(-0.42, -0.36, 0.42, 0.95, 0.14, 'w'), RB(-0.36, 0, 0.36, 0.89, 0.1, 'y'), ...[0.2, 0.42, 0.64].map(y => B(0.12, y, 0.36, y + 0.04, 'k'))] },
    { n: 'Emzik', p: [A(0, 0.5, 0.36, 0.24, 'b'), E(0, 0.05, 0.72, 0.2, 'k'), C(0, 0.05, 0.16, 'w'), E(0, -0.45, 0.25, 0.42, 'y')] },
    { n: 'Şifa Balonu', p: [E(0, -0.25, 0.68, 0.72, 'r'), P([-0.1, 0.48, 0.1, 0.48, 0, 0.6], 'r'), L(0, 0.6, -0.1, 0.95, 0.02, 'd'), E(-0.3, -0.5, 0.13, 0.22, 'k', 0.5), H(0, -0.2, 0.3, 'w')] },
    { n: 'Mutlu Diş', p: [P([-0.68, -0.55, -0.3, -0.82, 0, -0.68, 0.3, -0.82, 0.68, -0.55, 0.62, 0.1, 0.42, 0.9, 0.2, 0.9, 0, 0.35, -0.2, 0.9, -0.42, 0.9, -0.62, 0.1], 'w'), C(-0.25, -0.25, 0.08, 'd'), C(0.25, -0.25, 0.08, 'd'), E(0, 0.02, 0.2, 0.13, 'r'), B(-0.24, -0.13, 0.24, 0.02, 'w'), E(-0.42, -0.04, 0.09, 0.05, 'k'), E(0.42, -0.04, 0.09, 0.05, 'k')] },
    { n: 'Günde Bir Elma', p: [C(-0.32, 0.15, 0.62, 'r'), C(0.32, 0.15, 0.62, 'r'), E(0, 0.55, 0.5, 0.38, 'r'), L(0, -0.4, 0.08, -0.82, 0.05, 'n'), E(0.36, -0.68, 0.3, 0.14, 'g', -0.4), E(-0.45, -0.05, 0.11, 0.2, 'k', 0.4)] },
    { n: 'Pamuk Tavşan', p: [E(-0.3, -0.58, 0.16, 0.42, 'w', -0.15), E(0.3, -0.58, 0.16, 0.42, 'w', 0.15), E(-0.3, -0.58, 0.07, 0.3, 'k', -0.15), E(0.3, -0.58, 0.07, 0.3, 'k', 0.15), C(0, 0.1, 0.56, 'w'), E(0, 0.86, 0.4, 0.14, 'b'), C(-0.22, 0, 0.07, 'd'), C(0.22, 0, 0.07, 'd'), P([-0.07, 0.17, 0.07, 0.17, 0, 0.26], 'k'), E(-0.38, 0.22, 0.1, 0.06, 'k'), E(0.38, 0.22, 0.1, 0.06, 'k')] },
    { n: 'Cesaret Yıldızı', p: [S(0, 0.04, 0.98, 0.44, 5, 'y'), S(0, 0.04, 0.6, 0.27, 5, 'o'), X(0, 0.04, 0.2, 0.07, 'w')] },
    { n: 'Gökkuşağı', p: [A(0, 0.72, 0.98, 0.84, 'r'), A(0, 0.72, 0.84, 0.7, 'o'), A(0, 0.72, 0.7, 0.56, 'y'), A(0, 0.72, 0.56, 0.42, 'g'), A(0, 0.72, 0.42, 0.28, 'b'), B(-1, 0.72, 1, 1, 0), E(-0.7, 0.68, 0.32, 0.18, 'w'), E(0.7, 0.68, 0.32, 0.18, 'w'), S(0, -0.6, 0.2, 0.09, 5, 'y')] },
    { n: 'Çocuk Doktoru', p: [...coat('k'), C(0, -0.25, 0.58, 's'), E(0, -0.68, 0.56, 0.26, 'd'), C(-0.5, -0.45, 0.17, 'd'), C(0.5, -0.45, 0.17, 'd'), ...eyes(-0.28), ...smile(0.04), A(0.0, -0.78, 0.17, 0.09, 'y'), C(0.38, 0.72, 0.13, 'y')] },

    /* Ameliyathane */
    { n: 'Ameliyat Lambası', p: [L(0, -0.95, 0, -0.55, 0.05, 'd'), E(0, -0.28, 0.9, 0.3, 'w'), ...[-0.56, -0.19, 0.19, 0.56].map(x => C(x, -0.25, 0.14, 'y')), P([-0.65, 0, 0.65, 0, 0.92, 0.95, -0.92, 0.95], 'y'), P([-0.38, 0, 0.38, 0, 0.5, 0.95, -0.5, 0.95], 'w')] },
    { n: 'Neşter', p: [L(-0.8, 0.8, 0.05, -0.05, 0.1, 'd'), L(-0.65, 0.65, -0.15, 0.15, 0.03, 'w'), P([0, -0.14, 0.14, 0, 0.85, -0.9], 'w'), P([0.14, 0, 0.3, -0.04, 0.85, -0.9], 't')] },
    { n: 'Cerrahi Maske', p: [RB(-0.72, -0.42, 0.72, 0.5, 0.2, 't'), B(-0.72, -0.14, 0.72, -0.1, 'w'), B(-0.72, 0.08, 0.72, 0.12, 'w'), B(-0.72, 0.3, 0.72, 0.34, 'w'), A(-0.85, 0.05, 0.3, 0.22, 'w'), A(0.85, 0.05, 0.3, 0.22, 'w'), B(-0.72, -0.5, 0.72, 0.58, 't'), B(-0.72, -0.14, 0.72, -0.1, 'w'), B(-0.72, 0.08, 0.72, 0.12, 'w'), B(-0.72, 0.3, 0.72, 0.34, 'w')] },
    { n: 'Cerrahi Eldiven', p: [RB(-0.48, -0.1, 0.48, 0.72, 0.2, 'b'), ...[-0.36, -0.12, 0.12, 0.36].map((x, i) => L(x, -0.1, x, -0.62 - (i === 1 || i === 2 ? 0.2 : 0), 0.11, 'b')), L(-0.42, 0.3, -0.82, -0.05, 0.12, 'b'), B(-0.4, 0.72, 0.4, 0.95, 't')] },
    { n: 'Beyin', p: [E(-0.34, -0.1, 0.56, 0.68, 'k'), E(0.34, -0.1, 0.56, 0.68, 'k'), ...[[-0.5, -0.35], [-0.2, -0.5], [-0.55, 0.1], [-0.25, 0.25], [0.5, -0.35], [0.2, -0.5], [0.55, 0.1], [0.25, 0.25]].map(([x, y]) => A(x, y, 0.2, 0.16, 'r')), B(-0.025, -0.78, 0.025, 0.5, 'r'), L(0.1, 0.5, 0.18, 0.92, 0.1, 'o')] },
    { n: 'Akciğerler', p: [L(0, -0.92, 0, -0.3, 0.09, 'w'), L(0, -0.3, -0.3, -0.05, 0.05, 'w'), L(0, -0.3, 0.3, -0.05, 0.05, 'w'), P([-0.15, -0.35, -0.2, 0.7, -0.75, 0.85, -0.92, 0.3, -0.62, -0.5], 'k'), P([0.15, -0.35, 0.2, 0.7, 0.75, 0.85, 0.92, 0.3, 0.62, -0.5], 'k'), L(-0.2, -0.05, -0.55, 0.4, 0.03, 'r'), L(-0.32, 0.12, -0.3, 0.55, 0.03, 'r'), L(0.2, -0.05, 0.55, 0.4, 0.03, 'r'), L(0.32, 0.12, 0.3, 0.55, 0.03, 'r')] },
    { n: 'Sağlam Kemik', p: [L(-0.55, 0.55, 0.55, -0.55, 0.17, 'w'), C(-0.76, 0.5, 0.22, 'w'), C(-0.5, 0.76, 0.22, 'w'), C(0.76, -0.5, 0.22, 'w'), C(0.5, -0.76, 0.22, 'w'), L(-0.3, 0.3, 0.3, -0.3, 0.05, 'y')] },
    { n: 'Göz Muayenesi', p: [E(0, 0, 0.96, 0.58, 'w'), C(0, 0, 0.48, 'b'), C(0, 0, 0.36, 't'), C(0, 0, 0.2, 'd'), C(-0.13, -0.14, 0.08, 'w'), L(-0.82, -0.22, -0.52, -0.42, 0.015, 'r'), L(0.82, 0.2, 0.55, 0.38, 0.015, 'r')] },
    { n: 'Anatomik Kalp', p: [L(-0.12, -0.45, -0.25, -0.92, 0.13, 'b'), L(0.18, -0.45, 0.42, -0.86, 0.13, 'r'), L(0.2, -0.75, 0.72, -0.72, 0.08, 'r'), E(-0.42, -0.2, 0.36, 0.34, 'b'), E(0.38, -0.2, 0.38, 0.36, 'r'), P([-0.74, -0.1, 0.74, -0.1, 0.42, 0.42, 0.05, 0.95, -0.42, 0.42], 'r'), P([-0.74, -0.1, -0.05, -0.1, 0.05, 0.95, -0.42, 0.42], 'k'), L(-0.1, -0.15, 0.08, 0.72, 0.025, 'y'), L(0.05, 0.1, 0.45, 0.2, 0.02, 'y')] },
    { n: 'Başhekim', p: [...coat('g'), C(0, -0.25, 0.58, 's'), P([-0.6, -0.42, -0.5, -0.95, 0.5, -0.95, 0.6, -0.42], 'g'), ...eyes(-0.22, 'd'), RB(-0.46, -0.05, 0.46, 0.34, 0.12, 'w'), B(-0.46, 0.08, 0.46, 0.1, 'b'), C(0.35, -0.72, 0.13, 'y'), X(-0.42, 0.75, 0.13, 0.05, 'w')] }
  ];

  /* Resim paketleri (js/arts-a.js ... arts-d.js): her paket, aynı şekil ilkelleriyle bir servis grubunun
     resimlerini döndürür. Paketler sabit sıradan başlar; eksik kalan yerler geçici resimle doldurulur. */
  const SHAPES = { C, A, E, B, RB, L, P, X, H, S, eyes, smile, coat };
  const PACKS = [{ key: 'a', at: 60, count: 90 }, { key: 'b', at: 150, count: 90 }, { key: 'c', at: 240, count: 80 }, { key: 'd', at: 320, count: 80 }];
  function loadPack(key) {
    const reg = root.KumArtPacks || {};
    if (reg[key]) return reg[key];
    if (typeof require === 'function') { try { return require('./arts-' + key + '.js'); } catch (e) { return null; } }
    return null;
  }
  const ARTS = BASE_ARTS.slice();
  for (const pk of PACKS) {
    const fn = loadPack(pk.key);
    let list = [];
    try { list = fn ? fn(SHAPES) || [] : []; } catch (e) { list = []; }
    for (let k = 0; k < pk.count; k++) {
      ARTS[pk.at + k] = list[k] && list[k].p ? list[k] : { n: 'Yeni Hasta ' + (pk.at + k + 1), p: [C(0, 0, 0.9, 't'), X(0, 0, 0.6, 0.2, 'w')], placeholder: true };
    }
  }

  /* Şekil katmanlarını N x N ızgaraya boyar */
  function rasterArt(index, N) {
    const art = ARTS[index % ARTS.length], cells = new Uint8Array(N * N);
    for (let r = 0; r < N; r++) {
      const y = (r + 0.5) / N * 2 - 1;
      for (let c = 0; c < N; c++) {
        const x = (c + 0.5) / N * 2 - 1;
        let v = 0;
        for (const p of art.p) if (p.f(x, y)) v = p.c === 0 ? 0 : CODE[p.c];
        cells[r * N + c] = v;
      }
    }
    return cells;
  }

  /* Fon: resmin boş kalan yerleri iki renkli kumla (üstte duvar, altta zemin) doldurulur.
     Böylece monitörün tamamı kumdur, resim baştan bütün durur ve ancak kum azaldıkça bozulur.
     Fon renkleri resimde olmayan renklerden seçilir; her serviste sıra farklıdır. */
  /* Her servisin uyumlu fon renkleri (tercih sırasıyla); resimde kullanılan renk atlanır */
  const FON = [
    [11, 6, 5, 7, 4],   /* Poliklinik: lacivert-mavi */
    [11, 7, 6, 5, 10],  /* Acil: lacivert-mor */
    [4, 5, 11, 6, 10],  /* Eczane: yeşil-turkuaz */
    [7, 11, 6, 5, 4],   /* Laboratuvar: mor-lacivert */
    [8, 7, 6, 5, 11],   /* Çocuk: pembe-mor */
    [5, 6, 11, 4, 7]    /* Ameliyathane: cerrahi turkuaz-mavi */
  ];
  const FON_ALL = [11, 6, 7, 5, 4, 10, 8, 2, 12, 3, 1, 9];
  function fonColors(cells, artIndex) {
    const used = new Set(cells);
    const w = Math.floor(artIndex / 10) % WORLDS.length;
    const order = (WORLDS[w].fon || FON[w % 6]).concat(FON_ALL);
    const free = order.filter((c, i) => !used.has(c) && order.indexOf(c) === i);
    const top = free[0] || order[0], bottom = free[1] || order.find(c => c !== top);
    return [top, bottom];
  }
  function fillBackground(cells, N, artIndex) {
    /* Duvar: ana renk üzerinde ince dikey çizgiler. Zemin: hastane karosu gibi dama deseni.
       Her yatay şeritte iki renk birden bulunur, böylece alt bölüm tek renge kilitlenmez. */
    const [a, b] = fonColors(cells, artIndex);
    const floor = Math.round(N * 0.8), tile = Math.max(4, Math.round(N / 8));
    const period = Math.max(6, Math.round(N / 6)), stripe = Math.max(2, Math.round(N / 42));
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const i = r * N + c;
        if (cells[i]) continue;
        if (r >= floor) cells[i] = (Math.floor(c / tile) + Math.floor((r - floor) / tile)) % 2 ? a : b;
        else cells[i] = (c + Math.floor(period / 2)) % period < stripe ? b : a;
      }
    }
  }

  function addRocks(cells, N, count, rnd) {
    for (let k = 0; k < count; k++) {
      const row = Math.floor(N * (0.3 + 0.45 * rnd())), len = Math.floor(N * (0.16 + 0.14 * rnd()));
      const start = Math.floor(rnd() * (N - len)), h = Math.max(2, Math.round(N * 0.035));
      for (let r = row; r < Math.min(N, row + h); r++) {
        for (let c = start; c < start + len; c++) cells[r * N + c] = ROCK | (k % 4);
      }
    }
  }

  function seededRnd(seed) {
    let s = (seed >>> 0) || 1;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  /* d: 0 (kolay) .. 1 (çok zor) */
  function makeDef(artIndex, d, opts) {
    opts = opts || {};
    const raw = 84 + Math.round(d * 18) * 2;
    const N = raw % 2 ? raw + 1 : raw;
    const seed = opts.seed || (1000 + artIndex * 37);
    const cells = rasterArt(artIndex, N);
    let artSand = 0;
    for (let i = 0; i < cells.length; i++) if (cells[i]) artSand++;
    if (opts.fon !== false) fillBackground(cells, N, artIndex);
    const rnd = seededRnd(seed ^ 0x5bd1e995);
    if (opts.rocks) addRocks(cells, N, opts.rocks, rnd);
    let sand = 0;
    for (let i = 0; i < cells.length; i++) if (cells[i] && !(cells[i] & ROCK)) sand++;
    return {
      artIndex, name: ARTS[artIndex % ARTS.length].n, N, cells, seed,
      /* Fonla artan kum, daha hızlı toplanır: bölüm süresi uzamaz */
      rateK: Math.min(2.6, Math.max(1, sand / Math.max(1, artSand))),
      full: opts.fon !== false,
      /* Fon iki renk daha getirdiği için bantta bir yer fazladan bulunur */
      belt: opts.belt || Math.max(3, Math.round(5.6 - d * 2.6)) + (opts.fon !== false ? 1 : 0),
      reach: 26 - 16 * d,
      unit: Math.max(60, sand / (11 + d * 19)),
      chaos: 0.1 + 0.5 * d,
      trap: Math.max(0, Math.min(0.85, (d - 0.15) * 1.25)),
      boardW: 5,
      locks: opts.locks || 0,
      casts: opts.casts || 0,
      cabinets: opts.cabinets || 0,
      doses: opts.doses || 0,
      curtains: opts.curtains || 0,
      gates: opts.gates || 0,
      walls: opts.walls === undefined ? 0 : opts.walls,
      hidden: opts.hidden || 0,
      frozen: opts.frozen || 0,
      wild: opts.wild || 0,
      wildCap: Math.round(sand * 0.06),
      /* Fonla kum ikiye katlandı; altın kum oranı yarıya inerek gelir aynı kalır */
      gemRate: opts.gemRate === undefined ? (opts.fon !== false ? 0.002 : 0.004) : opts.gemRate,
      par: opts.par || Math.round(sand / 75 + 25),
      d
    };
  }

  const PER_WORLD = 10, LEVEL_COUNT = WORLDS.length * PER_WORLD;

  function buildLevel(idx, table) {
    const w = Math.floor(idx / PER_WORLD), i = idx % PER_WORLD;
    const boss = i === PER_WORLD - 1;
    const hard = idx >= 4 && (i === 4 || i === 7);
    /* Ritim: zor bölümlerden sonra nefes aldıran daha kolay bölümler gelir */
    const relief = i === 5 || i === 8 ? -0.05 : 0;
    const tuned = (table || root.KumLevelTable || [])[idx] || {};
    const bonus = boss ? 0.12 : hard ? 0.08 : relief;
    const clamp = v => Math.max(0, Math.min(1, v));
    let d, opts;
    if (w < 6) {
      /* İlk 60 bölüm: ayarlanmış eski düzen aynen korunur */
      d = clamp((w + i / PER_WORLD) / 6 + bonus + (tuned.dx || 0));
      opts = {
        locks: idx >= 5 ? 1 + Math.floor(idx / 15) : 0,
        casts: idx >= 7 ? 1 + Math.floor(idx / 20) : 0,
        cabinets: idx >= 12 ? 1 + Math.floor((idx - 12) / 20) : 0,
        doses: idx >= 25 ? 1 + Math.floor((idx - 25) / 15) : 0,
        curtains: idx >= 35 ? 1 + Math.floor((idx - 35) / 15) : 0,
        gates: idx >= 18 && i % 3 === 1 ? 1 : 0,
        walls: w >= 1 ? 0.06 + 0.03 * w + 0.01 * i : 0,
        frozen: w >= 1 ? 0.06 + 0.03 * w : 0,
        hidden: w >= 2 ? 0.1 + 0.04 * (w - 2) : 0,
        wild: w >= 2 && i % 3 === 2 ? 1 : 0,
        rocks: w >= 3 ? 1 + Math.floor((w - 3) * 0.8 + i / 5) : 0
      };
    } else {
      /* Uzun yol (61-400): zorluk beş servislik dalgalarla gelir, taban yavaşça yükselir.
         Her serviste bir engel öne çıkar, böylece servisler birbirine benzemez. */
      const wave = ((w - 6) % 5) / 4, age = Math.min(1, (w - 6) / 24), prof = (w - 6) % 6;
      const more = k => (prof === k ? 2 : 0), grow = Math.round(age);
      d = clamp(0.56 + 0.12 * age + 0.16 * wave + 0.12 * i / PER_WORLD + bonus + (tuned.dx || 0));
      opts = {
        locks: 2 + more(0) + grow,
        casts: 1 + more(1) + grow,
        cabinets: 1 + more(2),
        doses: 1 + more(3) + grow,
        curtains: 1 + more(4),
        gates: i % 3 === 1 ? 1 : 0,
        walls: 0.16 + 0.06 * wave + 0.01 * i,
        frozen: 0.14 + 0.06 * age,
        hidden: 0.14 + 0.06 * age + (prof === 5 ? 0.06 : 0),
        wild: i % 3 === 2 ? 1 : 0,
        rocks: 1 + Math.floor(i / 4) + (prof === 5 ? 2 : 0)
      };
    }
    const def = makeDef(idx, d, Object.assign(opts, { seed: tuned.seed, par: tuned.par, belt: tuned.belt }));
    def.index = idx; def.world = w; def.inWorld = i; def.boss = boss; def.hard = hard;
    /* 81. bölümden itibaren Acil Vaka (bonus şişe), 161'den itibaren Kelepçe (birlikte çıkan şişeler) */
    def.urgent = w >= 8 && i % 3 !== 1 ? 1 : 0;
    def.links = w >= 16 ? (i % 2 === 0 ? 1 : 0) + (w >= 26 ? 1 : 0) : 0;
    /* Yeni oyuncu öğrenirken yıldız kaçırmasın */
    if (idx < 3) def.par += 20;
    return def;
  }

  const api = { WORLDS, ARTS, PALETTE, PER_WORLD, LEVEL_COUNT, rasterArt, makeDef, buildLevel, seededRnd };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KumLevels = api;
})(typeof window !== 'undefined' ? window : globalThis);
