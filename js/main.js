import { STORAGE_KEY, state, gameData, battle, uiState, defaultState, replaceState, applyVisualSettings, persistState } from './state.js';
import { Assets } from './assets.js';
import { AudioEngine } from './audio.js';
import {
  loadGameData, drawQuestion, markQuestionUsed, getMaxHp, getGaugeGain,
  calcDamage, addXp, recordVocab, recordNemesis, eliminateWrongChoices,
  parseAndAddQuestions
} from './engine.js';
import { fxState, tickFx, triggerHeroAttackFx, triggerPartyHurtFx, triggerPartyHealFx, drawWorld } from './renderer.js?v=3.3';
import { showToast, spawnFloat, updateTopHud, updateSceneHeader, renderMain, renderOverlay } from './ui.js?v=3.4';

const canvas = document.getElementById('game-canvas');
let stepSoundCooldown = 0;

function saveAndSync() {
  persistState();
  updateTopHud();
}

// Unlock Web Audio on first tap
document.addEventListener('pointerdown', () => {
  if (!AudioEngine.unlocked) AudioEngine.unlock();
}, { passive: true });

/* ============================================================================
   GAME LOOP & ENCOUNTERS
   ============================================================================ */
function gameLoop() {
  tickFx();

  if (battle.phase === 'walking' && !uiState.activeOverlay) {
    const len = gameData.stageConfig.stageLength || 300;
    const spd = state.settings.fastWalk ? 1.6 : 0.75;
    fxState.scrollPx += spd;
    const distStep = state.settings.fastWalk ? 0.55 : 0.25;
    state.dist = Math.min(len, state.dist + distStep);
    state.stats.totalDist += distStep;

    stepSoundCooldown--;
    if (stepSoundCooldown <= 0) {
      AudioEngine.sfx('step');
      stepSoundCooldown = state.settings.fastWalk ? 16 : 30;
    }

    updateSceneHeader();
    checkEncounterTrigger();
  }

  drawWorld(canvas);
  requestAnimationFrame(gameLoop);
}

function checkEncounterTrigger() {
  const encs = gameData.stageConfig.encounters || [];
  const enc = encs[state.nextEncIdx];
  if (!enc) return;
  if (state.dist >= enc.dist) {
    state.dist = enc.dist;
    if (enc.type === 'camp') {
      battle.phase = 'camp';
      battle.enemy = null;
      battle.campRested = false;
      battle.campDiscount = false;
      AudioEngine.setMood('campfire');
      AudioEngine.sfx('heal');
    } else {
      const hpScale = 1 + (state.stage - 1) * (gameData.stageConfig.hpScalePerStage || 0.2);
      const atkScale = 1 + (state.stage - 1) * (gameData.stageConfig.atkScalePerStage || 0.15);
      const goldScale = 1 + (state.stage - 1) * (gameData.stageConfig.goldScalePerStage || 0.2);
      battle.enemy = {
        ...enc,
        hp: Math.round(enc.hp * hpScale),
        maxHp: Math.round(enc.hp * hpScale),
        atk: Math.round(enc.atk * atkScale),
        gold: Math.round(enc.gold * goldScale),
        phase2Done: false
      };
      battle.phase = 'cmd';
      battle.comboKeeperUsed = false;
      battle.contextClueUsed = false;
      AudioEngine.setMood(enc.type === 'mob' ? 'battle' : 'boss');
      AudioEngine.sfx('click');
    }
    saveAndSync();
    renderMain();
  }
}

/* ============================================================================
   COMBAT ACTIONS
   ============================================================================ */
