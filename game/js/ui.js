/* Ekranlar, menüler ve oyun akışı */
(function (root) {
  'use strict';
  const { Game, DT } = root.KumEngine;
  const LV = root.KumLevels;
  const M = root.KumMeta;
  const T = root.KumTips;
  const R = root.KumRender;
  /* Hikâye katmanı yoksa (eski kurulum, testler) oyun hikâyesiz devam eder */
  const SY = root.KumStory || { patient: () => null, intro: () => '', bossLine: () => '', NURSE: { name: '', icon: '' }, CHIEF: { name: '', icon: '' } };

  const $ = id => document.getElementById(id);
  function h(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k === 'style') e.style.cssText = attrs[k];
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), attrs[k]);
      else if (attrs[k] !== false && attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, attrs[k]);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) e.append(c);
    return e;
  }
  const fmt = n => Math.floor(n).toLocaleString('tr-TR');
  /* İstatistik modülü yoksa (testler, eski sürüm) sessiz kalır */
  const NOOP = { active: false, owner: false, onReady() {}, levelStart() {}, levelEnd() {}, booster() {}, bought() {}, revive() {}, tick() {}, flush() {}, all: async () => null };
  const ST = () => root.KumStats || NOOP;
  /* Gizlilik politikası yayınlandığında adresi buraya yaz (https://...); boşken düğme görünmez */
  const PRIVACY_URL = '';

  const INTROS = {
    3: { icon: '🚪', title: 'Taburcu Et', text: 'Yanlış şişe mi gönderdin? Taburcu güçlendiricisine bas, banttaki şişeye dokun, panoya geri dönsün.' },
    4: { icon: '🔥', title: 'Zor Bölüm', text: 'Kırmızı rozetli bölümler daha zordur ama %25 daha fazla altın verir. Başhekim vizitelerinde bu oran %50 olur.' },
    5: { icon: '🔑', title: 'Kilit ve Anahtar', text: 'Kilitli şişe, aynı numaralı anahtarlı şişe banda çıkınca açılır. Önce anahtarı gönder.' },
    7: { icon: '🦴', title: 'Alçı', text: 'Alçı yolu kapatır. Banda her şişe gönderdiğinde sayısı 1 azalır, sıfırda kırılır.' },
    10: { icon: '🧱', title: 'Duvarlar ve Sayaçlar', text: 'Panoda duvarlar var. Şişe ancak üst kenara giden yolu açıksa çıkar. Sayılı şişe, o kadar şişe tamamlanınca açılır.' },
    12: { icon: '🗄️', title: 'İlaç Dolabı', text: 'Dolap, içindeki şişeleri yeşil okun gösterdiği hücre boşaldıkça tek tek verir. Üstündeki renk sıradaki şişedir.' },
    25: { icon: '💉', title: 'Çift Doz', text: 'Köşesinde renkli nokta olan şişe önce kendi rengini, dolunca noktadaki rengi toplar. Bantta uzun kalır, planlı gönder.' },
    35: { icon: '⚕️', title: 'Paravan', text: 'Paravan arkasındaki 4 şişeyi gizler. Üzerindeki sayı kadar şişe tamamlayınca kalkar.' },
    21: { icon: '🚧', title: 'Karantina Kapısı', text: 'Sarı-siyah kapı panoyu ikiye böler. Köşesinde sarı rozet olan şişeyi banda gönderince kapı açılır.' },
    20: { icon: '❓', title: 'Gizli Reçete', text: 'Soru işaretli şişenin rengi, önündeki yol açılınca görünür. Önce etrafını boşalt.' },
    22: { icon: '🌈', title: 'Gökkuşağı Şişesi', text: 'Gökkuşağı şişesi her rengi toplar. Sıkışınca kurtarıcın olur, iyi zamanla.' },
    30: { icon: '🪨', title: 'Taşlar', text: 'Gri taşlar kumun akışını keser. Her 3 şişe tamamlandığında bir grup taş ufalanır.' },
    80: { icon: '🚨', title: 'Acil Vaka', text: 'Sirenli şişenin üstündeki sayı, kaç şişe daha gönderebileceğini gösterir. Sayı bitmeden onu banda gönderirsen bonus altın kazanırsın. Kaçırırsan sıradan bir şişeye döner.' },
    160: { icon: '🔗', title: 'Kelepçe', text: 'Kelepçeli iki şişe banda birlikte çıkar, bu yüzden bantta iki boş yer gerekir. Geri Al ikisini birlikte döndürür, Triaj kelepçeyi çözer.' }
  };

  /* Başhekim vizitesinde (her 10. bölüm) ek görev: ilk geçişte tamamlanırsa bonus altın */
  function bossGoal(idx) {
    const w = Math.floor(idx / LV.PER_WORLD), coins = 40 + Math.floor(idx / 10) * 6;
    const goals = [
      { text: 'Hedef sürede bitir', ok: g => g.time <= g.def.par },
      { text: 'Güçlendirici kullanmadan bitir', ok: g => g.boostersUsed === 0 && g.revives === 0 },
      { text: '4x kombo yap', ok: g => g.maxCombo >= 4 },
      { text: 'En az bir üçlü birleştir', ok: g => g.merges >= 1 }
    ];
    return Object.assign({ coins }, goals[w % goals.length]);
  }

  class App {
    constructor() {
      this.store = new M.Store(safeStorage());
      this.sound = new root.KumSound();
      this.renderer = new R.Renderer($('cv'));
      this.game = null;
      this.mode = 'level';
      this.levelIndex = 0;
      this.tab = 'map';
      this.paused = false;
      this.acc = 0;
      this.last = 0;
      this.modalStack = [];
      this.endEvent = false;
      this.endless = { round: 0, score: 0 };
      this.bindGlobal();
      ST().onReady(() => {
        if (this.modalStack.length) return;
        if (this.screen === 'home' && this.tab === 'profile') this.setTab('profile');
        else if (this.screen === 'login') this.showLogin();
      });
      if (this.store.profile) this.enter(); else this.showLogin();
      requestAnimationFrame(t => this.loop(t));
    }

    /* ---------- altyapı ---------- */
    bindGlobal() {
      document.addEventListener('pointerdown', () => this.sound.unlock(), { capture: true });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.onPause(); else this.onResume(); });
      window.addEventListener('resize', () => { if (this.game && this.screen === 'game') this.renderer.resize(); });
      $('cv').addEventListener('pointerdown', e => { e.preventDefault(); this.onBoardTap(e); });
      $('g-pause').onclick = () => this.pauseMenu();
      root.KUM = { onBack: () => this.onBack(), onPause: () => this.onPause(), onResume: () => this.onResume() };
    }
    onPause() { this.persist(); if (this.screen === 'game' && this.game && !this.game.over && !this.paused && !this.modalStack.length) this.pauseMenu(); this.sound.suspend(); }
    onResume() { this.sound.resume(); this.last = 0; }
    onBack() {
      const peekBtn = document.querySelector('.peek');
      if (peekBtn) { peekBtn.click(); return true; }
      if (this.modalStack.length) {
        const top = this.modalStack[this.modalStack.length - 1];
        if (top.onBack) top.onBack();
        else if (!top.locked || top.backCloses) this.closeModal();
        return true;
      }
      if (this.screen === 'game') { this.pauseMenu(); return true; }
      if (this.screen === 'home' && this.tab !== 'map') { this.setTab('map'); return true; }
      return false;
    }
    haptic(ms) {
      const p = this.store.profile;
      if (!p || !p.settings.haptic) return;
      try { if (root.AndroidBridge) root.AndroidBridge.vibrate(ms); else if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {}
    }
    applySettings() {
      const s = this.store.profile.settings;
      this.sound.setSfx(s.sound);
      this.sound.setMusic(s.music);
      this.sound.setCalm(s.calm);
      this.renderer.opts.calm = !!s.calm;
      document.body.classList.toggle('calm', !!s.calm);
    }
    show(name) {
      this.screen = name;
      for (const id of ['login', 'home', 'game']) $('s-' + id).classList.toggle('on', id === name);
      try { if (root.AndroidBridge && root.AndroidBridge.keepAwake) root.AndroidBridge.keepAwake(name === 'game'); } catch (e) {}
    }
    toast(text) {
      /* Aynı uyarı ekrandayken yenisi üst üste binmez; uyarı kaybolduktan sonra hata tekrarlanırsa yeniden çıkar */
      for (const old of $('toasts').children) if (old.textContent === text) return;
      const t = h('div', { class: 'toast', text });
      $('toasts').append(t);
      setTimeout(() => t.remove(), 2600);
    }

    /* ---------- pencereler ---------- */
    modal(content, opts) {
      opts = opts || {};
      const box = h('div', { class: 'modal-box ' + (opts.cls || '') }, content);
      const wrap = h('div', { class: 'modal' }, box);
      if (!opts.locked) wrap.addEventListener('pointerdown', e => { if (e.target === wrap) this.closeModal(); });
      $('modals').append(wrap);
      this.modalStack.push({ wrap, locked: !!opts.locked, onClose: opts.onClose, onBack: opts.onBack });
      return box;
    }
    closeModal() {
      const m = this.modalStack.pop();
      if (!m) return;
      m.wrap.remove();
      if (m.onClose) m.onClose();
    }
    closeAll() { while (this.modalStack.length) { const m = this.modalStack.pop(); m.wrap.remove(); } }

    /* ---------- giriş ---------- */
    showLogin() {
      this.show('login');
      const list = $('login-list');
      list.innerHTML = '';
      const users = this.store.list();
      for (const p of users) {
        list.append(h('button', { class: 'user-card', onclick: () => this.tryLogin(p) },
          h('span', { class: 'ava', text: p.avatar }),
          h('span', { class: 'user-info' },
            h('b', { text: p.name }),
            h('small', { text: `${this.store.rank(p.xp).name} · ⭐ ${M.totalStars(p)} · Bölüm ${Math.min(p.unlocked + 1, LV.LEVEL_COUNT)}` })),
          p.pin ? h('span', { class: 'lock', text: '🔒' }) : null));
      }
      if (!users.length) {
        /* Yeni oyuncu form doldurmadan oynamaya başlayabilir */
        list.append(h('button', { class: 'btn primary play-now', text: '▶ Hemen Oyna', onclick: () => {
          let r = null;
          for (let k = 0; k < 5 && !(r && r.profile); k++) r = this.store.createProfile('Misafir-' + (100 + Math.floor(Math.random() * 900)), M.AVATARS[0], null);
          if (!r || !r.profile) return;
          this.applySettings();
          this.store.missions();
          this.startLevel(0);
        } }));
        list.append(h('p', { class: 'muted small center', text: 'Adını ve görünümünü sonra seçebilirsin.' }));
      }
      if (ST().active) list.append(h('p', { class: 'muted small center', text: 'Bu sayfada anonim oyun istatistiği tutulur: isim ya da e-posta alınmaz, yalnızca bölüm sonuçları kaydedilir.' }));
      $('login-new').onclick = () => this.createForm();
    }
    tryLogin(p) {
      if (!p.pin) { this.store.login(p.id); this.enter(); return; }
      const input = h('input', { class: 'field pin', type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: '••••', autocomplete: 'off' });
      const err = h('p', { class: 'err' });
      const go = () => {
        const r = this.store.login(p.id, input.value);
        if (r.error) { err.textContent = r.error; input.value = ''; this.sound.play('blocked'); return; }
        this.closeAll(); this.enter();
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      this.modal([h('h2', { text: `${p.avatar} ${p.name}` }), h('p', { class: 'muted', text: 'Profil PIN’ini gir' }), input, err, h('button', { class: 'btn primary', text: 'Giriş', onclick: go })]);
      setTimeout(() => input.focus(), 60);
    }
    createForm() {
      /* Odakta kalan düğmeye Enter ya da çift dokunuş formu ikinci kez açmasın */
      if (this.modalStack.length) return;
      if (document.activeElement) document.activeElement.blur();
      let avatar = M.AVATARS[0];
      const name = h('input', { class: 'field', maxlength: 16, placeholder: 'Takma adın (gerçek isim gerekmez)', autocomplete: 'off' });
      const pin = h('input', { class: 'field', type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: 'PIN (isteğe bağlı, 4 rakam)', autocomplete: 'off' });
      const err = h('p', { class: 'err' });
      const grid = h('div', { class: 'ava-grid' });
      M.AVATARS.forEach((a, i) => {
        const b = h('button', { class: 'ava-pick' + (i === 0 ? ' on' : ''), text: a, onclick: () => { avatar = a; grid.querySelectorAll('.ava-pick').forEach(x => x.classList.remove('on')); b.classList.add('on'); } });
        grid.append(b);
      });
      const save = () => {
        const r = this.store.createProfile(name.value, avatar, pin.value || null);
        if (r.error) { err.textContent = r.error; return; }
        this.closeAll(); this.enter();
      };
      for (const f of [name, pin]) f.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      this.modal([h('h2', { text: 'Yeni Oyuncu' }), grid, name, pin, h('p', { class: 'small muted', text: 'Profilin bu cihazda saklanır. PIN, aynı telefonu paylaşanlar için basit bir kilittir.' }), err, h('button', { class: 'btn primary', text: 'Göreve Başla', onclick: save })]);
      setTimeout(() => name.focus(), 60);
    }
    enter() {
      this.applySettings();
      this.sound.setMood('map');
      this.store.missions();
      this.show('home');
      this.setTab('map');
      const run = this.store.loadRun();
      if (run && run.snap) { this.resumeModal(run); return; }
      /* Yeni oyuncu önce oynasın: günlük ödül ilk galibiyetten sonra çıkar */
      if (this.store.profile.stats.wins > 0 && !this.store.dailyState().claimed) setTimeout(() => this.dailyModal(), 350);
    }

    /* ---------- ana ekran ---------- */
    renderTop() {
      const p = this.store.profile, r = this.store.rank();
      const top = $('home-top');
      top.innerHTML = '';
      top.append(
        h('button', { class: 'me', onclick: () => this.setTab('profile') },
          h('span', { class: 'ava small', text: p.avatar }),
          h('span', { class: 'me-info' }, h('b', { text: p.name }),
            h('small', { text: r.name }),
            h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(r.progress * 100)}%` })))),
        h('div', { class: 'wallet' },
          h('span', { class: 'chip', text: `⭐ ${M.totalStars(p)}` }),
          h('button', { class: 'chip gold', text: `🪙 ${fmt(p.coins)}`, onclick: () => this.setTab('shop') })));
    }
    setTab(tab) {
      /* Aynı sekme yenilenince (satın alma, ödül alma) kaydırma yeri korunur; başka sekmeye geçince en üstten açılır */
      const c = $('home-body'), same = this.tab === tab && this.screen === 'home', keep = same ? c.scrollTop : 0;
      this.tab = tab;
      this.renderTop();
      c.innerHTML = '';
      ({ map: () => this.tabMap(c), tasks: () => this.tabTasks(c), shop: () => this.tabShop(c), album: () => this.tabAlbum(c), profile: () => this.tabProfile(c) })[tab]();
      c.scrollTop = keep;
      const nav = $('home-nav');
      nav.innerHTML = '';
      const ready = this.store.missionsReady() + (this.store.dailyState().claimed ? 0 : 1) + Math.max(0, this.store.chestState().ready);
      [['map', '🗺️', 'Harita'], ['tasks', '📋', 'Görevler'], ['shop', '🛒', 'Mağaza'], ['album', '🖼️', 'Albüm'], ['profile', '👤', 'Profil']].forEach(([k, i, l]) => {
        nav.append(h('button', { class: 'nav-btn' + (k === tab ? ' on' : ''), onclick: () => { this.sound.play('tap'); this.setTab(k); } },
          h('span', { class: 'ni', text: i }), h('span', { text: l }),
          k === 'tasks' && ready > 0 ? h('em', { class: 'dot', text: ready }) : null));
      });
    }

    tabMap(c) {
      const p = this.store.profile;
      /* Tüm bölümler bittiyse kart, 3 yıldızı eksik ilk bölüme yönlendirir */
      const done = p.unlocked >= LV.LEVEL_COUNT;
      const polish = done ? Array.from({ length: LV.LEVEL_COUNT }, (_, i) => i).find(i => (p.stars[i] || 0) < 3) : undefined;
      const next = done ? (polish === undefined ? LV.LEVEL_COUNT - 1 : polish) : p.unlocked;
      const w = Math.floor(next / LV.PER_WORLD);
      c.append(h('div', { class: 'hero', style: `background:linear-gradient(135deg,${LV.WORLDS[w].bg[0]},${LV.WORLDS[w].bg[1]})` },
        h('div', { class: 'hero-art' }, R.artThumb(next, 92, true)),
        h('div', { class: 'hero-info' },
          h('small', { text: done ? '🏆 Tüm hastalar iyileşti!' : `${LV.WORLDS[w].icon} ${LV.WORLDS[w].name}` }),
          h('b', { text: done ? (polish === undefined ? 'Kusursuz Şifa Ustası' : `3 yıldız avı · Bölüm ${next + 1}`) : `Bölüm ${next + 1}` }),
          h('span', { text: done && polish === undefined ? 'Her bölüm 3 yıldız. Günün Nöbeti ve Sonsuz Nöbet seni bekliyor.' : (() => { const pt = SY.patient(next); return pt ? `${pt.icon} ${pt.name} · ${pt.complaint}` : LV.ARTS[next].n; })() }),
          done && polish === undefined
            ? h('button', { class: 'btn play', text: '♾️ SONSUZ NÖBET', onclick: () => this.startEndless() })
            : h('button', { class: 'btn play', text: '▶ OYNA', onclick: () => this.startLevel(next) }))));

      if (p.stats.streak > 1) c.append(h('p', { class: 'ach-toast center', style: 'margin-top:8px', text: `🔥 ${p.stats.streak} galibiyet serisi · altın +%${Math.min(30, (p.stats.streak - 1) * 5)}` }));
      c.append(this.hospitalCard());
      const st = this.store.chestState();
      c.append(h('div', { class: 'row-cards' },
        h('button', { class: 'mini-card', onclick: () => this.startDaily() }, h('span', { class: 'mc-i', text: '📆' }), h('b', { text: 'Günün Nöbeti' }), h('small', { text: p.daily.puzzle === M.today() ? 'Bugün tamamlandı ✓' : '+200 🪙 bonus' })),
        h('button', { class: 'mini-card', onclick: () => this.startEndless() }, h('span', { class: 'mc-i', text: '♾️' }), h('b', { text: 'Sonsuz Nöbet' }), h('small', { text: `Rekor: ${fmt(p.endlessBest)}` })),
        h('button', { class: 'mini-card' + (st.ready > 0 ? ' glow' : ''), onclick: () => this.chestModal() }, h('span', { class: 'mc-i', text: st.ready > 0 ? '🎁' : '🧰' }), h('b', { text: 'Yıldız Sandığı' }), h('small', { text: st.ready > 0 ? 'Açmaya hazır!' : `${st.left} yıldız kaldı` }))));

      /* Yeni açılan bölüm haritada kilidi düşerek belirir */
      const justOpened = p.unlocked > (p.seenUnlock || 0) && p.unlocked < LV.LEVEL_COUNT;
      if (justOpened) { p.seenUnlock = p.unlocked; this.store.save(); }
      /* 40 servislik harita kısa tutulur: eski servisler katlanır, kilitliler tek satırda özetlenir */
      const curW = Math.floor(Math.min(p.unlocked, LV.LEVEL_COUNT - 1) / LV.PER_WORLD);
      const fromW = this.mapShowAll ? 0 : Math.max(0, curW - 2);
      if (fromW > 0) c.append(h('button', { class: 'btn ghost small', style: 'width:100%;margin:6px 0', text: `▸ Önceki ${fromW} servisi göster`, onclick: () => { this.mapShowAll = true; this.setTab('map'); } }));
      const lastW = Math.min(LV.WORLDS.length - 1, curW + 1);
      LV.WORLDS.forEach((world, wi) => {
        if (wi < fromW || wi > lastW) return;
        const start = wi * LV.PER_WORLD, locked = p.unlocked < start;
        const got = Array.from({ length: LV.PER_WORLD }, (_, i) => p.stars[start + i] || 0).reduce((a, b) => a + b, 0);
        const grid = h('div', { class: 'lv-grid' });
        for (let i = 0; i < LV.PER_WORLD; i++) {
          const idx = start + i, open = idx <= p.unlocked, s = p.stars[idx] || 0, cur = idx === p.unlocked;
          grid.append(h('button', { class: 'lv' + (open ? ' open' : '') + (cur ? ' cur' : '') + (cur && justOpened ? ' just' : '') + (i === LV.PER_WORLD - 1 ? ' boss' : ''), disabled: !open, onclick: () => this.startLevel(idx) },
            open ? h('b', { text: idx + 1 }) : h('span', { text: '🔒' }),
            open && s ? h('small', { text: '★'.repeat(s) }) : null));
        }
        /* Yeni açılan bölüm ekranın dışında kalmasın: harita oraya kayar, kilit düşüşü görünür */
        if (justOpened && p.unlocked >= start && p.unlocked < start + LV.PER_WORLD) {
          const tile = grid.children[p.unlocked - start];
          setTimeout(() => { if (tile && tile.isConnected) tile.scrollIntoView({ block: 'center', behavior: p.settings.calm ? 'auto' : 'smooth' }); }, 120);
        }
        c.append(h('section', { class: 'world' + (locked ? ' locked' : ''), style: `--a:${world.bg[0]};--b:${world.bg[1]}` },
          h('header', {}, h('span', { class: 'w-icon', text: world.icon }),
            h('div', {}, h('b', { text: world.name }), h('small', { text: world.desc })),
            h('span', { class: 'chip', text: `★ ${got}/${LV.PER_WORLD * 3}` })), grid));
      });
      const rest = LV.WORLDS.slice(lastW + 1);
      if (rest.length) c.append(h('section', { class: 'world locked' },
        h('header', {}, h('span', { class: 'w-icon', text: '🔒' }),
          h('div', {}, h('b', { text: `+${rest.length} servis daha` }), h('small', { text: rest.slice(0, 6).map(w => w.icon + ' ' + w.name).join(' · ') + (rest.length > 6 ? ' …' : '') })),
          h('span', { class: 'chip', text: `${rest.length * LV.PER_WORLD} bölüm` }))));
    }

    /* Uzun vadeli hedef: iyileşen hastalarla büyüyen hastane */
    hospitalCard() {
      const p = this.store.profile;
      const healed = LV.ARTS.filter((_, i) => p.stars[i]).length;
      /* Yeni oyuncuyu kilitli servislerle boğma: açık servisler ve sıradaki bir tanesi görünür */
      const wardIds = Array.from({ length: this.store.wardCount() }, (_, wi) => wi);
      const firstLocked = wardIds.findIndex(wi => !this.store.wardOpen(wi));
      const lockedRest = firstLocked < 0 ? 0 : wardIds.length - firstLocked - 1;
      const floors = wardIds.map(wi => {
        if (firstLocked >= 0 && wi > firstLocked) return null;
        const w = this.store.wardMeta(wi);
        const open = this.store.wardOpen(wi), done = p.wards[wi], list = this.store.equipList(wi), cost = this.store.partCost(wi);
        const eq = h('span', { class: 'eq-row' }, list.map((it, k) => h('i', { class: k < done ? 'lit' : '', text: it.emoji })));
        const canBuy = open && cost !== null && p.coins >= cost;
        return h('button', { class: 'floor' + (open ? '' : ' closed') + (canBuy ? ' can' : ''), disabled: !open, onclick: () => this.wardModal(wi) },
          h('span', { class: 'fi', text: open ? w.icon : '🔒' }),
          h('span', { class: 'fn' }, h('b', { text: w.name }), eq),
          h('span', { class: 'ft', text: !open ? `Bölüm ${w.openAt + 1}` : cost === null ? '✔ Tam' : (() => { const cur = this.store.wardCurrent(wi); return `${done}/${list.length}` + (cur && cur.owned ? ` · ${cur.owned}/${cur.item.parts.length}` : ''); })() }));
      }).filter(Boolean).reverse();
      /* Çok servis açılınca kart haritayı itmesin: kilitli olan ve en yeni üç servis görünür, gerisi katlanır */
      const keep = firstLocked >= 0 ? 4 : 3;
      if (!this.hospAll && floors.length > keep + 1) {
        const hidden = floors.splice(keep);
        const can = hidden.filter(b => b.classList.contains('can')).length;
        floors.push(h('button', { class: 'btn ghost small', style: 'width:100%', text: `▾ ${hidden.length} servis daha` + (can ? ` · ${can} serviste alım yapılabilir` : ''), onclick: () => { this.hospAll = true; this.setTab('map'); } }));
      }
      if (lockedRest) floors.unshift(h('p', { class: 'small muted', style: 'margin:2px 4px', text: `🔒 +${lockedRest} servis daha, bölümler ilerledikçe açılır` }));
      return h('section', { class: 'hosp' },
        h('header', {}, h('b', { text: '⚕️ Hastanen' }), h('small', { text: `${healed}/${LV.ARTS.length} hasta iyileşti · altın +%${(this.store.wardBonus() * 100).toFixed(1).replace('.0', '').replace('.', ',')}` })),
        h('button', { class: 'btn small bd-open', text: '🏢 Hastaneyi Gör', onclick: () => this.buildingModal() }),
        floors);
    }
    /* Servis odası: alınan ekipman odadaki yerine oturur, sıradaki yarı saydam görünür, eksikler kesik çizgili yuvadır.
       Servis tamamlanınca hemşire ve hastalar odaya gelir. */
    roomScene(w, fresh) {
      const p = this.store.profile, list = this.store.equipList(w), cur = this.store.wardCurrent(w), done = p.wards[w] || 0, meta = this.store.wardMeta(w);
      /* 8 ekipmanın odadaki yerleri (yüzde): arka duvar, orta, ön sıra */
      const SPOTS = [[14, 34], [38, 30], [62, 30], [86, 34], [22, 62], [50, 58], [78, 62], [50, 84]];
      const full = done >= list.length;
      const slots = list.map((it, k) => {
        const [x, y] = SPOTS[k % SPOTS.length];
        const state = k < done ? 'on' : cur && k === cur.k ? 'next' : 'off';
        const prog = state === 'next' && cur ? cur.owned / it.parts.length : 0;
        return h('span', {
          class: 'rs ' + state + (fresh === it.id ? ' fresh' : ''),
          style: `left:${x}%;top:${y}%;--p:${(0.25 + prog * 0.6).toFixed(2)}`,
          title: it.name, text: state === 'off' ? '' : it.emoji
        });
      });
      const people = full ? [
        h('span', { class: 'rp nurse', text: '👩‍⚕️' }),
        h('span', { class: 'rp walk', text: '🧑‍🦽' }),
        h('span', { class: 'rp walk2', text: '🧒' })
      ] : [];
      return h('div', { class: 'room' + (full ? ' full' : '') },
        h('div', { class: 'room-wall' }, h('span', { class: 'room-sign', text: `${meta.icon} ${meta.name}` }), h('span', { class: 'room-win' }), h('span', { class: 'room-win r' })),
        h('div', { class: 'room-floor' }),
        slots, people);
    }
    /* Hastane binası: her servis bir oda, katlar alttan yukarı büyür */
    buildingModal() {
      const p = this.store.profile, n = this.store.wardCount();
      const totalEq = Array.from({ length: n }, (_, w) => this.store.equipList(w).length).reduce((a, b) => a + b, 0);
      const doneEq = p.wards.slice(0, n).reduce((a, b) => a + b, 0);
      const rooms = Array.from({ length: n }, (_, w) => {
        const m = this.store.wardMeta(w), open = this.store.wardOpen(w), done = p.wards[w] || 0, list = this.store.equipList(w);
        const full = done >= list.length, cost = this.store.partCost(w), can = open && cost !== null && p.coins >= cost;
        return h('button', { class: 'bd-room' + (open ? '' : ' closed') + (full ? ' full' : '') + (can ? ' can' : ''), disabled: !open, onclick: () => { this.closeModal(); this.wardModal(w); } },
          h('span', { class: 'bd-ic', text: open ? m.icon : '🔒' }),
          h('b', { text: m.name }),
          h('span', { class: 'bd-dots' }, list.map((_, k) => h('i', { class: k < done ? 'on' : '' }))),
          h('small', { text: !open ? `Bölüm ${m.openAt + 1}` : full ? '✔ Tam donanım' : `${done}/${list.length}` }),
          full ? h('span', { class: 'bd-walk', text: ['🧑‍🦽', '👵', '🧒', '👨'][w % 4] }) : null);
      });
      /* İki oda bir kat; zemin kat en altta */
      const floors = [];
      for (let k = 0; k < rooms.length; k += 2) floors.push(h('div', { class: 'bd-floor' }, h('span', { class: 'bd-no', text: k / 2 === 0 ? 'Z' : String(k / 2) }), rooms[k], rooms[k + 1] || h('div', { class: 'bd-room empty' })));
      floors.reverse();
      this.modal([
        h('div', { class: 'bd' },
          h('div', { class: 'bd-roof' }, h('span', { text: '⚕️' }), h('b', { text: 'Şifa Hastanesi' }), h('small', { text: `Donanım %${Math.round(doneEq / Math.max(1, totalEq) * 100)} · ${doneEq}/${totalEq} ekipman` })),
          h('div', { class: 'bd-body' }, floors),
          h('div', { class: 'bd-ground' }, h('span', { class: 'bd-tree', text: '🌳' }), h('span', { class: 'bd-amb', text: '🚑' }), h('span', { class: 'bd-tree r', text: '🌳' }))),
        h('button', { class: 'btn ghost', text: 'Kapat', onclick: () => this.closeModal() })
      ], { cls: 'wide' });
      /* Açılınca en üstteki açık kata kaydırılır */
      setTimeout(() => { const top = document.querySelector('.bd-room:not(.closed):not(.empty)'); if (top) top.scrollIntoView({ block: 'center' }); }, 60);
    }
    /* Servis donanımı: ekipmanlar parça parça alınır, tamamlanan her ekipman altını kalıcı artırır */
    wardModal(w) {
      /* Pencere her parça alımında kapanıp açılmaz, yerinde güncellenir */
      const holder = h('div', {});
      this.modal([holder], { cls: 'wide', onClose: () => this.setTab('map') });
      const draw = fresh => holder.replaceChildren(...this.wardContent(w, fresh, draw));
      draw(null);
    }
    wardContent(w, fresh, redraw) {
      const p = this.store.profile, world = this.store.wardMeta(w), list = this.store.equipList(w), cur = this.store.wardCurrent(w), cost = this.store.partCost(w);
      const items = h('div', { class: 'eq-list' }, list.map((it, k) => {
        const state = k < p.wards[w] ? 'done' : cur && k === cur.k ? 'cur' : 'later';
        return h('div', { class: 'eq ' + state + (fresh === it.id ? ' fresh' : '') },
          h('span', { class: 'eq-i', text: state === 'later' ? '❔' : it.emoji }),
          h('span', { class: 'eq-n', text: it.name }),
          h('span', { class: 'eq-s', text: state === 'done' ? '✔' : state === 'cur' ? `${cur.owned}/${it.parts.length}` : '' }));
      }));
      let focus = null;
      if (cur) {
        const it = cur.item;
        focus = h('div', { class: 'eq-focus' },
          h('div', { class: 'eq-big', text: it.emoji }),
          h('b', { text: it.name }),
          h('p', { class: 'small', text: it.desc }),
          h('div', { class: 'parts' }, it.parts.map((pt, i) => h('span', { class: 'part' + (i < cur.owned ? ' on' : '') + (i === cur.owned - 1 && fresh === 'part' ? ' pop' : ''), text: (i < cur.owned ? '✔ ' : '') + pt }))),
          h('button', { class: 'btn primary', disabled: p.coins < cost, text: `🔧 ${it.parts[cur.owned]} al · ${fmt(cost)} 🪙`, onclick: () => {
            const r = this.store.buyPart(w);
            if (!r) return;
            if (r.completed) {
              const wardDone = !this.store.wardCurrent(w);
              this.sound.play(wardDone ? 'wardComplete' : 'equip'); this.haptic(wardDone ? 45 : 25);
              this.toast(`${r.item.emoji} ${r.item.name} tamamlandı!` + (r.gifts.length ? ` Hediye: ${r.gifts.map(k => M.BOOSTERS[k].icon).join(' ')}` : ''));
            }
            else this.sound.play('equip');
            redraw(r.completed ? r.item.id : 'part');
            this.renderTop();
          } }),
          p.coins < cost ? h('p', { class: 'small muted', text: `Altının: ${fmt(p.coins)} 🪙` }) : null);
      }
      return [this.roomScene(w, fresh), h('h2', { text: `${world.icon} ${world.name}` }),
        h('p', { class: 'muted small', text: `${p.wards[w]}/${list.length} ekipman tamam. ${M.EQUIP_REWARD_TEXT}` }),
        focus || h('p', { class: 'reward', text: 'Servis tamamen donatıldı! 🎉' }),
        items,
        h('button', { class: 'btn ghost', text: 'Kapat', onclick: () => this.closeModal() })];
    }

    tabTasks(c) {
      const st = this.store.dailyState();
      c.append(h('h2', { text: 'Günlük Giriş' }));
      const row = h('div', { class: 'daily-row' });
      M.DAILY_REWARDS.forEach((r, i) => {
        const done = st.claimed ? i <= st.day : i < st.day, now = !st.claimed && i === st.day;
        row.append(h('div', { class: 'day' + (done ? ' done' : '') + (now ? ' now' : '') },
          h('small', { text: `${i + 1}. gün` }), h('b', { text: done ? '✓' : `${r.coins}` }), h('span', { text: r.booster ? M.BOOSTERS[r.booster].icon : '🪙' })));
      });
      c.append(row);
      if (!st.claimed) c.append(h('button', { class: 'btn primary', text: 'Ödülü Al', onclick: () => this.claimDaily() }));
      c.append(h('h2', { text: 'Bugünün Görevleri' }));
      this.store.missions().forEach((m, i) => {
        const ok = m.progress >= m.goal;
        c.append(h('div', { class: 'task' },
          h('div', { class: 'task-main' }, h('b', { text: m.text }),
            h('span', { class: 'bar' }, h('i', { style: `width:${Math.min(100, m.progress / m.goal * 100)}%` })),
            h('small', { text: `${fmt(Math.min(m.progress, m.goal))} / ${fmt(m.goal)}` })),
          m.claimed ? h('span', { class: 'chip', text: '✓ Alındı' })
            : h('button', { class: 'btn tiny' + (ok ? ' primary' : ''), disabled: !ok, text: `+${m.reward} 🪙`, onclick: () => { const v = this.store.claimMission(i); if (v) { this.sound.play('coin'); this.toast(`+${v} altın`); this.setTab('tasks'); } } })));
      });
      const p = this.store.profile;
      c.append(h('h2', { text: `Başarımlar (${Object.keys(p.achievements).length}/${M.ACHIEVEMENTS.length})` }));
      const g = h('div', { class: 'ach-grid' });
      for (const a of M.ACHIEVEMENTS) {
        const got = !!p.achievements[a.id];
        g.append(h('div', { class: 'ach' + (got ? ' got' : '') }, h('span', { text: got ? a.icon : '🔒' }), h('b', { text: a.name }), h('small', { text: `${a.desc} · ${a.coins} 🪙` })));
      }
      c.append(g);
    }

    tabShop(c) {
      const p = this.store.profile;
      c.append(h('p', { class: 'muted small center', text: 'Her şey oyunda kazanılan altınla alınır. Gerçek para yok.' }));
      c.append(h('h2', { text: 'Güçlendiriciler' }));
      for (const k in M.BOOSTERS) {
        const b = M.BOOSTERS[k], open = this.store.boosterUnlocked(k);
        c.append(h('div', { class: 'shop-item' }, h('span', { class: 'si', text: open ? b.icon : '🔒' }),
          h('div', {}, h('b', { text: open ? `${b.name} (${p.boosters[k]})` : b.name }), h('small', { text: open ? b.desc : `Bölüm ${b.unlock + 1} ile açılır.` })),
          open ? h('button', { class: 'btn tiny primary', disabled: p.coins < b.price, text: `${b.price} 🪙`, onclick: () => { if (this.store.buyBooster(k)) { ST().bought(k); this.sound.play('buy'); this.setTab('shop'); } } }) : h('span', { class: 'chip', text: 'Kilitli' })));
      }
      c.append(h('h2', { text: 'Kalıcı Yükseltmeler' }));
      for (const k in M.UPGRADES) {
        const u = M.UPGRADES[k], lvl = p.upgrades[k], cost = this.store.upgradeCost(k);
        c.append(h('div', { class: 'shop-item' }, h('span', { class: 'si', text: u.icon }),
          h('div', {}, h('b', { text: u.name }), h('small', { text: u.desc }),
            h('span', { class: 'pips' }, Array.from({ length: u.max }, (_, i) => h('i', { class: i < lvl ? 'on' : '' })))),
          cost === null ? h('span', { class: 'chip', text: 'SON' })
            : h('button', { class: 'btn tiny primary', disabled: p.coins < cost, text: `${fmt(cost)} 🪙`, onclick: () => { if (this.store.buyUpgrade(k)) { this.sound.play('buy'); this.setTab('shop'); } } })));
      }
      for (const [kind, title] of [['bottle', 'Şişe Görünümleri'], ['belt', 'Bant Görünümleri']]) {
        c.append(h('h2', { text: title }));
        const g = h('div', { class: 'skin-grid' });
        for (const s of M.SKINS[kind]) {
          const owned = p.skins.owned.includes(s.id), on = p.skins[kind] === s.id;
          const pv = h('canvas', { width: 120, height: 120, class: 'skin-pv' });
          const x = pv.getContext('2d');
          if (kind === 'bottle') { x.scale(2, 2); R.drawBottle(x, 14, 6, 32, 48, { id: 1, color: 6, cap: 10, fill: 7 }, { skin: s.id, preview: true }); }
          else { const gr = x.createLinearGradient(0, 0, 0, 120); gr.addColorStop(0, s.a); gr.addColorStop(1, s.b); x.fillStyle = gr; x.fillRect(0, 30, 120, 60); x.fillStyle = 'rgba(255,255,255,.18)'; for (let i = 0; i < 6; i++) x.fillRect(i * 22 + 4, 30, 8, 60); }
          g.append(h('button', { class: 'skin' + (on ? ' on' : ''), disabled: !owned && p.coins < s.price, onclick: () => { if (this.store.buySkin(kind, s.id)) { this.sound.play('buy'); this.setTab('shop'); } } },
            pv, h('b', { text: s.name }), h('small', { text: on ? 'Kullanılıyor' : owned ? 'Seç' : `${fmt(s.price)} 🪙` })));
        }
        c.append(g);
      }
    }

    tabAlbum(c) {
      const p = this.store.profile;
      const count = LV.ARTS.filter((_, i) => p.stars[i]).length;
      c.append(h('h2', { text: `Şifa Albümü (${count}/${LV.ARTS.length})` }), h('p', { class: 'muted small', text: 'Tamamladığın her resim buraya eklenir.' }));
      /* Yalnızca ulaşılan servisler çizilir; kalanlar tek satırda kalır (400 küçük resim yavaş açılırdı) */
      const reach = Math.floor(Math.min(p.unlocked, LV.LEVEL_COUNT - 1) / LV.PER_WORLD);
      /* Eski servisler istenince açılır: zayıf telefonda albüm hızlı açılsın */
      const fromW = this.albumAll ? 0 : Math.max(0, reach - 3);
      if (fromW > 0) c.append(h('button', { class: 'btn ghost small', style: 'width:100%;margin:6px 0', text: `▸ Önceki ${fromW} servisin resimlerini göster`, onclick: () => { this.albumAll = true; this.setTab('album'); } }));
      LV.WORLDS.forEach((w, wi) => {
        if (wi > reach || wi < fromW) return;
        const got = Array.from({ length: LV.PER_WORLD }, (_, i) => p.stars[wi * LV.PER_WORLD + i] ? 1 : 0).reduce((a, b) => a + b, 0);
        c.append(h('h3', { text: `${w.icon} ${w.name} · ${got}/${LV.PER_WORLD}` }));
        const g = h('div', { class: 'album' });
        for (let i = 0; i < LV.PER_WORLD; i++) {
          const idx = wi * LV.PER_WORLD + i, got = !!p.stars[idx];
          g.append(h('div', { class: 'al-item' + (got ? ' got' : '') }, R.artThumb(idx, 58, got), h('small', { text: got ? LV.ARTS[idx].n : '???' })));
        }
        c.append(g);
      });
      if (reach < LV.WORLDS.length - 1) c.append(h('p', { class: 'muted small center', text: `🔒 ${LV.WORLDS.length - 1 - reach} servis daha seni bekliyor (${(LV.WORLDS.length - 1 - reach) * LV.PER_WORLD} resim)` }));
    }

    tabProfile(c) {
      const p = this.store.profile, r = this.store.rank(), s = p.stats;
      c.append(h('div', { class: 'profile-head' }, h('span', { class: 'ava big', text: p.avatar }),
        h('div', {}, h('h2', { text: p.name }), h('b', { class: 'rank', text: r.name }),
          h('span', { class: 'bar' }, h('i', { style: `width:${Math.round(r.progress * 100)}%` })),
          h('small', { text: r.next ? `${r.next} için ${fmt(r.toNext)} XP` : 'En yüksek unvan!' }))));
      const stats = [['Galibiyet', s.wins], ['Toplam Kum', s.grains], ['En İyi Skor', s.bestScore], ['En Yüksek Kombo', s.maxCombo], ['Güçlendiricisiz', s.pure], ['Oynama (dk)', Math.round(s.playTime / 60)]];
      c.append(h('div', { class: 'stats' }, stats.map(([k, v]) => h('div', {}, h('b', { text: fmt(v) }), h('small', { text: k })))));
      const board = this.store.leaderboard();
      if (board.length > 1) {
        c.append(h('h2', { text: 'Bu Cihazın Sıralaması' }));
        board.forEach((u, i) => {
          c.append(h('div', { class: 'lb' + (u.id === p.id ? ' me-row' : '') }, h('b', { text: ['🥇', '🥈', '🥉'][i] || i + 1 }), h('span', { text: `${u.avatar} ${u.name}` }), h('small', { text: u.rank }), h('b', { text: `★ ${u.stars}` })));
        });
      }
      c.append(h('h2', { text: 'Ayarlar' }));
      [['sound', 'Ses efektleri'], ['music', 'Müzik'], ['haptic', 'Titreşim'], ['colorblind', 'Renk körü modu (şişelerde simge)'], ['tips', 'Bölüm arası sağlık bilgileri'], ['calm', 'Animasyonları azalt']].forEach(([k, label]) => {
        c.append(h('label', { class: 'toggle' }, h('span', { text: label }),
          h('input', { type: 'checkbox', checked: p.settings[k] ? 'checked' : null, onchange: e => { p.settings[k] = e.target.checked; this.store.save(); this.applySettings(); } }), h('i', {})));
      });
      c.append(h('div', { class: 'stack' },
        h('button', { class: 'btn', text: 'Adını ve Görünümünü Değiştir', onclick: () => this.renameModal() }),
        h('button', { class: 'btn', text: p.pin ? 'PIN’i Kaldır' : 'PIN Ekle', onclick: () => this.pinModal() }),
        h('button', { class: 'btn', text: 'Oyuncu Değiştir', onclick: () => { this.store.logout(); this.showLogin(); } }),
        h('button', { class: 'btn danger', text: 'Profili Sil', onclick: () => this.deleteModal() }),
        h('button', { class: 'btn ghost', text: '🔒 Gizlilik ve Bilgilendirme', onclick: () => this.privacyModal() })));
      if (ST().owner) c.append(h('button', { class: 'btn primary', style: 'margin-top:10px', text: '📊 Oyuncu İstatistikleri', onclick: () => this.statsModal() }));
      if (ST().active) c.append(h('p', { class: 'muted small center', text: 'Anonim oyun istatistiği: bölüm sonuçların, isim ya da e-posta olmadan, claude.ai hesabına bağlı ve kimliğini göstermeyen bir numarayla kaydedilir.' }));
      c.append(h('p', { class: 'muted small center', text: 'Sağlık bilgileri genel bilgilendirme amaçlıdır, doktor tavsiyesi yerine geçmez. Acil durumda 112’yi ara.' }));
    }
    /* Yalnızca sayfa sahibine: tüm oyuncuların anonim özeti */
    async statsModal() {
      const body = h('div', { class: 'statbox' }, h('p', { class: 'muted', text: 'Yükleniyor…' }));
      this.modal([h('h2', { text: '📊 Oyuncu İstatistikleri' }), body, h('button', { class: 'btn ghost', text: 'Kapat', onclick: () => this.closeModal() })], { cls: 'wide' });
      let rows = null;
      try { rows = await Promise.race([ST().all(), new Promise(r => setTimeout(() => r('timeout'), 10000))]); } catch (e) { rows = null; }
      body.innerHTML = '';
      if (rows === 'timeout' || !rows) { body.append(h('p', { class: 'err', text: rows === 'timeout' ? 'Veriye şu an ulaşılamıyor, biraz sonra tekrar dene.' : 'İstatistik bu görünümde kullanılamıyor.' })); return; }
      if (!rows.length) { body.append(h('p', { class: 'muted', text: 'Henüz kayıt yok.' })); return; }
      const now = Date.now(), week = rows.filter(r => now - (r.last || 0) < 7 * 864e5).length;
      const mins = rows.reduce((a, r) => a + (r.playSec || 0), 0) / 60, sess = rows.reduce((a, r) => a + (r.sessions || 0), 0);
      body.append(h('div', { class: 'stats' }, [['Oyuncu', rows.length], ['Son 7 gün', week], ['Oturum', sess], ['Toplam dk', Math.round(mins)], ['Kişi başı dk', Math.round(mins / rows.length)], ['Canlandırma', rows.reduce((a, r) => a + (r.revives || 0), 0)]].map(([k, v]) => h('div', {}, h('b', { text: fmt(v) }), h('small', { text: k })))));
      /* Bölüm hunisi: kaç kişi ulaştı, kazanma oranı, en çok nerede bırakılıyor */
      const agg = {};
      for (const r of rows) for (const k in r.levels || {}) {
        const x = r.levels[k], a = agg[k] || (agg[k] = { p: 0, s: 0, w: 0, l: 0, q: 0, bt: [] });
        a.p++; a.s += x.s || 0; a.w += x.w || 0; a.l += x.l || 0; a.q += x.q || 0;
        if (x.bt) a.bt.push(x.bt);
      }
      const stopAt = {};
      for (const r of rows) if (r.maxLevel) stopAt[r.maxLevel] = (stopAt[r.maxLevel] || 0) + 1;
      const keys = Object.keys(agg).sort((a, b) => (+a || 999) - (+b || 999));
      const table = h('table', { class: 'stat-table' }, h('tr', {}, ['Bölüm', 'Kişi', 'Deneme', 'Kazanma', 'Bırakan', 'Süre'].map(t => h('th', { text: t }))));
      for (const k of keys) {
        const a = agg[k], tries = a.w + a.l + a.q, rate = tries ? Math.round(a.w / tries * 100) : 0;
        const med = a.bt.length ? a.bt.sort((x, y) => x - y)[Math.floor(a.bt.length / 2)] : 0;
        table.append(h('tr', { class: rate && rate < 40 ? 'hard' : '' },
          h('td', { text: +k ? k : k === 'gunluk' ? 'Günlük' : 'Sonsuz' }), h('td', { text: a.p }), h('td', { text: a.s }),
          h('td', { text: tries ? `%${rate}` : '-' }), h('td', { text: +k ? (stopAt[k] || 0) : '-' }), h('td', { text: med ? `${med} sn` : '-' })));
      }
      body.append(h('h3', { text: 'Bölümler' }), h('p', { class: 'muted small', text: '"Bırakan": en son bu bölüme kadar gelen oyuncu sayısı. Kazanma oranı %40 altındaki satırlar kırmızıdır.' }), h('div', { class: 'tscroll' }, table));
      const boost = {};
      for (const r of rows) for (const k in r.boosters || {}) boost[k] = (boost[k] || 0) + r.boosters[k];
      const bl = Object.keys(boost);
      if (bl.length) body.append(h('h3', { text: 'Güçlendirici kullanımı' }), h('p', { class: 'small', text: bl.map(k => `${(M.BOOSTERS[k] || {}).icon || ''} ${(M.BOOSTERS[k] || {}).name || k}: ${boost[k]}`).join(' · ') }));
    }
    /* Uygulama içi gizlilik özeti (tam metin mağaza sayfasındaki gizlilik politikası bağlantısındadır) */
    privacyModal() {
      const web = ST().active;
      const items = [
        ['Ne saklanır?', 'Profil adı (takma ad olabilir), seçtiğin simge, isteğe bağlı PIN (geri çevrilemeyen tuzlanmış karma değeri olarak; PIN’in kendisi saklanmaz), ilerlemen ve ayarların.'],
        ['Nerede saklanır?', web ? 'Bu tarayıcıda. Oyun ilerlemen sunucuya gönderilmez.' : 'Bu cihazda. Uygulama internete bağlanmaz, hiçbir veri toplamaz ve kimseyle paylaşmaz. Telefonunda Android yedeklemesi açıksa ilerlemen, yeni telefona geçince geri gelsin diye Google hesabının yedeğine dahil edilebilir.'],
        ['Nasıl silinir?', 'Profil ekranındaki "Profili Sil" düğmesiyle ya da uygulamayı kaldırarak tüm verilerin silinir.'],
        ['Reklam', 'Şu anda reklam yoktur.'],
        ['Sağlık bilgileri', 'Bölüm aralarındaki bilgiler genel bilgilendirme amaçlıdır; doktor tavsiyesi, teşhis ya da tedavi yerine geçmez. Bu oyun bir tıbbi uygulama değildir. Acil durumda 112’yi ara.'],
        ['Çocuklar', 'Profil adında gerçek isim kullanmana gerek yok; bir takma ad yeterli.']
      ];
      if (web) items.splice(2, 0, ['Web sürümü istatistiği', 'Web sürümünde bölüm sonuçları, isim ya da e-posta olmadan, kimliğini göstermeyen bir numarayla oyunu geliştirmek için kaydedilir.']);
      this.modal([h('div', { class: 'big-ico', text: '🔒' }), h('h2', { text: 'Gizlilik ve Bilgilendirme' }),
        ...items.map(([t, d]) => h('p', { class: 'small', style: 'text-align:left' }, h('b', { text: t + ' ' }), d)),
        PRIVACY_URL ? h('button', { class: 'btn', text: 'Tam Gizlilik Politikası', onclick: () => window.open(PRIVACY_URL, '_blank') }) : null,
        h('button', { class: 'btn primary', text: 'Kapat', onclick: () => this.closeModal() })], { cls: 'wide' });
    }
    renameModal() {
      const p = this.store.profile;
      let avatar = p.avatar;
      const name = h('input', { class: 'field', maxlength: 16, value: p.name, autocomplete: 'off' });
      const err = h('p', { class: 'err' });
      const grid = h('div', { class: 'ava-grid' });
      M.AVATARS.forEach(a => {
        const b = h('button', { class: 'ava-pick' + (a === avatar ? ' on' : ''), text: a, onclick: () => { avatar = a; grid.querySelectorAll('.ava-pick').forEach(x => x.classList.remove('on')); b.classList.add('on'); } });
        grid.append(b);
      });
      const save = () => {
        const r = this.store.renameProfile(name.value, avatar);
        if (r.error) { err.textContent = r.error; return; }
        this.closeModal(); this.toast('Profil güncellendi'); this.setTab('profile');
      };
      name.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      this.modal([h('h2', { text: 'Profil' }), grid, name, err, h('button', { class: 'btn primary', text: 'Kaydet', onclick: save }), h('button', { class: 'btn ghost', text: 'Vazgeç', onclick: () => this.closeModal() })]);
    }
    pinModal() {
      const p = this.store.profile;
      if (p.pin) {
        this.askPin('PIN’i kaldırmak için gir', () => { this.store.setPin(null); this.toast('PIN kaldırıldı'); this.setTab('profile'); });
        return;
      }
      const input = h('input', { class: 'field pin', type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: '••••' });
      const err = h('p', { class: 'err' });
      const save = () => {
        if (!/^\d{4}$/.test(input.value) || !this.store.setPin(input.value)) { err.textContent = 'PIN 4 rakam olmalı.'; return; }
        this.closeModal(); this.toast('PIN eklendi'); this.setTab('profile');
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') save(); });
      this.modal([h('h2', { text: 'PIN Belirle' }), input, err, h('button', { class: 'btn primary', text: 'Kaydet', onclick: save })]);
    }
    askPin(title, ok) {
      const p = this.store.profile;
      const input = h('input', { class: 'field pin', type: 'password', inputmode: 'numeric', maxlength: 4, placeholder: '••••' });
      const err = h('p', { class: 'err' });
      const go = () => {
        const e = this.store.verifyPin(p, input.value);
        if (e) { err.textContent = e; input.value = ''; this.sound.play('blocked'); return; }
        this.closeModal();
        ok();
      };
      input.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
      this.modal([h('h2', { text: title }), input, err, h('button', { class: 'btn primary', text: 'Onayla', onclick: go }), h('button', { class: 'btn ghost', text: 'Vazgeç', onclick: () => this.closeModal() })]);
    }
    deleteModal() {
      const p = this.store.profile;
      const remove = () => { this.store.clearRun(); this.store.deleteProfile(p.id); this.showLogin(); };
      this.modal([h('h2', { text: 'Profil silinsin mi?' }), h('p', { text: `${p.name} profilindeki tüm ilerleme kalıcı olarak silinir. Bu işlem geri alınamaz.` }),
        h('button', { class: 'btn danger', text: 'Evet, sil', onclick: () => { this.closeModal(); if (p.pin) this.askPin('Silmek için PIN gir', remove); else remove(); } }),
        h('button', { class: 'btn', text: 'Vazgeç', onclick: () => this.closeModal() })]);
    }
    dailyModal() {
      if (this.screen !== 'home' || this.modalStack.length) return;
      const st = this.store.dailyState();
      if (st.claimed) return;
      const r = M.DAILY_REWARDS[st.day];
      this.modal([h('div', { class: 'big-ico', text: '🎁' }), h('h2', { text: `${st.day + 1}. Gün Ödülü` }),
        h('p', { class: 'reward', text: `${r.coins} 🪙` + (r.booster ? ` + ${M.BOOSTERS[r.booster].icon} ${M.BOOSTERS[r.booster].name}` : '') }),
        h('p', { class: 'muted small', text: 'Her gün gir, 7. günde büyük ödülü kap. Bir gün kaçırırsan seri başa döner.' }),
        h('button', { class: 'btn primary', text: 'Ödülü Al', onclick: () => { this.closeModal(); this.claimDaily(); } })]);
    }
    claimDaily() {
      const r = this.store.claimDaily();
      if (!r) return;
      this.sound.play('coin');
      this.toast(`+${r.coins} altın` + (r.booster ? ` ve ${M.BOOSTERS[r.booster].name}` : ''));
      this.setTab(this.tab);
    }
    chestModal() {
      const st = this.store.chestState();
      if (st.ready <= 0) {
        this.modal([h('div', { class: 'big-ico', text: '🧰' }), h('h2', { text: 'Yıldız Sandığı' }), h('p', { text: `Her ${st.every} yıldızda bir sandık açılır. ${st.left} yıldız kaldı.` }),
          h('span', { class: 'bar' }, h('i', { style: `width:${st.progress * 100}%` })), h('button', { class: 'btn', text: 'Tamam', onclick: () => this.closeModal() })]);
        return;
      }
      const r = this.store.openChest();
      this.sound.play('chest'); this.haptic(28);
      this.modal([h('div', { class: 'big-ico chest-open', text: '🎁' }), h('h2', { text: 'Sandık Açıldı!' }),
        h('p', { class: 'reward', text: `${r.coins} 🪙` + (r.booster ? ` + ${M.BOOSTERS[r.booster].icon} ${M.BOOSTERS[r.booster].name}` : '') }),
        h('button', { class: 'btn primary', text: 'Harika', onclick: () => { this.closeModal(); this.setTab('map'); } })]);
    }

    /* ---------- oyun başlatma ---------- */
    startLevel(idx) {
      this.mode = 'level';
      this.levelIndex = idx;
      this.begin(LV.buildLevel(idx), `Bölüm ${idx + 1}`);
      const intro = INTROS[idx];
      const p = this.store.profile, w = Math.floor(idx / LV.PER_WORLD), world = LV.WORLDS[w];
      /* Yeni servise ilk girişte Başhemşire Nur servisi tanıtır; aynı bölümde yeni mekanik varsa aynı pencerede anlatılır */
      const worldIntro = idx % LV.PER_WORLD === 0 && SY.intro(w) && !p.tutorial['w' + w];
      const mech = intro && !p.tutorial['i' + idx] && !(idx === 0 && !p.tutorial.basic);
      const coachFirst = idx === 0 && !p.tutorial.basic;
      if (worldIntro || mech) {
        if (worldIntro) p.tutorial['w' + w] = 1;
        if (mech) p.tutorial['i' + idx] = 1;
        this.store.save();
        /* Pencere açıkken oyun durur: şişeler düşüş animasyonunun ilk karesinde havada kalmasın, animasyon pencere kapanınca oynar */
        this.renderer.introT = null; this.renderer.bossBanner = null;
        this.modal([
          worldIntro ? h('div', { class: 'story' },
            h('div', { class: 'story-who' }, h('span', { class: 'story-ava', text: SY.NURSE.icon }), h('div', {}, h('b', { text: SY.NURSE.name }), h('small', { text: `${world.icon} ${world.name}` }))),
            h('p', { class: 'story-say', text: SY.intro(w) })) : null,
          mech ? h('div', { class: 'big-ico', text: intro.icon }) : null,
          mech ? h('h2', { text: intro.title }) : null,
          mech ? h('p', { text: intro.text }) : null,
          h('button', { class: 'btn primary', text: mech ? 'Anladım' : 'Göreve Başla', onclick: () => this.closeModal() })
        ], { onClose: () => { this.paused = false; if (coachFirst) this.coach = { step: 0, t: 0 }; this.renderer.handle({ t: 'levelStart' }); } });
        this.paused = true;
      } else if (coachFirst) this.coach = { step: 0, t: 0 };
      else this.caseToast(idx);
    }
    /* Bölümün hastası kısa bir bildirimle tanıtılır; vizitede başhekim konuşur ve görev verir */
    caseToast(idx) {
      const pt = SY.patient(idx), def = this.game && this.game.def;
      if (!pt) return;
      if (def && def.boss) {
        this.toast(`${SY.CHIEF.icon} ${SY.CHIEF.name}: ${SY.bossLine(idx, LV.WORLDS[Math.floor(idx / LV.PER_WORLD)].name)}`);
        const goal = bossGoal(idx);
        setTimeout(() => this.toast(`👑 Vizite görevi: ${goal.text} (+${goal.coins} 🪙)`), 900);
      } else this.toast(`${pt.icon} Yeni vaka: ${pt.name} (${pt.age}) · ${pt.complaint}`);
    }
    /* Ağır hazırlıktan önce ekranda bilgi görünsün (bölüm üretimi ana iş parçacığını kısa süre meşgul eder) */
    busy(fn) {
      this.modal([h('div', { class: 'big-ico', text: '🩺' }), h('p', { text: 'Vardiya hazırlanıyor…' })], { locked: true });
      setTimeout(fn, 60);
    }
    startDaily() { this.busy(() => this.startDailyNow()); }
    startDailyNow() {
      const t = M.today(), s = M.hashStr('gunun-nobeti' + t);
      this.mode = 'daily';
      this.levelIndex = Math.min(this.store.profile.unlocked, 40);
      /* Resim yalnızca oyuncunun ulaştığı bölümlerden seçilir; zorluk ilerlemeyle biraz artar */
      const p = this.store.profile, reach = Math.max(10, Math.min(LV.ARTS.length, p.unlocked + 1));
      const art = s % reach, d = Math.min(0.9, 0.3 + (s % 40) / 100 + Math.min(0.2, p.unlocked / 1000));
      const def = this.solvable(k => LV.makeDef(art, d, { seed: (s % 90000) + 1000 + k * 113, belt: k > 2 ? 5 : undefined, walls: 0.12, frozen: 0.1, hidden: 0.1, wild: 1, locks: 1, casts: 1 }));
      this.begin(def, 'Günün Nöbeti');
    }
    /* Üretilen bölüm güçlü botla doğrulanmadan oyuncuya verilmez */
    solvable(make) {
      let def = null;
      /* Telefonda uzun donma olmasın diye deneme sayısı sınırlı; 3. denemeden sonra bant genişler */
      for (let k = 0; k < 6; k++) {
        def = make(k);
        const r = root.KumEngine.botPlay(def, {}, 8);
        if (r.won) { def.par = Math.max(12, Math.round(r.time * 1.25 + 4)); return def; }
      }
      return def;
    }
    startEndless(next) { this.busy(() => this.startEndlessNow(next)); }
    startEndlessNow(next) {
      if (!next) this.endless = { round: 0, score: 0 };
      const e = this.endless;
      e.round++;
      this.mode = 'endless';
      this.levelIndex = Math.min(59, e.round * 2);
      const seed = (Date.now() % 90000) + 1000 + e.round;
      const reach = Math.max(10, Math.min(LV.ARTS.length, this.store.profile.unlocked + 1));
      const art = Math.floor(Math.random() * reach), d = Math.min(1, 0.15 + e.round * 0.07);
      const def = this.solvable(k => LV.makeDef(art, d, { seed: seed + k * 113, belt: k > 2 ? 5 : undefined, walls: Math.min(0.25, e.round * 0.025), frozen: Math.min(0.2, e.round * 0.02), hidden: Math.min(0.2, e.round * 0.02), wild: e.round % 3 === 0 ? 1 : 0, locks: e.round > 2 ? 1 : 0, casts: e.round > 3 ? 1 : 0, cabinets: e.round > 5 ? 1 : 0, doses: e.round > 7 ? 1 : 0, rocks: e.round > 4 ? Math.min(3, Math.floor(e.round / 4)) : 0 }));
      this.begin(def, `Sonsuz · Tur ${e.round}`);
    }
    begin(def, title, existing) {
      this.closeAll();
      const p = this.store.profile;
      this.game = existing || new Game(def, p.upgrades);
      if (!existing) { this.coach = null; if (this.mode === 'level') this.store.clearRun(); ST().levelStart(this.mode, this.levelIndex); }
      $('g-streak').textContent = p.stats.streak > 1 ? `🔥${p.stats.streak}` : '';
      this.title = title;
      this.paused = false;
      this.endEvent = false;
      this.recorded = false;
      this.acc = 0;
      this.show('game');
      const belt = M.SKINS.belt.find(s => s.id === p.skins.belt) || M.SKINS.belt[0];
      Object.assign(this.renderer.opts, { skin: p.skins.bottle, beltA: belt.a, beltB: belt.b, colorblind: p.settings.colorblind });
      this.renderer.bombMode = false;
      this.renderer.evictMode = false;
      this.renderer.setGame(this.game);
      $('g-title').textContent = title;
      /* Bölüm modunda alt satır hastayı gösterir: oyuncu bir resmi değil bir hastayı iyileştirir */
      const pt = this.mode === 'level' ? SY.patient(this.levelIndex) : null;
      const who = pt ? `${pt.icon} ${pt.name} · ${pt.complaint}` : def.name;
      $('g-sub').textContent = def.boss ? `👑 Vizite · ${who}` : def.hard ? `🔥 Zor · ${who}` : who;
      $('s-game').classList.toggle('hard', !!(def.boss || def.hard));
      this.renderBoosters();
      this.updateHud();
      /* Müzik ruh hali ve giriş sesi: vizitede daha tempolu */
      this.sound.setMood(def.boss ? 'boss' : 'level');
      if (!existing) {
        if (def.boss) { this.sound.play('bossStart'); this.haptic(30); }
        else this.sound.play('levelStart');
        this.renderer.handle({ t: def.boss ? 'bossStart' : 'levelStart' });
      }
    }
    /* ---------- oyun içi ---------- */
    renderBoosters() {
      const p = this.store.profile, c = $('g-boosters');
      c.innerHTML = '';
      /* Kilitlilerden yalnızca sıradaki görünür: çubuk kalabalık olmaz */
      let lockedShown = false;
      for (const k in M.BOOSTERS) {
        const b = M.BOOSTERS[k], n = p.boosters[k];
        if (!this.store.boosterUnlocked(k)) {
          if (lockedShown) continue;
          lockedShown = true;
          c.append(h('button', { class: 'bst locked', 'aria-label': `${b.name}, Bölüm ${b.unlock + 1} ile açılır`, onclick: () => this.toast(`${b.name}, Bölüm ${b.unlock + 1} ile açılır`) },
            h('span', { class: 'bi', text: '🔒' }), h('small', { text: `Bölüm ${b.unlock + 1}` })));
          continue;
        }
        c.append(h('button', { class: 'bst' + ((this.renderer.bombMode && k === 'bomb') || (this.renderer.evictMode && k === 'evict') ? ' on' : ''), 'aria-label': b.name, onclick: () => this.useBooster(k) },
          h('span', { class: 'bi', text: b.icon }), h('small', { text: b.name }),
          h('em', { class: n ? '' : 'buy', text: n ? n : '+' })));
      }
    }
    updateHud() {
      const g = this.game;
      if (!g) return;
      $('g-score').textContent = fmt(g.score);
      const pct = Math.floor(100 - g.sandLeft / g.sandTotal * 100);
      $('g-left').style.width = pct + '%';
      $('g-pct').textContent = `%${pct} iyileşti`;
      $('g-time').textContent = g.time <= g.def.par ? `⭐ ${Math.ceil(g.def.par - g.time)} sn` : '⭐ süre geçti';
      $('g-time').classList.toggle('over', g.time > g.def.par);
    }
    useBooster(k) {
      const g = this.game, p = this.store.profile, b = M.BOOSTERS[k];
      if (!g || g.over || this.paused || !this.store.boosterUnlocked(k)) return;
      if (p.boosters[k] <= 0) { this.buyQuick(k); return; }
      if (k === 'bomb') {
        this.renderer.bombMode = !this.renderer.bombMode;
        this.renderer.evictMode = false;
        if (this.renderer.bombMode) this.toast('Monitörde bir yere dokun');
        this.renderBoosters();
        return;
      }
      if (k === 'evict') {
        if (!g.belt.length) { this.sound.play('blocked'); this.toast('Bantta şişe yok'); return; }
        this.renderer.evictMode = !this.renderer.evictMode;
        this.renderer.bombMode = false;
        if (this.renderer.evictMode) this.toast('Banttaki şişeye dokun');
        this.renderBoosters();
        return;
      }
      const ok = k === 'undo' ? g.undo() : k === 'shuffle' ? g.shuffle() : k === 'slot' ? g.addSlot() : g.magnet();
      if (!ok) { this.sound.play('blocked'); this.toast(k === 'undo' ? 'Geri alınacak şişe yok' : k === 'slot' ? 'En fazla 2 ek yer' : k === 'magnet' ? 'Önce banda şişe gönder' : 'Şu an kullanılamaz'); return; }
      this.store.useBooster(k);
      ST().booster(k);
      this.sound.play(k === 'undo' ? 'undo' : k === 'shuffle' ? 'shuffle' : k === 'slot' ? 'slot' : 'magnet');
      if (k === 'shuffle' || k === 'magnet') this.haptic(22);
      this.renderBoosters();
      this.renderer.layout();
    }
    buyQuick(k) {
      const b = M.BOOSTERS[k], p = this.store.profile;
      const wasPaused = this.paused;
      this.paused = true;
      this.modal([h('div', { class: 'big-ico', text: b.icon }), h('h2', { text: b.name }), h('p', { text: b.desc }), h('p', { class: 'muted', text: `Altının: ${fmt(p.coins)} 🪙` }),
        h('button', { class: 'btn primary', disabled: p.coins < b.price, text: `${b.price} 🪙 ile Al`, onclick: () => { if (this.store.buyBooster(k)) ST().bought(k); this.sound.play('buy'); this.closeModal(); this.renderBoosters(); } }),
        h('button', { class: 'btn', text: 'Vazgeç', onclick: () => this.closeModal() })], { onClose: () => { this.paused = wasPaused; } });
    }
    onBoardTap(e) {
      const g = this.game;
      if (!g || g.over || this.paused) return;
      const hit = this.renderer.hit(e.clientX, e.clientY);
      if (!hit) return;
      if (this.renderer.evictMode) {
        if (hit.type !== 'belt') return;
        if (g.evict(hit.id)) {
          this.store.useBooster('evict');
          ST().booster('evict');
          this.sound.play('undo');
          this.haptic(25);
          this.renderer.evictMode = false;
          this.renderBoosters();
        }
        return;
      }
      if (this.renderer.bombMode) {
        if (hit.type !== 'art') return;
        this.renderer._bx = this.renderer.artToScreen(hit.x, hit.y).x;
        this.renderer._by = this.renderer.artToScreen(hit.x, hit.y).y;
        if (g.bomb(hit.x, hit.y)) {
          this.store.useBooster('bomb');
          ST().booster('bomb');
          this.sound.play('bomb');
          this.haptic(45);
          this.renderer.bombMode = false;
          this.renderBoosters();
        } else this.toast('Burada kum yok');
        return;
      }
      if (hit.type !== 'cell') return;
      const v = g.board[hit.i];
      if (!v || v.wall) return;
      if (g.launch(hit.i)) { this.sound.play('launch', Math.max(0, g.belt.length - 1)); this.persist(); }
      else {
        this.sound.play('blocked'); this.haptic(15);
        if (g.belt.length >= g.beltCap && g.isOpen(hit.i)) this.toast('Bant dolu!');
      }
    }
    pauseMenu() {
      if (!this.game || this.game.over || this.paused) return;
      this.paused = true;
      const p = this.store.profile, streak = p.stats.streak;
      this.persist();
      const quit = fn => () => { ST().levelEnd(this.mode, this.levelIndex, { quit: true }); this.store.breakStreak(); this.store.clearRun(); this.closeAll(); fn(); };
      /* Moladaki bilgi, bölüm sonunda çıkacak olanla aynı olmasın */
      const tip = p.settings.tips ? T.tipAt(p.tipIndex + 17, p.tipSeed) : null;
      this.modal([h('h2', { text: 'Mola' }),
        tip ? h('div', { class: 'tip-card' }, h('b', { text: `${tip.i} ${tip.c}` }), tip.t, h('small', { text: T.DISCLAIMER })) : null,
        streak > 1 ? h('p', { class: 'small', text: `🔥 Çıkarsan ${streak} galibiyet serin bozulur.` }) : null,
        h('button', { class: 'btn primary', text: 'Devam Et', onclick: () => this.closeModal() }),
        h('button', { class: 'btn', text: 'Yeniden Başla', onclick: quit(() => this.restart()) }),
        h('button', { class: 'btn ghost', text: 'Haritaya Dön', onclick: quit(() => this.exitToMap()) })], { locked: true, onClose: () => { this.paused = false; this.last = 0; } });
      this.modalStack[this.modalStack.length - 1].backCloses = true;
    }
    restart() {
      if (this.mode === 'level') this.startLevel(this.levelIndex);
      else if (this.mode === 'daily') this.startDaily();
      else this.startEndless();
    }
    exitToMap() {
      this.game = null;
      this.coach = null;
      this.renderer.coachCell = null;
      $('g-coach').classList.remove('on');
      this.paused = false;
      this.sound.setMood('map');
      this.show('home');
      this.setTab('map');
      /* Günlük ödül, haritadaki kilit animasyonu bittikten sonra açılır */
      if (this.store.profile.stats.wins > 0 && !this.store.dailyState().claimed) setTimeout(() => this.dailyModal(), 1400);
    }

    /* ---------- ana döngü ---------- */
    loop(t) {
      requestAnimationFrame(x => this.loop(x));
      if (this.screen !== 'game' || !this.game) { this.last = t; return; }
      const dt = Math.min(0.05, this.last ? (t - this.last) / 1000 : 0.016);
      this.last = t;
      const g = this.game;
      /* Taburcu ya da Şok Cihazı seçiliyken oyun durur: hareketli şişeye dokunmak gerekmez */
      const aiming = this.renderer.evictMode || this.renderer.bombMode;
      if (!this.paused && !g.over && !aiming) {
        /* Son kum taneleri kısa bir ağır çekimle düşer */
        const slow = !this.store.profile.settings.calm && g.sandLeft > 0 && g.sandLeft / g.sandTotal < 0.012;
        this.acc += slow ? dt * 0.5 : dt;
        if (root.KumStats) root.KumStats.tick(dt);
        let n = 0;
        while (this.acc >= DT && n < 3) { g.step(); this.acc -= DT; n++; }
        if (n === 3) this.acc = 0;
      }
      this.processEvents();
      this.stallHint(g);
      this.updateCoach(this.paused ? 0 : dt);
      this.renderer.frame(this.paused ? 0 : dt);
      if (this.renderer.justBeat && g.belt.length >= g.beltCap && !g.over && !this.paused) this.sound.play('pulse');
      this.updateHud();
      if (g.over && !this.endEvent) {
        this.endEvent = true;
        /* Sonuç, pencere açılmadan hemen kaydedilir */
        if (g.won) { this.record(); this.store.clearRun(); ST().levelEnd(this.mode, this.levelIndex, { won: true, stars: this.result && this.result.stars, time: g.time }); }
        else { this.persist(true); ST().levelEnd(this.mode, this.levelIndex, { won: false }); }
        /* Kazanınca hastanın yeniden canlanma animasyonu görünsün, pencere sonra açılsın */
        setTimeout(() => { if (this.game === g) (g.won ? this.onWin() : this.onLose()); }, g.won ? 2100 : 650);
      }
    }
    /* Bant birkaç saniye kum toplayamazsa oyuncu sessizce beklemez: ne yapacağı söylenir */
    stallHint(g) {
      /* Ölçüt: son 4 oyun saniyesinde kumun %1'inden azı toplandı (damla damla toplama da takılma sayılır) */
      if (!this.stallRef || this.stallRef.g !== g || this.stallRef.left - g.sandLeft > g.sandTotal * 0.01 || g.belt.length === 0) {
        this.stallRef = { g, t: g.time, left: g.sandLeft };
        this.stallShown = false;
      }
      const stuck = !g.over && !this.paused && g.belt.length > 0 && g.time - this.stallRef.t > 4 && g.anyLaunch();
      const btn = document.querySelector('.bst[aria-label="Taburcu"]');
      if (btn) btn.classList.toggle('pulse', stuck && this.store.profile.boosters.evict > 0);
      if (stuck && !this.stallShown) {
        this.stallShown = true;
        this.toast('Banttaki şişeler kum bulamıyor: alttaki renge uyan şişe gönder' + (this.store.boosterUnlocked('evict') ? ' ya da 🚪 Taburcu kullan' : ''));
      }
    }
    processEvents() {
      const r = this.renderer;
      for (const ev of this.game.drainEvents()) {
        r.handle(ev);
        switch (ev.t) {
          case 'grain': this.sound.play('grain'); break;
          case 'gem': this.sound.play('gem'); break;
          case 'done':
            this.sound.play('done', ev.combo);
            /* Kombo eşiklerinde (3, 5, 8 ve sonrası) ayrı patlama sesi */
            if (ev.combo === 3 || ev.combo === 5 || ev.combo >= 8) { this.sound.play('combo', ev.combo); this.haptic(ev.combo >= 8 ? 35 : 25); }
            break;
          case 'merge': this.sound.play('merge'); this.haptic(18); break;
          case 'crumble': this.sound.play('crumble'); this.haptic(20); break;
          /* Son kum tanesi: hastanın iyileştiği imza an */
          case 'win': this.sound.play('heal'); this.haptic(40); break;
          case 'lose': this.sound.play('lose'); this.haptic(35); break;
          case 'revive': this.sound.play('revive'); this.haptic(28); break;
          case 'urgentSave': this.sound.play('coin'); this.sound.play('gem'); this.haptic(25); break;
          case 'unlink': this.haptic(15); break;
        }
      }
    }

    /* ---------- bölüm sonu ---------- */
    record() {
      if (this.recorded) return this.result;
      this.recorded = true;
      this.result = this.store.recordResult(this.mode, this.levelIndex, this.game);
      return this.result;
    }
    /* Sonuç penceresi parmağın altında açılınca yanlışlıkla basılmasın */
    armButtons(box) {
      box.style.pointerEvents = 'none';
      setTimeout(() => { box.style.pointerEvents = ''; }, 450);
    }
    countUp(el, value, prefix) {
      const t0 = performance.now(), dur = 650;
      const tick = t => {
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = (prefix || '') + fmt(value * (1 - Math.pow(1 - k, 3)));
        if (k < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }
    onWin() {
      const g = this.game, r = this.record(), p = this.store.profile;
      this.store.clearRun();
      const gifts = this.store.claimBoosterGifts();
      if (this.mode === 'endless') {
        this.endless.score += g.score;
        p.endlessBest = Math.max(p.endlessBest, this.endless.score);
        this.store.save();
      }
      const tip = p.settings.tips ? this.store.nextTip() : null;
      const stars = h('div', { class: 'stars' }, [0, 1, 2].map(i => h('span', { class: 'star' + (i < r.stars ? ' on' : ''), style: `animation-delay:${0.35 + i * 0.3}s`, text: '★' })));
      this.sound.play('win'); this.haptic(35);
      for (let i = 0; i < r.stars; i++) setTimeout(() => { this.sound.play('star', i); this.haptic(20); }, 350 + i * 300);
      if (r.rankUp) setTimeout(() => { this.sound.play('rankUp'); this.haptic(35); }, 1300);
      else if (r.achievements.length) setTimeout(() => { this.sound.play('achievement'); this.haptic(28); }, 1300);
      const goals = h('ul', { class: 'goals' },
        h('li', { class: 'ok', text: 'Tedavi tamamlandı' }),
        h('li', { class: g.boostersUsed === 0 && g.revives === 0 ? 'ok' : '', text: 'Güçlendirici kullanılmadı' }),
        h('li', { class: g.time <= g.def.par ? 'ok' : '', text: `Hedef süre ${g.def.par} sn (senin: ${Math.round(g.time)} sn)` }));
      const hasNext = this.mode === 'endless' || (this.mode === 'level' && this.levelIndex + 1 < LV.LEVEL_COUNT);
      const next = () => {
        this.closeAll();
        if (this.mode === 'endless') this.startEndless(true);
        else if (this.mode === 'level' && hasNext) this.startLevel(this.levelIndex + 1);
        else this.exitToMap();
      };
      const coinEl = h('b', { text: '+0' });
      const winPt = this.mode === 'level' ? SY.patient(this.levelIndex) : null;
      /* Vizite görevi yalnızca ilk geçişte ödül verir (tekrar oynayarak altın kasılmasın) */
      const goal = this.mode === 'level' && g.def.boss ? bossGoal(this.levelIndex) : null;
      const goalOk = goal && r.firstClear && goal.ok(g);
      if (goalOk) { p.coins += goal.coins; this.store.save(); this.renderTop && this.renderTop(); }
      /* Son bölümün ilk kez geçilmesi oyunun finalidir */
      const finale = this.mode === 'level' && this.levelIndex === LV.LEVEL_COUNT - 1 && r.firstClear;
      if (finale) {
        this.sound.setMood('finale');
        setTimeout(() => { this.sound.play('finale'); this.haptic(55); this.renderer.handle({ t: 'finale' }); }, 600);
        setTimeout(() => this.haptic(30), 1500);
      }
      const box = this.modal([
        h('div', { class: 'res-art' }, R.artThumb(g.def.artIndex, 84, true)),
        finale ? h('p', { class: 'reward', text: `🏆 Tebrikler! ${LV.LEVEL_COUNT} hastanın hepsini iyileştirdin. Artık gerçek bir Şifa Ustasısın!` }) : null,
        h('h2', { text: 'Tedavi Tamamlandı!' }), h('p', { class: 'muted small', text: g.def.name }), stars,
        winPt ? h('div', { class: 'story thanks' },
          h('div', { class: 'story-who' }, h('span', { class: 'story-ava', text: winPt.icon }), h('div', {}, h('b', { text: winPt.name }), h('small', { text: `${winPt.age} yaş · ${winPt.complaint}` }))),
          h('p', { class: 'story-say', text: `“${winPt.thanks}”` })) : null,
        h('div', { class: 'res-row' },
          h('div', {}, h('b', { text: fmt(g.score) }), h('small', { text: 'Skor' })),
          h('div', {}, coinEl, h('small', { text: 'Altın' })),
          h('div', {}, h('b', { text: `+${r.xp}` }), h('small', { text: 'XP' }))),
        goals,
        goal && r.firstClear ? h('p', { class: 'ach-toast', text: goalOk ? `👑 Vizite görevi tamam: ${goal.text} · +${goal.coins} 🪙` : `👑 Vizite görevi kaçtı: ${goal.text}` }) : null,
        /* Tekrar oynanan bölüm seriyi büyütmez ve bonus vermez: "+%0" satırı gösterilmez */
        r.streak > 1 && r.streakBonus > 0 ? h('p', { class: 'ach-toast', text: `🔥 ${r.streak} galibiyet serisi · altın +%${Math.round(r.streakBonus * 100)}` + (r.streakReward ? ` · +${r.streakReward} 🪙 ödül` : '') }) : null,
        r.rankUp ? h('p', { class: 'reward rank-badge', style: 'animation-delay:1.3s', text: `🎓 Terfi: ${r.rankUp}!` }) : null,
        r.achievements.map(a => h('p', { class: 'ach-toast', text: `${a.icon} ${a.name} · +${a.coins} 🪙` })),
        gifts.map(k => h('p', { class: 'ach-toast', text: `🎁 Yeni güçlendirici: ${M.BOOSTERS[k].icon} ${M.BOOSTERS[k].name} (1 hediye)` })),
        tip ? h('div', { class: 'tip-card' }, h('b', { text: `${tip.i} ${tip.c}` }), tip.t, h('small', { text: T.DISCLAIMER })) : null,
        h('button', { class: 'btn primary', text: hasNext ? 'Sonraki Hasta ▶' : 'Haritaya Dön', onclick: next }),
        hasNext ? h('button', { class: 'btn ghost', text: 'Harita', onclick: () => { this.closeAll(); this.exitToMap(); } }) : null
      ], { locked: true, cls: 'result', onBack: () => { this.closeAll(); this.exitToMap(); } });
      this.armButtons(box);
      this.countUp(coinEl, r.coins, '+');
    }
    onLose() {
      const g = this.game, p = this.store.profile, cost = this.store.reviveCost(g.revives);
      const canPay = cost !== null && p.coins >= cost;
      const retry = () => {
        this.record();
        this.store.clearRun();
        if (this.mode === 'endless') {
          this.endless.score += g.score;
          p.endlessBest = Math.max(p.endlessBest, this.endless.score);
          this.store.save();
          this.closeAll();
          this.modal([h('div', { class: 'big-ico', text: '♾️' }), h('h2', { text: 'Nöbet Bitti' }), h('p', { class: 'reward', text: `${this.endless.round}. tur · ${fmt(this.endless.score)} puan` }),
            h('button', { class: 'btn primary', text: 'Yeniden Dene', onclick: () => { this.closeAll(); this.startEndless(); } }), h('button', { class: 'btn', text: 'Harita', onclick: () => { this.closeAll(); this.exitToMap(); } })], { locked: true, onBack: () => { this.closeAll(); this.exitToMap(); } });
          return;
        }
        this.closeAll();
        this.restart();
      };
      const band = g.bandColors(), names = [];
      for (let c = 1; c < LV.PALETTE.length; c++) if (band[c]) names.push(LV.PALETTE[c].name);
      const full = g.belt.length >= g.beltCap;
      const reason = (full ? 'Bant doldu ve şişeler alttaki kuma uymadı.' : 'Gönderilecek açık şişe kalmadı, banttakiler de kuma ulaşamıyor.') + (names.length ? ` Altta bekleyen renkler: ${names.join(', ')}.` : '');
      const pct = Math.min(99, Math.floor((1 - g.sandLeft / g.sandTotal) * 100));
      const bottles = g.queueCount() + g.belt.length;
      const peek = () => {
        const top = this.modalStack[this.modalStack.length - 1];
        if (!top) return;
        top.wrap.style.display = 'none';
        const back = h('button', { class: 'peek', text: '◀ Menüye Dön', onclick: () => { back.remove(); top.wrap.style.display = ''; } });
        document.body.append(back);
      };
      const streak = p.stats.streak;
      const box = this.modal([h('div', { class: 'big-ico shake', text: '🚨' }), h('h2', { text: pct >= 70 ? 'Kod Mavi! Çok az kaldı' : 'Kod Mavi! Bant kilitlendi' }),
        h('div', { class: 'near' }, h('b', { text: `Hasta %${pct} iyileşti · ${bottles} şişe kaldı` }), h('span', { class: 'bar' }, h('i', { style: `width:${pct}%` }))),
        h('p', { class: 'small', text: reason }),
        streak > 1 ? h('p', { class: 'ach-toast', text: `🔥 ${streak} galibiyet serin bozulmak üzere` }) : null,
        cost !== null ? h('button', { class: 'btn primary', disabled: !canPay, text: `💉 Canlandır (${cost} 🪙)`, onclick: () => {
          if (!this.store.spend(cost)) return;
          this.closeAll();
          g.revive();
          ST().revive();
          this.endEvent = false;
          this.renderer.layout();
          this.renderBoosters();
          this.persist();
        } }) : h('p', { class: 'small muted', text: 'Bu bölümde canlandırma hakkın bitti.' }),
        cost !== null ? h('p', { class: 'muted small', text: 'Takılan en fazla 2 şişe panoya döner, bant nefes alır.' }) : null,
        cost !== null && !canPay ? h('p', { class: 'small muted', text: `Altının yetmiyor (${fmt(p.coins)} 🪙).` }) : null,
        h('button', { class: 'btn', text: this.mode === 'endless' ? 'Nöbeti Bitir' : 'Tekrar Dene', onclick: retry }),
        h('button', { class: 'btn ghost', text: '👁 Panoyu Gör', onclick: peek }),
        h('button', { class: 'btn ghost', text: 'Haritaya Dön', onclick: () => { this.record(); this.store.clearRun(); this.closeAll(); this.exitToMap(); } })
      ], { locked: true, onBack: () => { this.record(); this.store.clearRun(); this.closeAll(); this.exitToMap(); } });
      this.armButtons(box);
    }

    /* ---------- oynayarak öğretici ---------- */
    updateCoach(dt) {
      const c = this.coach, el = $('g-coach'), g = this.game;
      if (!c || !g || g.over) {
        el.classList.remove('on');
        this.renderer.coachCell = null;
        if (c && g && g.over) this.coach = null;
        return;
      }
      if (c.step === 0 && g.launches >= 1) c.step = 1;
      if (c.step === 1 && (g.merges >= 1 || g.launches >= 4)) { c.step = 2; c.t = 0; }
      if (c.step === 2) {
        c.t += dt;
        this.renderer.coachCell = null;
        el.textContent = 'Harika! Şişeler kendi rengini topluyor. Bant dolmadan resmi temizle.';
        el.classList.add('on');
        if (c.t > 4) {
          this.coach = null;
          el.classList.remove('on');
          this.store.profile.tutorial.basic = 1;
          this.store.save();
        }
        return;
      }
      const band = g.bandColors(), wanted = c.step === 1 && g.belt[0] ? g.belt[0].color : 0;
      let target = -1, any = -1;
      for (let i = 0; i < g.board.length; i++) {
        if (!g.canLaunch(i)) continue;
        if (any < 0) any = i;
        const b = g.board[i];
        if (c.step === 1 ? b.color === wanted : band[b.color]) { target = i; break; }
      }
      this.renderer.coachCell = target >= 0 ? target : any;
      /* Gösterilen şişe aynı renkten değilse metin de ona göre değişir: öğretici kendisiyle çelişmez */
      el.textContent = c.step === 0 ? '👆 Parlayan şişeye dokun. Üzerindeki sayı, toplayacağı kum miktarıdır.'
        : target >= 0 ? '👆 Aynı renkten 2 şişe daha gönder, üçü birleşip yer açar!'
          : '👆 Şişeler bantta dönerken kendi rengindeki kumu toplar. Alttaki kuma uyan bir şişe daha gönder.';
      el.classList.add('on');
    }

    /* ---------- bölüm içi kayıt ---------- */
    persist(lost) {
      if (this.mode !== 'level' || !this.game || (this.game.over && !lost)) return;
      this.store.saveRun({ idx: this.levelIndex, lost: !!lost, snap: this.game.snapshot() });
    }
    resumeModal(run) {
      const box = this.modal([h('div', { class: 'big-ico', text: '🩺' }), h('h2', { text: 'Yarım kalan tedavi' }),
        h('p', { text: `Bölüm ${run.idx + 1} seni bekliyor. Kaldığın yerden devam edelim mi?` }),
        h('button', { class: 'btn primary', text: 'Devam Et', onclick: () => {
          this.closeModal();
          const def = LV.buildLevel(run.idx);
          let g = null;
          try { g = Game.restore(def, this.store.profile.upgrades, run.snap); } catch (e) { g = null; }
          if (!g) { this.store.clearRun(); this.toast('Kayıt açılamadı, bölüm baştan başlıyor'); this.startLevel(run.idx); return; }
          this.mode = 'level';
          this.levelIndex = run.idx;
          this.begin(def, `Bölüm ${run.idx + 1}`, g);
          /* Kayıp ekranından uygulamayı kapatarak kaçılamaz */
          if (run.lost) { g.over = true; g.won = false; }
        } }),
        h('button', { class: 'btn ghost', text: 'Bırak (seri bozulur)', onclick: () => { if (run.lost) this.store.profile.stats.losses++; this.store.clearRun(); this.store.breakStreak(); this.closeModal(); this.setTab('map'); } })
      ], { locked: true });
      this.armButtons(box);
    }
  }

  function safeStorage() { try { const s = window.localStorage; s.setItem('__t', '1'); s.removeItem('__t'); return s; } catch (e) { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = v; } }; } }

  window.addEventListener('DOMContentLoaded', () => { root.kumApp = new App(); });
})(window);
