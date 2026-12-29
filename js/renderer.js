import { state, battle } from './state.js';
import { Assets } from './assets.js';

export const fxState = {
  animTick: 0,
  scrollPx: 0,
  heroLunge: 0,
  enemyLunge: 0,
  enemyShake: 0,
  enemyFlash: 0,
  slashTimer: 0,
  attackKind: 'strike', // 'strike' | 'crit' | 'parry' | 'ult'
  partyCheer: 0,
  partyRecoil: 0,
  partyShake: 0,
  partyFlash: 0,
  shieldFlash: 0,
  healTimer: 0
};

export function triggerHeroAttackFx(kind = 'strike') {
  fxState.attackKind = kind;
  fxState.heroLunge = kind === 'ult' ? 42 : (kind === 'parry' ? 22 : 34);
  fxState.enemyShake = kind === 'ult' ? 20 : 14;
  fxState.enemyFlash = kind === 'ult' ? 16 : 12;
  fxState.slashTimer = kind === 'ult' ? 18 : 13;
  fxState.partyCheer = kind === 'ult' ? 32 : 24;
  if (kind === 'parry') fxState.shieldFlash = 18;
}

export function triggerPartyHurtFx(blocked = false) {
  fxState.enemyLunge = 26;
  if (blocked) {
    fxState.shieldFlash = 22;
    fxState.partyCheer = 14;
  } else {
    fxState.partyRecoil = 10;
    fxState.partyShake = 16;
    fxState.partyFlash = 14;
  }
}

export function triggerPartyHealFx() {
  fxState.healTimer = 34;
  fxState.partyCheer = 18;
}

export function tickFx() {
  fxState.animTick++;
  if (fxState.heroLunge > 0) fxState.heroLunge = Math.max(0, fxState.heroLunge - 2.2);
  if (fxState.enemyLunge > 0) fxState.enemyLunge = Math.max(0, fxState.enemyLunge - 2.0);
  if (fxState.enemyShake > 0) fxState.enemyShake--;
  if (fxState.enemyFlash > 0) fxState.enemyFlash--;
  if (fxState.slashTimer > 0) fxState.slashTimer--;
  if (fxState.partyCheer > 0) fxState.partyCheer--;
  if (fxState.partyRecoil > 0) fxState.partyRecoil = Math.max(0, fxState.partyRecoil - 0.8);
  if (fxState.partyShake > 0) fxState.partyShake--;
  if (fxState.partyFlash > 0) fxState.partyFlash--;
  if (fxState.shieldFlash > 0) fxState.shieldFlash--;
  if (fxState.healTimer > 0) fxState.healTimer--;
}