function selectCmd(cmd) {
  AudioEngine.sfx('click');
  const e = battle.enemy;
  if (!e) return;

  if (cmd === 'potion') {
    if (state.potions <= 0) return showToast('ไม่มี Potion เหลือแล้วครับ');
    state.potions--;
    const heal = 40;
    state.hp = Math.min(getMaxHp(), state.hp + heal);
    AudioEngine.sfx('heal');
    triggerPartyHealFx();
    spawnFloat(`+${heal} HP`, 'heal');
    saveAndSync();
    renderMain();
    return;
  }

  if (cmd === 'ult') {
    if (state.gauge < 100) return;
    castUltimate();
    return;
  }

  battle.action = cmd;
  battle.engCrit = false;
  battle.eliminated = [];
  const onReshuffle = () => showToast('🔄 เล่นครบกองหมวดนี้แล้ว! สับไพ่เริ่มรอบใหม่ให้ครับ');
  battle.q = (cmd === 'parry' && e.armor > 0)
    ? drawQuestion('parry', onReshuffle)
    : drawQuestion(e.cat, onReshuffle);

  if (state.skills.context_clue && e.type !== 'mob' && !battle.contextClueUsed) {
    eliminateWrongChoices(1);
    battle.contextClueUsed = true;
  }

  battle.phase = 'q';
  battle.qStart = Date.now();
  renderMain();
}

function toggleEngCrit() {
  AudioEngine.sfx('click');
  battle.engCrit = !battle.engCrit;
  renderMain();
}

function castUltimate() {
  const e = battle.enemy;
  const id = state.equippedUlt;
  const lv = state.ultLevels[id] || 1;
  const evo = !!state.ultEvo[id];
  const def = gameData.ultimates[id];
  if (!def) return;

  state.gauge = 0;
  AudioEngine.sfx('ult');

  if (id === 'logic_breaker') {
    const dmg = calcDamage({ actionMult: def.mults[lv - 1], streak: Math.max(state.streak, 1), isCrit: false, hasArmor: e.armor > 0, ignoresArmor: true });
    e.armor = 0;
    e.hp = Math.max(0, e.hp - dmg);
    triggerHeroAttackFx('ult');
    spawnFloat(`⚡ -${dmg}!`);
    let msg = `⚡ ปล่อยท่า ${evo ? def.evoName : def.name}! เจาะเกราะทำดาเมจ ${dmg}!`;
    if (e.hp <= 0 && evo) { state.gauge = 25; msg += ' (คืนเกจ 25%)'; }
    resolveEnemyHit(msg, null);
  } else if (id === 'scholars_eye') {
    const heal = Math.round(getMaxHp() * (def.heals[lv - 1] / 100));
    state.hp = Math.min(getMaxHp(), state.hp + heal);
    if (evo) battle.shield = true;
    triggerPartyHealFx();
    spawnFloat(`+${heal} HP`, 'heal');
    battle.action = 'strike';
    battle.q = drawQuestion(e.cat);
    battle.eliminated = [];
    eliminateWrongChoices(lv >= 4 ? 2 : 1);
    battle.phase = 'q';
    battle.qStart = Date.now();
    showToast(`👁️ ฮีล +${heal} HP & ตัดช้อยส์ผิดให้แล้ว!`);
    saveAndSync();
    renderMain();
  } else if (id === 'chain_overdrive') {
    battle.overdriveTurns = def.turns[lv - 1];
    battle.shield = true;
    if (evo) state.gauge = 20;
    showToast(`🔥 ตีแรงต่อเนื่อง ${battle.overdriveTurns} เทิร์น + Shield!`);
    saveAndSync();
    renderMain();
  }
}

