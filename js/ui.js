import { state, gameData, battle, uiState } from './state.js';
import { Assets } from './assets.js';
import { getMaxHp, getRemainingCount, describeUlt } from './engine.js';


const PX_ICONS = {
  sword: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#132126" d="M10 1h5v5h-1v1h-1v1h-1v1h-1v1h-1v1H9v1H8v1H7v1H6v1H2v-4h1v-1h1V9h1V8h1V7h1V6h1V5h1V4h1V3h1V2h-1z"/><rect x="11" y="2" width="3" height="3" fill="#ffffff"/><rect x="9" y="4" width="3" height="3" fill="#dbe6f2"/><rect x="7" y="6" width="3" height="3" fill="#c3d4e8"/><rect x="5" y="8" width="3" height="3" fill="#9fb6cf"/><rect x="4" y="8" width="2" height="2" fill="#ffd766"/><rect x="6" y="10" width="2" height="2" fill="#e6a825"/><rect x="5" y="9" width="2" height="2" fill="#e6a825"/><rect x="3" y="11" width="2" height="2" fill="#8c5327"/></svg>`,
  shield: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#132126" d="M2 1h12v9h-1v2h-2v2H9v1H7v-1H5v-2H3v-2H2z"/><rect x="3" y="2" width="10" height="3" fill="#eef4fa"/><rect x="3" y="5" width="10" height="5" fill="#b4c6db"/><rect x="4" y="10" width="8" height="2" fill="#8fa6c2"/><rect x="6" y="12" width="4" height="2" fill="#7189a8"/><rect x="5" y="4" width="3" height="6" fill="#ffffff"/></svg>`,
  bolt: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#132126" d="M6 0h4v4h2v2h4v4h-4v2h-2v4H6v-4H4v-2H0V6h4V4h2z"/><rect x="7" y="1" width="2" height="4" fill="#fff7b8"/><rect x="7" y="11" width="2" height="4" fill="#fff7b8"/><rect x="1" y="7" width="4" height="2" fill="#fff7b8"/><rect x="11" y="7" width="4" height="2" fill="#fff7b8"/><rect x="5" y="5" width="6" height="6" fill="#ffe054"/><rect x="6" y="6" width="4" height="4" fill="#ffffff"/></svg>`,
  potion: `<svg class="px-icon" viewBox="0 0 16 16" shape-rendering="crispEdges"><path fill="#132126" d="M5 0h6v2h1v3h-1v1h2v9H3V6h2V5H4V2h1z"/><rect x="6" y="1" width="4" height="2" fill="#c79256"/><rect x="5" y="3" width="6" height="1" fill="#eef4fa"/><rect x="6" y="4" width="4" height="2" fill="#c3d9eb"/><rect x="4" y="6" width="8" height="8" fill="#a8d1ed"/><rect x="5" y="9" width="6" height="4" fill="#5ce875"/><rect x="6" y="9" width="2" height="2" fill="#d4ffd9"/></svg>`
}

let toastTimer = null;

export function showToast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), 2700);
}

export function spawnFloat(txt, cls = '') {
  const wrap = document.getElementById('scene-wrap');
  if (!wrap) return;
  const d = document.createElement('div');
  d.className = `float-fx ${cls}`;
  d.textContent = txt;
  wrap.appendChild(d);
  setTimeout(() => d.remove(), 950);
}

export function updateTopHud() {
  const maxHp = getMaxHp();
  state.hp = Math.min(state.hp, maxHp);
  document.getElementById('hud-lv').textContent = `LV ${state.lv}`;
  document.getElementById('hud-hp-text').textContent = `HP ${state.hp}/${maxHp}`;
  document.getElementById('hud-hp-fill').style.width = `${Math.max(0, (state.hp / maxHp) * 100)}%`;

  const badge = document.getElementById('camp-badge');
  const notify = state.sp + state.nemesis.length;
  if (notify > 0) {
    badge.style.display = 'flex';
    badge.textContent = notify;
  } else {
    badge.style.display = 'none';
  }
}

export function updateSceneHeader() {
  const len = gameData.stageConfig.stageLength || 300;
  document.getElementById('scene-dist').textContent = `ด่าน ${state.stage} • ${Math.floor(state.dist)}m / ${len}m`;
  const speech = document.getElementById('scene-speech');
  const eBar = document.getElementById('enemy-bar');
  const wrap = document.getElementById('scene-wrap');

  wrap.classList.toggle('compact', battle.phase === 'q' || battle.phase === 'camp_q');

  if (battle.enemy && battle.phase !== 'walking' && battle.phase !== 'stage_clear') {
    eBar.style.display = 'block';
    document.getElementById('enemy-name').textContent = battle.enemy.name;
    document.getElementById('enemy-hp-right').innerHTML = battle.enemy.armor > 0
      ? `<span class="armor-chip">🛡️ เกราะ</span> ${battle.enemy.hp}/${battle.enemy.maxHp}`
      : `${battle.enemy.hp} / ${battle.enemy.maxHp}`;
    document.getElementById('enemy-fill').style.width = `${Math.max(0, (battle.enemy.hp / battle.enemy.maxHp) * 100)}%`;

    if (battle.phase === 'cmd') {
      speech.style.display = 'block';
      speech.textContent = battle.enemy.taunt;
    } else {
      speech.style.display = 'none';
    }
  } else {
    eBar.style.display = 'none';
    if (battle.phase === 'camp') {
      speech.style.display = 'block';
      speech.textContent = '🔥 แวะพักผิงไฟก่อนไหม?';
    } else {
      speech.style.display = 'none';
    }
  }
}

