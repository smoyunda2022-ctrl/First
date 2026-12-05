/* Kum Ustası: Şifa Servisi - oyun motoru. DOM kullanmaz, Node içinde de çalışır. */
(function (root) {
  'use strict';
  const VIEW = 360, DT = 0.05, GEM = 0x10, ROCK = 0x20, CMASK = 0x0f, SHADE_SHIFT = 6;
  const BASE_RATE = 2.2, BELT_SPEED = 0.1;

  function makeRng(seed) {
    let s = (seed >>> 0) || 0x9e3779b9;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }

  class Game {
    constructor(def, upgrades, opts) {
      const up = upgrades || {};
      opts = opts || {};
      this.def = def;
      this.N = def.N;
      this.fx = opts.fx !== false;
      this.rnd = makeRng(def.seed);
      this.grid = new Uint8Array(this.N * this.N);
      /* held: resim bozulmasın diye kum, altı boşalana kadar yerinde durur */
      this.held = new Uint8Array(this.N * this.N);
      this.counts = new Int32Array(16);
      this.sandTotal = 0;
      const gemRate = (def.gemRate || 0) * (1 + 0.2 * (up.gems || 0));
      for (let i = 0; i < def.cells.length; i++) {
        const v = def.cells[i];
        if (!v) continue;
        const shade = Math.floor(this.rnd() * 4) << SHADE_SHIFT;
        if (v & ROCK) { this.grid[i] = v | shade; continue; }
        this.grid[i] = v | shade | (this.rnd() < gemRate ? GEM : 0);
        /* Fonla dolu resimde tutunmaya gerek yok: kum zaten bütün durur, alındıkça doğal bir yığın gibi akar */
        if (!def.full) this.held[i] = 1;
        this.counts[v]++;
        this.sandTotal++;
      }
      this.sandLeft = this.sandTotal;
      /* Geniş Bant yükseltmesi kalıcı bant yeri ekler; toplama alanı bölümün kendi değeridir */
      this.beltCap = def.belt + Math.min(2, up.belt || 0);
      this.reach = def.reach;
      this.rate = BASE_RATE * (1 + 0.12 * (up.rate || 0)) * (def.rateK || 1);
      this.comboWindow = 4.5 + 0.5 * (up.combo || 0);
      this.gemValue = 1 + (up.gems || 0) * 0.25;
      this.belt = [];
      this.history = [];
      this.events = [];
      this.phase = 0; this.time = 0; this.speed = 1; this.stall = 0;
      this.score = 0; this.combo = 0; this.comboTimer = 0; this.maxCombo = 0;
      this.gems = 0; this.grains = 0; this.done = 0; this.merges = 0; this.launches = 0;
      this.boostersUsed = 0; this.extraSlots = 0; this.revives = 0;
      this.over = false; this.won = false; this.dirty = true; this.nextId = 1;
      this.dealBoard();
    }

    /* ---------- triaj panosu kurulumu ---------- */
    dealBoard() {
      const { def, N, counts, rnd } = this;
      const rowSum = new Float64Array(16);
      for (let i = 0; i < this.grid.length; i++) {
        const v = this.grid[i];
        if (v && !(v & ROCK)) rowSum[v & CMASK] += Math.floor(i / N);
      }
      const all = [];
      for (let col = 1; col < 16; col++) {
        const total = counts[col];
        if (!total) continue;
        const parts = Math.max(1, Math.min(12, Math.round(total / def.unit)));
        const weights = [];
        for (let i = 0; i < parts; i++) weights.push(0.7 + rnd() * 0.8);
        const sum = weights.reduce((a, b) => a + b, 0);
        let left = total;
        /* trap yükseldikçe üstteki (henüz ulaşılamayan) renkler panonun önüne gelir */
        const depth0 = 1 - rowSum[col] / total / N;
        const depth = depth0 + (def.trap || 0) * (1 - 2 * depth0);
        for (let i = 0; i < parts && left > 0; i++) {
          const cap = i === parts - 1 ? left : Math.max(10, Math.round((total * weights[i] / sum) / 10) * 10);
          const use = Math.min(cap, left);
          left -= use;
          all.push(this.makeBucket(col, use, depth + i * 0.12 + rnd() * def.chaos));
        }
      }
      for (let i = 0; i < (def.wild || 0); i++) {
        const b = this.makeBucket(0, def.wildCap || 200, 0.3 + rnd() * 0.5);
        b.wild = true;
        all.push(b);
      }
      all.sort((a, b) => a.key - b.key);

      /* Çift doz: tek şişe önce bir rengi, dolunca ikinci rengi toplar */
      for (let k = 0; k < (def.doses || 0); k++) {
        const pool = all.filter(b => !b.wild && !b.dose);
        if (pool.length < 2) break;
        const a = pool[Math.floor(rnd() * pool.length)];
        const others = pool.filter(b => b.color !== a.color);
        if (!others.length) break;
        const o = others[Math.floor(rnd() * others.length)];
        a.dose = { color: o.color, cap: o.cap };
        all.splice(all.indexOf(o), 1);
      }
      /* İlaç dolabı: içindeki şişeleri ok yönündeki boş hücreye verir */
      const stacks = [];
      for (let k = 0; k < (def.cabinets || 0) && all.length > 8; k++) stacks.push(all.splice(-3));

      const W = def.boardW || 5;
      const wallTarget = Math.round((def.walls || 0) * all.length);
      const wantCurtains = Math.min(2, def.curtains || 0);
      let H = Math.max(3, Math.ceil((all.length + wallTarget + stacks.length + (def.casts || 0)) / W));
      if (wantCurtains) H = Math.max(H, 4);
      const wantGate = !!def.gates && H >= 3;
      if (wantGate) H++;
      this.boardW = W; this.boardH = H;
      const cells = new Array(W * H).fill(null);
      /* Karantina kapısı: panoyu ikiye böler, anahtar şişe banda çıkınca açılır */
      const gateRow = wantGate ? Math.max(wantCurtains ? 3 : 2, Math.floor(H / 2)) : -1;
      if (wantGate) for (let c = 0; c < W; c++) cells[gateRow * W + c] = { wall: true, kind: 'gate' };
      /* Paravan alanları önceden ayrılır ki duvar ve engeller oraya düşmesin */
      const reserved = new Set(), regions = [];
      for (let k = 0; k < wantCurtains; k++) {
        const c = k === 0 ? Math.floor(rnd() * 2) : 3;
        const area = [W + c, W + c + 1, 2 * W + c, 2 * W + c + 1];
        area.forEach(x => reserved.add(x));
        regions.push({ r: 1, c, area });
      }
      const walls = [];
      for (let i = W; i < W * H; i++) walls.push(i);
      for (let i = walls.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [walls[i], walls[j]] = [walls[j], walls[i]];
      }
      let placed = 0;
      for (const w of walls) {
        if (placed >= wallTarget) break;
        if (cells[w] || reserved.has(w)) continue;
        cells[w] = { wall: true };
        if (this.allConnected(cells)) placed++;
        else cells[w] = null;
      }
      const spots = [];
      for (let i = W; i < cells.length; i++) if (!cells[i] && !reserved.has(i)) spots.push(i);
      for (let i = spots.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [spots[i], spots[j]] = [spots[j], spots[i]];
      }
      for (let k = 0; k < (def.casts || 0) && spots.length; k++) {
        cells[spots.pop()] = { wall: true, kind: 'cast', n: 2 + Math.floor(rnd() * 3) };
      }
      for (const stack of stacks) {
        let placed = false;
        for (let s = spots.length - 1; s >= 0 && !placed; s--) {
          const at = spots[s];
          const targets = this.neighbors(at).filter(n => !(cells[n] && cells[n].wall));
          if (!targets.length) continue;
          const up = targets.find(n => n === at - W);
          cells[at] = { wall: true, kind: 'cabinet', stack, target: up !== undefined ? up : targets[Math.floor(rnd() * targets.length)] };
          spots.splice(s, 1);
          placed = true;
        }
        if (!placed) all.push(...stack);
      }
      let freeCount = cells.filter(c => !c).length;
      while (freeCount < all.length) {
        for (let c = 0; c < W; c++) cells.push(null);
        H++;
        freeCount += W;
      }
      this.boardH = H;
      const free = [];
      for (let i = 0; i < cells.length; i++) if (!cells[i]) free.push(i);
      free.sort((a, b) => (Math.floor(a / W) - Math.floor(b / W)) || (rnd() - 0.5));
      const chosen = free.slice(0, all.length);
      for (const x of reserved) {
        if (chosen.includes(x)) continue;
        for (let j = chosen.length - 1; j >= 0; j--) if (!reserved.has(chosen[j])) { chosen[j] = x; break; }
      }
      chosen.sort((a, b) => Math.floor(a / W) - Math.floor(b / W));
      all.forEach((b, i) => {
        const at = chosen[i];
        cells[at] = b;
        b.cell = at;
        if (at >= W && rnd() < (def.hidden || 0)) b.hidden = true;
        if (at >= W && !b.wild && rnd() < (def.frozen || 0)) b.frozen = 1 + Math.floor(rnd() * 3);
      });
      /* Kilit-anahtar çiftleri: anahtar şişe banda çıkınca eşi açılır */
      const pool = all.filter(b => !b.wild && !b.frozen && !b.hidden && !reserved.has(b.cell));
      let pair = 1;
      for (let k = 0; k < (def.locks || 0); k++) {
        const keys = pool.filter(b => b.cell < W * 2 && !b.keyId && !b.lockId);
        if (!keys.length) break;
        const key = keys[Math.floor(rnd() * keys.length)];
        const locks = pool.filter(b => b.cell >= W && b.cell > key.cell && !b.keyId && !b.lockId);
        if (!locks.length) break;
        const lock = locks[Math.floor(rnd() * locks.length)];
        key.keyId = pair; lock.lockId = pair; lock.locked = true;
        pair++;
      }
      /* Paravan: 2x2 alanı örter, sayaç kadar şişe tamamlanınca kalkar */
      this.curtains = [];
      regions.forEach((reg, k) => {
        if (!reg.area.every(i => cells[i] && !cells[i].wall)) return;
        const id = k + 1;
        reg.area.forEach(i => { const b = cells[i]; b.curtain = id; b.frozen = 0; b.hidden = false; });
        this.curtains.push({ id, r: reg.r, c: reg.c, n: 2 + Math.floor(rnd() * 3) });
      });
      if (wantGate) {
        const keys = all.filter(b => b.cell < gateRow * W && !b.wild && !b.locked && !b.frozen && !b.curtain && !b.keyId);
        if (keys.length) keys[Math.floor(rnd() * keys.length)].gateKey = true;
        else for (let c = 0; c < W; c++) cells[gateRow * W + c] = null;
      }
      /* Yeni mekanikler en sonda kurulur: rastgele sıra yalnızca bu seçenekler açıkken ilerler,
         böylece eski bölümlerin panosu ve dengesi hiç değişmez. */
      const rnd2 = makeRng((def.seed ^ 0x9e3779b9) >>> 0);
      const plain = b => b && !b.wall && !b.wild && !b.curtain && !b.gateKey && !b.locked && !b.keyId && !b.lockId && !b.frozen && !b.hidden && !b.link && !b.urgent;
      /* Kelepçe: yan yana iki şişe birbirine bağlıdır, banda birlikte çıkar (bantta iki yer gerekir) */
      for (let k = 0; k < (def.links || 0); k++) {
        const cand = [];
        for (let i = 0; i < cells.length; i++) if (i % W < W - 1 && plain(cells[i]) && plain(cells[i + 1])) cand.push(i);
        if (!cand.length) break;
        const at = cand[Math.floor(rnd2() * cand.length)], a = cells[at], b = cells[at + 1];
        a.link = b.id; b.link = a.id;
      }
      /* Acil Vaka: bu şişe, sayaç kadar başka şişe gönderilmeden banda çıkarsa bonus kazandırır */
      for (let k = 0; k < (def.urgent || 0); k++) {
        const cand = [];
        for (let i = W; i < cells.length; i++) if (plain(cells[i])) cand.push(i);
        if (!cand.length) break;
        cells[cand[Math.floor(rnd2() * cand.length)]].urgent = 5 + Math.floor(rnd2() * 4);
      }
      this.board = cells;
      this.bucketTotal = all.length + stacks.reduce((s, x) => s + x.length, 0);
      this.refreshOpen();
    }

    /* Kalkmamış paravanların hücreleri: boşalsa bile oraya başka şişe konmaz */
    curtainCells() {
      const set = new Set(), W = this.boardW;
      for (const cur of this.curtains || []) {
        if (cur.n <= 0) continue;
        const a = cur.r * W + cur.c;
        set.add(a); set.add(a + 1); set.add(a + W); set.add(a + W + 1);
      }
      return set;
    }
    /* Şişe geri konacak boş hücre: önce tercih edilen, sonra ilk uygun hücre (paravan altı hariç) */
    freeCell(prefer, pred) {
      const veiled = this.curtainCells();
      if (prefer >= 0 && !this.board[prefer] && !veiled.has(prefer)) return prefer;
      for (let i = 0; i < this.board.length; i++) if (!this.board[i] && !veiled.has(i) && (!pred || pred(i))) return i;
      return -1;
    }

    /* Kelepçeli eşin panodaki yeri (yoksa -1) */
    linkCell(b) {
      if (!b || !b.link) return -1;
      for (let i = 0; i < this.board.length; i++) { const v = this.board[i]; if (v && !v.wall && v.id === b.link) return i; }
      return -1;
    }

    openGate() {
      let opened = false;
      for (let i = 0; i < this.board.length; i++) {
        const v = this.board[i];
        if (v && v.kind === 'gate') { this.board[i] = null; opened = true; this.emit({ t: 'castBreak', cell: i }); }
      }
      if (opened) { this.emit({ t: 'gate' }); this.refreshOpen(); }
      return opened;
    }

    /* Dolap önündeki hücre boşaldıysa sıradaki şişeyi verir */
    tickCabinets() {
      let changed = false;
      for (let i = 0; i < this.board.length; i++) {
        const v = this.board[i];
        if (!v || v.kind !== 'cabinet') continue;
        if (v.stack.length && !this.board[v.target] && !this.curtainCells().has(v.target)) {
          const b = v.stack.shift();
          b.cell = v.target;
          this.board[v.target] = b;
          this.emit({ t: 'dispense', cell: v.target, from: i });
          changed = true;
        }
        if (!v.stack.length) { this.board[i] = null; this.emit({ t: 'cabinetEmpty', cell: i }); changed = true; }
      }
      if (changed) this.refreshOpen();
      return changed;
    }

    /* Her şişe çıkışında alçılar çatlar */
    tickCasts() {
      let changed = false;
      for (let i = 0; i < this.board.length; i++) {
        const v = this.board[i];
        if (!v || v.kind !== 'cast') continue;
        v.n--;
        if (v.n <= 0) { this.board[i] = null; this.emit({ t: 'castBreak', cell: i }); changed = true; }
        else this.emit({ t: 'castHit', cell: i });
      }
      return changed;
    }

    tickCurtains() {
      let changed = false;
      for (const cur of this.curtains) {
        if (cur.n <= 0) continue;
        cur.n--;
        if (cur.n <= 0) { this.liftCurtain(cur); changed = true; }
      }
      if (changed) this.refreshOpen();
    }

    liftCurtain(cur) {
      cur.n = 0;
      for (const b of this.board) if (b && !b.wall && b.curtain === cur.id) b.curtain = 0;
      this.emit({ t: 'curtain', r: cur.r, c: cur.c });
    }

    unlockPair(id) {
      if (!id) return;
      for (let i = 0; i < this.board.length; i++) {
        const b = this.board[i];
        if (b && !b.wall && b.lockId === id && b.locked) {
          b.locked = false;
          this.emit({ t: 'unlock', cell: i });
        }
      }
    }

    allConnected(cells) {
      const W = this.boardW, seen = new Uint8Array(cells.length), stack = [];
      /* Kapı geçici olduğu için bağlantı kontrolünde geçilebilir sayılır */
      const solid = v => !!v && !!v.wall && v.kind !== 'gate';
      for (let c = 0; c < W; c++) if (!solid(cells[c])) { seen[c] = 1; stack.push(c); }
      while (stack.length) {
        const i = stack.pop();
        for (const n of this.neighbors(i)) {
          if (seen[n] || solid(cells[n])) continue;
          seen[n] = 1;
          stack.push(n);
        }
      }
      for (let i = 0; i < cells.length; i++) if (!seen[i] && !solid(cells[i])) return false;
      return true;
    }

    neighbors(i) {
      const W = this.boardW, H = this.boardH, r = Math.floor(i / W), c = i % W, out = [];
      if (r > 0) out.push(i - W);
      if (r < H - 1) out.push(i + W);
      if (c > 0) out.push(i - 1);
      if (c < W - 1) out.push(i + 1);
      return out;
    }

    /* Üst kenardan boş hücreler üzerinden ulaşılabilen şişeler açıktır */
    refreshOpen() {
      const cells = this.board, W = this.boardW;
      const air = new Uint8Array(cells.length), open = new Uint8Array(cells.length), stack = [];
      for (let c = 0; c < W; c++) {
        if (!cells[c]) { air[c] = 1; stack.push(c); }
        else if (!cells[c].wall) open[c] = 1;
      }
      while (stack.length) {
        const i = stack.pop();
        for (const n of this.neighbors(i)) {
          const v = cells[n];
          if (!v) { if (!air[n]) { air[n] = 1; stack.push(n); } }
          else if (!v.wall) open[n] = 1;
        }
      }
      this.open = open;
      for (let i = 0; i < cells.length; i++) if (open[i] && cells[i] && cells[i].hidden && !cells[i].curtain) {
        cells[i].hidden = false;
        this.emit({ t: 'reveal', cell: i });
      }
    }

    makeBucket(color, cap, key) {
      return { id: this.nextId++, color, cap, fill: 0, n: 1, slot: 0, key, wild: false, hidden: false, frozen: 0, cell: -1, keyId: 0, lockId: 0, locked: false };
    }

    /* ---------- yardımcılar ---------- */
    emit(e) { if (this.fx) this.events.push(e); }
    drainEvents() { const e = this.events; this.events = []; return e; }
    beltX(b, ph) { return (((b.slot / this.beltCap) + (ph === undefined ? this.phase : ph)) % 1) * VIEW; }
    boardBuckets() { return this.board.filter(b => b && !b.wall); }
    queueCount() {
      let n = 0;
      for (const v of this.board) { if (!v) continue; if (!v.wall) n++; else if (v.kind === 'cabinet') n += v.stack.length; }
      return n;
    }
    isOpen(i) { const b = this.board[i]; return !!b && !b.wall && !!this.open[i] && !b.frozen && !b.locked && !b.curtain; }
    canLaunch(i) {
      if (this.over || this.belt.length >= this.beltCap || !this.isOpen(i)) return false;
      /* Kelepçeli şişe eşini de çeker: bantta iki boş yer gerekir */
      const b = this.board[i];
      if (b.link && this.linkCell(b) >= 0 && this.belt.length + 2 > this.beltCap) return false;
      return true;
    }
    anyLaunch() { for (let i = 0; i < this.board.length; i++) if (this.canLaunch(i)) return true; return false; }
    hasRocks() { for (let i = 0; i < this.grid.length; i++) if (this.grid[i] & ROCK) return true; return false; }

    bandColors() {
      const { N, grid } = this, cs = VIEW / N, Rc = this.reach / cs;
      /* collect() bandın geçtiği yolu süpürdüğü için bu satırlardaki her tane bir tur içinde alınabilir */
      const top = Math.max(0, Math.ceil(N - Rc - 0.5));
      const band = new Uint8Array(16);
      let any = false;
      for (let i = top * N; i < grid.length; i++) {
        const v = grid[i];
        if (v && !(v & ROCK)) { band[v & CMASK] = 1; any = true; }
      }
      band[0] = any ? 1 : 0;
      return band;
    }

    /* ---------- fizik ---------- */
    gravityPass() {
      const g = this.grid, N = this.N, held = this.held;
      let moved = 0;
      for (let r = N - 2; r >= 0; r--) {
        const dir = this.rnd() < 0.5 ? 1 : -1, base = r * N, below = base + N;
        for (let k = 0; k < N; k++) {
          const c = dir > 0 ? k : N - 1 - k, i = base + c, v = g[i];
          if (!v || (v & ROCK) || held[i]) continue;
          if (!g[below + c]) { g[below + c] = v; g[i] = 0; moved++; this.wake(r, c); continue; }
          const a = c - dir, b = c + dir;
          const okA = a >= 0 && a < N && !g[below + a] && !g[base + a];
          const okB = b >= 0 && b < N && !g[below + b] && !g[base + b];
          const t = okA && okB ? (this.rnd() < 0.5 ? a : b) : okA ? a : okB ? b : -1;
          if (t >= 0) { g[below + t] = v; g[i] = 0; moved++; this.wake(r, c); }
        }
      }
      return moved;
    }

    /* Boşalan hücrenin üstündeki taneleri serbest bırakır */
    wake(r, c) {
      /* Üstteki üç tane uyanır: kum havada asılı kalmaz, doğal bir yığın gibi akar */
      if (r <= 0) return;
      const N = this.N, up = (r - 1) * N;
      for (let x = Math.max(0, c - 1); x <= Math.min(N - 1, c + 1); x++) this.held[up + x] = 0;
    }

    /* Bandın erişiminde hiç kum kalmadıysa en alttaki sırayı bırakır */
    releaseLowest() {
      const { N, grid, held } = this;
      for (let r = N - 1; r >= 0; r--) {
        let any = false;
        for (let c = 0; c < N; c++) {
          const i = r * N + c;
          if (grid[i] && !(grid[i] & ROCK) && held[i]) { held[i] = 0; any = true; }
        }
        if (any) { this.dirty = true; return true; }
      }
      return false;
    }

    removeCell(i, b) {
      const v = this.grid[i];
      if (!v || (v & ROCK)) return false;
      this.grid[i] = 0;
      this.held[i] = 0;
      this.wake(Math.floor(i / this.N), i % this.N);
      this.counts[v & CMASK]--;
      this.sandLeft--;
      this.grains++;
      this.score += 1;
      if (v & GEM) {
        this.gems += this.gemValue;
        this.score += 25;
        this.emit({ t: 'gem', x: ((i % this.N) + 0.5) * VIEW / this.N, y: (Math.floor(i / this.N) + 0.5) * VIEW / this.N });
      }
      if (b) b.fill++;
      this.dirty = true;
      return true;
    }

    collect(speed) {
      const { N, grid } = this, cs = VIEW / N, Rc = this.reach / cs, R2 = Rc * Rc;
      const top = Math.max(0, Math.ceil(N - Rc - 0.5));
      let took = 0;
      const size = N * (Math.ceil(Rc) + 2) + 64;
      if (!this._buf || this._buf.length < size) this._buf = new Float64Array(size);
      const buf = this._buf;
      const stepCells = DT * BELT_SPEED * speed * VIEW / cs;
      for (const b of this.belt) {
        if (b.fill >= b.cap) continue;
        /* Şişe bu adımda s0..s1 arasını süpürür; kenardan dönerken iki parçaya ayrılır */
        const s1 = this.beltX(b) / cs, s0 = s1 - stepCells, wrap = s0 < 0, w0 = s0 + N;
        const c0 = wrap ? 0 : Math.max(0, Math.floor(s0 - Rc)), c1 = wrap ? N - 1 : Math.min(N - 1, Math.ceil(s1 + Rc));
        let n = 0;
        for (let r = top; r < N; r++) {
          const dy = r + 0.5 - N;
          for (let c = c0; c <= c1; c++) {
            const i = r * N + c, v = grid[i];
            if (!v || (v & ROCK)) continue;
            if (!b.wild && (v & CMASK) !== b.color) continue;
            const xc = c + 0.5;
            let dx = xc < s0 ? s0 - xc : xc > s1 ? xc - s1 : 0;
            if (wrap) { const dw = xc >= w0 ? 0 : w0 - xc; if (dw < dx) dx = dw; }
            const d2 = dx * dx + dy * dy;
            if (d2 > R2) continue;
            if (n < buf.length) buf[n++] = Math.floor(d2 * 64) * 4194304 + i;
          }
        }
        if (!n) continue;
        const sorted = buf.subarray(0, n).sort();
        b.acc = (b.acc || 0) + this.rate * speed;
        const quota = Math.floor(b.acc);
        b.acc -= quota;
        const need = Math.min(quota, b.cap - b.fill, n);
        for (let k = 0; k < need; k++) {
          const i = sorted[k] % 4194304, v = grid[i];
          if (this.removeCell(i, b)) {
            took++;
            if (this.fx && k % 3 === 0) this.emit({ t: 'grain', x: ((i % N) + 0.5) * cs, y: (Math.floor(i / N) + 0.5) * cs, color: v & CMASK, b: b.id });
          }
        }
      }
      return took;
    }

    /* ---------- akış ---------- */
    step() {
      if (this.over) return;
      /* Panoda şişe kalmayınca oyuncunun yapacağı bir şey yoktur: kalan kum hızla akıp toplanır */
      let speed = this.queueCount() === 0 ? 8 : (this.belt.length >= this.beltCap ? 2 : 1);
      /* Oyuncunun yapacağı hamle yokken bekletme: bant hızlanır */
      if (!this.anyLaunch()) speed = Math.max(speed, (this.idle || 0) > 1.2 ? 5 : 3);
      if (speed !== this.speed) this.emit({ t: 'speed', v: speed });
      this.speed = speed;
      this.time += DT;
      let moved = 0;
      if (this.dirty) {
        const passes = Math.min(11, 3 + speed);
        for (let p = 0; p < passes; p++) {
          const m = this.gravityPass();
          moved += m;
          if (!m) break;
        }
        if (!moved) this.dirty = false;
      }
      this.phase = (this.phase + DT * BELT_SPEED * speed) % 1;
      const took = this.collect(speed);
      this.finishBuckets();
      this.purgeExhausted();
      this.tickCabinets();
      if (this.comboTimer > 0) {
        this.comboTimer -= DT;
        if (this.comboTimer <= 0) { this.combo = 0; this.emit({ t: 'comboEnd' }); }
      }
      if (this.sandLeft <= 0) return this.finish(true);
      const band = this.bandColors();
      if (!band[0] && !moved && this.releaseLowest()) { this.stall = 0; return; }
      this.swapDoses(band);
      const canTake = this.belt.some(b => (b.wild ? band[0] : band[b.color]));
      /* Güvenlik: hiçbir şey değişmiyor ve hamle yoksa oyun asla sonsuza dek dönmez */
      this.idle = moved || took ? 0 : (this.idle || 0) + DT;
      /* Güçlendiriciler boşta sayacını sıfırlar; bu sayaç ise yalnızca gerçek toplamayla sıfırlanır, oyun asla sonsuza dek dönmez */
      this.dry = took ? 0 : (this.dry || 0) + DT;
      const canLaunch = this.anyLaunch();
      if (!canLaunch && this.dry > 25) {
        this.dry = 0;
        if (!this.releaseLowest()) this.resolveStall();
        return;
      }
      /* Damla damla toplama da takılmadır: hamle yokken üst üste 3 kez 10 sn'de 60 taneden azı toplanırsa
         önce engeller açılır, açılacak bir şey yoksa bölüm biter (canlandırma sunulur) */
      this.winT = (this.winT || 0) + DT;
      this.winTake = (this.winTake || 0) + took;
      if (this.winT >= 10) {
        const slow = !canLaunch && this.winTake < Math.min(60, this.sandLeft * 0.3);
        this.slowStrikes = slow ? (this.slowStrikes || 0) + 1 : 0;
        this.winT = 0; this.winTake = 0;
        if (this.slowStrikes >= 3) {
          this.slowStrikes = 0;
          if (!this.releaseLowest()) this.resolveStall();
          return;
        }
      }
      if (!canLaunch && this.idle > 12) {
        this.idle = 0;
        if (!this.releaseLowest()) this.resolveStall();
        return;
      }
      if (!moved && !took && !canTake && !canLaunch) {
        this.stall += DT;
        if (this.stall > 0.7) this.resolveStall();
      } else this.stall = 0;
    }

    /* Çift doz şişesi ilk renginin kalanı gömülüyken kilitlenmesin: ilk renk erişilemez, ikinci renk
       erişilebilir durumdaysa sıra değişir. Toplam kapasite aynı kalır: önce ikinci renk, sonra ilk rengin kalanı. */
    swapDoses(band) {
      for (const b of this.belt) {
        if (!b.dose || b.wild || band[b.color] || !band[b.dose.color]) continue;
        const rem = b.cap - b.fill, a = b.color;
        b.color = b.dose.color;
        b.cap = b.fill + b.dose.cap;
        b.dose = { color: a, cap: rem };
        this.emit({ t: 'dose', x: this.beltX(b), color: b.color });
      }
    }

    resolveStall() {
      this.stall = 0;
      if (this.crumbleRocks()) return;
      /* Oyuncunun elinde hamle kalmadıysa engeller adil biçimde açılır */
      if (this.belt.length < this.beltCap) {
        if (this.openGate()) return;
        const cur = this.curtains.find(x => x.n > 0);
        if (cur) { this.liftCurtain(cur); this.refreshOpen(); return; }
        for (let i = 0; i < this.board.length; i++) {
          const v = this.board[i];
          if (v && v.kind === 'cast') { this.board[i] = null; this.emit({ t: 'castBreak', cell: i }); this.refreshOpen(); return; }
        }
      }
      if (this.belt.length < this.beltCap) {
        for (let i = 0; i < this.board.length; i++) {
          const b = this.board[i];
          if (b && !b.wall && (b.frozen || b.locked) && this.open[i]) {
            b.frozen = 0;
            b.locked = false;
            this.emit({ t: 'thaw', cell: i });
            return;
          }
        }
      }
      this.finish(false);
    }

    crumbleRocks() {
      const g = this.grid;
      let lowest = 99;
      for (let i = 0; i < g.length; i++) if (g[i] & ROCK) lowest = Math.min(lowest, g[i] & CMASK);
      if (lowest === 99) return false;
      for (let i = 0; i < g.length; i++) {
        if ((g[i] & ROCK) && (g[i] & CMASK) === lowest) {
          g[i] = 0;
          this.wake(Math.floor(i / this.N), i % this.N);
          if (this.fx && i % 5 === 0) this.emit({ t: 'rock', x: ((i % this.N) + 0.5) * VIEW / this.N, y: (Math.floor(i / this.N) + 0.5) * VIEW / this.N });
        }
      }
      this.dirty = true;
      this.emit({ t: 'crumble' });
      return true;
    }

    finishBuckets() {
      let finished = false;
      for (const b of this.belt) {
        const exhausted = !b.wild && this.counts[b.color] <= 0;
        if ((b.fill >= b.cap || exhausted) && b.dose) {
          b.color = b.dose.color; b.cap = b.dose.cap; b.fill = 0; b.dose = null;
          this.emit({ t: 'dose', x: this.beltX(b), color: b.color });
          continue;
        }
        if (b.fill >= b.cap || exhausted) {
          b.finished = true;
          finished = true;
          this.done++;
          this.combo = this.comboTimer > 0 ? this.combo + 1 : 1;
          this.comboTimer = this.comboWindow;
          this.maxCombo = Math.max(this.maxCombo, this.combo);
          const pts = 50 * this.combo * b.n;
          this.score += pts;
          this.emit({ t: 'done', x: this.beltX(b), color: b.color, wild: b.wild, combo: this.combo, pts });
          for (const q of this.boardBuckets()) if (q.frozen) q.frozen--;
          this.tickCurtains();
          if (this.done % 3 === 0 && this.hasRocks()) this.crumbleRocks();
        }
      }
      if (finished) {
        this.belt = this.belt.filter(b => !b.finished);
        this.history = this.history.filter(h => this.belt.includes(h.b));
      }
    }

    purgeExhausted() {
      let changed = false;
      for (let i = 0; i < this.board.length; i++) {
        const b = this.board[i];
        if (b && b.kind === 'cabinet') {
          const keep = [];
          for (const s of b.stack) {
            if (!s.wild && this.counts[s.color] <= 0) {
              if (s.dose && this.counts[s.dose.color] > 0) { s.color = s.dose.color; s.cap = s.dose.cap; s.fill = 0; s.dose = null; keep.push(s); }
              else this.score += 10;
            } else keep.push(s);
          }
          b.stack = keep;
          continue;
        }
        if (b && !b.wall && !b.wild && this.counts[b.color] <= 0) {
          if (b.dose && this.counts[b.dose.color] > 0) { b.color = b.dose.color; b.cap = b.dose.cap; b.fill = 0; b.dose = null; continue; }
          this.board[i] = null;
          this.unlockPair(b.keyId);
          if (b.gateKey) this.openGate();
          this.score += 10;
          changed = true;
          this.emit({ t: 'purge', cell: i });
        }
      }
      if (changed) this.refreshOpen();
    }

    finish(win) {
      this.over = true;
      this.won = win;
      if (win) this.score += Math.max(0, Math.round((this.def.par - this.time) * 10)) + (this.boostersUsed ? 0 : 250);
      this.emit({ t: win ? 'win' : 'lose' });
    }

    stars() {
      if (!this.won) return 0;
      return 1 + (this.boostersUsed === 0 && this.revives === 0 ? 1 : 0) + (this.time <= this.def.par ? 1 : 0);
    }

    /* ---------- bölüm içi kayıt ---------- */
    snapshot() {
      const toB64 = arr => {
        let s = '';
        for (let i = 0; i < arr.length; i += 0x6000) s += String.fromCharCode.apply(null, arr.subarray(i, i + 0x6000));
        return btoa(s);
      };
      const runs = [];
      let cur = 0, len = 0;
      for (let i = 0; i < this.held.length; i++) {
        if (this.held[i] === cur) len++;
        else { runs.push(len); cur = this.held[i]; len = 1; }
      }
      runs.push(len);
      return {
        v: 1, grid: toB64(this.grid), held: runs, belt: this.belt, board: this.board, curtains: this.curtains,
        beltCap: this.beltCap, phase: this.phase, time: this.time, score: this.score, maxCombo: this.maxCombo,
        gems: this.gems, grains: this.grains, done: this.done, merges: this.merges, launches: this.launches,
        boostersUsed: this.boostersUsed, extraSlots: this.extraSlots, revives: this.revives, nextId: this.nextId,
        boardW: this.boardW, boardH: this.boardH
      };
    }

    static restore(def, upgrades, snap, opts) {
      const g = new Game(def, upgrades, opts);
      const raw = atob(snap.grid);
      if (raw.length !== g.grid.length) return null;
      g.counts.fill(0);
      g.sandLeft = 0;
      for (let i = 0; i < raw.length; i++) {
        const v = raw.charCodeAt(i);
        g.grid[i] = v;
        if (v && !(v & ROCK)) { g.counts[v & CMASK]++; g.sandLeft++; }
      }
      let at = 0, val = 0;
      for (const len of snap.held) { g.held.fill(val, at, at + len); at += len; val = val ? 0 : 1; }
      for (const k of ['belt', 'board', 'curtains', 'beltCap', 'phase', 'time', 'score', 'maxCombo', 'gems', 'grains', 'done', 'merges', 'launches', 'boostersUsed', 'extraSlots', 'revives', 'nextId', 'boardW', 'boardH']) g[k] = snap[k];
      g.history = [];
      g.events = [];
      g.dirty = true;
      g.refreshOpen();
      return g;
    }

    /* ---------- oyuncu eylemleri ---------- */
    launch(i) {
      if (!this.canLaunch(i)) { this.emit({ t: 'blocked', cell: i }); return false; }
      const b = this.board[i];
      const j = this.linkCell(b), mate = j >= 0 ? this.board[j] : null;
      this.board[i] = null;
      b.hidden = false;
      const slotFree = () => { const used = this.belt.map(x => x.slot); let s = 0; while (used.includes(s)) s++; return s; };
      const s = slotFree();
      b.slot = s;
      this.belt.push(b);
      /* Acil vaka zamanında gönderildi: bonus; diğer acil şişelerin sayacı azalır */
      if (b.urgent > 0) { this.score += 300; this.gems += 15; this.urgentSaved = (this.urgentSaved || 0) + 1; this.emit({ t: 'urgentSave', cell: i }); }
      b.urgent = 0;
      for (let k = 0; k < this.board.length; k++) {
        const v = this.board[k];
        if (!v || v.wall || !(v.urgent > 0) || v === mate) continue;
        v.urgent--;
        if (!v.urgent) this.emit({ t: 'urgentMiss', cell: k });
      }
      if (mate) {
        /* Kelepçe açılır, eş de banda çıkar; geri al ikisini birlikte döndürür */
        this.board[j] = null;
        mate.hidden = false;
        mate.slot = slotFree();
        if (mate.urgent > 0) { this.score += 300; this.gems += 15; this.urgentSaved = (this.urgentSaved || 0) + 1; this.emit({ t: 'urgentSave', cell: j }); }
        mate.urgent = 0;
        b.link = 0; mate.link = 0;
        this.belt.push(mate);
        this.emit({ t: 'unlink', cell: i, mate: j });
        this.emit({ t: 'launch', color: mate.color, wild: false, slot: mate.slot, cell: j, id: mate.id });
      }
      this.history.push({ b, cell: i, mate: mate ? { b: mate, cell: j } : null });
      this.launches++;
      this.idle = 0;
      this.dry = 0;
      this.slowStrikes = 0;
      this.stall = 0;
      this.unlockPair(b.keyId);
      if (b.gateKey) { b.gateKey = false; this.openGate(); }
      this.tickCasts();
      this.refreshOpen();
      this.tickCabinets();
      this.emit({ t: 'launch', color: b.color, wild: b.wild, slot: s, cell: i, id: b.id });
      this.mergeCheck();
      return true;
    }

    mergeCheck() {
      let again = true;
      while (again) {
        again = false;
        const by = {};
        this.belt.forEach(b => { if (!b.wild && !b.dose) (by[b.color] = by[b.color] || []).push(b); });
        for (const key in by) {
          if (by[key].length < 3) continue;
          const parts = by[key].slice(0, 3);
          const m = this.makeBucket(+key, 0, 0);
          m.n = 0;
          for (const p of parts) { m.cap += p.cap; m.fill += p.fill; m.n += p.n; }
          m.slot = parts[0].slot;
          this.belt = this.belt.filter(b => !parts.includes(b));
          this.belt.push(m);
          this.history = this.history.filter(h => !parts.includes(h.b));
          this.merges++;
          this.score += 30;
          this.emit({ t: 'merge', x: this.beltX(m), color: m.color });
          again = true;
          break;
        }
      }
    }

    canUndo() { return !this.over && this.history.length > 0; }
    canMagnet() { return !this.over && this.belt.some(b => (b.wild ? this.sandLeft > 0 : this.counts[b.color] > 0)); }

    undo() {
      if (!this.canUndo()) return false;
      const h = this.history[this.history.length - 1];
      const home = this.freeCell(h.cell);
      if (home < 0) return false;
      this.history.pop();
      this.belt = this.belt.filter(b => b !== h.b);
      h.b.cell = home;
      this.board[home] = h.b;
      /* Kelepçeli eş hâlâ banttaysa o da yerine döner ve kelepçe yeniden takılır */
      if (h.mate && this.belt.includes(h.mate.b)) {
        const at = this.freeCell(h.mate.cell);
        if (at >= 0) {
          this.belt = this.belt.filter(b => b !== h.mate.b);
          h.mate.b.cell = at;
          this.board[at] = h.mate.b;
          const sameRow = Math.floor(at / this.boardW) === Math.floor(home / this.boardW);
          if (sameRow && Math.abs(at - home) === 1) { h.b.link = h.mate.b.id; h.mate.b.link = h.b.id; }
        }
      }
      this.refreshOpen();
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'undo' });
      return true;
    }

    /* Taburcu: banttaki seçili şişeyi panoda boş bir yere geri koyar */
    evict(id) {
      if (this.over) return false;
      const b = this.belt.find(x => x.id === id);
      if (!b) return false;
      let home = this.freeCell(-1, i => this.boardW > 0 && (i < this.boardW || this.open[i] || this.neighbors(i).some(n => !this.board[n])));
      if (home < 0) home = this.freeCell(-1);
      if (home < 0) return false;
      this.belt = this.belt.filter(x => x !== b);
      this.history = this.history.filter(h => h.b !== b);
      b.cell = home;
      this.board[home] = b;
      this.refreshOpen();
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'evict', cell: home });
      return true;
    }

    addSlot() {
      if (this.over || this.extraSlots >= 2) return false;
      this.extraSlots++;
      this.beltCap++;
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'slot' });
      return true;
    }

    shuffle() {
      if (this.over || this.queueCount() < 2) return false;
      const band = this.bandColors();
      /* Paravan arkasındaki şişeler ve kapı anahtarı yerinde kalır */
      const fixed = b => !!b.curtain || !!b.gateKey;
      const veiled = this.curtainCells();
      const all = this.boardBuckets().filter(b => !fixed(b));
      if (all.length < 2) return false;
      for (const b of all) b.sortKey = ((b.wild || band[b.color]) ? 0 : 1) + (b.frozen ? 0.6 : 0) + this.rnd() * 0.5;
      all.sort((a, b) => a.sortKey - b.sortKey);
      const W = this.boardW, free = [];
      for (let i = 0; i < this.board.length; i++) {
        const v = this.board[i];
        if (v && (v.wall || fixed(v))) continue;
        if (!v && veiled.has(i)) continue; /* Paravan altındaki boşluğa şişe konmaz */
        this.board[i] = null;
        free.push(i);
      }
      free.sort((a, b) => Math.floor(a / W) - Math.floor(b / W));
      all.forEach((b, k) => {
        b.hidden = false;
        b.link = 0; /* Triaj kelepçeleri çözer */
        b.cell = free[k];
        if (free[k] < W) b.frozen = 0;
        this.board[free[k]] = b;
      });
      this.refreshOpen();
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'shuffle' });
      return true;
    }

    magnet() {
      if (!this.canMagnet()) return false;
      /* Önce takılan şişe seçilir (rengi alttaki kumda yok), sonra en boş olanı; şişe tamamen dolar */
      const band = this.bandColors();
      const stuck = b => (b.wild ? !band[0] : !band[b.color]) ? 1 : 0;
      const pick = this.belt.filter(b => (b.wild ? this.sandLeft > 0 : this.counts[b.color] > 0))
        .sort((a, b) => (stuck(b) - stuck(a)) || ((b.cap - b.fill) - (a.cap - a.fill)))[0];
      let need = pick.cap - pick.fill;
      const { N, grid } = this;
      for (let i = grid.length - 1; i >= 0 && need > 0; i--) {
        const v = grid[i];
        if (!v || (v & ROCK)) continue;
        if (!pick.wild && (v & CMASK) !== pick.color) continue;
        if (this.removeCell(i, pick)) {
          need--;
          if (this.fx && need % 4 === 0) this.emit({ t: 'grain', x: ((i % N) + 0.5) * VIEW / N, y: (Math.floor(i / N) + 0.5) * VIEW / N, color: v & CMASK, b: pick.id });
        }
      }
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'magnet', x: this.beltX(pick) });
      this.finishBuckets();
      this.purgeExhausted();
      if (this.sandLeft <= 0) this.finish(true);
      return true;
    }

    bomb(px, py) {
      if (this.over) return false;
      const { N, grid } = this, cs = VIEW / N, R = 72 / cs, R2 = R * R, cx = px / cs, cy = py / cs;
      let hit = 0;
      for (let r = Math.max(0, Math.floor(cy - R)); r <= Math.min(N - 1, Math.ceil(cy + R)); r++) {
        for (let c = Math.max(0, Math.floor(cx - R)); c <= Math.min(N - 1, Math.ceil(cx + R)); c++) {
          const dx = c + 0.5 - cx, dy = r + 0.5 - cy;
          if (dx * dx + dy * dy > R2) continue;
          const i = r * N + c, v = grid[i];
          if (!v) continue;
          if (v & ROCK) { grid[i] = 0; this.wake(r, c); hit++; continue; }
          if (this.removeCell(i, null)) {
            hit++;
            if (this.fx && hit % 5 === 0) this.emit({ t: 'blast', x: (c + 0.5) * cs, y: (r + 0.5) * cs, color: v & CMASK });
          }
        }
      }
      if (!hit) return false;
      this.dirty = true;
      this.boostersUsed++; this.idle = 0;
      this.emit({ t: 'bomb', x: px, y: py });
      this.finishBuckets();
      this.purgeExhausted();
      if (this.sandLeft <= 0) this.finish(true);
      return true;
    }

    revive() {
      if (!this.over || this.won) return false;
      this.over = false;
      this.revives++;
      this.stall = 0;
      this.idle = 0;
      /* Takılan en fazla 2 şişe panoya döner; panoda yer yoksa bant 1 yatak büyür */
      const band = this.bandColors();
      const stuck = this.belt.filter(b => !(b.wild ? band[0] : band[b.color]))
        .sort((a, b) => a.fill / a.cap - b.fill / b.cap).slice(0, 2);
      let moved = 0;
      for (const b of stuck) {
        let home = -1;
        const veiled = this.curtainCells();
        for (let i = this.board.length - 1; i >= 0; i--) if (!this.board[i] && !veiled.has(i)) { home = i; break; }
        if (home < 0) break;
        this.belt = this.belt.filter(x => x !== b);
        this.history = this.history.filter(h => h.b !== b);
        b.cell = home;
        this.board[home] = b;
        moved++;
      }
      if (!moved) this.beltCap++;
      for (const b of this.boardBuckets()) if (b.frozen) b.frozen = Math.max(0, b.frozen - 1);
      this.refreshOpen();
      this.emit({ t: 'revive' });
      return true;
    }
  }

  /* Test ve dengeleme için akıllı oyuncu */
  function botMove(g) {
    if (g.belt.length >= g.beltCap) return -1;
    const band = g.bandColors();
    const onBelt = {};
    g.belt.forEach(b => { onBelt[b.color] = (onBelt[b.color] || 0) + 1; });
    let best = -1, bestScore = -1e9;
    for (let i = 0; i < g.board.length; i++) {
      if (!g.canLaunch(i)) continue;
      const b = g.board[i];
      let s = 0;
      if (b.wild) s += 5;
      if (band[b.color]) s += 10;
      if ((onBelt[b.color] || 0) === 2) s += 30;
      if (onBelt[b.color]) s -= 1;
      if (b.keyId) s += 4;
      if (b.gateKey) s += 6;
      for (const n of g.neighbors(i)) {
        const v = g.board[n];
        if (v && !v.wall && !g.open[n]) s += band[v.color] ? 3 : 1;
      }
      if (s > bestScore) { bestScore = s; best = i; }
    }
    if (best < 0) return -1;
    const free = g.beltCap - g.belt.length, b = g.board[best];
    const useful = b.wild || band[b.color] || (onBelt[b.color] || 0) === 2;
    return useful || free > 1 || !g.belt.some(x => (x.wild ? band[0] : band[x.color])) ? best : -1;
  }

  function botPlay(def, upgrades, thinkSteps) {
    const g = new Game(def, upgrades, { fx: false });
    const every = thinkSteps || 6;
    let t = 0;
    while (!g.over && t < 20000) {
      if (t % every === 0) {
        const m = botMove(g);
        if (m >= 0) g.launch(m);
      }
      g.step();
      t++;
    }
    return { won: g.won, time: g.time, score: g.score, launches: g.launches, left: g.sandLeft, timedOut: !g.over };
  }

  const api = { Game, makeRng, botMove, botPlay, VIEW, DT, GEM, ROCK, CMASK, SHADE_SHIFT };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.KumEngine = api;
})(typeof window !== 'undefined' ? window : globalThis);