function answerBattle(choiceIdx) {
  const e = battle.enemy;
  const q = battle.q;
  const sec = (Date.now() - battle.qStart) / 1000;
  const ok = choiceIdx === q.answer;

  state.stats.answered++;
  if (ok) {
    state.stats.correct++;
    markQuestionUsed(q.id);
    state.streak++;
    if (state.streak > state.stats.bestStreak) state.stats.bestStreak = state.streak;

    const fast = sec <= 9;
    const isParry = battle.action === 'parry';
    let gBase = isParry ? 35 : (fast ? 20 : 15);
    if (battle.engCrit) gBase += 10;
    const gGain = getGaugeGain(gBase, state.streak);
    state.gauge = Math.min(100, state.gauge + gGain);

    let mult = isParry ? 1.2 : 1.0;
    if (battle.overdriveTurns > 0) {
      mult *= (state.ultLevels.chain_overdrive >= 4 ? 2.0 : 1.5);
      battle.overdriveTurns--;
    }

    const isCrit = fast || battle.engCrit;
    const brokeArmor = isParry && e.armor > 0;
    if (brokeArmor) e.armor = 0;

    const dmg = calcDamage({ actionMult: mult, streak: state.streak, isCrit, hasArmor: e.armor > 0, ignoresArmor: isParry });
    e.hp = Math.max(0, e.hp - dmg);
    triggerHeroAttackFx(isParry ? 'parry' : (isCrit ? 'crit' : 'strike'));
    AudioEngine.sfx(brokeArmor || isCrit ? 'crit' : 'hit');
    spawnFloat(`${isCrit ? 'CRIT ' : ''}-${dmg}`);

    recordVocab(q.vocab, e.name);
    let head = `✅ ถูกต้อง! ทำดาเมจ ${dmg} (+เกจ ${gGain}%)`;
    if (brokeArmor) head = `🛡️ PARRY เกราะแตก! ดาเมจ ${dmg} (+เกจ ${gGain}%)`;
    else if (battle.engCrit) head = `🔥 ENG CRIT! ดาเมจ ${dmg} (+เกจ ${gGain}%)`;
    else if (fast) head = `⚡ ตอบไวโบนัส! ดาเมจ ${dmg} (+เกจ ${gGain}%)`;

    resolveEnemyHit(head, q);
  } else {
    recordNemesis(q, e.name);
    if (state.skills.combo_keeper && !battle.comboKeeperUsed) {
      battle.comboKeeperUsed = true;
      showToast('🛡️ Combo Keeper ป้องกันคอมโบหลุด!');
    } else {
      state.streak = 0;
    }

    let taken = e.atk;
    if (battle.shield) {
      taken = 0;
      battle.shield = false;
      triggerPartyHurtFx(true);
      AudioEngine.sfx('parry');
      spawnFloat('BLOCKED!', 'heal');
    } else {
      state.hp = Math.max(0, state.hp - taken);
      triggerPartyHurtFx(false);
      AudioEngine.sfx('hurt');
      spawnFloat(`-${taken} HP`, 'bad');
    }

    if (state.hp <= 0) {
      battle.phase = 'defeat';
      battle.fb = { ok: false, head: `💀 พลาดท่าโดน ${e.name} ตีสวนจนหมดแรง!`, explain: q.explain, vocab: q.vocab };
    } else {
      battle.phase = 'fb';
      battle.fb = {
        ok: false,
        head: taken === 0 ? '🛡️ ตอบผิดแต่ Shield กันไว้ได้! (จดเข้าลานล้างตาแล้ว)' : `❌ ตอบผิด! โดนสวน -${taken} HP (จดเข้าลานล้างตาแล้ว)`,
        explain: q.explain, vocab: q.vocab, defeated: false
      };
    }
    saveAndSync();
    renderMain();
  }
}

function resolveEnemyHit(head, q) {
  const e = battle.enemy;
  if (e.type === 'final' && !e.phase2Done && e.hp > 0 && e.hp <= e.maxHp / 2) {
    e.phase2Done = true;
    e.armor = 1;
    head += ' — 👑 PHASE 2! ราชาเปิดเกราะรอบใหม่!';
  }
  if (e.hp <= 0) {
    state.gold += e.gold;
    state.sp += (e.sp || 0);
    if (e.type !== 'mob') state.stats.bossesDefeated++;
    addXp(e.type === 'mob' ? 28 : 60, (lv) => showToast(`🎉 LEVEL UP! ตอนนี้ LV ${lv} (เลือดเต็ม!)`));
    AudioEngine.sfx('win');
    battle.phase = 'fb';
    battle.fb = {
      ok: true,
      head: `🏆 ปราบ ${e.name} สำเร็จ! รับ +${e.gold} G${e.sp ? ` และ +${e.sp} SP` : ''}`,
      explain: q ? q.explain : 'ปิดฉากด้วยท่าไม้ตายอย่างเฉียบขาด!',
      vocab: q ? q.vocab : null,
      defeated: true
    };
  } else {
    battle.phase = 'fb';
    battle.fb = { ok: true, head, explain: q ? q.explain : 'เกราะแตกแล้ว ตีซ้ำได้เลย!', vocab: q ? q.vocab : null, defeated: false };
  }
  saveAndSync();
  renderMain();
}