export function renderMain() {
  updateTopHud();
  updateSceneHeader();
  const panel = document.getElementById('main-panel');
  const encs = gameData.stageConfig.encounters || [];

  if (battle.phase === 'walking') {
    const next = encs[state.nextEncIdx];
    const remM = next ? Math.max(0, Math.ceil(next.dist - state.dist)) : 0;
    panel.innerHTML = `
      <div class="ult-strip ${state.gauge >= 100 ? 'ready' : ''}">
        <span class="ult-label">⚡ ULT ${state.gauge}%</span>
        <div class="ult-track"><div class="ult-fill" style="width:${state.gauge}%"></div></div>
      </div>
      <div class="reading-card">
        <div style="font-size:calc(16px * var(--scale));color:var(--text-sub);font-weight:700;margin-bottom:4px;">🚶 กำลังเดินอัตโนมัติ...</div>
        <div class="q-text">อีก <strong>${remM} เมตร</strong> จะพบ ${next ? next.name : 'เส้นชัย'}</div>
        <div style="margin-top:8px;font-size:calc(15px * var(--scale));color:var(--text-sub);">
          💰 เงินที่มี: <strong>${state.gold} G</strong> &nbsp;•&nbsp; ✨ แต้มสกิล: <strong>${state.sp} SP</strong> &nbsp;•&nbsp; 🧪 ยา: <strong>${state.potions}</strong>
        </div>
      </div>
      <button class="btn-big btn-plain" onclick="toggleQuickSpeed()">
        ${state.settings.fastWalk ? '🏃 ความเร็วเดิน: เร็ว (2x) — แตะสลับ' : '🚶 ความเร็วเดิน: ปกติ (1x) — แตะเร่ง 2x'}
      </button>
    `;
  } else if (battle.phase === 'cmd' && battle.enemy) {
    const e = battle.enemy;
    const ult = gameData.ultimates[state.equippedUlt];
    const ultName = ult ? (state.ultEvo[state.equippedUlt] ? ult.evoName : ult.name) : 'Ultimate';
    panel.innerHTML = `
      <div class="ult-strip ${state.gauge >= 100 ? 'ready' : ''}">
        <span class="ult-label">⚡ ULT ${state.gauge}%</span>
        <div class="ult-track"><div class="ult-fill" style="width:${state.gauge}%"></div></div>
      </div>
      <div class="reading-card">
        <div class="q-text">${e.name} ขวางทางอยู่!</div>
        ${e.armor > 0 ? `<div style="margin-top:4px;font-size:calc(16px * var(--scale));color:var(--blue);font-weight:700;">🛡️ มีเกราะ! กดปุ่ม PARRY เพื่อจับผิดตรรกะทำลายเกราะ</div>` : ''}
        ${battle.overdriveTurns > 0 ? `<div style="margin-top:4px;font-size:calc(16px * var(--scale));color:var(--gold-dark);font-weight:700;">🔥 Chain Overdrive เหลือ ${battle.overdriveTurns} เทิร์น!</div>` : ''}
      </div>
      <div class="cmd-grid">
        <button class="cmd-btn cmd-strike" onclick="selectCmd('strike')">
          <span class="cmd-head-row">${PX_ICONS.sword}<span class="cmd-title">STRIKE</span></span>
          <span class="cmd-sub">ตอบโจทย์โจมตี</span>
        </button>
        <button class="cmd-btn cmd-parry" onclick="selectCmd('parry')">
          <span class="cmd-head-row">${PX_ICONS.shield}<span class="cmd-title">PARRY</span></span>
          <span class="cmd-sub">${e.armor > 0 ? 'ทำลายเกราะ +35%' : 'สวนกลับ +35%'}</span>
        </button>
        <button class="cmd-btn cmd-ult" ${state.gauge < 100 ? 'disabled' : ''} onclick="selectCmd('ult')">
          <span class="cmd-head-row">${PX_ICONS.bolt}<span class="cmd-title">ULTIMATE</span></span>
          <span class="cmd-sub">${state.gauge >= 100 ? `พร้อมใช้ ${ultName}!` : `${ultName} (${state.gauge}%)`}</span>
        </button>
        <button class="cmd-btn cmd-potion" ${state.potions <= 0 ? 'disabled' : ''} onclick="selectCmd('potion')">
          <span class="cmd-head-row">${PX_ICONS.potion}<span class="cmd-title">POTION x${state.potions}</span></span>
          <span class="cmd-sub">ฟื้น +40 HP</span>
        </button>
      </div>
    `;
  } else if (battle.phase === 'q' && battle.q) {
    const q = battle.q;
    const canCrit = q.lang === 'th' && q.promptEn && q.choicesEn;
    const pTxt = (canCrit && battle.engCrit) ? q.promptEn : q.prompt;
    const cArr = (canCrit && battle.engCrit) ? q.choicesEn : q.choices;
    const tagCls = battle.action === 'parry' ? 'parry' : (q.cat === 'stats_ml' ? 'stats' : (q.cat === 'diplomacy' ? 'dip' : ''));
    panel.innerHTML = `
      <div class="reading-card">
        <div class="q-meta-row">
          <span class="cat-tag ${tagCls}">${q.tag || q.cat.toUpperCase()}</span>
          ${canCrit ? `<button class="eng-crit-toggle ${battle.engCrit ? 'on' : ''}" onclick="toggleEngCrit()">⚡ ENG CRIT ${battle.engCrit ? 'ON (1.5x)' : 'OFF'}</button>` : ''}
        </div>
        <div class="q-text">${pTxt}</div>
      </div>
      <div class="choices-list">
        ${cArr.map((c, i) => `
          <button class="choice-btn ${battle.eliminated.includes(i) ? 'eliminated' : ''}" onclick="answerBattle(${i})">
            <span class="choice-letter">${String.fromCharCode(65 + i)}</span>
            <span class="choice-body">${c}</span>
          </button>
        `).join('')}
      </div>
    `;
  } else if (battle.phase === 'fb' && battle.fb) {
    const fb = battle.fb;
    panel.innerHTML = `
      <div class="reading-card" style="border-color:${fb.ok ? 'var(--green)' : 'var(--red)'}">
        <div style="font-size:calc(19px * var(--scale));font-weight:800;color:${fb.ok ? 'var(--green)' : 'var(--red)'};margin-bottom:8px;">${fb.head}</div>
        <div style="font-size:calc(18px * var(--scale));line-height:1.45;">${fb.explain}</div>
        ${fb.vocab ? `<div style="margin-top:10px;padding-top:8px;border-top:2px dashed var(--border-soft);font-size:calc(16px * var(--scale));">📖 <strong>${fb.vocab.word}</strong>: ${fb.vocab.meaning}</div>` : ''}
      </div>
      <button class="btn-big btn-gold" onclick="afterFeedback()">
        ${fb.defeated ? '▶ เดินทางต่อบนถนน' : '▶ สู้เทิร์นต่อไป'}
      </button>
    `;
  } else if (battle.phase === 'camp') {
    const price = battle.campDiscount ? 25 : 40;
    panel.innerHTML = `
      <div class="reading-card">
        <div class="q-text">🔥 กองไฟพ่อค้าเร่ (200m)</div>
        <div style="font-size:calc(16px * var(--scale));color:var(--text-sub);margin-top:4px;">พักฟรี (+35 HP) หรือลองเจรจาภาษาอังกฤษเพื่อขอฮีล +60 HP และลดราคายาเหลือ 25 G! (เงินที่มี: <strong>${state.gold} G</strong>)</div>
      </div>
      <div class="cmd-grid">
        <button class="cmd-btn cmd-neutral" ${battle.campRested ? 'disabled' : ''} onclick="campRest()">
          <span class="cmd-title">🔥 พักฟรี</span><span class="cmd-sub">+35 HP</span>
        </button>
        <button class="cmd-btn cmd-parry" ${battle.campRested ? 'disabled' : ''} onclick="campStartDip()">
          <span class="cmd-title">🗣️ ต่อรอง Eng</span><span class="cmd-sub">+60 HP & ลดราคา</span>
        </button>
        <button class="cmd-btn cmd-potion" onclick="buyCampPotion()">
          <span class="cmd-title">🧪 ซื้อยา (${price}G)</span><span class="cmd-sub">มีอยู่ ${state.potions} ขวด</span>
        </button>
        <button class="cmd-btn cmd-ult" onclick="leaveCamp()">
          <span class="cmd-title">▶ เดินต่อ</span><span class="cmd-sub">ลุยบอสต่อไป</span>
        </button>
      </div>
    `;
  } else if (battle.phase === 'camp_q' && battle.q) {
    const q = battle.q;
    panel.innerHTML = `
      <div class="reading-card">
        <div class="q-meta-row"><span class="cat-tag dip">${q.tag || 'DIPLOMACY ENG'}</span></div>
        <div class="q-text">${q.prompt}</div>
      </div>
      <div class="choices-list">
        ${q.choices.map((c, i) => `
          <button class="choice-btn" onclick="answerCampDip(${i})">
            <span class="choice-letter">${String.fromCharCode(65 + i)}</span>
            <span class="choice-body">${c}</span>
          </button>
        `).join('')}
      </div>
    `;
  } else if (battle.phase === 'stage_clear') {
    panel.innerHTML = `
      <div class="reading-card" style="border-color:var(--gold)">
        <div style="font-size:calc(22px * var(--scale));font-weight:800;color:var(--gold-dark);margin-bottom:6px;">🏆 เคลียร์ด่านที่ ${state.stage} สำเร็จ!</div>
        <div style="font-size:calc(17px * var(--scale));line-height:1.5;">
          คุณพิชิตบอสครบทั้ง 3 ตัวและรับโบนัส +100 XP แล้ว!<br>
          แวะเปิดปุ่ม <strong>🏕️ แคมป์</strong> เพื่ออัปสกิล หรือกดเดินหน้าลุยด่านที่ ${state.stage + 1} ได้เลย
        </div>
      </div>
      <button class="btn-big btn-gold" onclick="startNextStage()">▶ ลุยด่านที่ ${state.stage + 1} ต่อเลย!</button>
    `;
  } else if (battle.phase === 'defeat') {
    panel.innerHTML = `
      <div class="reading-card" style="border-color:var(--red)">
        <div style="font-size:calc(19px * var(--scale));font-weight:800;color:var(--red);margin-bottom:6px;">${battle.fb?.head || '💀 พลาดท่ากลางทาง!'}</div>
        <div style="font-size:calc(17px * var(--scale));margin-bottom:8px;">${battle.fb?.explain || ''}</div>
        <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);">ไม่ต้องห่วงครับ เงิน SP และคำศัพท์ยังอยู่ครบ กดพักฟื้นแล้วเดินไปแก้มือได้เลย</div>
      </div>
      <button class="btn-big btn-green" onclick="recoverFromDefeat()">💚 ฟื้นเลือดเต็มแล้วลุยใหม่!</button>
    `;
  }
}

