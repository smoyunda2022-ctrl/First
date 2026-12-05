/* Hesaplar, ekonomi, yükseltmeler, görevler, başarımlar. Tüm veriler cihazda saklanır. */
(function (root) {
  'use strict';
  const KEY = 'kum-ustasi.v1';

  const AVATARS = ['👩‍⚕️', '👨‍⚕️', '🧑‍⚕️', '👩‍🔬', '👨‍🔬', '🧑‍🔬', '🦸‍♀️', '🦸‍♂️', '🧸', '🐱', '🐶', '🦉'];

  const RANKS = [
    { xp: 0, name: 'Stajyer' }, { xp: 300, name: 'İntörn' }, { xp: 800, name: 'Asistan' },
    { xp: 1600, name: 'Başasistan' }, { xp: 3000, name: 'Uzman' }, { xp: 5000, name: 'Başuzman' },
    { xp: 8000, name: 'Doçent' }, { xp: 12000, name: 'Profesör' }, { xp: 18000, name: 'Başhekim' },
    { xp: 26000, name: 'Klinik Şefi' }, { xp: 36000, name: 'Dekan' }, { xp: 48000, name: 'Rektör' },
    { xp: 60000, name: 'Sağlık Elçisi' }, { xp: 72000, name: 'Şifa Ustası' }
  ];

  const BOOSTERS = {
    /* Fiyatlar gerçek kurtarma gücüne göre: en çok işe yarayan en pahalı */
    undo: { name: 'Geri Al', icon: '↩️', price: 60, desc: 'Son gönderdiğin şişeyi panoya geri koyar.' },
    evict: { name: 'Taburcu', icon: '🚪', price: 150, unlock: 3, desc: 'Banttaki istediğin şişeye dokun, panoya dönsün. Seçerken oyun durur.' },
    magnet: { name: 'Mıknatıs', icon: '🧲', price: 200, unlock: 7, desc: 'Takılan şişeyi resmin her yerinden çekerek tamamen doldurur.' },
    shuffle: { name: 'Triaj', icon: '🔀', price: 80, unlock: 9, desc: 'Panoyu yeniden dizer, işe yarayan şişeleri öne alır.' },
    bomb: { name: 'Şok Cihazı', icon: '⚡', price: 150, unlock: 14, desc: 'Dokunduğun yerdeki kumu ve taşları temizler, gömülü renkleri açar.' },
    slot: { name: 'Ek Yer', icon: '➕', price: 220, unlock: 19, desc: 'Banda bu bölümlük bir şişe yeri daha ekler.' }
  };

  /* Eski 3 kademeli servis adları (yalnızca eski kayıtları çevirmek için) */
  const WARD_TIERS = ['Onarıldı', 'Donatıldı', 'Uzman Servis'];
  /* Ekipman kataloğu: tarayıcıda hospital.js, Node'da require ile gelir */
  let equipCache = null;
  function EQUIP() {
    if (equipCache) return equipCache;
    if (root.KumHospital) equipCache = root.KumHospital.WARD_EQUIP;
    else if (typeof require !== 'undefined') { try { equipCache = require('./hospital.js').WARD_EQUIP; } catch (e) { equipCache = null; } }
    return equipCache || [];
  }
  /* Servis bilgisi (ad, simge, açıldığı bölüm); eski kataloglarda yoksa 10 bölümde bir açılır */
  function WARD_META(w) {
    const h = root.KumHospital || (typeof require !== 'undefined' ? (() => { try { return require('./hospital.js'); } catch (e) { return {}; } })() : {});
    return (h.WARDS || [])[w] || { name: 'Servis ' + (w + 1), icon: '⚕️', openAt: w * 10 };
  }
  const MAX_REVIVES = 2;
  const STREAK_REWARDS = { 3: 60, 5: 120, 10: 300, 15: 450, 20: 700 };

  const UPGRADES = {
    rate: { name: 'Hızlı Damla', icon: '💧', base: 150, max: 5, desc: 'Şişeler kumu %12 daha hızlı toplar.' },
    /* Uzun Hortum (toplama alanı) bölümün akışını değiştirip bazen zorlaştırıyordu; yerine her zaman işe yarayan bant yeri geldi */
    belt: { name: 'Geniş Bant', icon: '🛒', base: 1200, max: 2, desc: 'Banda kalıcı olarak +1 şişe yeri ekler.' },
    combo: { name: 'Nöbet Temposu', icon: '🔥', base: 180, max: 5, desc: 'Kombo süresi 0,5 saniye uzar: daha yüksek skor ve kombo görevleri.' },
    gems: { name: 'Altın Kalp', icon: '💛', base: 220, max: 5, desc: 'Kumdaki altınlar %20 daha sık çıkar ve %25 daha değerli olur.' },
    bonus: { name: 'Maaş Zammı', icon: '💰', base: 260, max: 5, desc: 'Bölüm sonu altın ödülü %10 artar.' }
  };

  const SKINS = {
    bottle: [
      { id: 'serum', name: 'Serum Şişesi', price: 0 }, { id: 'kapsul', name: 'Kapsül', price: 400 },
      { id: 'kalp', name: 'Kalp Şişe', price: 700 }, { id: 'altin', name: 'Altın Şişe', price: 1500 },
      { id: 'kristal', name: 'Kristal Şişe', price: 6000 }
    ],
    belt: [
      { id: 'celik', name: 'Çelik Bant', price: 0, a: '#475569', b: '#334155' },
      { id: 'turkuaz', name: 'Cerrahi Yeşil', price: 300, a: '#0f766e', b: '#115e59' },
      { id: 'pembe', name: 'Pediatri', price: 500, a: '#be185d', b: '#9d174d' },
      { id: 'gece', name: 'Gece Nöbeti', price: 900, a: '#312e81', b: '#1e1b4b' },
      { id: 'gundogumu', name: 'Gün Doğumu', price: 3000, a: '#c2410c', b: '#9a3412' },
      { id: 'zumrut', name: 'Zümrüt Bant', price: 8000, a: '#047857', b: '#064e3b' }
    ]
  };

  const DAILY_REWARDS = [
    { coins: 50 }, { coins: 75, booster: 'undo' }, { coins: 100 }, { coins: 120, booster: 'shuffle' },
    { coins: 150 }, { coins: 200, booster: 'magnet' }, { coins: 400, booster: 'bomb' }
  ];

  const MISSION_POOL = [
    /* Hedefler 10-15 dakikalık bir oturuma göre: iki bölümde bitmez */
    { id: 'grains', text: '{n} kum tanesi topla', goals: [25000, 45000, 70000], reward: 60 },
    { id: 'levels', text: '{n} bölüm tamamla', goals: [4, 6, 8], reward: 80 },
    { id: 'stars3', text: '{n} bölümü 3 yıldızla bitir', goals: [2, 3, 5], reward: 100 },
    { id: 'combo', text: '{n}x kombo yap', goals: [5, 6, 8], reward: 70, max: true },
    { id: 'merges', text: '{n} kez üçlü birleştir', goals: [4, 7, 10], reward: 70 },
    { id: 'gems', text: '{n} altın kum topla', goals: [40, 80, 130], reward: 60 },
    { id: 'nobooster', text: 'Güçlendiricisiz {n} bölüm geç', goals: [1, 2, 3], reward: 90 }
  ];

  const ACHIEVEMENTS = [
    { id: 'first', name: 'İlk Hasta', desc: 'İlk bölümü tamamla', icon: '🩹', coins: 50, test: p => p.stats.wins >= 1 },
    { id: 'w1', name: 'Poliklinik Mezunu', desc: 'Polikliniği bitir', icon: '🩺', coins: 150, test: p => p.unlocked >= 10 },
    { id: 'w2', name: 'Acil Kahramanı', desc: 'Acil Servisi bitir', icon: '🚑', coins: 200, test: p => p.unlocked >= 20 },
    { id: 'w3', name: 'Reçete Ustası', desc: 'Eczaneyi bitir', icon: '💊', coins: 250, test: p => p.unlocked >= 30 },
    { id: 'w4', name: 'Bilim İnsanı', desc: 'Laboratuvarı bitir', icon: '🔬', coins: 300, test: p => p.unlocked >= 40 },
    { id: 'w5', name: 'Çocukların Dostu', desc: 'Pediatriyi bitir', icon: '🧸', coins: 350, test: p => p.unlocked >= 50 },
    { id: 'w6', name: 'Baş Cerrah', desc: 'Ameliyathaneyi bitir', icon: '⚕️', coins: 1000, test: p => p.unlocked >= 60 },
    { id: 'l100', name: 'Uzman Hekim', desc: '100. bölümü geç', icon: '🦷', coins: 600, test: p => p.unlocked >= 100 },
    { id: 'l125', name: 'Görüntü Ustası', desc: '125. bölümü geç', icon: '📷', coins: 650, test: p => p.unlocked >= 125 },
    { id: 'l150', name: 'Şefkatli Eller', desc: '150. bölümü geç', icon: '👶', coins: 700, test: p => p.unlocked >= 150 },
    { id: 'l175', name: 'Sinir Uzmanı', desc: '175. bölümü geç', icon: '🧠', coins: 750, test: p => p.unlocked >= 175 },
    { id: 'l200', name: 'Nöbet Şefi', desc: '200. bölümü geç', icon: '🛏️', coins: 800, test: p => p.unlocked >= 200 },
    { id: 'l225', name: 'Temizlik Elçisi', desc: '225. bölümü geç', icon: '🧼', coins: 850, test: p => p.unlocked >= 225 },
    { id: 'l250', name: 'Huzur Elçisi', desc: '250. bölümü geç', icon: '🧘', coins: 900, test: p => p.unlocked >= 250 },
    { id: 'l275', name: 'Böbrek Dostu', desc: '275. bölümü geç', icon: '💧', coins: 950, test: p => p.unlocked >= 275 },
    { id: 'l300', name: 'Kapı Kapı Şifa', desc: '300. bölümü geç', icon: '🏠', coins: 1000, test: p => p.unlocked >= 300 },
    { id: 'l325', name: 'Kurtarma Kahramanı', desc: '325. bölümü geç', icon: '🚁', coins: 1100, test: p => p.unlocked >= 325 },
    { id: 'l350', name: 'Bilim Kurulu', desc: '350. bölümü geç', icon: '📜', coins: 1200, test: p => p.unlocked >= 350 },
    { id: 'l375', name: 'Geleceğin Hekimi', desc: '375. bölümü geç', icon: '🤖', coins: 1400, test: p => p.unlocked >= 375 },
    { id: 'l400', name: 'Şifa Ustası', desc: 'Tüm 400 bölümü bitir', icon: '🏆', coins: 3000, test: p => p.unlocked >= 400 },
    { id: 'stars30', name: 'Yıldız Hekim', desc: '30 yıldız topla', icon: '⭐', coins: 200, test: p => totalStars(p) >= 30 },
    { id: 'stars90', name: 'Yıldızlar Kurulu', desc: '90 yıldız topla', icon: '🌟', coins: 500, test: p => totalStars(p) >= 90 },
    { id: 'stars300', name: 'Yıldız Takımı', desc: '300 yıldız topla', icon: '💫', coins: 800, test: p => totalStars(p) >= 300 },
    { id: 'stars450', name: 'Yıldız Kurulu', desc: '450 yıldız topla', icon: '✨', coins: 1000, test: p => totalStars(p) >= 450 },
    { id: 'stars600', name: 'Takımyıldız', desc: '600 yıldız topla', icon: '🌌', coins: 1200, test: p => totalStars(p) >= 600 },
    { id: 'stars800', name: 'Gökyüzü Hekimi', desc: '800 yıldız topla', icon: '🌠', coins: 1500, test: p => totalStars(p) >= 800 },
    { id: 'stars1000', name: 'Yıldızlar Ustası', desc: '1000 yıldız topla', icon: '👑', coins: 2500, test: p => totalStars(p) >= 1000 },
    { id: 'ward5', name: 'Hastane Kurucusu', desc: '5 servisi tam donat', icon: '🛠️', coins: 500, test: p => (p.wards || []).filter(n => n >= 8).length >= 5 },
    { id: 'ward10', name: 'Donanım Uzmanı', desc: '10 servisi tam donat', icon: '🔧', coins: 1000, test: p => (p.wards || []).filter((n, w) => n >= 8).length >= 10 },
    { id: 'ward19', name: 'Tam Donanımlı Hastane', desc: 'Tüm servisleri tam donat', icon: '🏨', coins: 3000, test: p => (p.wards || []).length >= 19 && p.wards.every(n => n >= 8) },
    { id: 'combo5', name: 'Nöbet Canavarı', desc: '5x kombo yap', icon: '🔥', coins: 120, test: p => p.stats.maxCombo >= 5 },
    { id: 'grain100k', name: 'Kum Saati', desc: '100.000 kum topla', icon: '⏳', coins: 300, test: p => p.stats.grains >= 100000 },
    { id: 'streak7', name: 'Düzenli Kontrol', desc: '7 gün üst üste gir', icon: '📅', coins: 300, test: p => p.daily.best >= 7 },
    { id: 'pure10', name: 'Doğal Yöntem', desc: '10 bölümü güçlendiricisiz geç', icon: '🌿', coins: 200, test: p => p.stats.pure >= 10 },
    { id: 'upg', name: 'Sürekli Eğitim', desc: 'Bir yükseltmeyi sona getir', icon: '📘', coins: 250, test: p => Object.values(p.upgrades).some(v => v >= 5) }
  ];

  /* ---------- SHA-256 (profil kilidi için) ---------- */
  function sha256(text) {
    const K = [], H = [];
    let n = 2, count = 0;
    const frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
    while (count < 64) {
      let prime = true;
      for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
      if (prime) { if (count < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); count++; }
      n++;
    }
    const bytes = [];
    const enc = unescape(encodeURIComponent(text));
    for (let i = 0; i < enc.length; i++) bytes.push(enc.charCodeAt(i));
    const bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
    const rotr = (x, b) => (x >>> b) | (x << (32 - b));
    for (let o = 0; o < bytes.length; o += 64) {
      const w = [];
      for (let t = 0; t < 16; t++) w[t] = ((bytes[o + t * 4] << 24) | (bytes[o + t * 4 + 1] << 16) | (bytes[o + t * 4 + 2] << 8) | bytes[o + t * 4 + 3]) >>> 0;
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25), ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22), mj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + mj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }

  /* ---------- yardımcılar ---------- */
  function today(now) {
    const d = now ? new Date(now) : new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function dayDiff(a, b) { return Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86400000); }
  function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function totalStars(p) { return Object.values(p.stars).reduce((a, b) => a + b, 0); }

  function newProfile(name, avatar) {
    return {
      id: 'u' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36),
      name, avatar, pin: null, salt: null, created: Date.now(),
      coins: 300, xp: 0, unlocked: 0, stars: {}, best: {},
      boosters: { undo: 2, evict: 1, shuffle: 2, slot: 1, magnet: 1, bomb: 1 },
      upgrades: { rate: 0, belt: 0, combo: 0, gems: 0, bonus: 0 },
      skins: { bottle: 'serum', belt: 'celik', owned: ['serum', 'celik'] },
      daily: { last: null, streak: 0, best: 0, puzzle: null },
      missions: { date: null, list: [] },
      achievements: {}, chests: 0, tipIndex: 0, tipSeed: Math.floor(Math.random() * 1e9),
      endlessBest: 0, tutorial: {}, wards: Array.from({ length: Math.max(6, EQUIP().length) }, () => 0), pinFails: 0, pinUntil: 0,
      stats: { wins: 0, losses: 0, grains: 0, gems: 0, merges: 0, maxCombo: 0, pure: 0, playTime: 0, bestScore: 0, streak: 0, bestStreak: 0 },
      seenUnlock: 0, equip: {}, eqv: 1,
      settings: { sound: true, music: true, haptic: true, colorblind: false, tips: true, calm: false }
    };
  }

  class Store {
    constructor(storage) {
      this.storage = storage;
      this.data = { current: null, profiles: {} };
      this.load();
    }
    load() {
      try {
        const raw = this.storage && this.storage.getItem(KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.profiles) this.data = parsed;
        }
      } catch (e) { /* bozuk kayıt: temiz başla */ }
      for (const id of Object.keys(this.data.profiles)) {
        /* Tek bir bozuk profil diğerlerini ve uygulamanın açılmasını engellemez */
        try { this.migrate(this.data.profiles[id]); } catch (e) { delete this.data.profiles[id]; }
      }
      if (this.data.current && !this.data.profiles[this.data.current]) this.data.current = null;
      /* PIN'li profil her açılışta yeniden giriş ister */
      if (this.data.current && this.data.profiles[this.data.current].pin) this.data.current = null;
    }
    migrate(p) {
        if (!p || typeof p !== 'object') throw new Error('bozuk profil');
        const fresh = newProfile('', '');
        /* Ekipman sürümü varsayılanlar doldurulmadan önce okunur; yoksa eski kayıt hiç çevrilmezdi */
        const legacy = p.eqv !== 1;
        for (const k of Object.keys(fresh)) if (p[k] === undefined || p[k] === null) p[k] = fresh[k];
        for (const k of ['boosters', 'upgrades', 'stats', 'settings', 'skins', 'daily']) p[k] = Object.assign({}, fresh[k], typeof p[k] === 'object' ? p[k] : {});
        if (!Array.isArray(p.wards)) p.wards = fresh.wards.slice();
        if (typeof p.stars !== 'object') p.stars = {};
        if (typeof p.equip !== 'object') p.equip = {};
        /* Eski 3 kademeli servisler yeni ekipman sistemine çevrilir: harcanan emek kaybolmaz */
        if (legacy) {
          p.eqv = 1;
          p.equip = p.equip || {};
          p.wards = p.wards.map((tier, w) => {
            const list = EQUIP()[w] || [], done = Math.min(list.length, Math.round((tier || 0) * list.length / 3));
            for (let k = 0; k < done; k++) p.equip[list[k].id] = list[k].parts.length;
            return done;
          });
        }
        /* Yeni servisler eklendikçe kayıttaki servis listesi uzatılır */
        while (p.wards.length < EQUIP().length) p.wards.push(0);
        if (p.seenUnlock === 0 && p.unlocked > 0) p.seenUnlock = p.unlocked;
        /* Kaldırılan Uzun Hortum yükseltmesine harcanan altın geri verilir */
        if (p.upgrades.reach) {
          for (let l = 0; l < p.upgrades.reach; l++) p.coins += Math.round(200 * Math.pow(1.7, l) / 10) * 10;
        }
        delete p.upgrades.reach;
    }
    save() { try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.data)); return true; } catch (e) { return false; } }

    get profile() { return this.data.current ? this.data.profiles[this.data.current] : null; }
    list() { return Object.values(this.data.profiles).sort((a, b) => b.created - a.created); }

    validateName(name) {
      const n = (name || '').trim();
      if (n.length < 2) return 'Ad en az 2 harf olmalı.';
      if (n.length > 16) return 'Ad en fazla 16 harf olabilir.';
      if (this.list().some(p => p.name.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'))) return 'Bu adla bir oyuncu zaten var.';
      return null;
    }
    createProfile(name, avatar, pin) {
      const err = this.validateName(name);
      if (err) return { error: err };
      if (pin && !/^\d{4}$/.test(pin)) return { error: 'PIN 4 rakam olmalı.' };
      const p = newProfile(name.trim(), avatar || AVATARS[0]);
      if (pin) { p.salt = p.id; p.pin = sha256(p.salt + ':' + pin); }
      this.data.profiles[p.id] = p;
      this.data.current = p.id;
      this.save();
      return { profile: p };
    }
    login(id, pin) {
      const p = this.data.profiles[id];
      if (!p) return { error: 'Oyuncu bulunamadı.' };
      const err = this.verifyPin(p, pin);
      if (err) return { error: err };
      this.data.current = id;
      this.save();
      return { profile: p };
    }
    /* Yanlış denemelerde bekleme süresi katlanarak artar */
    verifyPin(p, pin) {
      if (!p.pin) return null;
      const now = Date.now();
      if ((p.pinUntil || 0) > now) return `Çok fazla deneme. ${Math.ceil((p.pinUntil - now) / 1000)} saniye bekle.`;
      if (sha256(p.salt + ':' + (pin || '')) !== p.pin) {
        p.pinFails = (p.pinFails || 0) + 1;
        if (p.pinFails >= 3) p.pinUntil = now + Math.min(300, 15 * Math.pow(2, p.pinFails - 3)) * 1000;
        this.save();
        return 'PIN yanlış.';
      }
      p.pinFails = 0; p.pinUntil = 0;
      this.save();
      return null;
    }
    /* Ad ve görünüm sonradan değiştirilebilir (misafir profiller için) */
    renameProfile(name, avatar) {
      const p = this.profile, n = (name || '').trim();
      if (n.toLocaleLowerCase('tr') !== p.name.toLocaleLowerCase('tr')) {
        const err = this.validateName(n);
        if (err) return { error: err };
      } else if (n.length < 2 || n.length > 16) return { error: 'Ad 2-16 harf olmalı.' };
      p.name = n;
      if (avatar) p.avatar = avatar;
      this.save();
      return { profile: p };
    }
    logout() { this.data.current = null; this.save(); }
    deleteProfile(id) {
      delete this.data.profiles[id];
      if (this.data.current === id) this.data.current = null;
      this.save();
    }
    setPin(pin) {
      const p = this.profile;
      if (pin && !/^\d{4}$/.test(pin)) return false;
      p.salt = p.id; p.pin = pin ? sha256(p.salt + ':' + pin) : null;
      this.save();
      return true;
    }

    /* ---------- ekonomi ---------- */
    buyBooster(key) {
      const p = this.profile, b = BOOSTERS[key];
      if (!b || p.coins < b.price || !this.boosterUnlocked(key)) return false;
      p.coins -= b.price; p.boosters[key]++;
      this.save();
      return true;
    }
    useBooster(key) {
      const p = this.profile;
      if (p.boosters[key] <= 0) return false;
      p.boosters[key]--;
      this.save();
      return true;
    }
    upgradeCost(key) {
      const u = UPGRADES[key], lvl = this.profile.upgrades[key];
      return lvl >= u.max ? null : Math.round(u.base * Math.pow(1.7, lvl) / 10) * 10;
    }
    buyUpgrade(key) {
      const cost = this.upgradeCost(key), p = this.profile;
      if (cost === null || p.coins < cost) return false;
      p.coins -= cost; p.upgrades[key]++;
      this.checkAchievements();
      this.save();
      return true;
    }
    buySkin(kind, id) {
      const skin = SKINS[kind].find(s => s.id === id), p = this.profile;
      if (!skin) return false;
      if (!p.skins.owned.includes(id)) {
        if (p.coins < skin.price) return false;
        p.coins -= skin.price;
        p.skins.owned.push(id);
      }
      p.skins[kind] = id;
      this.save();
      return true;
    }
    reviveCost(count) {
      /* Üst sınırlı: geç bölümlerde canlandırma güçlendiricilerden orantısız pahalı olmasın */
      const base = Math.min(400, 80 + Math.floor(this.profile.unlocked / 10) * 20);
      return count >= MAX_REVIVES ? null : base * (count + 1);
    }
    boosterUnlocked(key) { return this.profile.unlocked >= (BOOSTERS[key].unlock || 0); }
    /* Yeni açılan güçlendiriciden bir tane hediye edilir */
    claimBoosterGifts() {
      const p = this.profile, gifts = [];
      for (const k in BOOSTERS) {
        const u = BOOSTERS[k].unlock || 0;
        if (!u || p.unlocked < u || p.tutorial['gift_' + k]) continue;
        p.tutorial['gift_' + k] = 1;
        p.boosters[k]++;
        gifts.push(k);
      }
      if (gifts.length) this.save();
      return gifts;
    }
    breakStreak() { this.profile.stats.streak = 0; this.save(); }
    /* Hastane: her serviste 8 gerçek ekipman, her biri parça parça alınır.
       wards[w] = o servisteki tamamlanan ekipman sayısı; her tamamlanan ekipman altını kalıcı %0,4 artırır. */
    equipList(w) { return (EQUIP()[w] || []); }
    wardBonus() { return this.profile.wards.reduce((a, b) => a + b, 0) * 0.004; }
    wardCount() { return EQUIP().length; }
    wardMeta(w) { return WARD_META(w); }
    wardOpen(w) { return this.profile.unlocked >= WARD_META(w).openAt; }
    wardCurrent(w) {
      const list = this.equipList(w), k = this.profile.wards[w];
      if (k >= list.length) return null;
      const item = list[k], owned = this.profile.equip[item.id] || 0;
      return { item, k, owned };
    }
    partCost(w) {
      const cur = this.wardCurrent(w);
      if (!cur) return null;
      /* İlk altı serviste fiyat hızla, sonraki servislerde yavaşça artar: geç oyunda altının hep bir karşılığı olur */
      const base = w < 6 ? 60 * (w + 1) : 300 + 30 * (w - 5);
      return Math.max(20, Math.round(base * (cur.k + 1) / cur.item.parts.length / 10) * 10);
    }
    /* Geriye uyum: haritadaki kartta görünen fiyat */
    wardCost(w) { return this.partCost(w); }
    buyPart(w) {
      const cur = this.wardCurrent(w), cost = this.partCost(w), p = this.profile;
      if (!cur || cost === null || p.coins < cost || !this.wardOpen(w)) return null;
      p.coins -= cost;
      const n = (p.equip[cur.item.id] || 0) + 1;
      p.equip[cur.item.id] = n;
      const completed = n >= cur.item.parts.length;
      /* Somut ödül: her iki ekipmanda bir hediye güçlendirici; servis bitince bir tane daha.
         Daha cömerti dükkânı ve ödüllü reklamı anlamsız kılıyordu. */
      const gifts = [];
      if (completed) {
        p.wards[w]++;
        const open = Object.keys(BOOSTERS).filter(k => this.boosterUnlocked(k));
        const done = p.wards.reduce((a, b) => a + b, 0);
        if (open.length && done % 2 === 0) gifts.push(open[(done / 2) % open.length]);
        if (open.length && p.wards[w] >= this.equipList(w).length) gifts.push(open[(done + 3) % open.length]);
        for (const k of gifts) p.boosters[k]++;
      }
      this.save();
      return { part: cur.item.parts[n - 1], item: cur.item, completed, gifts };
    }
    buyWard(w) { return !!this.buyPart(w); }
    /* Bölüm içi kayıt */
    runKey() { return KEY + '.run.' + this.profile.id; }
    saveRun(data) { try { this.storage && this.storage.setItem(this.runKey(), JSON.stringify(data)); } catch (e) {} }
    loadRun() { try { const r = this.storage && this.storage.getItem(this.runKey()); return r ? JSON.parse(r) : null; } catch (e) { return null; } }
    clearRun() { try { if (this.storage && this.storage.removeItem) this.storage.removeItem(this.runKey()); else if (this.storage) this.storage.setItem(this.runKey(), ''); } catch (e) {} }
    spend(amount) {
      const p = this.profile;
      if (p.coins < amount) return false;
      p.coins -= amount;
      this.save();
      return true;
    }

    rank(xp) {
      const v = xp === undefined ? this.profile.xp : xp;
      let i = 0;
      while (i + 1 < RANKS.length && v >= RANKS[i + 1].xp) i++;
      const cur = RANKS[i], next = RANKS[i + 1];
      return { index: i, name: cur.name, next: next ? next.name : null, progress: next ? (v - cur.xp) / (next.xp - cur.xp) : 1, toNext: next ? next.xp - v : 0 };
    }

    /* ---------- günlük ödül ---------- */
    dailyState(now) {
      const p = this.profile, t = today(now);
      const claimed = p.daily.last === t;
      let streak = p.daily.streak;
      if (!claimed && p.daily.last && dayDiff(p.daily.last, t) > 1) streak = 0;
      return { claimed, streak, day: claimed ? (streak - 1) % 7 : streak % 7 };
    }
    claimDaily(now) {
      const p = this.profile, st = this.dailyState(now);
      if (st.claimed) return null;
      const reward = DAILY_REWARDS[st.day];
      p.coins += reward.coins;
      if (reward.booster) p.boosters[reward.booster]++;
      p.daily.streak = st.streak + 1;
      p.daily.best = Math.max(p.daily.best, p.daily.streak);
      p.daily.last = today(now);
      this.checkAchievements();
      this.save();
      return reward;
    }

    /* ---------- günlük görevler ---------- */
    missions(now) {
      const p = this.profile, t = today(now);
      if (p.missions.date !== t) {
        let s = hashStr(p.id + t);
        const next = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
        const pool = MISSION_POOL.slice();
        const list = [];
        const tier = Math.min(2, Math.floor(p.unlocked / 20));
        for (let i = 0; i < 3; i++) {
          const m = pool.splice(next() % pool.length, 1)[0];
          const goal = m.goals[tier];
          list.push({ id: m.id, text: m.text.replace('{n}', goal.toLocaleString('tr-TR')), goal, reward: m.reward + tier * 30, progress: 0, claimed: false, max: !!m.max });
        }
        p.missions = { date: t, list };
        this.save();
      }
      return p.missions.list;
    }
    bumpMission(id, amount, now) {
      for (const m of this.missions(now)) {
        if (m.id !== id || m.claimed) continue;
        m.progress = m.max ? Math.max(m.progress, amount) : Math.min(m.goal, m.progress + amount);
      }
    }
    claimMission(i) {
      const m = this.profile.missions.list[i];
      if (!m || m.claimed || m.progress < m.goal) return 0;
      m.claimed = true;
      this.profile.coins += m.reward;
      this.save();
      return m.reward;
    }
    missionsReady() { return this.missions().filter(m => !m.claimed && m.progress >= m.goal).length; }

    /* ---------- başarımlar ve sandık ---------- */
    checkAchievements() {
      const p = this.profile, unlocked = [];
      for (const a of ACHIEVEMENTS) {
        if (p.achievements[a.id] || !a.test(p)) continue;
        p.achievements[a.id] = Date.now();
        p.coins += a.coins;
        unlocked.push(a);
      }
      return unlocked;
    }
    chestState() {
      const stars = totalStars(this.profile), every = 12;
      const earned = Math.floor(stars / every), ready = earned - this.profile.chests;
      return { stars, every, ready, progress: (stars % every) / every, left: every - (stars % every) };
    }
    openChest() {
      const st = this.chestState(), p = this.profile;
      if (st.ready <= 0) return null;
      p.chests++;
      /* Güçlendirici her iki sandıkta bir çıkar: bedava güçlendirici bolluğu dükkânı anlamsız kılıyordu */
      const keys = Object.keys(BOOSTERS);
      const booster = p.chests % 2 === 1 ? keys[Math.floor(Math.random() * keys.length)] : null;
      const coins = 120 + Math.min(10, p.chests) * 20;
      p.coins += coins;
      if (booster) p.boosters[booster] += 1;
      this.save();
      return { coins, booster };
    }

    /* ---------- bölüm sonu ---------- */
    recordResult(mode, levelIndex, game) {
      const p = this.profile, won = game.won, stars = game.stars();
      const s = p.stats;
      const before = this.rank().index;
      s.grains += game.grains; s.merges += game.merges;
      s.gems += Math.floor(game.gems);
      s.maxCombo = Math.max(s.maxCombo, game.maxCombo);
      s.playTime += Math.round(game.time);
      s.bestScore = Math.max(s.bestScore, game.score);
      this.bumpMission('grains', game.grains);
      this.bumpMission('merges', game.merges);
      this.bumpMission('gems', Math.floor(game.gems));
      this.bumpMission('combo', game.maxCombo);

      const res = { won, stars, coins: 0, xp: 0, firstClear: false, newBest: false, achievements: [], rankUp: null, score: game.score };
      if (won) {
        s.wins++;
        const pure = game.boostersUsed === 0 && game.revives === 0;
        if (pure) { s.pure++; this.bumpMission('nobooster', 1); }
        this.bumpMission('levels', 1);
        if (stars === 3) this.bumpMission('stars3', 1);
        /* Seri yalnızca yeni başarılarla büyür: tekrar oynanan bölüm ve sonsuz mod seri kasmaya yaramaz */
        const fresh = mode === 'level' ? !p.stars[levelIndex] : mode === 'daily' ? p.daily.puzzle !== today() : false;
        if (fresh) {
          s.streak++;
          s.bestStreak = Math.max(s.bestStreak, s.streak);
        }
        res.streak = s.streak;
        /* Altın bilinçli olarak kıt: zor bölümlerde güçlendirici ya da canlandırma anlamlı bir seçim olsun */
        res.streakBonus = fresh ? Math.min(0.3, (s.streak - 1) * 0.05) : 0;
        res.streakReward = fresh ? (STREAK_REWARDS[s.streak] || 0) : 0;
        const bonus = (1 + 0.1 * p.upgrades.bonus + this.wardBonus()) * (1 + res.streakBonus) * (game.def.boss ? 1.5 : game.def.hard ? 1.25 : 1);
        let coins = 15 + stars * 8 + Math.floor(game.gems);
        /* Sonsuz Nöbet altın kasma yeri olmasın: bölüm tekrarıyla aynı düzeyde kazandırır */
        if (mode === 'endless') coins = Math.round(coins * 0.35);
        if (mode === 'level') {
          const prev = p.stars[levelIndex] || 0;
          res.firstClear = prev === 0;
          if (res.firstClear) coins += 20 + Math.min(20, Math.floor(levelIndex / 10)) * 8;
          else coins = Math.round(coins * 0.25);
          coins += (Math.max(prev, stars) - prev) * 15;
          p.stars[levelIndex] = Math.max(prev, stars);
          if ((p.best[levelIndex] || 0) < game.score) { res.newBest = !!p.best[levelIndex]; p.best[levelIndex] = game.score; }
          p.unlocked = Math.max(p.unlocked, levelIndex + 1);
        } else if (mode === 'daily') {
          if (p.daily.puzzle !== today()) { p.daily.puzzle = today(); coins += 200; res.dailyBonus = 200; }
          else coins = Math.round(coins * 0.2);
        }
        res.coins = Math.round(coins * bonus) + res.streakReward;
        res.xp = 40 + stars * 20 + Math.floor(levelIndex / 2);
        p.coins += res.coins;
        p.xp += res.xp;
      } else {
        s.losses++;
        /* Sonsuz Nöbet her zaman bir kayıpla biter; bu, bölüm serisini bozmaz */
        if (mode !== 'endless') s.streak = 0;
        res.xp = 10;
        p.xp += 10;
      }
      const after = this.rank();
      if (after.index > before) res.rankUp = after.name;
      res.achievements = this.checkAchievements();
      this.save();
      return res;
    }
    nextTip() {
      const p = this.profile, i = p.tipIndex;
      p.tipIndex = i + 1;
      this.save();
      return root.KumTips.tipAt(i, p.tipSeed);
    }
    leaderboard() {
      return this.list().map(p => ({ id: p.id, name: p.name, avatar: p.avatar, stars: totalStars(p), rank: this.rank(p.xp).name, xp: p.xp, best: p.stats.bestScore, endless: p.endlessBest }))
        .sort((a, b) => b.stars - a.stars || b.xp - a.xp);
    }
  }

  const EQUIP_REWARD_TEXT = 'Her tamamlanan ekipman altın kazancını kalıcı olarak %0,4 artırır; her iki ekipmanda bir hediye güçlendirici gelir. Servis tamamen donatılınca bir hediye daha.';
  const api = { Store, EQUIP_REWARD_TEXT, AVATARS, RANKS, BOOSTERS, UPGRADES, SKINS, DAILY_REWARDS, ACHIEVEMENTS, WARD_TIERS, MAX_REVIVES, STREAK_REWARDS, totalStars, today, hashStr, sha256, KEY };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KumMeta = api;
})(typeof window !== 'undefined' ? window : globalThis);