function afterFeedback() {
  AudioEngine.sfx('click');
  const encs = gameData.stageConfig.encounters || [];
  if (battle.fb && battle.fb.defeated) {
    battle.enemy = null;
    state.nextEncIdx++;
    if (state.nextEncIdx >= encs.length) {
      state.stats.stagesCleared++;
      addXp(100, (lv) => showToast(`🎉 LEVEL UP! ตอนนี้ LV ${lv} (เลือดเต็ม!)`));
      battle.phase = 'stage_clear';
      AudioEngine.sfx('win');
    } else {
      battle.phase = 'walking';
      AudioEngine.setMood('road');
    }
  } else {
    battle.phase = 'cmd';
  }
  saveAndSync();
  renderMain();
}

function startNextStage() {
  AudioEngine.sfx('click');
  state.stage++;
  state.dist = 0;
  state.nextEncIdx = 0;
  state.hp = getMaxHp();
  const hs = state.skills.head_start || 0;
  state.gauge = Math.max(state.gauge, hs === 2 ? 40 : (hs === 1 ? 25 : 0));
  battle.phase = 'walking';
  battle.enemy = null;
  AudioEngine.setMood('road');
  saveAndSync();
  renderMain();
}

function recoverFromDefeat() {
  AudioEngine.sfx('heal');
  state.hp = getMaxHp();
  state.dist = Math.max(0, state.dist - 25);
  battle.enemy = null;
  battle.phase = 'walking';
  AudioEngine.setMood('road');
  saveAndSync();
  renderMain();
}

/* ============================================================================
   CAMPFIRE DIPLOMACY
   ============================================================================ */
function campRest() {
  if (battle.campRested) return;
  battle.campRested = true;
  state.hp = Math.min(getMaxHp(), state.hp + 35);
  AudioEngine.sfx('heal');
  triggerPartyHealFx();
  spawnFloat('+35 HP', 'heal');
  saveAndSync();
  renderMain();
}

function campStartDip() {
  AudioEngine.sfx('click');
  battle.q = drawQuestion('diplomacy', () => showToast('🔄 สับไพ่หมวด Diplomacy ใหม่ให้แล้ว'));
  battle.phase = 'camp_q';
  renderMain();
}

function answerCampDip(idx) {
  const q = battle.q;
  const ok = idx === q.answer;
  state.stats.answered++;
  recordVocab(q.vocab, 'Campfire Diplomacy');
  if (ok) {
    state.stats.correct++;
    markQuestionUsed(q.id);
    const heal = 60 + (state.skills.silver_tongue ? 20 : 0);
    state.hp = Math.min(getMaxHp(), state.hp + heal);
    battle.campDiscount = true;
    battle.campRested = true;
    AudioEngine.sfx('win');
    triggerPartyHealFx();
    spawnFloat(`+${heal} HP`, 'heal');
    showToast(`🤝 เจรจาสำเร็จ! ฟื้น +${heal} HP & ยาลดเหลือ 25G`);
  } else {
    recordNemesis(q, 'Traveling Merchant');
    AudioEngine.sfx('hurt');
    showToast('❌ พ่อค้าส่ายหัว ไม่ลดราคาให้ (เก็บเข้าลานล้างตาแล้ว)');
  }
  battle.phase = 'camp';
  saveAndSync();
  renderMain();
}

function buyCampPotion() {
  const price = battle.campDiscount ? 25 : 40;
  if (state.gold < price) return showToast('เงิน Gold ไม่พอครับ');
  state.gold -= price;
  state.potions++;
  AudioEngine.sfx('click');
  showToast(`🧪 ซื้อ Potion แล้ว (-${price} G)`);
  saveAndSync();
  renderMain();
}