export function renderOverlay() {
  const ov = document.getElementById('overlay');
  if (uiState.activeOverlay === 'settings') renderSettingsOverlay(ov);
  else if (uiState.activeOverlay === 'camp') renderCampOverlay(ov);
  else if (uiState.activeOverlay === 'menu') renderMenuOverlay(ov);
  else if (uiState.activeOverlay === 'exit_confirm') renderExitConfirmOverlay(ov);
  else if (uiState.activeOverlay === 'title') renderTitleOverlay(ov);
}

function renderSettingsOverlay(ov) {
  const s = state.settings;
  const as = Assets.getSummary();
  ov.innerHTML = `
    <div class="ov-header">
      <div class="ov-title">⚙️ ตั้งค่าเกม</div>
      <button class="close-btn" onclick="closeOverlay()">✕ ปิด</button>
    </div>
    <div class="ov-body">
      <div class="section-card">
        <h3>🔎 ขนาดตัวอักษร (สำหรับสายตายาว)</h3>
        <div class="seg-row">
          <button class="seg-btn ${s.fontScale === 1 ? 'active' : ''}" onclick="setFont(1)">ใหญ่</button>
          <button class="seg-btn ${s.fontScale === 1.15 ? 'active' : ''}" onclick="setFont(1.15)">ใหญ่มาก</button>
          <button class="seg-btn ${s.fontScale === 1.3 ? 'active' : ''}" onclick="setFont(1.3)">ใหญ่พิเศษ</button>
        </div>
      </div>

      <div class="section-card">
        <h3>🎨 โทนสี & ฉากเกม</h3>
        <div class="seg-row">
          <button class="seg-btn ${(s.themeMode || 'gba') === 'gba' ? 'active' : ''}" onclick="setTheme('gba')">☀️ GBA แท้</button>
          <button class="seg-btn ${s.themeMode === 'cream' ? 'active' : ''}" onclick="setTheme('cream')">📄 ครีมสว่าง</button>
          <button class="seg-btn ${s.themeMode === 'dark' ? 'active' : ''}" onclick="setTheme('dark')">🌙 กลางคืน</button>
        </div>
      </div>

      <div class="section-card">
        <h3>🔊 เสียง และความเร็วเดิน</h3>
        <div class="seg-row two" style="margin-bottom:8px;">
          <button class="seg-btn ${s.bgm ? 'active' : ''}" onclick="toggleBgm()">🎵 เพลง BGM: ${s.bgm ? 'เปิด' : 'ปิด'}</button>
          <button class="seg-btn ${s.sfx ? 'active' : ''}" onclick="toggleSfx()">🔔 เสียง SFX: ${s.sfx ? 'เปิด' : 'ปิด'}</button>
        </div>
        <div class="seg-row two">
          <button class="seg-btn ${!s.fastWalk ? 'active' : ''}" onclick="setFast(false)">🚶 เดินปกติ 1x</button>
          <button class="seg-btn ${s.fastWalk ? 'active' : ''}" onclick="setFast(true)">🏃 เดินเร็ว 2x</button>
        </div>
      </div>

      <div class="section-card">
        <h3>📦 สถานะไฟล์ภาพ & เสียง (assets/)</h3>
        <div style="font-size:calc(14px * var(--scale));color:var(--text-sub);margin-bottom:6px;">
          ชิ้นไหนยังไม่ได้วางไฟล์ใน <code>assets/</code> เกมจะสลับใช้กราฟิก/เสียงสำรองอัตโนมัติ
        </div>
        <div class="asset-pill-list">
          <span class="asset-pill ${as.sprites.loaded.length > 0 ? 'loaded' : ''}">Sprites: ${as.sprites.loaded.length}/${as.sprites.total}</span>
          <span class="asset-pill ${as.tiles.loaded.length > 0 ? 'loaded' : ''}">Tiles: ${as.tiles.loaded.length}/${as.tiles.total}</span>
          <span class="asset-pill ${as.bgm.loaded.length > 0 ? 'loaded' : ''}">BGM Audio: ${as.bgm.loaded.length}/${as.bgm.total}</span>
          <span class="asset-pill ${as.sfx.loaded.length > 0 ? 'loaded' : ''}">SFX Audio: ${as.sfx.loaded.length}/${as.sfx.total}</span>
        </div>
      </div>

      <div class="section-card">
        <h3>🧭 จัดการรอบการเล่น</h3>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="btn-big btn-blue" onclick="openOverlay('menu')">💾 ไปหน้าเซฟตลับ SOMY / เติมโจทย์</button>
          <button class="btn-big btn-red" onclick="openOverlay('exit_confirm')">🚪 EXIT GAME (ออกจากเกม / รีเซ็ต & โหลดเซฟ)</button>
        </div>
      </div>
    </div>
  `;
}

