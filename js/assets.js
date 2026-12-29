export const ASSET_VERSION = '3.2';

const SPRITE_FILES = {
  hero:         './assets/images/sprites/hero.png',
  hero_walk:    './assets/images/sprites/hero_walk.png',
  hero_idle:    './assets/images/sprites/hero_idle.png',
  hero_win:     './assets/images/sprites/hero_win.png',
  prof:         './assets/images/sprites/prof.png',
  prof_walk:    './assets/images/sprites/prof_walk.png',
  prof_idle:    './assets/images/sprites/prof_idle.png',
  cat:          './assets/images/sprites/cat.png',
  cat_walk:     './assets/images/sprites/cat_walk.png',
  cat_idle:     './assets/images/sprites/cat_idle.png',
  cat_sleep:    './assets/images/sprites/cat_sleep.png',
  barista:      './assets/images/sprites/barista.png',
  barista_wave: './assets/images/sprites/barista_wave.png',
  camp:         './assets/images/sprites/campfire.png',
  imp:          './assets/images/sprites/imp.png',
  imp_alt:      './assets/images/sprites/imp_alt.png',
  slime:        './assets/images/sprites/slime.png',
  slime_alt:    './assets/images/sprites/slime_alt.png',
  ghost:        './assets/images/sprites/ghost.png',
  ghost_alt:    './assets/images/sprites/ghost_alt.png',
  golem:        './assets/images/sprites/golem.png',
  golem_alt:    './assets/images/sprites/golem_alt.png',
  king:         './assets/images/sprites/king.png',
  king_alt:     './assets/images/sprites/king_alt.png'
};

const TILE_CANDIDATES = {
  bg_day:   ['./assets/images/tiles/bg_day.png', './assets/images/tiles/bg_day.jpg'],
  bg_night: ['./assets/images/tiles/bg_night.png', './assets/images/tiles/bg_night.jpg']
};

const BGM_CANDIDATES = {
  road:     ['./assets/audio/bgm/road.wav', './assets/audio/bgm/road.mp3'],
  battle:   ['./assets/audio/bgm/battle.wav', './assets/audio/bgm/battle.mp3'],
  boss:     ['./assets/audio/bgm/boss.wav', './assets/audio/bgm/boss.mp3'],
  campfire: ['./assets/audio/bgm/campfire.wav', './assets/audio/bgm/campfire.mp3']
};

const SFX_CANDIDATES = {
  click: ['./assets/audio/sfx/click.wav', './assets/audio/sfx/click.mp3'],
  step:  ['./assets/audio/sfx/step.wav',  './assets/audio/sfx/step.mp3'],
  hit:   ['./assets/audio/sfx/hit.wav',   './assets/audio/sfx/hit.mp3'],
  crit:  ['./assets/audio/sfx/crit.wav',  './assets/audio/sfx/crit.mp3'],
  parry: ['./assets/audio/sfx/parry.wav', './assets/audio/sfx/parry.mp3'],
  hurt:  ['./assets/audio/sfx/hurt.wav',  './assets/audio/sfx/hurt.mp3'],
  ult:   ['./assets/audio/sfx/ult.wav',   './assets/audio/sfx/ult.mp3'],
  heal:  ['./assets/audio/sfx/heal.wav',  './assets/audio/sfx/heal.mp3'],
  win:   ['./assets/audio/sfx/win.wav',   './assets/audio/sfx/win.mp3'],
  save:  ['./assets/audio/sfx/save.wav',  './assets/audio/sfx/save.mp3']
};

export const Assets = {
  sprites: {},
  tiles: {},
  bgmUrls: {},
  sfxUrls: {},

  loadImage(url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img.naturalWidth > 0 ? img : null);
      img.onerror = () => resolve(null);
      img.src = `${url}?v=${ASSET_VERSION}`;
    });
  },

  async loadFirstImage(urls) {
    for (const url of urls) {
      const img = await this.loadImage(url);
      if (img) return img;
    }
    return null;
  },

  async probeFirstFile(urls) {
    for (const url of urls) {
      try {
        const res = await fetch(`${url}?v=${ASSET_VERSION}`, { method: 'HEAD' });
        if (res.ok) return `${url}?v=${ASSET_VERSION}`;
      } catch {}
    }
    return null;
  },

  async init() {
    const tasks = [];

    for (const [k, url] of Object.entries(SPRITE_FILES)) {
      tasks.push(this.loadImage(url).then((img) => { this.sprites[k] = img; }));
    }
    for (const [k, urls] of Object.entries(TILE_CANDIDATES)) {
      tasks.push(this.loadFirstImage(urls).then((img) => { this.tiles[k] = img; }));
    }
    for (const [k, urls] of Object.entries(BGM_CANDIDATES)) {
      tasks.push(this.probeFirstFile(urls).then((okUrl) => { this.bgmUrls[k] = okUrl; }));
    }
    for (const [k, urls] of Object.entries(SFX_CANDIDATES)) {
      tasks.push(this.probeFirstFile(urls).then((okUrl) => { this.sfxUrls[k] = okUrl; }));
    }

    await Promise.all(tasks);
  },

  getSummary() {
    const countOk = (obj) => {
      const keys = Object.keys(obj);
      const loaded = keys.filter((k) => !!obj[k]);
      return { loaded, total: keys.length };
    };
    return {
      sprites: countOk(this.sprites),
      tiles: countOk(this.tiles),
      bgm: countOk(this.bgmUrls),
      sfx: countOk(this.sfxUrls)
    };
  }
};