function leaveCamp() {
  AudioEngine.sfx('click');
  state.nextEncIdx++;
  battle.phase = 'walking';
  AudioEngine.setMood('road');
  saveAndSync();
  renderMain();
}

/* ============================================================================
   OVERLAYS, SETTINGS, CAMP & MENU HANDLERS
   ============================================================================ */
function openOverlay(name) {
  AudioEngine.sfx('click');
  uiState.activeOverlay = name;
  uiState.nemesisDuel = null;
  document.getElementById('overlay').classList.remove('hidden');
  renderOverlay();
}

function closeOverlay() {
  AudioEngine.sfx('click');
  uiState.activeOverlay = null;
  uiState.nemesisDuel = null;
  document.getElementById('overlay').classList.add('hidden');
  renderMain();
}

function toggleQuickSpeed() { AudioEngine.sfx('click'); state.settings.fastWalk = !state.settings.fastWalk; saveAndSync(); renderMain(); }
function setFont(v) { state.settings.fontScale = v; saveAndSync(); renderOverlay(); }
function setDark(v) { setTheme(v ? 'dark' : 'gba'); }
function setTheme(m) { state.settings.themeMode = m; state.settings.darkMode = (m === 'dark'); saveAndSync(); renderOverlay(); }
function setFast(v) { state.settings.fastWalk = v; saveAndSync(); renderOverlay(); }
function toggleBgm() {
  state.settings.bgm = !state.settings.bgm;
  if (state.settings.bgm) { AudioEngine.unlock(); AudioEngine.startBgm(); }
  else AudioEngine.stopBgm();
  saveAndSync();
  renderOverlay();
}
function toggleSfx() { state.settings.sfx = !state.settings.sfx; saveAndSync(); renderOverlay(); }
function resetBattleMemory() {
  battle.phase = 'walking';
  battle.enemy = null;
  battle.action = null;
  battle.q = null;
  battle.engCrit = false;
  battle.eliminated = [];
  battle.overdriveTurns = 0;
  battle.shield = false;
  battle.comboKeeperUsed = false;
  battle.contextClueUsed = false;
  battle.campRested = false;
  battle.campDiscount = false;
  battle.fb = null;
  fxState.heroLunge = 0;
  fxState.enemyLunge = 0;
  fxState.enemyShake = 0;
  fxState.enemyFlash = 0;
  fxState.slashTimer = 0;
  fxState.partyCheer = 0;
  fxState.partyRecoil = 0;
  fxState.partyShake = 0;
  fxState.partyFlash = 0;
  fxState.shieldFlash = 0;
  fxState.healTimer = 0;
}

function confirmResetSave() {
  openOverlay('exit_confirm');
}

function exitAndResetGame() {
  AudioEngine.sfx('click');
  AudioEngine.stopBgm();
  const keptSettings = { ...state.settings };
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  const fresh = defaultState();
  fresh.settings = keptSettings;
  replaceState(fresh);
  resetBattleMemory();
  saveAndSync();
  updateSceneHeader();
  uiState.activeOverlay = 'title';
  uiState.nemesisDuel = null;
  document.getElementById('overlay').classList.remove('hidden');
  renderOverlay();
  showToast('🚪 ออกจากเกมและรีเซ็ตแล้ว พร้อมโหลดเซฟ .json ได้เลย!');
}

function exitToTitleOnly() {
  AudioEngine.sfx('click');
  AudioEngine.stopBgm();
  uiState.activeOverlay = 'title';
  uiState.nemesisDuel = null;
  document.getElementById('overlay').classList.remove('hidden');
  renderOverlay();
}

function resumeFromTitle() {
  AudioEngine.unlock();
  AudioEngine.sfx('click');
  AudioEngine.setMood(battle.phase === 'camp' || battle.phase === 'camp_q' ? 'campfire' : (battle.enemy ? (battle.enemy.type === 'mob' ? 'battle' : 'boss') : 'road'));
  if (state.settings.bgm) AudioEngine.startBgm();
  closeOverlay();
}