function renderCampOverlay(ov) {
  let body = '';
  if (uiState.campTab === 'ult') {
    body = `
      <div class="section-card">
        <div class="row-between" style="font-size:calc(16px * var(--scale));font-weight:700;">
          <span>💰 เงินที่มี: <strong>${state.gold} G</strong></span>
          <span>🏅 โทเคนล้างตา: <strong>${state.tokens}</strong></span>
        </div>
      </div>
      ${Object.values(gameData.ultimates).map((u) => {
        const lv = state.ultLevels[u.id] || 1;
        const evo = !!state.ultEvo[u.id];
        const eq = state.equippedUlt === u.id;
        const cost = lv < 5 ? gameData.ultCosts[lv] : null;
        return `
          <div class="section-card" style="${eq ? 'border-color:var(--gold);' : ''}">
            <div class="row-between" style="margin-bottom:6px;">
              <div>
                <div style="font-size:calc(19px * var(--scale));font-weight:800;">${evo ? '🌟 ' + u.evoName : u.name} (Lv.${lv})</div>
                <div style="font-size:calc(14px * var(--scale));color:var(--text-sub);">${u.role}</div>
              </div>
              <button class="seg-btn ${eq ? 'active' : ''}" style="padding:6px 12px;" onclick="equipUlt('${u.id}')">${eq ? '✓ ใช้อยู่' : 'เลือกใช้'}</button>
            </div>
            <div style="font-size:calc(16px * var(--scale));margin-bottom:10px;">${describeUlt(u, lv, evo)}</div>
            <div style="display:flex;gap:8px;">
              ${cost ? `<button class="btn-big btn-blue" style="min-height:48px;font-size:calc(16px * var(--scale));" ${state.gold < cost ? 'disabled' : ''} onclick="upUlt('${u.id}')">อัป Lv.${lv + 1} (${cost} G)</button>` : ''}
              ${lv === 5 && !evo ? `<button class="btn-big btn-gold" style="min-height:48px;font-size:calc(16px * var(--scale));" ${state.tokens < 3 ? 'disabled' : ''} onclick="evoUlt('${u.id}')">🌟 วิวัฒนาการ (3 🏅)</button>` : ''}
            </div>
          </div>
        `;
      }).join('')}
      <div class="section-card">
        <div class="row-between">
          <div>
            <div style="font-size:calc(18px * var(--scale));font-weight:800;">🧪 Red Potion (+40 HP)</div>
            <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);">มีในกระเป๋า: ${state.potions} ขวด</div>
          </div>
          <button class="btn-big btn-green" style="width:auto;min-height:48px;padding:0 16px;" ${state.gold < 35 ? 'disabled' : ''} onclick="buyCampShopPotion()">ซื้อ 35G</button>
        </div>
      </div>
    `;
  } else if (uiState.campTab === 'skill') {
    body = `
      <div class="section-card">
        <div style="font-size:calc(18px * var(--scale));font-weight:800;">✨ แต้มสกิลคงเหลือ: <span style="color:var(--blue)">${state.sp} SP</span></div>
        <div style="font-size:calc(14px * var(--scale));color:var(--text-sub);">ได้ +1 SP ทุกครั้งที่ปราบบอสประจำด่าน</div>
      </div>
      ${gameData.skills.map((sk) => {
        const cur = state.skills[sk.id] || 0;
        const max = cur >= sk.max;
        const ok = !max && state.sp >= sk.cost;
        return `
          <div class="section-card" style="${max ? 'border-color:var(--gold);' : ''}">
            <div class="row-between">
              <div>
                <div style="font-size:calc(13px * var(--scale));color:var(--text-sub);font-weight:700;">${sk.col}</div>
                <div style="font-size:calc(18px * var(--scale));font-weight:800;">${sk.name} <span style="color:var(--gold-dark)">Lv.${cur}/${sk.max}</span></div>
                <div style="font-size:calc(15px * var(--scale));">${sk.desc}</div>
              </div>
              <button class="btn-big ${ok ? 'btn-gold' : 'btn-plain'}" style="width:auto;min-height:48px;padding:0 14px;font-size:calc(16px * var(--scale));" ${ok ? '' : 'disabled'} onclick="upSkill('${sk.id}')">${max ? 'MAX' : `อัป ${sk.cost}SP`}</button>
            </div>
          </div>
        `;
      }).join('')}
    `;
  } else if (uiState.campTab === 'nemesis') {
    if (uiState.nemesisDuel) {
      const q = uiState.nemesisDuel.item.q;
      body = `
        <button class="btn-big btn-plain" style="min-height:44px;" onclick="exitNemesisDuel()">← กลับรายชื่อล้างตา</button>
        <div class="reading-card">
          <div class="q-meta-row"><span class="cat-tag parry">${q.tag || 'REMATCH'}</span></div>
          <div class="q-text">${q.prompt}</div>
        </div>
        ${uiState.nemesisDuel.fb ? `
          <div class="section-card" style="border-color:${uiState.nemesisDuel.fb.ok ? 'var(--green)' : 'var(--red)'}">
            <div style="font-size:calc(19px * var(--scale));font-weight:800;margin-bottom:6px;">${uiState.nemesisDuel.fb.ok ? '✅ ล้างตาสำเร็จ! รับ +1 🏅 และ +15 G' : '❌ ยังไม่ถูก ลองดูเฉลยแล้วมาแก้มือใหม่ครับ'}</div>
            <div style="font-size:calc(17px * var(--scale));margin-bottom:10px;">${q.explain}</div>
            <button class="btn-big btn-gold" onclick="exitNemesisDuel()">กลับลานล้างตา</button>
          </div>
        ` : `
          <div class="choices-list">
            ${q.choices.map((c, i) => `
              <button class="choice-btn" onclick="answerNemesis(${i})">
                <span class="choice-letter">${String.fromCharCode(65 + i)}</span>
                <span class="choice-body">${c}</span>
              </button>
            `).join('')}
          </div>
        `}
      `;
    } else {
      body = `
        <div class="section-card">
          <div style="font-size:calc(17px * var(--scale));font-weight:700;">🏅 โทเคนล้างตาที่มี: ${state.tokens} ชิ้น</div>
          <div style="font-size:calc(14px * var(--scale));color:var(--text-sub);">แก้ข้อที่เคยพลาดได้ 1 ข้อ = รับ +1 🏅 (ครบ 3 ชิ้นใช้วิวัฒนาการท่าไม้ตาย Lv.5)</div>
        </div>
        ${state.nemesis.length === 0 ? `<div class="section-card" style="text-align:center;padding:24px;font-size:calc(17px * var(--scale));">ยังไม่มีข้อที่ตอบพลาดเลย เยี่ยมมากครับ 🎉</div>` : state.nemesis.map((it, idx) => `
          <div class="section-card">
            <div style="font-size:calc(14px * var(--scale));color:var(--red);font-weight:700;">💀 จาก ${it.enemyName}</div>
            <div style="font-size:calc(17px * var(--scale));margin:6px 0 10px;">${it.q.prompt}</div>
            <button class="btn-big btn-gold" style="min-height:48px;" onclick="startNemesis(${idx})">⚔️ กดล้างตาข้อนี้ (+1 🏅)</button>
          </div>
        `).join('')}
      `;
    }
  }

  ov.innerHTML = `
    <div class="ov-header">
      <div class="ov-title">🏕️ แคมป์นักปราชญ์</div>
      <button class="close-btn" onclick="closeOverlay()">✕ ปิด</button>
    </div>
    <div class="subtab-bar">
      <button class="subtab-btn ${uiState.campTab === 'ult' ? 'active' : ''}" onclick="setCampTab('ult')">⚡ ท่าไม้ตาย</button>
      <button class="subtab-btn ${uiState.campTab === 'skill' ? 'active' : ''}" onclick="setCampTab('skill')">🌳 สกิล (${state.sp})</button>
      <button class="subtab-btn ${uiState.campTab === 'nemesis' ? 'active' : ''}" onclick="setCampTab('nemesis')">💀 ล้างตา (${state.nemesis.length})</button>
    </div>
    <div class="ov-body">${body}</div>
  `;
}

