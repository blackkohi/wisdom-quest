import { state, gameData, battle } from './state.js';
import { ASSET_VERSION } from './assets.js';

const EMERGENCY_QUESTION = [{
  id: 'em_01', cat: 'history_mind', lang: 'en', tag: 'OFFLINE',
  prompt: 'Open Wisdom Quest via GitHub Pages (https://...) to load all JSON question packs cleanly.',
  choices: ['Got it — open via web URL', 'Stay offline', 'Retry later', 'Check settings'],
  answer: 0,
  explain: 'ระบบแยกไฟล์ JSON ต้องเปิดผ่านเว็บเซิร์ฟเวอร์ (เช่น GitHub Pages) เพื่อโหลดข้อมูลคำถามทั้งหมดครับ',
  vocab: { word: 'Static Hosting', meaning: 'การฝากไฟล์เว็บแบบไม่ต้องมีเซิร์ฟเวอร์หลังบ้าน' }
}];

export async function loadGameData() {
  try {
    const [stagesRes, skillsRes, qIndexRes] = await Promise.all([
      fetch(`./data/stages.json?v=${ASSET_VERSION}`),
      fetch(`./data/skills.json?v=${ASSET_VERSION}`),
      fetch(`./data/questions/index.json?v=${ASSET_VERSION}`)
    ]);

    if (stagesRes.ok) gameData.stageConfig = await stagesRes.json();
    if (skillsRes.ok) {
      const sk = await skillsRes.json();
      gameData.skills = sk.skills || [];
      gameData.ultimates = sk.ultimates || {};
      gameData.ultCosts = sk.ultCosts || [0, 50, 100, 180, 280];
    }

    if (qIndexRes.ok) {
      const idx = await qIndexRes.json();
      const packFiles = idx.packs || [];
      const packResults = await Promise.all(
        packFiles.map((file) =>
          fetch(`./data/questions/${file}?v=${ASSET_VERSION}`)
            .then((r) => (r.ok ? r.json() : []))
            .catch(() => [])
        )
      );
      gameData.builtinQuestions = packResults.flat().filter((q) => q && q.prompt && Array.isArray(q.choices));
    }
  } catch (err) {
    console.warn('Data load warning:', err);
  }

  if (gameData.builtinQuestions.length === 0) {
    gameData.builtinQuestions = EMERGENCY_QUESTION;
  }
}

export function describeUlt(u, lv, evo) {
  if (!u) return '';
  if (u.id === 'logic_breaker') {
    return `ตีแรง ${u.mults[lv - 1]}x + เจาะเกราะทันที` + (evo ? ' + คืนเกจ 25% ถ้าปิดฉากได้' : '');
  }
  if (u.id === 'scholars_eye') {
    return `ตัดช้อยส์ผิด ${lv >= 4 ? 2 : 1} ข้อ + ฮีล ${u.heals[lv - 1]}% HP` + (evo ? ' + เกราะกันตี 1 ครั้ง' : '');
  }
  if (u.id === 'chain_overdrive') {
    return `${u.turns[lv - 1]} เทิร์นถัดไปตีแรง ${lv >= 4 ? '2.0x' : '1.5x'} + Shield กันพลาด` + (evo ? ' + เกจ 20%' : '');
  }
  return u.role || '';
}

export function getAllQuestions() {
  return [...gameData.builtinQuestions, ...(state.customQuestions || [])];
}

export function getRemainingCount(cat = null) {
  const all = getAllQuestions().filter((q) => !cat || q.cat === cat);
  const used = new Set(state.usedQuestionIds || []);
  return { rem: all.filter((q) => !used.has(q.id)).length, total: all.length };
}

export function drawQuestion(cat, onReshuffle) {
  const all = getAllQuestions();
  let pool = cat === 'mixed'
    ? all.filter((q) => q.cat === 'history_mind' || q.cat === 'stats_ml' || q.cat === 'diplomacy')
    : all.filter((q) => q.cat === cat);
  if (pool.length === 0) pool = all;

  const used = new Set(state.usedQuestionIds || []);
  let fresh = pool.filter((q) => !used.has(q.id));
  if (fresh.length === 0) {
    const catIds = new Set(pool.map((q) => q.id));
    state.usedQuestionIds = (state.usedQuestionIds || []).filter((id) => !catIds.has(id));
    fresh = pool;
    if (onReshuffle) onReshuffle();
  }
  return fresh[Math.floor(Math.random() * fresh.length)];
}