function setCampTab(t) { uiState.campTab = t; uiState.nemesisDuel = null; renderOverlay(); }
function setMenuTab(t) { uiState.menuTab = t; renderOverlay(); }
function exitNemesisDuel() { uiState.nemesisDuel = null; renderOverlay(); }

function equipUlt(id) { AudioEngine.sfx('click'); state.equippedUlt = id; saveAndSync(); renderOverlay(); }
function upUlt(id) {
  const lv = state.ultLevels[id] || 1;
  const c = gameData.ultCosts[lv];
  if (lv >= 5 || state.gold < c) return;
  state.gold -= c;
  state.ultLevels[id] = lv + 1;
  AudioEngine.sfx('win');
  showToast(`⚡ อัปเกรดเป็น Lv.${lv + 1} แล้ว!`);
  saveAndSync();
  renderOverlay();
}
function evoUlt(id) {
  if (state.tokens < 3 || state.ultEvo[id]) return;
  state.tokens -= 3;
  state.ultEvo[id] = true;
  AudioEngine.sfx('win');
  showToast('🌟 วิวัฒนาการสำเร็จ!');
  saveAndSync();
  renderOverlay();
}
function upSkill(id) {
  const sk = gameData.skills.find((x) => x.id === id);
  const cur = state.skills[id] || 0;
  if (!sk || cur >= sk.max || state.sp < sk.cost) return;
  state.sp -= sk.cost;
  state.skills[id] = cur + 1;
  AudioEngine.sfx('crit');
  showToast(`✨ ปลดล็อก ${sk.name} Lv.${cur + 1}`);
  saveAndSync();
  renderOverlay();
}
function buyCampShopPotion() {
  if (state.gold < 35) return;
  state.gold -= 35;
  state.potions++;
  AudioEngine.sfx('click');
  saveAndSync();
  renderOverlay();
}
function startNemesis(idx) {
  AudioEngine.sfx('click');
  uiState.nemesisDuel = { idx, item: state.nemesis[idx], fb: null };
  renderOverlay();
}
function answerNemesis(cIdx) {
  const q = uiState.nemesisDuel.item.q;
  const ok = cIdx === q.answer;
  if (ok) {
    AudioEngine.sfx('win');
    state.nemesis.splice(uiState.nemesisDuel.idx, 1);
    state.tokens++;
    state.gold += 15;
    recordVocab(q.vocab, 'Nemesis Clear');
    saveAndSync();
  } else {
    AudioEngine.sfx('hurt');
  }
  uiState.nemesisDuel.fb = { ok };
  renderOverlay();
}

/* ============================================================================
   SOMY SAVE / LOAD + QUESTION PACKS + GEMINI PROMPT/API
   ============================================================================ */
function exportSaveFile() {
  AudioEngine.sfx('save');
  const led = document.getElementById('somy-led');
  const msg = document.getElementById('somy-msg');
  if (led) led.classList.add('blink');
  if (msg) msg.textContent = 'WRITING... ห้ามดึงตลับออก เดี๋ยวศัพท์หาย!';
  setTimeout(() => {
    const payload = { format: 'WISDOM_QUEST_SOMY_SAVE_V3', exportedAt: new Date().toISOString(), state };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wisdom_quest_save_lv${state.lv}_st${state.stage}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    if (led) led.classList.remove('blink');
    if (msg) msg.textContent = 'WRITE COMPLETE! เซฟเก็บลง Cloud Drive ได้เลย';
    showToast('💾 ส่งออกไฟล์เซฟ .json เรียบร้อย!');
  }, 450);
}

function triggerImportSave() {
  const inp = document.getElementById('save-file-input');
  inp.value = '';
  inp.click();
}

document.getElementById('save-file-input').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = JSON.parse(r.result);
      const loaded = parsed.state || parsed.saveData || parsed;
      if (typeof loaded.lv !== 'number' || typeof loaded.gold !== 'number') throw new Error('Invalid');
      replaceState(loaded);
      resetBattleMemory();
      saveAndSync();
      updateSceneHeader();
      AudioEngine.unlock();
      AudioEngine.setMood('road');
      if (state.settings.bgm) AudioEngine.startBgm();
      AudioEngine.sfx('win');
      closeOverlay();
      showToast(`💾 โหลดเซฟสำเร็จ! LV ${state.lv} • ด่าน ${state.stage}`);
    } catch {
      showToast('❌ ไฟล์เซฟไม่ถูกต้อง กรุณาเลือกไฟล์ .json ที่เซฟจากเกมนี้');
    }
  };
  r.readAsText(f);
});

