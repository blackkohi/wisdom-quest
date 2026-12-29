import { state, battle } from './state.js';
import { Assets } from './assets.js';

export const fxState = {
  animTick: 0,
  scrollPx: 0,
  heroLunge: 0,
  enemyShake: 0,
  enemyFlash: 0,
  slashTimer: 0
};

export function triggerHeroAttackFx() {
  fxState.heroLunge = 22;
  fxState.enemyShake = 14;
  fxState.enemyFlash = 10;
  fxState.slashTimer = 10;
}

export function drawWorld(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;   // 240 (true GBA width)
  const H = canvas.height;  // 135 (true 16:9 GBA height)
  ctx.imageSmoothingEnabled = false;

  const dark = !!state.settings.darkMode;
  const bgImg = dark ? (Assets.tiles.bg_night || Assets.tiles.bg_day) : Assets.tiles.bg_day;

  // 1. Background: Exact 1:1 native GBA pixel scrolling (ZERO floating-point rescaling!)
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

  // Exact foot-line aligned to the dirt road in 135px GBA tiles (road spans y=75..95)
  const footY = 91;
  const walking = battle.phase === 'walking';
  const atCamp = battle.phase === 'camp' || battle.phase === 'camp_q';
  const victory = battle.phase === 'stage_clear' || (battle.phase === 'fb' && battle.fb && battle.fb.defeated);
  const stepFrame = Math.floor(fxState.animTick / 11) % 2;
  const idleFrame = Math.floor(fxState.animTick / 26) % 2;

  // 2. Party Marching Single-File (Mother 3 signature: Cat -> Professor -> Kohi)
  const bobCat  = walking ? Math.round(Math.abs(Math.sin(fxState.animTick * 0.26 + 2.0)) * -2) : 0;
  const bobProf = walking ? Math.round(Math.abs(Math.sin(fxState.animTick * 0.26 + 1.0)) * -2) : 0;
  const bobHero = walking
    ? Math.round(Math.abs(Math.sin(fxState.animTick * 0.26)) * -3)
    : (victory ? Math.round(Math.abs(Math.sin(fxState.animTick * 0.22)) * -3) : 0);

  // 2a. Cat (back of the line, sleeps curled up at Camp!)
  const catSpr = atCamp
    ? (Assets.sprites.cat_sleep || Assets.sprites.cat_idle)
    : (walking
        ? (stepFrame === 0 ? Assets.sprites.cat : (Assets.sprites.cat_walk || Assets.sprites.cat))
        : (Assets.sprites.cat || Assets.sprites.cat_idle));
  if (catSpr) {
    drawNativeSprite(ctx, catSpr, 30, footY + bobCat);
  }

  // 2b. Professor (middle of the line)
  const profSpr = walking
    ? (stepFrame === 0 ? Assets.sprites.prof : (Assets.sprites.prof_walk || Assets.sprites.prof))
    : (atCamp ? (Assets.sprites.prof_idle || Assets.sprites.prof) : Assets.sprites.prof);
  if (profSpr) {
    drawNativeSprite(ctx, profSpr, 59, footY + bobProf);
  }

  // 2c. Kohi (Hero leader, front of the line)
  const heroSpr = victory
    ? (Assets.sprites.hero_win || Assets.sprites.hero_idle || Assets.sprites.hero)
    : (walking
        ? (stepFrame === 0 ? Assets.sprites.hero : (Assets.sprites.hero_walk || Assets.sprites.hero))
        : (atCamp ? (Assets.sprites.hero_idle || Assets.sprites.hero) : Assets.sprites.hero));
  if (heroSpr) {
    drawNativeSprite(ctx, heroSpr, 89 + Math.round(fxState.heroLunge), footY + bobHero);
  } else {
    drawFallbackHero(ctx, 89 + Math.round(fxState.heroLunge), footY - 14);
  }

  // 3. Right Side: Campfire + Barista OR Animated Monster/Boss (1:1 native pixels!)
  if (atCamp) {
    const barSpr = idleFrame === 0
      ? (Assets.sprites.barista || Assets.sprites.barista_wave)
      : (Assets.sprites.barista_wave || Assets.sprites.barista);
    if (barSpr) {
      drawNativeSprite(ctx, barSpr, 162, footY);
    }
    if (Assets.sprites.camp) {
      const fireBob = (Math.floor(fxState.animTick / 8) % 2 === 0) ? 0 : -1;
      drawNativeSprite(ctx, Assets.sprites.camp, 192, footY + 1 + fireBob);
    }
  } else if (battle.enemy) {
    const e = battle.enemy;
    const ebob = e.sprite === 'ghost'
      ? Math.round(Math.sin(fxState.animTick * 0.14) * 3) - 3
      : Math.round(Math.sin(fxState.animTick * 0.12));
    const shakeX = fxState.enemyShake > 0 ? (fxState.enemyShake % 2 === 0 ? -3 : 3) : 0;
    const ex = 180 + shakeX;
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

    // Crisp 1px GBA hit slash
    if (fxState.slashTimer > 0) {
      const sh = spr ? spr.height : 30;
      ctx.fillStyle = '#fff59d';
      for (let d = -12; d <= 12; d++) {
        ctx.fillRect(ex + d, ey - Math.round(sh * 0.5) + d, 2, 2);
      }
      ctx.fillStyle = '#ffffff';
      for (let d = -9; d <= 9; d++) {
        ctx.fillRect(ex + d, ey - Math.round(sh * 0.5) + d, 1, 1);
      }
    }
  }
}

/**
 * Draws a pre-quantized 1:1 GBA sprite at exact integer pixel coordinates
 * anchored by bottom-center (feet) with a crisp pixel-stepped ground shadow.
 */
function drawNativeSprite(ctx, img, cx, footY) {
  const sw = Math.max(8, Math.round(img.width * 0.65));
  const sx = Math.round(cx - sw / 2);
  // Crisp stepped GBA pixel oval shadow (no blurry anti-aliased ellipse!)
  ctx.fillStyle = 'rgba(16, 28, 32, 0.32)';
  ctx.fillRect(sx + 2, footY - 3, sw - 4, 1);
  ctx.fillRect(sx,     footY - 2, sw,     2);
  ctx.fillRect(sx + 2, footY,     sw - 4, 1);

  const dx = Math.round(cx - img.width / 2);
  const dy = Math.round(footY - img.height);
  ctx.drawImage(img, dx, dy);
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
