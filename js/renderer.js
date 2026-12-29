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
  fxState.heroLunge = 36;
  fxState.enemyShake = 14;
  fxState.enemyFlash = 10;
  fxState.slashTimer = 10;
}

export function drawWorld(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.imageSmoothingEnabled = false;

  const dark = !!state.settings.darkMode;
  const bgImg = dark ? (Assets.tiles.bg_night || Assets.tiles.bg_day) : Assets.tiles.bg_day;

  // 1. Background: Seamless GBA Mother 3 Town Road
  if (bgImg) {
    const scale = H / bgImg.height;
    const drawW = Math.ceil(bgImg.width * scale);
    const offset = Math.floor(fxState.scrollPx % drawW);
    for (let x = -offset; x < W; x += drawW) {
      ctx.drawImage(bgImg, x, 0, drawW, H);
    }
    if (dark && !Assets.tiles.bg_night) {
      ctx.fillStyle = 'rgba(12, 24, 34, 0.45)';
      ctx.fillRect(0, 0, W, H);
    }
  } else {
    drawGbaFallbackRoad(ctx, W, H, dark);
  }

  // Exact road foot-line aligned to bg_day.jpg & bg_night.jpg (66.5% height = middle of dirt path)
  const footY = Math.round(H * 0.665);
  const walking = battle.phase === 'walking';
  const atCamp = battle.phase === 'camp' || battle.phase === 'camp_q';
  const victory = battle.phase === 'stage_clear' || (battle.phase === 'fb' && battle.fb && battle.fb.defeated);
  const stepFrame = Math.floor(fxState.animTick / 11) % 2;
  const idleFrame = Math.floor(fxState.animTick / 26) % 2;

  // 2. Party Marching Single-File (Mother 3 signature: Cat -> Professor -> Kohi)
  const bobCat  = walking ? Math.abs(Math.sin(fxState.animTick * 0.26 + 2.0)) * -3.5 : 0;
  const bobProf = walking ? Math.abs(Math.sin(fxState.animTick * 0.26 + 1.0)) * -4.0 : 0;
  const bobHero = walking ? Math.abs(Math.sin(fxState.animTick * 0.26)) * -4.5 : (victory ? Math.abs(Math.sin(fxState.animTick * 0.22)) * -5 : 0);

  // 2a. Cat (back of the line, sleeps curled up at Camp!)
  const catSpr = atCamp
    ? (Assets.sprites.cat_sleep || Assets.sprites.cat_idle)
    : (walking
        ? (stepFrame === 0 ? Assets.sprites.cat : (Assets.sprites.cat_walk || Assets.sprites.cat))
        : (Assets.sprites.cat || Assets.sprites.cat_idle));
  if (catSpr) {
    drawGroundedSprite(ctx, catSpr, 46, footY + Math.round(bobCat), atCamp ? 24 : 28);
  }

  // 2b. Professor (middle of the line)
  const profSpr = walking
    ? (stepFrame === 0 ? Assets.sprites.prof : (Assets.sprites.prof_walk || Assets.sprites.prof))
    : (atCamp ? (Assets.sprites.prof_idle || Assets.sprites.prof) : Assets.sprites.prof);
  if (profSpr) {
    drawGroundedSprite(ctx, profSpr, 88, footY + Math.round(bobProf), 48);
  }

  // 2c. Kohi (Hero leader, front of the line)
  const heroSpr = victory
    ? (Assets.sprites.hero_win || Assets.sprites.hero_idle || Assets.sprites.hero)
    : (walking
        ? (stepFrame === 0 ? Assets.sprites.hero : (Assets.sprites.hero_walk || Assets.sprites.hero))
        : (atCamp ? (Assets.sprites.hero_idle || Assets.sprites.hero) : Assets.sprites.hero));
  if (heroSpr) {
    drawGroundedSprite(ctx, heroSpr, 134 + fxState.heroLunge, footY + Math.round(bobHero), 50);
  } else {
    drawFallbackHero(ctx, 134 + fxState.heroLunge, footY - 20);
  }

  // 3. Right Side: Campfire + Barista OR Animated Monster/Boss
  if (atCamp) {
    const barSpr = idleFrame === 0
      ? (Assets.sprites.barista || Assets.sprites.barista_wave)
      : (Assets.sprites.barista_wave || Assets.sprites.barista);
    if (barSpr) {
      drawGroundedSprite(ctx, barSpr, 240, footY, 50);
    }
    if (Assets.sprites.camp) {
      const fireScale = 40 + (Math.floor(fxState.animTick / 8) % 2) * 2;
      drawGroundedSprite(ctx, Assets.sprites.camp, 286, footY + 2, fireScale);
    }
  } else if (battle.enemy) {
    const e = battle.enemy;
    const isBoss = e.type !== 'mob';
    const baseH = e.sprite === 'slime' ? 46 : (isBoss ? 58 : 48);
    const ebob = e.sprite === 'ghost'
      ? Math.round(Math.sin(fxState.animTick * 0.14) * 5) - 4
      : Math.round(Math.sin(fxState.animTick * 0.12) * 1.5);
    const shakeX = fxState.enemyShake > 0 ? (fxState.enemyShake % 2 === 0 ? -5 : 5) : 0;
    const ex = 264 + shakeX;
    const ey = footY + ebob;

    const mainSpr = Assets.sprites[e.sprite];
    const altSpr = Assets.sprites[`${e.sprite}_alt`];
    const spr = (idleFrame === 1 && altSpr) ? altSpr : mainSpr;

    if (spr) {
      ctx.save();
      if (fxState.enemyFlash > 0 && fxState.enemyFlash % 2 === 0) {
        ctx.filter = 'brightness(2.6)';
      }
      drawGroundedSprite(ctx, spr, ex, ey, baseH);
      ctx.restore();
    } else {
      drawFallbackMonster(ctx, ex, ey - 24);
    }

    // Pixel hit impact flash / slash
    if (fxState.slashTimer > 0) {
      ctx.save();
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(ex - 24, ey - baseH + 4);
      ctx.lineTo(ex + 22, ey - 8);
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex - 20, ey - baseH + 8);
      ctx.lineTo(ex + 18, ey - 12);
      ctx.stroke();
      ctx.restore();
    }
  }
}

/**
 * Draws a transparent sprite anchored cleanly by its bottom-center (feet) at (cx, footY),
 * scaled proportionally to targetHeight with a crisp soft ground shadow.
 */
function drawGroundedSprite(ctx, img, cx, footY, targetHeight) {
  const scale = targetHeight / img.height;
  const drawW = Math.round(img.width * scale);
  const drawH = Math.round(targetHeight);

  // Soft pixel ground shadow right under feet
  ctx.fillStyle = 'rgba(16, 28, 32, 0.30)';
  ctx.beginPath();
  ctx.ellipse(cx, footY - 1, Math.max(10, drawW * 0.36), 4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.drawImage(img, Math.round(cx - drawW / 2), Math.round(footY - drawH), drawW, drawH);
}

function drawGbaFallbackRoad(ctx, W, H, dark) {
  ctx.fillStyle = dark ? '#1f424a' : '#7ac964';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = dark ? '#555d69' : '#e6be82';
  ctx.fillRect(0, Math.round(H * 0.54), W, Math.round(H * 0.22));
}

function drawFallbackHero(ctx, x, y) {
  ctx.fillStyle = '#2d93a8';
  ctx.fillRect(x - 10, y - 10, 20, 28);
}

function drawFallbackMonster(ctx, x, y) {
  ctx.fillStyle = '#8b46cc';
  ctx.fillRect(x - 14, y - 14, 28, 28);
}
