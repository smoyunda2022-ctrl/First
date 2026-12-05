/* Kum Ustası: Şifa Servisi — Web Audio API ses motoru (dış dosya yok).
   Ses tasarımı Gemini ile hazırlandı; oyuna uyarlandı. */
(function (root) {
  'use strict';

  const MOODS = {
    /* Sıcak, davetkâr, F majör / pentatonik esintili (8 ölçü) */
    map: {
      stepDur: 0.34,
      chords: [
        [174.6, 220.0, 261.6], [196.0, 246.9, 293.7],
        [220.0, 261.6, 329.6], [174.6, 220.0, 293.7],
        [146.8, 220.0, 261.6], [196.0, 261.6, 329.6],
        [164.8, 246.9, 293.7], [174.6, 220.0, 261.6]
      ],
      melody: [
        523.3, 0, 587.3, 659.3, 0, 523.3, 440.0, 0,
        587.3, 0, 659.3, 784.0, 0, 659.3, 587.3, 0,
        698.5, 0, 659.3, 587.3, 523.3, 0, 440.0, 0,
        392.0, 440.0, 523.3, 0, 0, 587.3, 523.3, 0
      ],
      bassVol: 0.045, melVol: 0.032, melType: 'triangle', pulse: false
    },
    /* Hafif ritimli, odaklanmayı bozmayan, yormayan (8 ölçü) */
    level: {
      stepDur: 0.26,
      chords: [
        [196.0, 246.9, 293.7], [164.8, 246.9, 329.6],
        [130.8, 196.0, 261.6], [146.8, 220.0, 293.7],
        [196.0, 246.9, 329.6], [164.8, 220.0, 293.7],
        [130.8, 196.0, 246.9], [146.8, 220.0, 293.7]
      ],
      melody: [
        392.0, 0, 493.9, 0, 587.3, 0, 493.9, 0,
        523.3, 0, 0, 493.9, 440.0, 0, 392.0, 0,
        329.6, 0, 392.0, 440.0, 0, 493.9, 0, 0,
        587.3, 0, 523.3, 493.9, 440.0, 0, 0, 0
      ],
      bassVol: 0.04, melVol: 0.026, melType: 'sine', pulse: true
    },
    /* Başhekim Vizitesi: kararlı, tempolu, gergin değil (8 ölçü) */
    boss: {
      stepDur: 0.20,
      chords: [
        [146.8, 220.0, 293.7], [146.8, 220.0, 329.6],
        [130.8, 196.0, 261.6], [164.8, 246.9, 329.6],
        [146.8, 220.0, 293.7], [174.6, 220.0, 349.2],
        [196.0, 246.9, 293.7], [220.0, 261.6, 329.6]
      ],
      melody: [
        440.0, 0, 523.3, 587.3, 0, 523.3, 440.0, 392.0,
        440.0, 0, 587.3, 659.3, 0, 587.3, 523.3, 0,
        698.5, 0, 659.3, 587.3, 523.3, 0, 587.3, 0,
        659.3, 587.3, 523.3, 493.9, 440.0, 0, 523.3, 0
      ],
      bassVol: 0.055, melVol: 0.036, melType: 'triangle', pulse: true
    },
    /* 400. bölüm finali: aydınlık, kutlama havası (4 ölçü döngü) */
    finale: {
      stepDur: 0.22,
      chords: [
        [261.6, 329.6, 392.0], [196.0, 246.9, 392.0],
        [220.0, 261.6, 329.6], [174.6, 220.0, 261.6]
      ],
      melody: [
        523.3, 659.3, 784.0, 0, 1046.5, 0, 784.0, 659.3,
        784.0, 0, 880.0, 784.0, 659.3, 0, 523.3, 0
      ],
      bassVol: 0.05, melVol: 0.04, melType: 'triangle', pulse: false
    }
  };

  class Sound {
    constructor() {
      this.ac = null;
      this.sfxOn = true;
      this.musicOn = true;
      this.calm = false;
      this.mood = 'map';
      this.master = null;
      this.limiter = null;
      this.sfxBus = null;
      this.sfxFilter = null;
      this.musicBus = null;
      this.musicDuck = null;
      this.noiseBuf = null;
      this.softNoiseBuf = null;
      this.activeNodes = 0;
      this.maxNodes = 24;
      this.lastGrain = 0;
      this.schedTimer = null;
      this.nextNoteTime = 0;
      this.step = 0;
    }

    unlock() {
      try {
        if (!this.ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ac = new AC();

          /* Master zinciri: cızırtı önleyici limiter */
          this.limiter = this.ac.createDynamicsCompressor();
          this.limiter.threshold.value = -6;
          this.limiter.knee.value = 6;
          this.limiter.ratio.value = 12;
          this.limiter.attack.value = 0.003;
          this.limiter.release.value = 0.15;
          this.limiter.connect(this.ac.destination);

          this.master = this.ac.createGain();
          this.master.gain.value = 0.85;
          this.master.connect(this.limiter);

          /* Efekt kanalı (sakin mod filtresi ile) */
          this.sfxFilter = this.ac.createBiquadFilter();
          this.sfxFilter.type = 'lowpass';
          this.sfxFilter.frequency.value = this.calm ? 2400 : 18000;
          this.sfxFilter.connect(this.master);

          this.sfxBus = this.ac.createGain();
          this.sfxBus.gain.value = 1.0;
          this.sfxBus.connect(this.sfxFilter);

          /* Müzik kanalı (geçiş + kısma) */
          this.musicDuck = this.ac.createGain();
          this.musicDuck.gain.value = 1.0;
          this.musicDuck.connect(this.master);

          this.musicBus = this.ac.createGain();
          this.musicBus.gain.value = this.calm ? 0.2 : 0.28;
          this.musicBus.connect(this.musicDuck);

          this._initNoiseBuffers();
        }
        if (this.ac.state === 'suspended') this.ac.resume();
        if (this.musicOn) this.startMusic();
      } catch (e) { /* Ses yoksa sessiz devam */ }
    }

    _initNoiseBuffers() {
      const sr = this.ac.sampleRate;
      const len = sr;
      /* Beyaz gürültü */
      this.noiseBuf = this.ac.createBuffer(1, len, sr);
      const d1 = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d1[i] = Math.random() * 2 - 1;

      /* Yumuşak (pembe benzeri) gürültü */
      this.softNoiseBuf = this.ac.createBuffer(1, len, sr);
      const d2 = this.softNoiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.997 * b0 + w * 0.029;
        b1 = 0.985 * b1 + w * 0.032;
        b2 = 0.950 * b2 + w * 0.048;
        d2[i] = (b0 + b1 + b2 + w * 0.18) * 0.5;
      }
    }

    suspend() {
      try {
        this.stopMusic();
        if (this.ac) this.ac.suspend();
      } catch (e) {}
    }

    resume() {
      try {
        if (this.ac) {
          this.ac.resume();
          if (this.musicOn) this.startMusic();
        }
      } catch (e) {}
    }

    setSfx(v) { this.sfxOn = !!v; }

    setMusic(v) {
      this.musicOn = !!v;
      if (this.musicOn) this.startMusic();
      else this.stopMusic();
    }

    setCalm(v) {
      this.calm = !!v;
      try {
        if (this.ac && this.sfxFilter) {
          const now = this.ac.currentTime;
          this.sfxFilter.frequency.setTargetAtTime(this.calm ? 2400 : 18000, now, 0.08);
          this.musicBus.gain.setTargetAtTime(this.calm ? 0.2 : 0.28, now, 0.2);
        }
      } catch (e) {}
    }

    setMood(name) {
      /* Hedef ruh hali ayrıca tutulur: hızlı harita-bölüm-harita geçişinde bekleyen geçiş yanlış müzikte kalmaz */
      const target = this.targetMood || this.mood;
      if (!MOODS[name] || name === target) return;
      this.targetMood = name;
      try {
        if (!this.ac || !this.musicBus || !this.musicOn) {
          this.mood = name;
          this.step = 0;
          return;
        }
        const now = this.ac.currentTime;
        /* Yumuşak geçiş */
        this.musicBus.gain.cancelScheduledValues(now);
        this.musicBus.gain.setValueAtTime(this.musicBus.gain.value, now);
        this.musicBus.gain.linearRampToValueAtTime(0.001, now + 0.35);
        clearTimeout(this.moodTimer);
        this.moodTimer = setTimeout(() => {
          this.mood = name;
          this.step = 0;
          if (this.ac && this.musicBus) {
            const t = this.ac.currentTime;
            this.musicBus.gain.cancelScheduledValues(t);
            this.musicBus.gain.setValueAtTime(0.001, t);
            this.musicBus.gain.linearRampToValueAtTime(this.calm ? 0.2 : 0.28, t + 0.55);
          }
        }, 360);
      } catch (e) {
        this.mood = name;
      }
    }

    /* Müzik kısma */
    _duck(holdSec) {
      try {
        if (!this.ac || !this.musicDuck) return;
        const t = this.ac.currentTime;
        const hold = holdSec || 1.4;
        this.musicDuck.gain.cancelScheduledValues(t);
        this.musicDuck.gain.setValueAtTime(this.musicDuck.gain.value, t);
        this.musicDuck.gain.linearRampToValueAtTime(0.22, t + 0.12);
        this.musicDuck.gain.setValueAtTime(0.22, t + hold);
        this.musicDuck.gain.linearRampToValueAtTime(1.0, t + hold + 0.7);
      } catch (e) {}
    }

    _canSpawn() { return this.ac && this.activeNodes < this.maxNodes; }

    /* Biten ses düğümü sayaçtan düşer ve bağlantıları koparılır (ses grafiğinde ölü düğüm birikmez) */
    _track(node, ...extra) {
      this.activeNodes++;
      node.onended = () => {
        if (this.activeNodes > 0) this.activeNodes--;
        try { node.disconnect(); for (const n of extra) n.disconnect(); } catch (e) {}
      };
    }

    /* Temel ton üretici */
    tone(f, d, type, v, when, dest, slide, attack) {
      if (!this._canSpawn()) return;
      try {
        const isSfx = !dest;
        const t = this.ac.currentTime + (when || 0);
        const dur = isSfx && this.calm ? d * 0.85 : d;
        const vol = (v || 0.1) * (isSfx && this.calm ? 0.7 : 1);
        let wave = type || 'sine';
        if (isSfx && this.calm && (wave === 'sawtooth' || wave === 'square')) wave = 'triangle';

        const o = this.ac.createOscillator();
        const g = this.ac.createGain();
        o.type = wave;
        o.frequency.setValueAtTime(Math.max(20, f), t);
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, slide), t + dur);

        const att = attack || 0.01;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + att);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        o.connect(g);
        g.connect(dest || this.sfxBus);
        this._track(o, g);
        o.start(t);
        o.stop(t + dur + 0.02);
      } catch (e) {}
    }

    /* Sıcak çan / arp dokusu için basit FM */
    fm(freq, modRatio, modDepth, d, v, when, dest) {
      if (!this._canSpawn() || this.activeNodes + 2 > this.maxNodes) return;
      try {
        const t = this.ac.currentTime + (when || 0);
        const dur = this.calm ? d * 0.85 : d;
        const vol = (v || 0.08) * (this.calm ? 0.72 : 1);

        const car = this.ac.createOscillator();
        const mod = this.ac.createOscillator();
        const mg = this.ac.createGain();
        const g = this.ac.createGain();

        car.type = 'sine';
        mod.type = 'sine';
        car.frequency.setValueAtTime(freq, t);
        mod.frequency.setValueAtTime(freq * modRatio, t);

        mg.gain.setValueAtTime(modDepth * (this.calm ? 0.5 : 1), t);
        mg.gain.exponentialRampToValueAtTime(0.01, t + dur * 0.7);

        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        mod.connect(mg);
        mg.connect(car.frequency);
        car.connect(g);
        g.connect(dest || this.sfxBus);

        this._track(car, g);
        this._track(mod, mg);
        car.start(t);
        mod.start(t);
        car.stop(t + dur + 0.02);
        mod.stop(t + dur + 0.02);
      } catch (e) {}
    }

    /* Önceden üretilmiş gürültü tamponunu kullanır */
    noise(d, v, freq, filterType, when, soft) {
      if (!this._canSpawn() || !this.noiseBuf) return;
      try {
        const t = this.ac.currentTime + (when || 0);
        const dur = this.calm ? d * 0.8 : d;
        const vol = (v || 0.15) * (this.calm ? 0.65 : 1);

        const s = this.ac.createBufferSource();
        s.buffer = soft ? this.softNoiseBuf : this.noiseBuf;
        const f = this.ac.createBiquadFilter();
        f.type = filterType || 'lowpass';
        f.frequency.setValueAtTime(freq || 1200, t);
        const g = this.ac.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

        s.connect(f);
        f.connect(g);
        g.connect(this.sfxBus);
        this._track(s, f, g);
        s.start(t, Math.random() * 0.4, dur + 0.02);
      } catch (e) {}
    }

    play(name, arg) {
      if (!this.ac || !this.sfxOn) return;
      const T = (...a) => this.tone(...a);
      const FM = (...a) => this.fm(...a);
      const N = (...a) => this.noise(...a);

      try {
        switch (name) {
          case 'tap':
            T(580, 0.055, 'sine', 0.075, 0, null, 460, 0.004);
            break;

          case 'launch': {
            const k = Math.min(8, Math.max(0, arg || 0));
            const base = 330 + k * 28;
            T(base, 0.11, 'triangle', 0.09, 0, null, base * 1.65);
            N(0.06, 0.04, 1600, 'bandpass', 0, true);
            break;
          }

          case 'grain': {
            const now = this.ac.currentTime;
            if (now - this.lastGrain < 0.065) return;
            this.lastGrain = now;
            const p = 1100 + Math.random() * 650;
            T(p, 0.026, 'sine', 0.016, 0, null, p * 1.12, 0.003);
            break;
          }

          case 'done': {
            const c = Math.min(8, Math.max(1, arg || 1));
            const b = 523.3 * Math.pow(1.06, c - 1);
            FM(b, 2, 40, 0.16, 0.09, 0);
            FM(b * 1.5, 2, 50, 0.22, 0.085, 0.06);
            break;
          }

          case 'merge':
            FM(587.3, 2, 45, 0.11, 0.075, 0);
            FM(784.0, 2, 55, 0.12, 0.08, 0.06);
            FM(1174.7, 3, 60, 0.22, 0.09, 0.12);
            break;

          case 'gem':
            FM(1318.5, 3, 90, 0.12, 0.065, 0);
            FM(1975.5, 3, 110, 0.18, 0.06, 0.05);
            break;

          case 'blocked':
            T(190, 0.09, 'triangle', 0.08, 0, null, 145);
            T(155, 0.1, 'sine', 0.06, 0.06, null, 125);
            break;

          case 'bomb':
            /* Şok cihazı: kısa şarj + tok darbe */
            T(420, 0.08, 'sine', 0.09, 0, null, 980);
            N(0.32, 0.3, 750, 'lowpass', 0.06, false);
            T(135, 0.28, 'sine', 0.24, 0.06, null, 42);
            break;

          case 'magnet':
            T(260, 0.28, 'triangle', 0.08, 0, null, 780);
            FM(520, 1.5, 60, 0.26, 0.05, 0.04);
            break;

          case 'shuffle':
            [440, 523.3, 587.3, 659.3, 784].forEach((f, i) => {
              T(f, 0.05, 'triangle', 0.055, i * 0.038);
            });
            N(0.16, 0.05, 1800, 'bandpass', 0, true);
            break;

          case 'slot':
            T(392, 0.09, 'triangle', 0.09, 0);
            FM(587.3, 2, 35, 0.18, 0.09, 0.07);
            break;

          case 'undo':
            T(580, 0.11, 'sine', 0.08, 0, null, 330);
            break;

          case 'crumble':
            N(0.22, 0.2, 650, 'lowpass', 0, true);
            T(160, 0.12, 'triangle', 0.07, 0.02, null, 85);
            break;

          case 'pulse':
            T(880, 0.055, 'sine', 0.055, 0);
            T(880, 0.055, 'sine', 0.04, 0.09);
            break;

          case 'coin':
            FM(1046.5, 2.5, 70, 0.08, 0.055, 0);
            FM(1568.0, 2.5, 80, 0.14, 0.055, 0.045);
            break;

          case 'star': {
            const idx = Math.min(2, Math.max(0, arg || 0));
            const notes = [659.3, 784.0, 1046.5];
            FM(notes[idx], 2, 70, 0.34, 0.11, 0);
            T(notes[idx] * 1.5, 0.22, 'sine', 0.05, 0.04);
            break;
          }

          case 'win':
            this._duck(1.6);
            [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
              FM(f, 2, 45, 0.32, 0.09, i * 0.085);
            });
            T(261.6, 0.75, 'sine', 0.08, 0.25);
            FM(1318.5, 2, 60, 0.55, 0.09, 0.34);
            break;

          case 'lose':
            /* Nazik "Kod Mavi" uyarısı, korkutucu değil */
            [392.0, 349.2, 329.6, 261.6].forEach((f, i) => {
              T(f, 0.26, 'triangle', 0.075, i * 0.13);
            });
            break;

          case 'revive':
            [293.7, 392.0, 493.9, 587.3, 784.0].forEach((f, i) => {
              FM(f, 2, 40, 0.24, 0.085, i * 0.06);
            });
            break;

          case 'buy':
            FM(784.0, 2, 40, 0.09, 0.08, 0);
            FM(1174.7, 2, 55, 0.2, 0.09, 0.065);
            break;

          case 'combo': {
            const lv = Math.min(10, Math.max(3, arg || 3));
            const boost = lv >= 8 ? 1.25 : lv >= 5 ? 1.12 : 1.0;
            [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
              FM(f * boost, 2.5, 70, 0.2, 0.085, i * 0.045);
            });
            N(0.18, 0.08, 2200, 'bandpass', 0.05, true);
            break;
          }

          case 'levelStart':
            /* Kısa, ferah "nöbet başladı" girişi */
            T(392.0, 0.11, 'triangle', 0.07, 0);
            T(493.9, 0.12, 'triangle', 0.075, 0.07);
            FM(587.3, 2, 30, 0.22, 0.08, 0.14);
            break;

          case 'bossStart':
            /* Başhekim Vizitesi: kararlı ama sıcak */
            T(146.8, 0.35, 'triangle', 0.13, 0);
            T(220.0, 0.25, 'triangle', 0.09, 0.12);
            FM(293.7, 2, 45, 0.32, 0.1, 0.24);
            FM(440.0, 2, 55, 0.45, 0.1, 0.36);
            break;

          case 'heal':
            /* İmza sesi: hasta iyileşti (sıcak yükselen arp + çan + ferah yankı) */
            this._duck(1.6);
            [349.2, 440.0, 523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
              FM(f, 2, 38, 0.48, 0.085, i * 0.065);
            });
            T(174.6, 0.9, 'sine', 0.09, 0.05);
            FM(1046.5, 2, 25, 0.55, 0.045, 0.52);
            FM(1318.5, 2, 20, 0.65, 0.035, 0.62);
            break;

          case 'chest':
            N(0.14, 0.08, 1200, 'bandpass', 0, true);
            [587.3, 784.0, 987.8, 1174.7].forEach((f, i) => {
              FM(f, 2.5, 65, 0.24, 0.085, 0.08 + i * 0.065);
            });
            break;

          case 'rankUp':
            this._duck(1.3);
            [392.0, 493.9, 587.3, 784.0, 987.8].forEach((f, i) => {
              FM(f, 2, 50, 0.3, 0.09, i * 0.08);
            });
            T(196.0, 0.7, 'triangle', 0.08, 0.15);
            break;

          case 'achievement':
            FM(784.0, 2, 45, 0.18, 0.08, 0);
            FM(1046.5, 2, 55, 0.22, 0.085, 0.08);
            FM(1318.5, 2, 60, 0.35, 0.09, 0.16);
            break;

          case 'equip':
            /* Temiz mekanik oturma + onay çanı */
            N(0.05, 0.1, 1400, 'bandpass', 0, false);
            T(240, 0.07, 'sine', 0.11, 0, null, 180);
            FM(659.3, 2, 40, 0.18, 0.08, 0.05);
            break;

          case 'wardComplete':
            this._duck(1.8);
            [349.2, 440.0, 523.3, 698.5, 880.0, 1046.5].forEach((f, i) => {
              FM(f, 2, 55, 0.42, 0.09, i * 0.09);
            });
            T(174.6, 1.1, 'sine', 0.1, 0.1);
            FM(1396.9, 2, 50, 0.7, 0.08, 0.56);
            break;

          case 'finale':
            /* 400. bölüm finali (~3,8 saniye) */
            this._duck(3.6);
            [261.6, 329.6, 392.0, 523.3, 659.3, 784.0].forEach((f, i) => {
              FM(f, 2, 45, 0.5, 0.08, i * 0.11);
            });
            T(130.8, 1.6, 'sine', 0.1, 0.1);
            [523.3, 659.3, 784.0, 1046.5, 1318.5].forEach((f, i) => {
              FM(f, 2, 60, 0.65, 0.09, 0.9 + i * 0.14);
            });
            T(196.0, 1.4, 'sine', 0.09, 1.4);
            FM(1046.5, 2, 40, 1.4, 0.09, 1.85);
            FM(1568.0, 2, 35, 1.6, 0.07, 2.05);
            break;
        }
      } catch (e) {}
    }

    /* İleriye doğru planlayan zamanlayıcı: müzik takılmaz */
    startMusic() {
      if (!this.ac || this.schedTimer || !this.musicOn) return;
      this.nextNoteTime = this.ac.currentTime + 0.05;
      const schedule = () => {
        if (!this.ac || this.ac.state !== 'running' || !this.musicOn) return;
        const m = MOODS[this.mood] || MOODS.map;
        /* Sekme arka plandayken zamanlayıcı geride kaldıysa notalar üst üste çalınmaz, baştan hizalanır */
        if (this.nextNoteTime < this.ac.currentTime - 0.1) this.nextNoteTime = this.ac.currentTime + 0.05;
        while (this.nextNoteTime < this.ac.currentTime + 0.15) {
          this._scheduleStep(m, this.step, this.nextNoteTime);
          this.nextNoteTime += m.stepDur;
          this.step++;
        }
      };
      this.schedTimer = setInterval(schedule, 50);
    }

    _scheduleStep(m, step, when) {
      const delay = Math.max(0, when - this.ac.currentTime);
      const chord = m.chords[Math.floor(step / 4) % m.chords.length];

      /* Her 4 adımda sıcak akor yatağı */
      if (step % 4 === 0) {
        chord.forEach((f, idx) => {
          this.tone(f, m.stepDur * 4.2, 'sine', m.bassVol, delay + idx * 0.015, this.musicBus, null, 0.08);
        });
      }

      /* Hafif ritmik nabız (bölüm ve vizite için) */
      if (m.pulse && step % 2 === 0) {
        this.tone(chord[0] * 0.5, 0.14, 'sine', m.bassVol * 0.8, delay, this.musicBus, null, 0.01);
      }

      /* Melodi (yer yer sessizlik ve hafif varyasyon) */
      const melNote = m.melody[step % m.melody.length];
      if (melNote > 0) {
        const oct = (step >= m.melody.length && step % 7 === 0) ? 1.5 : 1;
        this.tone(melNote * oct, m.stepDur * 1.8, m.melType, m.melVol, delay, this.musicBus, null, 0.015);
      }
    }

    stopMusic() {
      if (this.schedTimer) {
        clearInterval(this.schedTimer);
        this.schedTimer = null;
      }
    }
  }

  root.KumSound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