export function drawWorld(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 240 (true GBA width)
  const H = canvas.height;  // 135 (true 16:9 GBA height)
  ctx.imageSmoothingEnabled = false;

  const dark = !!state.settings.darkMode;
  const bgImg = dark ? (Assets.tiles.bg_night || Assets.tiles.bg_day) : Assets.tiles.bg_day;

  // 1. Background: Exact 1:1 native GBA pixel scrolling
  if (bgImg) {
    const tileW = bgImg.width;
    const offset = Math.floor(fxState.scrollPx) % tileW;
    for (let x = -offset; x < W; x += tileW) {
      ctx.drawImage(bgImg, x, 0);
    }
    if (dark && !Assets.tiles.bg_night) {
      ctx.fillStyle = 'rgba(12, 24, 34, 0.45)';
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    drawGbaFallbackRoad(ctx, W, H, dark);
  }

  const t = fxState.animTick;
  const footY = 91;
  const walking = battle.phase === 'walking';
  const atCamp = battle.phase === 'camp' || battle.phase === 'camp_q';
  const inBattle = !!battle.enemy && !walking && !atCamp;
  const thinking = battle.phase === 'q' || battle.phase === 'camp_q';
  const victory = battle.phase === 'stage_clear' || (battle.phase === 'fb' && battle.fb && battle.fb.defeated);

  const walkFrame = Math.floor(t / 11) % 2;
  const idleFrame = Math.floor(t / 24) % 2;
  const battleFrame = Math.floor(t / 17) % 2;
  const catStep = Math.floor(t / 14) % 2;

  // Shared recoil / shake when party takes a hit
  const pShakeX = fxState.partyShake > 0 ? (fxState.partyShake % 2 === 0 ? -2 : 2) : 0;
  const pRecoil = Math.round(fxState.partyRecoil);
  const partyFlashing = fxState.partyFlash > 0 && fxState.partyFlash % 2 === 0;
  const cheering = fxState.partyCheer > 0;
  const cheerHop = cheering ? Math.round(Math.sin((fxState.partyCheer / 24) * Math.PI) * -4) : 0;

  // 2. Party Positioning & Lively GBA Animation in EVERY Phase!
  let bobCat = 0;
  let bobProf = 0;
  let bobHero = 0;
  let heroStanceX = 0;
  let catStanceX = 0;

  if (walking) {
    bobCat  = Math.round(Math.abs(Math.sin(t * 0.26 + 2.0)) * -2);
    bobProf = Math.round(Math.abs(Math.sin(t * 0.26 + 1.0)) * -2);
    bobHero = Math.round(Math.abs(Math.sin(t * 0.26)) * -3);
  } else if (victory) {
    bobHero = Math.round(Math.abs(Math.sin(t * 0.24)) * -4);
    bobProf = Math.round(Math.abs(Math.sin(t * 0.24 + 1.0)) * -3);
    bobCat  = Math.round(Math.abs(Math.sin(t * 0.28 + 2.0)) * -4);
  } else if (atCamp) {
    bobHero = (t % 56 < 28) ? 0 : -1;
    bobProf = ((t + 18) % 56 < 28) ? 0 : -1;
    bobCat  = 0;
  } else if (inBattle) {
    // Active Mother 3 / GBA battle-ready animation while choosing command OR answering questions!
    bobHero = (t % 28 < 14) ? 0 : -2;
    bobProf = ((t + 10) % 32 < 16) ? 0 : -1;
    // Cat bounces lightly + does a playful mini-hop every ~84 ticks
    const catCycle = t % 84;
    const catMiniHop = (catCycle < 14) ? Math.round(Math.sin((catCycle / 14) * Math.PI) * -4) : 0;
    bobCat = ((t + 5) % 24 < 12 ? 0 : -1) + catMiniHop;
    // Slight eager lean forward while thinking on a question!
    if (thinking) {
      heroStanceX = (battle.action === 'parry') ? -1 : 3;
      catStanceX = (catCycle < 14) ? 2 : 0;
    }
  }

  // Add cheer hop & heal bounce
  const healHop = fxState.healTimer > 0 ? Math.round(Math.abs(Math.sin(fxState.healTimer * 0.35)) * -2) : 0;
  bobHero += cheerHop + healHop;
  bobProf += Math.round(cheerHop * 0.75) + healHop;
  bobCat  += (cheering ? Math.round(cheerHop * 1.1) : 0) + healHop;

  // Choose expressive sprites per phase
  const catSpr = atCamp
    ? (Assets.sprites.cat_sleep || Assets.sprites.cat_idle)
    : (victory || cheering
        ? (catStep === 0 ? Assets.sprites.cat_walk : Assets.sprites.cat_idle || Assets.sprites.cat)
        : (walking
            ? (walkFrame === 0 ? Assets.sprites.cat : (Assets.sprites.cat_walk || Assets.sprites.cat))
            : (catStep === 0 ? Assets.sprites.cat : (Assets.sprites.cat_walk || Assets.sprites.cat))));

  const profSpr = walking
    ? (walkFrame === 0 ? Assets.sprites.prof : (Assets.sprites.prof_walk || Assets.sprites.prof))
    : (atCamp
        ? (idleFrame === 0 ? (Assets.sprites.prof_idle || Assets.sprites.prof) : Assets.sprites.prof)
        : (victory || cheering
            ? (Assets.sprites.prof_idle || Assets.sprites.prof)
            : (battleFrame === 0 ? Assets.sprites.prof : (Assets.sprites.prof_walk || Assets.sprites.prof))));

  const heroSpr = (victory || (cheering && fxState.heroLunge < 8))
    ? (Assets.sprites.hero_win || Assets.sprites.hero_idle || Assets.sprites.hero)
    : (walking
        ? (walkFrame === 0 ? Assets.sprites.hero : (Assets.sprites.hero_walk || Assets.sprites.hero))
        : (atCamp
            ? (idleFrame === 0 ? (Assets.sprites.hero_idle || Assets.sprites.hero) : Assets.sprites.hero)
            : (fxState.heroLunge > 4
                ? (Assets.sprites.hero_walk || Assets.sprites.hero)
                : (battleFrame === 0 ? Assets.sprites.hero : (Assets.sprites.hero_walk || Assets.sprites.hero)))));

  const catX  = 30 + catStanceX - pRecoil + pShakeX;
  const profX = 59 - pRecoil + pShakeX;
  const heroX = 89 + heroStanceX + Math.round(fxState.heroLunge) - pRecoil + pShakeX;

  // Draw dust puffs behind Kohi when lunging forward!
  if (fxState.heroLunge > 6) {
    drawDashDust(ctx, heroX - 11, footY - 2, fxState.heroLunge);
  }

  // Draw party (with brief flash when hurt)
  ctx.save();
  if (partyFlashing) ctx.filter = 'brightness(2.4)';

  if (catSpr) drawNativeSprite(ctx, catSpr, catX, footY + bobCat);
  if (profSpr) drawNativeSprite(ctx, profSpr, profX, footY + bobProf);
  if (heroSpr) {
    drawNativeSprite(ctx, heroSpr, heroX, footY + bobHero);
  } else {
    drawFallbackHero(ctx, heroX, footY - 14 + bobHero);
  }
  ctx.restore();

  // Overdrive / ENG CRIT golden aura around Kohi during battle
  if (inBattle && (battle.overdriveTurns > 0 || (thinking && battle.engCrit))) {
    drawPowerSparks(ctx, heroX, footY - 18, t, '#ffd766', '#fff59d');
  }

  // Professor book-study sparks while reading a question!
  if (thinking && !atCamp) {
    drawStudySparks(ctx, profX + 5, footY - 28, t);
  }

  // Crisp pixel shield barrier in front of Kohi when PARRY is armed, shield active, or blocking!
  const showParryStance = (thinking && battle.action === 'parry') || battle.shield || fxState.shieldFlash > 0;
  if (inBattle && showParryStance) {
    drawPixelShieldBarrier(ctx, heroX + 13, footY - 17, t, fxState.shieldFlash > 0);
  }

  // Healing pixel '+' particles around the whole party!
  if (fxState.healTimer > 0) {
    drawHealCrosses(ctx, [catX, profX, heroX], footY - 16, fxState.healTimer);
  }

  // Sleeping 'z Z' pixels above Cat at Campfire!
  if (atCamp) {
    drawSleepZ(ctx, catX + 9, footY - 14, t);
  }

  // 3. Right Side: Campfire + Barista OR Animated Monster/Boss
  if (atCamp) {
    const barSpr = idleFrame === 0
      ? (Assets.sprites.barista || Assets.sprites.barista_wave)
      : (Assets.sprites.barista_wave || Assets.sprites.barista);
    if (barSpr) {
      drawNativeSprite(ctx, barSpr, 162, footY + ((t % 48 < 24) ? 0 : -1));
      drawCoffeeSteam(ctx, 171, footY - 18, t);
    }
    if (Assets.sprites.camp) {
      const fireBob = (Math.floor(t / 8) % 2 === 0) ? 0 : -1;
      drawNativeSprite(ctx, Assets.sprites.camp, 192, footY + 1 + fireBob);
      drawCampEmbers(ctx, 192, footY - 18, t);
    }
  } else if (battle.enemy) {
    const e = battle.enemy;
    const ebob = e.sprite === 'ghost'
      ? Math.round(Math.sin(t * 0.14) * 3) - 3
      : Math.round(Math.sin(t * 0.12));
    const shakeX = fxState.enemyShake > 0 ? (fxState.enemyShake % 2 === 0 ? -3 : 3) : 0;
    const ex = 180 - Math.round(fxState.enemyLunge) + shakeX;
    const ey = footY + ebob;

    const mainSpr = Assets.sprites[e.sprite];
    const altSpr = Assets.sprites[`${e.sprite}_alt`];
    const spr = (idleFrame === 1 && altSpr) ? altSpr : mainSpr;

    if (spr) {
      ctx.save();
      if (fxState.enemyFlash > 0 && fxState.enemyFlash % 2 === 0) {
        ctx.filter = 'brightness(2.6)';
      }
      drawNativeSprite(ctx, spr, ex, ey);
      ctx.restore();
    } else {
      drawFallbackMonster(ctx, ex, ey - 16);
    }

    // Crisp GBA Hit / Crit / Parry / Ultimate Pixel Effects on Enemy
    if (fxState.slashTimer > 0) {
      const sh = spr ? spr.height : 30;
      const cy = ey - Math.round(sh * 0.5);
      if (fxState.attackKind === 'ult') {
        drawUltBurst(ctx, ex, cy, fxState.slashTimer);
      } else if (fxState.attackKind === 'parry') {
        drawParryShatter(ctx, ex, cy, fxState.slashTimer);
      } else {
        drawSwordSlash(ctx, ex, cy, fxState.attackKind === 'crit');
      }
    }
  }
}

/* ============================================================================
   CRISP 1:1 GBA PIXEL EFFECT HELPERS
   ============================================================================ */
function drawNativeSprite(ctx, img, cx, footY) {
  const sw = Math.max(8, Math.round(img.width * 0.65));
  const sx = Math.round(cx - sw / 2);
  ctx.fillStyle = 'rgba(16, 28, 32, 0.32)';
  ctx.fillRect(sx + 2, footY - 3, sw - 4, 1);
  ctx.fillRect(sx,     footY - 2, sw,     2);
  ctx.fillRect(sx + 2, footY,     sw - 4, 1);

  const dx = Math.round(cx - img.width / 2);
  const dy = Math.round(footY - img.height);
  ctx.drawImage(img, dx, dy);
}

function drawDashDust(ctx, x, y, lunge) {
  ctx.fillStyle = '#f6f0dc';
  ctx.fillRect(x - 4, y - 3, 3, 2);
  ctx.fillRect(x - 9, y - 1, 2, 2);
  if (lunge > 18) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 14, y - 4, 3, 3);
  }
}