function renderMenuOverlay(ov) {
  let body = '';
  const acc = state.stats.answered > 0 ? Math.round((state.stats.correct / state.stats.answered) * 100) : 0;

  if (uiState.menuTab === 'save') {
    body = `
      <div class="section-card">
        <h3>💾 ตลับเซฟ SOMY Memory Stick (Cloud Drive)</h3>
        <div class="somy-stick">
          <div class="somy-head"><span>SOMY MEMORY STICK PRO</span><span style="color:#ffe375">8MB</span></div>
          <div class="somy-led-line">
            <div class="led" id="somy-led"></div>
            <span id="somy-msg">พร้อมใช้งาน • บันทึกอัตโนมัติในเครื่องนี้แล้ว</span>
          </div>
          <div class="somy-pins"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
        </div>
        <div style="display:flex;flex-direction:column;gap:9px;">
          <button class="btn-big btn-gold" onclick="exportSaveFile()">⬇️ เซฟเป็นไฟล์ .json (เก็บลง Cloud Drive)</button>
          <button class="btn-big btn-blue" onclick="triggerImportSave()">⬆️ โหลดไฟล์เซฟ .json จาก Cloud Drive</button>
          <button class="btn-big btn-red" onclick="openOverlay('exit_confirm')">🚪 EXIT GAME (ออกและรีเซ็ตเพื่อโหลดเซฟใหม่)</button>
        </div>
      </div>

      <div class="section-card">
        <h3>📊 สถิติการผจญภัย</h3>
        <div class="stat-grid">
          <div class="stat-box"><div class="k">เลเวล / ด่าน</div><div class="v">LV ${state.lv} • ด่าน ${state.stage}</div></div>
          <div class="stat-box"><div class="k">ความแม่นยำ</div><div class="v">${acc}% (${state.stats.correct}/${state.stats.answered})</div></div>
          <div class="stat-box"><div class="k">คอมโบสูงสุด</div><div class="v">🔥 ${state.stats.bestStreak}</div></div>
          <div class="stat-box"><div class="k">ระยะทางรวม</div><div class="v">${Math.floor(state.stats.totalDist)} ม.</div></div>
          <div class="stat-box"><div class="k">บอสที่ปราบได้</div><div class="v">👑 ${state.stats.bossesDefeated} ตัว</div></div>
          <div class="stat-box"><div class="k">คำศัพท์ที่เก็บ</div><div class="v">📖 ${state.grimoire.length} คำ</div></div>
        </div>
      </div>
    `;
  } else if (uiState.menuTab === 'questions') {
    const allC = getRemainingCount();
    const c1 = getRemainingCount('history_mind');
    const c2 = getRemainingCount('stats_ml');
    const c3 = getRemainingCount('parry');
    const c4 = getRemainingCount('diplomacy');
    body = `
      <div class="section-card">
        <h3>📚 คลังโจทย์กันวนซ้ำ (Anti-Repeat Deck)</h3>
        <div style="font-size:calc(17px * var(--scale));font-weight:800;color:var(--green);margin-bottom:6px;">โจทย์ที่ยังไม่ซ้ำคงเหลือ: ${allC.rem} / ${allC.total} ข้อ</div>
        <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);line-height:1.6;">
          • History & Mind (Eng): <strong>${c1.rem}/${c1.total}</strong><br>
          • Stats & ML (ไทย+ENG CRIT): <strong>${c2.rem}/${c2.total}</strong><br>
          • Parry Fallacy: <strong>${c3.rem}/${c3.total}</strong> &nbsp;•&nbsp; Diplomacy: <strong>${c4.rem}/${c4.total}</strong>
        </div>
      </div>

      <div class="section-card">
        <h3>🤖 เติมโจทย์ใหม่จาก Gemini (วิธีชัวร์ 100%)</h3>
        <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);margin-bottom:8px;">
          1) เลือกหมวด & หัวข้อแล้วกดก๊อปคำสั่งไปวางในแชต Gemini<br>
          2) ก๊อป JSON ที่ Gemini ตอบมาวางช่องด้านล่างแล้วกดเติมเข้าคลัง!
        </div>
        <select id="gen-cat" class="big-select" style="margin-bottom:8px;">
          <option value="history_mind">History & Philosophy (Eng)</option>
          <option value="stats_ml">Stats & ML (ไทย + ENG CRIT)</option>
          <option value="parry">Parry Fallacy / Model Traps</option>
          <option value="diplomacy">Diplomacy & Workplace (Eng)</option>
        </select>
        <input id="gen-topic" class="big-input" style="margin-bottom:8px;" placeholder="ระบุหัวข้อ (เช่น XGBoost, Stoicism, Causal)">
        <button class="btn-big btn-purple" style="margin-bottom:10px;" onclick="copyGeminiPrompt()">📋 1. ก๊อปคำสั่งขอโจทย์ (+15 ข้อ)</button>

        <textarea id="paste-json" class="big-textarea" placeholder="วางโค้ด JSON โจทย์ที่ได้จาก Gemini ตรงนี้..."></textarea>
        <button class="btn-big btn-green" style="margin-top:8px;" onclick="importPastedJson()">➕ 2. เติมโจทย์จาก JSON เข้าคลัง</button>
      </div>

      <div class="section-card">
        <h3>🕹️ โหลดไฟล์ตลับโจทย์เสริม (.json)</h3>
        <div class="seg-row two">
          <button class="btn-big btn-gold" style="min-height:50px;font-size:calc(16px * var(--scale));" onclick="triggerImportPack()">➕ โหลดไฟล์ .json</button>
          <button class="btn-big btn-plain" style="min-height:50px;font-size:calc(16px * var(--scale));" onclick="downloadPackTemplate()">📥 โหลดแม่แบบ</button>
        </div>
      </div>

      <div class="section-card">
        <h3>🔑 เจนสดในเกมด้วย API Key (สำหรับ GitHub Pages)</h3>
        <div style="font-size:calc(14px * var(--scale));color:var(--text-sub);margin-bottom:8px;">ถ้ามี Gemini API Key ฟรี สามารถวางเพื่อกดเจนสดในเกมได้ทันที</div>
        <input id="api-key-input" type="password" class="big-input" style="margin-bottom:8px;" value="${state.settings.apiKey || ''}" placeholder="วาง Gemini API Key (AIza...) แล้วกดเจนสด">
        <button class="btn-big btn-blue" id="btn-live-ai" onclick="generateViaApiKey()">✨ เจนโจทย์สดด้วย API Key (+8 ข้อ)</button>
      </div>
    `;
  } else if (uiState.menuTab === 'vocab') {
    body = `
      <div class="section-card">
        <h3>📖 สมุดคำศัพท์ & คอนเซปต์ (${state.grimoire.length} คำ)</h3>
        <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);">ระบบจดเก็บให้อัตโนมัติทุกครั้งที่ตอบคำถามในด่านครับ</div>
      </div>
      ${state.grimoire.length === 0 ? `<div class="section-card" style="text-align:center;padding:24px;font-size:calc(17px * var(--scale));">ยังไม่มีคำศัพท์ ลองตอบโจทย์ในด่านดูเลยครับ!</div>` : state.grimoire.map((v) => `
        <div class="section-card">
          <div style="font-size:calc(19px * var(--scale));font-weight:800;color:var(--blue);">${v.word}</div>
          <div style="font-size:calc(17px * var(--scale));margin-top:3px;">${v.meaning}</div>
          <div style="font-size:calc(13px * var(--scale));color:var(--text-sub);margin-top:4px;">แหล่งที่มา: ${v.source}</div>
        </div>
      `).join('')}
    `;
  }

  ov.innerHTML = `
    <div class="ov-header">
      <div class="ov-title">📋 เมนู & ตลับเซฟ</div>
      <button class="close-btn" onclick="closeOverlay()">✕ ปิด</button>
    </div>
    <div class="subtab-bar">
      <button class="subtab-btn ${uiState.menuTab === 'save' ? 'active' : ''}" onclick="setMenuTab('save')">💾 เซฟ&สถิติ</button>
      <button class="subtab-btn ${uiState.menuTab === 'questions' ? 'active' : ''}" onclick="setMenuTab('questions')">🤖 เติมโจทย์</button>
      <button class="subtab-btn ${uiState.menuTab === 'vocab' ? 'active' : ''}" onclick="setMenuTab('vocab')">📖 ศัพท์ (${state.grimoire.length})</button>
    </div>
    <div class="ov-body">${body}</div>
  `;
}


