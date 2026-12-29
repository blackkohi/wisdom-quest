import { state } from './state.js';
import { Assets } from './assets.js';

export const AudioEngine = {
  ctx: null,
  timer: null,
  step: 0,
  mood: 'road',
  unlocked: false,
  bgmSource: null,
  bgmGain: null,
  bgmAudio: null,
  bgmReqId: 0,
  bufferCache: {},
  inFlight: {},

  ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    return this.ctx;
  },

  unlock() {
    try {
      const ctx = this.ensureCtx();
      if (ctx && ctx.state === 'suspended') ctx.resume();
      this.unlocked = true;
      if (state.settings.bgm && !this.timer && !this.bgmSource && !this.bgmAudio) {
        this.startBgm();
      }
      // Pre-warm frequently used SFX buffers in background for zero-latency playback
      this.preloadSfx();
    } catch {}
  },

  preloadSfx() {
    for (const url of Object.values(Assets.sfxUrls || {})) {
      if (url) this.getBuffer(url);
    }
  },

  async getBuffer(url) {
    if (!url) return null;
    if (this.bufferCache[url]) return this.bufferCache[url];
    if (this.inFlight[url]) return this.inFlight[url];

    const ctx = this.ensureCtx();
    if (!ctx) return null;

    this.inFlight[url] = fetch(url)
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((ab) => (ab ? ctx.decodeAudioData(ab) : null))
      .then((buf) => {
        if (buf) this.bufferCache[url] = buf;
        delete this.inFlight[url];
        return buf;
      })
      .catch(() => {
        delete this.inFlight[url];
        return null;
      });
    return this.inFlight[url];
  },

  setMood(m) {
    if (this.mood === m) return;
    this.mood = m;
    this.step = 0;
    if (state.settings.bgm && this.unlocked) {
      this.stopBgm();
      this.startBgm();
    }
  },

  async startBgm() {
    if (!state.settings.bgm || !this.unlocked) return;
    this.stopBgm();
    const myReq = ++this.bgmReqId;

    // 1) Try custom WAV/MP3 BGM via Web Audio API (100% gapless looping on iOS Safari!)
    const url = Assets.bgmUrls[this.mood];
    if (url) {
      const buf = await this.getBuffer(url);
      if (myReq !== this.bgmReqId || !state.settings.bgm) return;
      if (buf && this.ctx) {
        try {
          if (this.ctx.state === 'suspended') await this.ctx.resume();
          const src = this.ctx.createBufferSource();
          const gain = this.ctx.createGain();
          src.buffer = buf;
          src.loop = true;
          gain.gain.setValueAtTime(0.001, this.ctx.currentTime);
          gain.gain.linearRampToValueAtTime(0.32, this.ctx.currentTime + 0.18);
          src.connect(gain);
          gain.connect(this.ctx.destination);
          src.start(0);
          this.bgmSource = src;
          this.bgmGain = gain;
          return;
        } catch {}
      }
      // HTMLAudio fallback if decodeAudioData fails
      try {
        const audio = new Audio(url);
        audio.loop = true;
        audio.volume = 0.32;
        audio.play().catch(() => {});
        this.bgmAudio = audio;
        return;
      } catch {}
    }

    // 2) Fallback: Built-in 8-Bit Chiptune Synth
    if (!this.ctx || myReq !== this.bgmReqId) return;
    const songs = {
      road:     { tempo: 240, notes: [523,659,784,659, 587,659,523,0, 440,523,659,587, 523,392,440,0] },
      battle:   { tempo: 185, notes: [330,392,494,392, 440,523,494,440, 392,440,523,659, 587,494,440,392] },
      boss:     { tempo: 165, notes: [294,294,440,415, 392,349,294,349, 392,330,330,440, 415,392,349,330] },
      campfire: { tempo: 340, notes: [392,494,587,0, 523,494,392,0, 330,392,440,0, 392,330,294,0] }
    };
    const song = songs[this.mood] || songs.road;
    this.timer = setInterval(() => {
      if (!state.settings.bgm || !this.ctx || document.hidden) return;
      const freq = song.notes[this.step % song.notes.length];
      this.step++;
      if (!freq) return;
      const now = this.ctx.currentTime;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = this.mood === 'campfire' ? 'triangle' : 'square';
      o.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.025, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (song.tempo / 1000) * 0.85);
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start(now);
      o.stop(now + (song.tempo / 1000) * 0.9);
    }, song.tempo);
  },

  stopBgm() {
    this.bgmReqId++;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.bgmSource) {
      try {
        this.bgmSource.stop();
        this.bgmSource.disconnect();
      } catch {}
      this.bgmSource = null;
    }
    if (this.bgmGain) {
      try { this.bgmGain.disconnect(); } catch {}
      this.bgmGain = null;
    }
    if (this.bgmAudio) {
      try {
        this.bgmAudio.pause();
        this.bgmAudio.currentTime = 0;
      } catch {}
      this.bgmAudio = null;
    }
  },

  sfx(type) {
    if (!state.settings.sfx) return;
    if (!this.unlocked) this.unlock();

    const url = Assets.sfxUrls[type];
    if (url) {
      const cached = this.bufferCache[url];
      if (cached && this.ctx) {
        try {
          if (this.ctx.state === 'suspended') this.ctx.resume();
          const src = this.ctx.createBufferSource();
          const gain = this.ctx.createGain();
          src.buffer = cached;
          gain.gain.value = (type === 'step') ? 0.28 : 0.55;
          src.connect(gain);
          gain.connect(this.ctx.destination);
          src.start(0);
          return;
        } catch {}
      } else {
        // Trigger async decode for next play & play immediately if ready
        this.getBuffer(url).then((buf) => {
          if (!buf || !this.ctx || !state.settings.sfx) return;
          try {
            const src = this.ctx.createBufferSource();
            const gain = this.ctx.createGain();
            src.buffer = buf;
            gain.gain.value = (type === 'step') ? 0.28 : 0.55;
            src.connect(gain);
            gain.connect(this.ctx.destination);
            src.start(0);
          } catch {}
        });
        return;
      }
    }

    // Fallback: Built-in 8-Bit SFX Synth
    if (!this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const playTone = (freq, endFreq, dur, wave = 'square', vol = 0.08, delay = 0) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = wave;
        o.frequency.setValueAtTime(freq, now + delay);
        if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + delay + dur);
        g.gain.setValueAtTime(vol, now + delay);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);
        o.connect(g);
        g.connect(this.ctx.destination);
        o.start(now + delay);
        o.stop(now + delay + dur + 0.01);
      };
      if (type === 'click') playTone(660, 740, 0.05, 'square', 0.06);
      else if (type === 'step') playTone(165, 90, 0.045, 'triangle', 0.05);
      else if (type === 'hit') playTone(380, 120, 0.14, 'square', 0.1);
      else if (type === 'crit' || type === 'parry') {
        playTone(523, 523, 0.07, 'square', 0.1, 0);
        playTone(784, 784, 0.07, 'square', 0.1, 0.06);
        playTone(1046, 1046, 0.14, 'square', 0.1, 0.12);
      } else if (type === 'hurt') playTone(180, 70, 0.22, 'sawtooth', 0.11);
      else if (type === 'ult') {
        playTone(220, 880, 0.3, 'sawtooth', 0.12, 0);
        playTone(880, 440, 0.18, 'square', 0.1, 0.28);
      } else if (type === 'heal') {
        playTone(440, 587, 0.1, 'triangle', 0.1, 0);
        playTone(587, 880, 0.16, 'triangle', 0.1, 0.09);
      } else if (type === 'win') {
        [523, 659, 784, 1046].forEach((f, i) => playTone(f, f, 0.12, 'square', 0.08, i * 0.08));
      } else if (type === 'save') {
        playTone(880, 880, 0.06, 'square', 0.07, 0);
        playTone(1174, 1174, 0.1, 'square', 0.07, 0.07);
      }
    } catch {}
  }
};

// Auto-mute gracefully when tab/app goes to background on iOS Safari
document.addEventListener('visibilitychange', () => {
  if (!AudioEngine.ctx) return;
  if (document.hidden) {
    if (AudioEngine.ctx.state === 'running') AudioEngine.ctx.suspend().catch(() => {});
  } else if (AudioEngine.unlocked && state.settings.bgm) {
    if (AudioEngine.ctx.state === 'suspended') AudioEngine.ctx.resume().catch(() => {});
  }
});