export function markQuestionUsed(id) {
  if (!id) return;
  if (!state.usedQuestionIds.includes(id)) state.usedQuestionIds.push(id);
}

export function getMaxHp() {
  return 100 + (state.lv - 1) * 10 + (state.skills.thick_skin || 0) * 20;
}

export function getBaseAtk() {
  return 20 + (state.lv - 1) * 2 + (state.skills.sharp_logic || 0) * 4;
}

export function getGaugeGain(base, streak) {
  const combo = Math.min(Math.max(streak - 1, 0), 5) * 3;
  const rate = (state.skills.quick_charge || 0) * 0.15;
  return Math.round((base + combo) * (1 + rate));
}

export function calcDamage({ actionMult, streak, isCrit, hasArmor, ignoresArmor }) {
  const mCombo = 1 + Math.min(Math.max(streak - 1, 0), 5) * 0.1;
  const mCrit = isCrit ? (state.skills.bilingual_edge ? 1.75 : 1.5) : 1.0;
  let mArmor = 1.0;
  if (hasArmor && !ignoresArmor) mArmor = state.skills.armor_piercer ? 0.75 : 0.5;
  return Math.round(getBaseAtk() * actionMult * mCombo * mCrit * mArmor);
}

export function addXp(n, onLevelUp) {
  state.xp += n;
  while (state.xp >= state.lv * 100) {
    state.xp -= state.lv * 100;
    state.lv++;
    state.hp = getMaxHp();
    if (onLevelUp) onLevelUp(state.lv);
  }
}

export function recordVocab(v, src) {
  if (!v || !v.word) return;
  if (!state.grimoire.some((x) => x.word === v.word)) {
    state.grimoire.unshift({ word: v.word, meaning: v.meaning, source: src });
  }
}

export function recordNemesis(q, enemyName) {
  if (!q || !q.id) return;
  if (!state.nemesis.some((x) => x.id === q.id)) {
    state.nemesis.unshift({ id: q.id, q, enemyName });
  }
}

export function eliminateWrongChoices(n) {
  const q = battle.q;
  if (!q) return;
  const wrongs = q.choices.map((_, i) => i).filter((i) => i !== q.answer && !battle.eliminated.includes(i));
  for (let k = 0; k < n && wrongs.length > 0; k++) {
    const idx = wrongs.splice(Math.floor(Math.random() * wrongs.length), 1)[0];
    battle.eliminated.push(idx);
  }
}

export function parseAndAddQuestions(rawText) {
  let cleaned = rawText.trim();
  const fence = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) cleaned = fence[1].trim();
  const parsed = JSON.parse(cleaned);
  const arr = Array.isArray(parsed) ? parsed : (parsed.questions || []);
  if (!Array.isArray(arr) || arr.length === 0) throw new Error('Empty');

  const existingIds = new Set(getAllQuestions().map((q) => q.id));
  let added = 0;
  arr.forEach((q, i) => {
    if (!q.prompt || !Array.isArray(q.choices) || q.choices.length < 2 || typeof q.answer !== 'number') return;
    const id = q.id && !existingIds.has(q.id) ? q.id : `pack_${Date.now()}_${i}`;
    existingIds.add(id);
    state.customQuestions.push({
      id,
      cat: q.cat || 'history_mind',
      lang: q.lang || (q.cat === 'stats_ml' ? 'th' : 'en'),
      tag: q.tag || 'CUSTOM',
      prompt: q.prompt,
      promptEn: q.promptEn || null,
      choices: q.choices.slice(0, 4),
      choicesEn: q.choicesEn ? q.choicesEn.slice(0, 4) : null,
      answer: Math.max(0, Math.min(q.choices.length - 1, q.answer)),
      explain: q.explain || 'เยี่ยมมาก!',
      vocab: q.vocab || null
    });
    added++;
  });
  if (added === 0) throw new Error('No valid items');
  return added;
}