function copyGeminiPrompt() {
  AudioEngine.sfx('click');
  const cat = document.getElementById('gen-cat').value;
  const topic = (document.getElementById('gen-topic').value || '').trim();
  const langRule = cat === 'stats_ml'
    ? 'เขียน prompt และ choices เป็นภาษาไทยทับศัพท์เทคนิค พร้อมเพิ่ม field "promptEn" และ "choicesEn" ภาษาอังกฤษสำหรับโหมด ENG CRIT'
    : 'เขียน prompt และ choices เป็นภาษาอังกฤษระดับมืออาชีพ ส่วน explain และ vocab.meaning เป็นภาษาไทย';
  const promptText = `ช่วยสร้างโจทย์เกม Wisdom Quest จำนวน 15 ข้อ หมวด "${cat}"${topic ? ` เน้นหัวข้อ "${topic}"` : ''} ตอบกลับมาเป็น JSON Array ล้วนๆ ใน Code Block (ไม่ต้องมีคำอธิบายนอก JSON) ตามโครงสร้างนี้เป๊ะๆ:
[
  {
    "id": "custom_${Date.now()}_1",
    "cat": "${cat}",
    "lang": "${cat === 'stats_ml' ? 'th' : 'en'}",
    "tag": "${topic ? topic.toUpperCase().slice(0, 18) : cat.toUpperCase()}",
    "prompt": "คำถาม...",
    ${cat === 'stats_ml' ? '"promptEn": "English version...",\n    ' : ''}"choices": ["ตัวเลือก 1", "ตัวเลือก 2", "ตัวเลือก 3", "ตัวเลือก 4"],
    ${cat === 'stats_ml' ? '"choicesEn": ["Choice 1", "Choice 2", "Choice 3", "Choice 4"],\n    ' : ''}"answer": 0,
    "explain": "คำอธิบายสั้นๆ ชัดๆ ภาษาไทย",
    "vocab": { "word": "คำศัพท์สำคัญ", "meaning": "ความหมายภาษาไทย" }
  }
]
เงื่อนไข: ${langRule}, สลับตำแหน่ง answer (0-3) ให้กระจายไม่ซ้ำที่เดิม`;

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(promptText)
      .then(() => showToast('📋 ก๊อปคำสั่งแล้ว! เอาไปวางในแชต Gemini ได้เลย'))
      .catch(() => fallbackPromptCopy(promptText));
  } else {
    fallbackPromptCopy(promptText);
  }
}

function fallbackPromptCopy(text) {
  const ta = document.getElementById('paste-json');
  if (ta) { ta.value = text; ta.select(); document.execCommand('copy'); }
  showToast('📋 คัดลอกคำสั่งให้แล้ว (อยู่ในช่องด้านล่างด้วย)');
}

function importPastedJson() {
  const raw = (document.getElementById('paste-json').value || '').trim();
  if (!raw) return showToast('กรุณาวาง JSON ในช่องก่อนครับ');
  try {
    const n = parseAndAddQuestions(raw);
    saveAndSync();
    AudioEngine.sfx('win');
    showToast(`🎉 เติมโจทย์ใหม่เข้าคลังสำเร็จ +${n} ข้อ!`);
    renderOverlay();
  } catch {
    showToast('❌ รูปแบบ JSON ไม่ถูกต้อง ลองก๊อปเฉพาะก้อน [ ... ] มาวางครับ');
  }
}

function triggerImportPack() {
  const inp = document.getElementById('pack-file-input');
  inp.value = '';
  inp.click();
}