function drawSwordSlash(ctx, ex, cy, isCrit) {
  ctx.fillStyle = isCrit ? '#ff9f43' : '#fff59d';
  for (let d = -12; d <= 12; d++) {
    ctx.fillRect(ex + d, cy + d, 2, 2);
  }
  ctx.fillStyle = '#ffffff';
  for (let d = -9; d <= 9; d++) {
    ctx.fillRect(ex + d, cy + d, 1, 1);
  }
  if (isCrit) {
    // Extra cross slash + star sparks for CRIT!
    ctx.fillStyle = '#ffe173';
    for (let d = -10; d <= 10; d++) {
      ctx.fillRect(ex + d, cy - d, 2, 2);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex - 15, cy - 8, 2, 2);
    ctx.fillRect(ex + 14, cy + 6, 2, 2);
  }
}

function drawParryShatter(ctx, ex, cy, timer) {
  const spread = (14 - timer);
  const dirs = [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [1, 0]];
  for (const [dx, dy] of dirs) {
    ctx.fillStyle = '#6cb0f0';
    ctx.fillRect(ex + dx * spread, cy + dy * spread, 3, 3);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(ex + dx * spread + 1, cy + dy * spread + 1, 1, 1);
  }
}

function drawUltBurst(ctx, ex, cy, timer) {
  const r = Math.max(4, (19 - timer) * 2);
  ctx.fillStyle = (timer % 2 === 0) ? '#ffd766' : '#ffffff';
  ctx.fillRect(ex - r, cy - 1, r * 2, 3);
  ctx.fillRect(ex - 1, cy - r, 3, r * 2);
  ctx.fillStyle = '#ff9f43';
  for (let d = -Math.min(16, r); d <= Math.min(16, r); d += 2) {
    ctx.fillRect(ex + d, cy + d, 2, 2);
    ctx.fillRect(ex + d, cy - d, 2, 2);
  }
}