function isFreshCartridge() {
  return state.lv === 1
    && state.stage === 1
    && state.dist === 0
    && state.xp === 0
    && state.stats.answered === 0;
}

function renderExitConfirmOverlay(ov) {
  ov.innerHTML = `
    <div class="ov-header">
      <div class="ov-title">🚪 EXIT GAME</div>
      <button class="close-btn" onclick="closeOverlay()">✕ ยกเลิก</button>
    </div>
    <div class="ov-body">
      <div class="section-card">
        <h3>ออกจากเกมรอบนี้แล้วทำอะไรต่อดีครับ?</h3>
        <div style="font-size:calc(15px * var(--scale));color:var(--text-sub);line-height:1.5;margin-bottom:12px;">
          สถานะปัจจุบัน: <strong>LV ${state.lv} • ด่าน ${state.stage} • ${state.gold} G</strong><br>
          ถ้ายังไม่ได้เซฟไฟล์เก็บไว้ แนะนำกดส่งออกไฟล์ <code>.json</code> ก่อนรีเซ็ตครับ
        </div>
        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn-big btn-red" onclick="exitAndResetGame()">
            🗑️ EXIT & RESET (ล้างตลับแล้วไปหน้าโหลดเซฟ)
          </button>
          <button class="btn-big btn-blue" onclick="exitToTitleOnly()">
            🏠 กลับหน้า Title เฉยๆ (เก็บเซฟเดิมไว้ก่อน)
          </button>
          <button class="btn-big btn-gold" onclick="exportSaveFile()">
            ⬇️ เซฟไฟล์ .json เก็บไว้ก่อนออก
          </button>
          <button class="btn-big btn-plain" onclick="closeOverlay()">
            ↩️ กลับไปเล่นต่อ
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderTitleOverlay(ov) {
  const fresh = isFreshCartridge();
  ov.innerHTML = `
    <div class="ov-header">
      <div class="ov-title pixel-font">WISDOM QUEST</div>
      <span style="font-size:calc(13px * var(--scale));color:#ffe173;font-weight:700;">GBA v3.4</span>
    </div>
    <div class="ov-body">
      <div class="title-hero-card">
        <div class="title-logo">WISDOM QUEST</div>
        <div class="title-sub">POCKET ROAD • GBA EDITION</div>
        <div class="title-sprites-row">
          <img class="title-sprite" src="./assets/images/sprites/cat.png" height="38" alt="Cat">
          <img class="title-sprite" src="./assets/images/sprites/prof.png" height="66" alt="Professor">
          <img class="title-sprite" src="./assets/images/sprites/hero_idle.png" height="68" alt="Kohi">
        </div>
      </div>

      <div class="section-card">
        <div class="title-status-pill ${fresh ? 'fresh' : ''}" style="margin-bottom:12px;">
          ${fresh
            ? '🟢 รีเซ็ตตลับเรียบร้อย (LV 1 ว่างเปล่า)<br>กดปุ่มด้านล่างเพื่อโหลดไฟล์เซฟ .json หรือเริ่มเกมใหม่ได้เลย'
            : `💾 พบเซฟค้างในเครื่อง: LV ${state.lv} • ด่าน ${state.stage} • ${state.gold} G`}
        </div>

        <div style="display:flex;flex-direction:column;gap:10px;">
          <button class="btn-big btn-blue" onclick="triggerImportSave()">
            📂 LOAD SAVE (.json) — โหลดไฟล์เซฟเกม
          </button>
          <button class="btn-big ${fresh ? 'btn-green' : 'btn-gold'}" onclick="resumeFromTitle()">
            ${fresh ? '▶ START NEW GAME — เริ่มผจญภัยใหม่' : `▶ CONTINUE — เล่นต่อ (LV ${state.lv} • ด่าน ${state.stage})`}
          </button>
          ${!fresh ? `
            <button class="btn-big btn-red" onclick="exitAndResetGame()">
              🗑️ RESET SAVE — ล้างตลับกลับเป็น LV 1
            </button>
          ` : ''}
        </div>
      </div>

      <div style="text-align:center;font-size:calc(13px * var(--scale));color:var(--text-sub);padding:4px 8px;">
        รองรับไฟล์เซฟตลับ SOMY (.json) จาก iCloud Drive, Google Drive และเครื่องคอม
      </div>
    </div>
  `;
}