document.getElementById('pack-file-input').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const n = parseAndAddQuestions(r.result);
      saveAndSync();
      AudioEngine.sfx('win');
      showToast(`🕹️ โหลดตลับโจทย์สำเร็จ +${n} ข้อ!`);
      renderOverlay();
    } catch {
      showToast('❌ ไฟล์ตลับโจทย์ไม่ถูกต้องครับ');
    }
  };
  r.readAsText(f);
});

function downloadPackTemplate() {
  const tpl = gameData.builtinQuestions.slice(0, 2);
  const blob = new Blob([JSON.stringify(tpl, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'question_pack_template.json';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  showToast('📥 ดาวน์โหลดไฟล์แม่แบบแล้ว');
}

async function generateViaApiKey() {
  const key = (document.getElementById('api-key-input').value || '').trim();
  if (!key) return showToast('กรุณาวาง Gemini API Key ก่อนครับ');
  state.settings.apiKey = key;
  saveAndSync();

  const cat = document.getElementById('gen-cat').value;
  const topic = (document.getElementById('gen-topic').value || '').trim();
  const btn = document.getElementById('btn-live-ai');
  btn.disabled = true;
  btn.textContent = '⏳ กำลังสร้างโจทย์ 8 ข้อ...';

  const prompt = `Generate exactly 8 multiple-choice quiz questions as a pure JSON array (no markdown) for category "${cat}"${topic ? ` about "${topic}"` : ''}. Each item needs: id (unique string), cat ("${cat}"), lang ("${cat === 'stats_ml' ? 'th' : 'en'}"), tag (short string), prompt, ${cat === 'stats_ml' ? 'promptEn, choicesEn (4 strings), ' : ''}choices (4 strings), answer (0-3), explain (concise Thai explanation), vocab ({word, meaning in Thai}).`;

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: 'application/json' } })
    });
    if (!res.ok) throw new Error('API Error ' + res.status);
    const data = await res.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const n = parseAndAddQuestions(text);
    saveAndSync();
    AudioEngine.sfx('win');
    showToast(`✨ AI เจนโจทย์สดสำเร็จ +${n} ข้อ!`);
    renderOverlay();
  } catch {
    showToast('❌ เชื่อมต่อ API ไม่ได้ (เช็กคีย์หรือใช้วิธีก๊อปวาง JSON ด้านบนแทนครับ)');
    btn.disabled = false;
    btn.textContent = '✨ เจนโจทย์สดด้วย API Key (+8 ข้อ)';
  }
}

/* ============================================================================
   REGISTER GLOBAL HANDLERS FOR INLINE ONCLICK ATTRIBUTES
   ============================================================================ */
Object.assign(window, {
  openOverlay, closeOverlay, toggleQuickSpeed,
  selectCmd, toggleEngCrit, answerBattle, afterFeedback,
  startNextStage, recoverFromDefeat,
  campRest, campStartDip, answerCampDip, buyCampPotion, leaveCamp,
  setFont, setDark, setTheme, setFast, toggleBgm, toggleSfx, confirmResetSave, exitAndResetGame, exitToTitleOnly, resumeFromTitle,
  setCampTab, setMenuTab, exitNemesisDuel,
  equipUlt, upUlt, evoUlt, upSkill, buyCampShopPotion, startNemesis, answerNemesis,
  exportSaveFile, triggerImportSave, copyGeminiPrompt, importPastedJson,
  triggerImportPack, downloadPackTemplate, generateViaApiKey
});

/* ============================================================================
   BOOTSTRAP
   ============================================================================ */
async function boot() {
  try {
    applyVisualSettings();
    await Promise.all([loadGameData(), Assets.init()]);
    renderMain();
    requestAnimationFrame(gameLoop);
  } catch (err) {
    const mp = document.getElementById('main-panel');
    if (mp) {
      mp.innerHTML = `<div class="reading-card"><div class="q-text">⚠️ โหลดข้อมูลเกมไม่ครบ</div><p style="margin:8px 0 0;font-size:15px;opacity:.9;">${String(err && err.message ? err.message : err)}</p></div>`;
    }
    console.error('Wisdom Quest boot error:', err);
  }
}

boot();