function drawPixelShieldBarrier(ctx, x, cy, t, strong) {
  const pulse = strong ? 1 : ((t % 16 < 8) ? 0.8 : 0.45);
  ctx.save();
  ctx.globalAlpha = pulse;
  ctx.fillStyle = strong ? '#ffffff' : '#6cb0f0';
  ctx.fillRect(x, cy - 11, 2, 22);
  ctx.fillStyle = '#cfe8ff';
  ctx.fillRect(x + 2, cy - 8, 1, 16);
  ctx.fillRect(x - 1, cy - 12, 2, 2);
  ctx.fillRect(x - 1, cy + 10, 2, 2);
  ctx.restore();
}

function drawPowerSparks(ctx, cx, cy, t, c1, c2) {
  for (let i = 0; i < 3; i++) {
    const p = (t + i * 11) % 30;
    const sx = cx + ((i - 1) * 8) + ((p % 6 < 3) ? 0 : 1);
    const sy = cy + 12 - Math.floor(p * 0.9);
    ctx.fillStyle = (p % 4 < 2) ? c1 : c2;
    ctx.fillRect(sx, sy, 2, 2);
  }
}

function drawStudySparks(ctx, cx, cy, t) {
  const p = t % 36;
  const rise = Math.floor(p / 4);
  ctx.fillStyle = '#fff9d6';
  ctx.fillRect(cx + (p % 12 < 6 ? 0 : 1), cy - rise, 2, 2);
  if (p > 10) {
    ctx.fillStyle = '#ffd766';
    ctx.fillRect(cx - 5, cy - Math.floor((p - 10) / 4), 1, 1);
  }
}

function drawHealCrosses(ctx, xs, cy, timer) {
  const progress = 34 - timer;
  const rise = Math.floor(progress * 0.7);
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i] + ((i % 2 === 0) ? -4 : 4);
    const y = cy - rise + (i * 2);
    ctx.fillStyle = (timer % 4 < 2) ? '#5ce875' : '#ffffff';
    ctx.fillRect(x - 1, y - 3, 2, 6);
    ctx.fillRect(x - 3, y - 1, 6, 2);
  }
}

function drawSleepZ(ctx, x, y, t) {
  const p = t % 48;
  const rise = Math.floor(p / 4);
  const zx = x + Math.floor(Math.sin(p * 0.2) * 2);
  const zy = y - rise;
  ctx.fillStyle = '#ffffff';
  // Tiny 4x4 pixel 'Z'
  ctx.fillRect(zx, zy, 4, 1);
  ctx.fillRect(zx + 2, zy + 1, 1, 1);
  ctx.fillRect(zx + 1, zy + 2, 1, 1);
  ctx.fillRect(zx, zy + 3, 4, 1);
}

function drawCoffeeSteam(ctx, x, y, t) {
  const p = t % 32;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.fillRect(x + (p % 8 < 4 ? 0 : 1), y - Math.floor(p / 4), 1, 2);
  ctx.fillRect(x + 2 + (p % 8 < 4 ? 1 : 0), y - Math.floor(((p + 14) % 32) / 4), 1, 2);
}

function drawCampEmbers(ctx, x, y, t) {
  for (let i = 0; i < 3; i++) {
    const p = (t + i * 13) % 36;
    const ex = x + ((i - 1) * 5) + (p % 10 < 5 ? -1 : 1);
    const ey = y - Math.floor(p * 0.65);
    ctx.fillStyle = (p < 18) ? '#ffd766' : '#ff7b33';
    ctx.fillRect(ex, ey, 1, 1);
  }
}

function drawGbaFallbackRoad(ctx, W, H, dark) {
  ctx.fillStyle = dark ? '#1f424a' : '#7ac964';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#555d69' : '#e6be82';
  ctx.fillRect(0, 75, W, 22);
}

function drawFallbackHero(ctx, x, y) {
  ctx.fillStyle = '#2d93a8';
  ctx.fillRect(x - 6, y - 6, 12, 18);
}

function drawFallbackMonster(ctx, x, y) {
  ctx.fillStyle = '#8b46cc';
  ctx.fillRect(x - 8, y - 8, 16, 16);
}
