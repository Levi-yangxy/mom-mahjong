// Main Guangdong Mahjong UI & Game Controller

import {
  TILE_ZHONG,
  createFullDeck,
  shuffleDeck,
  sortHand,
  getTileInfo,
  renderTileFaceHTML,
} from './tiles.js';
import {
  evaluateHu,
  getWaitingTiles,
  getDiscardTingMap,
  getHorseDrawCount,
  evaluateHorses,
  getSeatRelationName,
  getSeatHorseHintText,
  chooseAiDiscard,
  shouldAiPeng,
  getAvailableSelfGangs,
} from './guangdong-engine.js';
import { sound } from './audio.js';
import {
  loadSettings,
  saveSettings,
  loadStats,
  saveStats,
  saveGameState,
  loadGameState,
} from './storage.js';

const PLAYER_NAMES = ['妈妈', '李叔', '王姨', '陈伯'];
const BASE_HU_SCORE = 2;

let settings = loadSettings();
let stats = loadStats();
let game = null;
let aiTimer = null;
let toastTimer = null;
let selectedTileId = null;

// DOM refs
const el = (id) => document.getElementById(id);

function init() {
  sound.setSettings(settings);
  bindEvents();
  syncLobbyUI();
  syncSettingsModal();
  registerServiceWorker();
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

function bindEvents() {
  // Force landscape & fullscreen helper
  el('btn-force-landscape').addEventListener('click', () => {
    sound.unlock();
    tryFullscreenAndLandscape();
  });

  el('btn-fullscreen').addEventListener('click', () => {
    sound.unlock();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      tryFullscreenAndLandscape();
    }
  });

  // Lobby quick toggles
  el('quick-wild-toggle').addEventListener('change', (e) => {
    settings.useHongzhongWild = e.target.checked;
    saveSettings(settings);
    syncSettingsModal();
  });

  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      settings.difficulty = btn.dataset.diff;
      saveSettings(settings);
      syncLobbyUI();
      syncSettingsModal();
    });
  });

  el('btn-start-gd').addEventListener('click', () => {
    sound.unlock();
    startNewMatch();
  });

  el('btn-resume-gd').addEventListener('click', () => {
    sound.unlock();
    const saved = loadGameState();
    if (saved && saved.phase !== 'ended') {
      game = saved;
      showScreen('screen-table');
      renderTable();
      resumeTurnFlow();
    } else {
      startNewMatch();
    }
  });

  el('btn-back-lobby').addEventListener('click', () => {
    clearAiTimer();
    showScreen('screen-lobby');
    syncLobbyUI();
  });

  // Modals
  el('btn-lobby-settings').addEventListener('click', () => openModal('modal-settings'));
  el('btn-settings').addEventListener('click', () => openModal('modal-settings'));
  el('btn-rules').addEventListener('click', () => openModal('modal-rules'));

  document.querySelectorAll('[data-close]').forEach((node) => {
    node.addEventListener('click', () => closeModal(node.dataset.close));
  });

  // Settings inputs
  el('set-wild').addEventListener('change', (e) => {
    settings.useHongzhongWild = e.target.checked;
    saveSettings(settings);
    syncLobbyUI();
  });
  el('set-difficulty').addEventListener('change', (e) => {
    settings.difficulty = e.target.value;
    saveSettings(settings);
    syncLobbyUI();
    if (game) renderHud();
  });
  el('set-horse-mode').addEventListener('change', (e) => {
    settings.horseMode = e.target.value;
    saveSettings(settings);
    if (game) renderHud();
  });
  el('set-ting-hint').addEventListener('change', (e) => {
    settings.showTingHint = e.target.checked;
    saveSettings(settings);
    if (game) renderTable();
  });
  el('set-sfx').addEventListener('change', (e) => {
    settings.sfxEnabled = e.target.checked;
    sound.setSettings(settings);
    saveSettings(settings);
  });
  el('set-voice').addEventListener('change', (e) => {
    settings.voiceEnabled = e.target.checked;
    sound.setSettings(settings);
    saveSettings(settings);
  });
  el('btn-reset-score').addEventListener('click', () => {
    stats = { score: 100, rounds: 0, wins: 0 };
    saveStats(stats);
    if (game) {
      game.players.forEach((p) => { p.score = 100; });
      renderTable();
    }
    syncLobbyUI();
    showToast('积分已重置');
  });

  // Settlement buttons
  el('btn-next-round').addEventListener('click', () => {
    closeModal('modal-settlement');
    startRound(game.nextDealerSeat, game.roundNum + 1, game.players.map((p) => p.score));
  });
  el('btn-settle-lobby').addEventListener('click', () => {
    closeModal('modal-settlement');
    showScreen('screen-lobby');
    syncLobbyUI();
  });
}

function tryFullscreenAndLandscape() {
  const docEl = document.documentElement;
  if (docEl.requestFullscreen) {
    docEl.requestFullscreen().then(() => {
      if (screen.orientation && screen.orientation.lock) {
        screen.orientation.lock('landscape').catch(() => {});
      }
    }).catch(() => {});
  } else if (screen.orientation && screen.orientation.lock) {
    screen.orientation.lock('landscape').catch(() => {});
  }
}

function showScreen(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  el(id).classList.add('active');
}

function openModal(id) {
  el(id).classList.remove('hidden');
}

function closeModal(id) {
  el(id).classList.add('hidden');
}

function syncLobbyUI() {
  el('lobby-score').textContent = stats.score;
  el('lobby-wins').textContent = stats.wins;
  el('lobby-rounds').textContent = stats.rounds;
  el('quick-wild-toggle').checked = settings.useHongzhongWild;
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.diff === settings.difficulty);
  });
  const saved = loadGameState();
  el('btn-resume-gd').classList.toggle('hidden', !(saved && saved.phase !== 'ended'));
}

function syncSettingsModal() {
  el('set-wild').checked = settings.useHongzhongWild;
  el('set-difficulty').value = settings.difficulty;
  el('set-horse-mode').value = settings.horseMode;
  el('set-ting-hint').checked = settings.showTingHint;
  el('set-sfx').checked = settings.sfxEnabled;
  el('set-voice').checked = settings.voiceEnabled;
}

function clearAiTimer() {
  if (aiTimer) {
    clearTimeout(aiTimer);
    aiTimer = null;
  }
}

function showToast(text, duration = 1100) {
  const toast = el('action-toast');
  toast.textContent = text;
  toast.classList.remove('hidden');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.classList.add('hidden');
  }, duration);
}

// ================= GAME LIFECYCLE =================

function startNewMatch() {
  const scores = [stats.score, 100, 100, 100];
  startRound(0, 1, scores);
}

function startRound(dealerSeat, roundNum, scores) {
  clearAiTimer();
  selectedTileId = null;

  let deck = shuffleDeck(createFullDeck());

  // Gentle luck boost for Mom in Easy mode: ensure at least 1 Hongzhong or a nice pair in starting hand
  if (settings.difficulty === 'easy' && settings.useHongzhongWild && Math.random() < 0.55) {
    const zhongIdx = deck.findIndex((t, idx) => idx >= 13 && t.type === TILE_ZHONG);
    if (zhongIdx !== -1) {
      [deck[2], deck[zhongIdx]] = [deck[zhongIdx], deck[2]];
    }
  }

  const players = [0, 1, 2, 3].map((seat) => ({
    seat,
    name: PLAYER_NAMES[seat],
    score: scores[seat] ?? 100,
    hand: [],
    melds: [],
    discards: [],
    gangDelta: 0,
  }));

  // Deal 13 tiles each
  for (let i = 0; i < 4; i++) {
    players[i].hand = sortHand(deck.splice(0, 13), settings.useHongzhongWild);
  }

  game = {
    mode: 'guangdong',
    useHongzhongWild: settings.useHongzhongWild,
    roundNum,
    dealerSeat,
    nextDealerSeat: dealerSeat,
    currentSeat: dealerSeat,
    wall: deck, // remaining 84 tiles before dealer's first draw
    players,
    phase: 'playing', // 'playing' | 'await_claim' | 'ended'
    lastDiscard: null, // { seat, tile }
    justDrawnId: null,
    pendingMomActions: null, // { type: 'self' | 'claim', actions: [...] }
    lastGangSeat: null,
  };

  showScreen('screen-table');
  drawTileForSeat(dealerSeat, false);
}

function persistGame() {
  if (!game) return;
  saveGameState(game);
}

function resumeTurnFlow() {
  if (!game || game.phase === 'ended') return;
  if (game.pendingMomActions) {
    renderTable();
    return;
  }
  if (game.currentSeat !== 0) {
    scheduleAiTurn();
  }
}

// ================= CORE TURN FLOW =================

function drawTileForSeat(seat, isGangDraw = false) {
  if (game.wall.length === 0) {
    finishRoundDraw();
    return;
  }

  const tile = game.wall.shift();
  const player = game.players[seat];
  player.hand.push(tile);
  game.currentSeat = seat;
  game.justDrawnId = seat === 0 ? tile.id : null;
  game.lastGangSeat = isGangDraw ? seat : null;
  game.pendingMomActions = null;

  if (seat === 0) {
    sound.playDraw();
  }

  // Check self Hu (Zimo / Four Hongzhong) and self Gangs (An Gang / Bu Gang)
  const huEval = evaluateHu(player.hand, player.melds, { useHongzhongWild: game.useHongzhongWild });
  const selfGangs = getAvailableSelfGangs(player.hand, player.melds, { useHongzhongWild: game.useHongzhongWild });

  if (seat === 0) {
    const actions = [];
    if (huEval.canHu) {
      actions.push({
        kind: 'hu',
        label: huEval.isFourHongzhong ? '四红中胡!' : '自摸胡!',
        huEval,
        winTile: tile,
      });
    }
    for (const g of selfGangs) {
      actions.push(g);
    }
    if (actions.length > 0) {
      game.pendingMomActions = { type: 'self', actions };
    }
    renderTable();
    persistGame();
    return;
  }

  // AI turn
  renderTable();
  persistGame();

  aiTimer = setTimeout(() => {
    if (!game || game.phase !== 'playing') return;

    if (huEval.canHu) {
      executeWin(seat, tile, {
        isZimo: true,
        isGangShangHua: isGangDraw,
        huEval,
      });
      return;
    }

    if (selfGangs.length > 0) {
      executeSelfGang(seat, selfGangs[0]);
      return;
    }

    const discardIdx = chooseAiDiscard(
      player.hand,
      player.melds,
      { useHongzhongWild: game.useHongzhongWild, difficulty: settings.difficulty }
    );
    executeDiscard(seat, player.hand[discardIdx].id);
  }, 560);
}

function executeDiscard(seat, tileId) {
  const player = game.players[seat];
  const idx = player.hand.findIndex((t) => t.id === tileId);
  if (idx === -1) return;

  const [tile] = player.hand.splice(idx, 1);
  player.hand = sortHand(player.hand, game.useHongzhongWild);
  player.discards.push(tile);

  game.lastDiscard = { seat, tile };
  game.justDrawnId = null;
  game.pendingMomActions = null;
  selectedTileId = null;

  sound.playDiscard();
  sound.speak(getTileInfo(tile.type).speech);

  renderTable();
  persistGame();

  // Check if any OTHER player can Peng or Ming Gang (No Chi, No Dianpao in Guangdong Mahjong)
  checkDiscardClaims(seat, tile);
}

function checkDiscardClaims(discardSeat, tile) {
  // Check Mom (seat 0) first if she didn't discard it
  if (discardSeat !== 0) {
    const mom = game.players[0];
    const sameCount = mom.hand.filter((t) => t.type === tile.type).length;
    const isWild = game.useHongzhongWild && tile.type === TILE_ZHONG;

    const momActions = [];
    if (!isWild && sameCount >= 3) {
      momActions.push({ kind: 'minggang', tileType: tile.type, fromSeat: discardSeat, label: '杠' });
    }
    if (!isWild && sameCount >= 2) {
      momActions.push({ kind: 'peng', tileType: tile.type, fromSeat: discardSeat, label: '碰' });
    }

    if (momActions.length > 0) {
      game.phase = 'await_claim';
      game.pendingMomActions = { type: 'claim', actions: momActions, discardSeat, tile };
      sound.playAction();
      renderTable();
      persistGame();
      return;
    }
  }

  // Otherwise check AI players in turn order
  resolveAiClaimsOrAdvance(discardSeat, tile);
}

function resolveAiClaimsOrAdvance(discardSeat, tile) {
  game.phase = 'playing';
  game.pendingMomActions = null;

  aiTimer = setTimeout(() => {
    if (!game || game.phase !== 'playing') return;

    for (let offset = 1; offset <= 3; offset++) {
      const seat = (discardSeat + offset) % 4;
      if (seat === 0) continue;
      const p = game.players[seat];
      const sameCount = p.hand.filter((t) => t.type === tile.type).length;
      const isWild = game.useHongzhongWild && tile.type === TILE_ZHONG;
      if (isWild) continue;

      if (sameCount >= 3) {
        executeMingGang(seat, discardSeat, tile);
        return;
      }
      if (sameCount >= 2 && shouldAiPeng(p.hand, p.melds, tile.type, {
        useHongzhongWild: game.useHongzhongWild,
        difficulty: settings.difficulty,
      })) {
        executePeng(seat, discardSeat, tile);
        return;
      }
    }

    const nextSeat = (discardSeat + 1) % 4;
    drawTileForSeat(nextSeat, false);
  }, 420);
}

function executePeng(seat, fromSeat, tile) {
  const discarder = game.players[fromSeat];
  discarder.discards.pop();

  const player = game.players[seat];
  let removed = 0;
  player.hand = player.hand.filter((t) => {
    if (t.type === tile.type && removed < 2) {
      removed++;
      return false;
    }
    return true;
  });
  player.melds.push({ type: 'peng', tileType: tile.type, fromSeat });
  player.hand = sortHand(player.hand, game.useHongzhongWild);

  game.phase = 'playing';
  game.currentSeat = seat;
  game.lastDiscard = null;
  game.pendingMomActions = null;

  sound.playAction();
  sound.speak('碰');
  showToast(`${player.name} · 碰！`, 850);
  renderTable();
  persistGame();

  if (seat !== 0) {
    aiTimer = setTimeout(() => {
      if (!game || game.phase !== 'playing') return;
      const discardIdx = chooseAiDiscard(
        player.hand,
        player.melds,
        { useHongzhongWild: game.useHongzhongWild, difficulty: settings.difficulty }
      );
      executeDiscard(seat, player.hand[discardIdx].id);
    }, 520);
  }
}

function executeMingGang(seat, fromSeat, tile) {
  const discarder = game.players[fromSeat];
  discarder.discards.pop();

  const player = game.players[seat];
  let removed = 0;
  player.hand = player.hand.filter((t) => {
    if (t.type === tile.type && removed < 3) {
      removed++;
      return false;
    }
    return true;
  });
  player.melds.push({ type: 'minggang', tileType: tile.type, fromSeat });
  player.hand = sortHand(player.hand, game.useHongzhongWild);

  // Ming Gang scoring: discarder pays 3 points (standard Guangdong style)
  player.gangDelta += 3;
  discarder.gangDelta -= 3;

  game.phase = 'playing';
  game.currentSeat = seat;
  game.lastDiscard = null;
  game.pendingMomActions = null;

  sound.playAction();
  sound.speak('杠');
  showToast(`${player.name} · 明杠！`, 900);
  renderTable();
  persistGame();

  aiTimer = setTimeout(() => drawTileForSeat(seat, true), 450);
}

function executeSelfGang(seat, gangAction) {
  const player = game.players[seat];
  const tileType = gangAction.tileType;

  if (gangAction.kind === 'angang') {
    let removed = 0;
    player.hand = player.hand.filter((t) => {
      if (t.type === tileType && removed < 4) {
        removed++;
        return false;
      }
      return true;
    });
    player.melds.push({ type: 'angang', tileType });

    // An Gang: every other player pays 2 points
    for (const other of game.players) {
      if (other.seat === seat) other.gangDelta += 6;
      else other.gangDelta -= 2;
    }

    sound.playAction();
    sound.speak('暗杠');
    showToast(`${player.name} · 暗杠！`, 900);
    game.pendingMomActions = null;
    renderTable();
    persistGame();
    aiTimer = setTimeout(() => drawTileForSeat(seat, true), 450);
    return;
  }

  // Bu Gang (补杠): check Qianggang Hu (抢杠胡) from Mom if AI does Bu Gang
  const idx = player.hand.findIndex((t) => t.type === tileType);
  if (idx === -1) return;
  const [buTile] = player.hand.splice(idx, 1);
  const meld = player.melds.find((m) => m.type === 'peng' && m.tileType === tileType);
  if (meld) meld.type = 'bugang';

  // Check if Mom can Qianggang Hu
  if (seat !== 0) {
    const mom = game.players[0];
    const testHand = mom.hand.concat([buTile]);
    const huEval = evaluateHu(testHand, mom.melds, { useHongzhongWild: game.useHongzhongWild });
    if (huEval.canHu) {
      game.phase = 'await_claim';
      game.pendingMomActions = {
        type: 'qianggang',
        actions: [{ kind: 'qianggang_hu', label: '抢杠胡!', huEval, winTile: buTile, fromSeat: seat }],
        buSeat: seat,
      };
      sound.playAction();
      renderTable();
      persistGame();
      return;
    }
  }

  finalizeBuGang(seat);
}

function finalizeBuGang(seat) {
  const player = game.players[seat];
  // Bu Gang: every other player pays 1 point
  for (const other of game.players) {
    if (other.seat === seat) other.gangDelta += 3;
    else other.gangDelta -= 1;
  }

  sound.playAction();
  sound.speak('补杠');
  showToast(`${player.name} · 补杠！`, 900);
  game.phase = 'playing';
  game.pendingMomActions = null;
  renderTable();
  persistGame();
  aiTimer = setTimeout(() => drawTileForSeat(seat, true), 450);
}

function scheduleAiTurn() {
  const seat = game.currentSeat;
  const player = game.players[seat];
  aiTimer = setTimeout(() => {
    if (!game || game.phase !== 'playing') return;
    if (player.hand.length % 3 === 2) {
      const idx = chooseAiDiscard(player.hand, player.melds, {
        useHongzhongWild: game.useHongzhongWild,
        difficulty: settings.difficulty,
      });
      executeDiscard(seat, player.hand[idx].id);
    } else {
      drawTileForSeat(seat, false);
    }
  }, 550);
}

// ================= WIN & QITOUMA SETTLEMENT =================

function executeWin(winnerSeat, winTile, { isZimo, isGangShangHua = false, isQianggang = false, fromSeat = null, huEval }) {
  clearAiTimer();
  game.phase = 'ended';
  game.pendingMomActions = null;

  const winner = game.players[winnerSeat];
  if (isQianggang) {
    winner.hand.push(winTile);
  }

  // Qitouma (齐头马): check remaining wall count
  const wallBeforeHorse = game.wall.length;
  const horseCount = getHorseDrawCount(wallBeforeHorse, settings.horseMode);
  const horseTiles = game.wall.splice(0, horseCount);
  const horseResult = evaluateHorses(horseTiles, winnerSeat, game.dealerSeat);

  // Build pattern tags
  const patterns = huEval.patterns.slice();
  if (isGangShangHua) patterns.push({ name: '杠上开花', mult: 2 });
  if (isQianggang) patterns.push({ name: '抢杠胡', mult: 1 });

  let mult = huEval.totalMult;
  if (isGangShangHua) mult = Math.min(mult * 2, 16);

  // Each horse hit adds 1 full share of Hu points (1 + hitCount)
  const unitPay = BASE_HU_SCORE * mult * (1 + horseResult.hitCount);
  const deltas = [0, 0, 0, 0];

  if (isQianggang && fromSeat !== null) {
    // Qianggang: the gang player covers all 3 shares (包三家)
    deltas[winnerSeat] += unitPay * 3;
    deltas[fromSeat] -= unitPay * 3;
  } else {
    // Zimo: each of the other 3 players pays unitPay
    for (let s = 0; s < 4; s++) {
      if (s === winnerSeat) deltas[s] += unitPay * 3;
      else deltas[s] -= unitPay;
    }
  }

  // Add gang scores
  for (let s = 0; s < 4; s++) {
    deltas[s] += game.players[s].gangDelta;
    game.players[s].score += deltas[s];
  }

  // Rule: Whoever wins becomes next round's dealer
  game.nextDealerSeat = winnerSeat;

  // Update persistent stats for Mom
  stats.rounds += 1;
  if (winnerSeat === 0) stats.wins += 1;
  stats.score = game.players[0].score;
  saveStats(stats);
  saveGameState(null);

  sound.playHuFanfare();
  sound.speak(isQianggang ? '抢杠胡' : (huEval.isFourHongzhong ? '四红中胡了' : '自摸胡了'));
  showToast(`${winner.name} · 胡牌！`, 1200);

  renderTable();
  openSettlementModal({
    isDraw: false,
    winnerSeat,
    winTile,
    patterns,
    wallBeforeHorse,
    horseTiles,
    horseResult,
    deltas,
  });
}

function finishRoundDraw() {
  clearAiTimer();
  game.phase = 'ended';
  game.pendingMomActions = null;
  game.nextDealerSeat = game.dealerSeat; // On draw, dealer stays

  const deltas = game.players.map((p) => p.gangDelta);
  game.players.forEach((p, idx) => { p.score += deltas[idx]; });

  stats.rounds += 1;
  stats.score = game.players[0].score;
  saveStats(stats);
  saveGameState(null);

  sound.speak('荒庄流局');
  showToast('荒庄流局', 1200);
  renderTable();

  openSettlementModal({
    isDraw: true,
    winnerSeat: null,
    deltas,
  });
}

function openSettlementModal(info) {
  const { isDraw, winnerSeat, winTile, patterns, wallBeforeHorse, horseTiles, horseResult, deltas } = info;
  const nextDealerName = game.players[game.nextDealerSeat].name;
  el('settle-next-dealer').textContent = `下局庄家：${nextDealerName}`;

  if (isDraw) {
    el('settle-title').textContent = '本局荒庄（流局）';
    el('settle-patterns').innerHTML = '<span class="pattern-chip">牌墙已摸完 · 庄家连庄</span>';
    el('settle-winning-hand').innerHTML = '';
    el('settle-horse-box').classList.add('hidden');
  } else {
    const winner = game.players[winnerSeat];
    el('settle-title').textContent = `${winner.name} 赢了！`;

    el('settle-patterns').innerHTML = patterns
      .map((p) => `<span class="pattern-chip">${p.name}${p.mult > 1 ? ` ×${p.mult}` : ''}</span>`)
      .join('');

    // Render winning hand + melds
    const meldHtml = winner.melds.map((m) => {
      const cnt = m.type === 'peng' ? 3 : 4;
      const tiles = Array.from({ length: cnt }, () =>
        `<div class="tile tile-mini">${renderTileFaceHTML(m.tileType, { compact: true })}</div>`
      ).join('');
      return `<div class="meld-group">${tiles}</div>`;
    }).join('');

    const handSorted = sortHand(winner.hand, game.useHongzhongWild);
    const handHtml = handSorted.map((t) => {
      const isWin = winTile && t.id === winTile.id;
      const isWild = game.useHongzhongWild && t.type === TILE_ZHONG;
      return `<div class="tile tile-mini${isWin ? ' latest-discard' : ''}">${renderTileFaceHTML(t.type, { isWild, compact: true })}</div>`;
    }).join('');
    el('settle-winning-hand').innerHTML = meldHtml + handHtml;

    // Qitouma Horse Reveal
    const horseBox = el('settle-horse-box');
    horseBox.classList.remove('hidden');

    const relation = getSeatRelationName(winnerSeat, game.dealerSeat);
    const horseHint = getSeatHorseHintText(winnerSeat, game.dealerSeat);

    if (settings.horseMode === 'qitou') {
      const parityText = wallBeforeHorse % 2 === 1
        ? `牌墙余 ${wallBeforeHorse} 张（单张）→ 齐头马抓 ${horseTiles.length} 匹`
        : `牌墙余 ${wallBeforeHorse} 张（已齐）→ 齐头马抓 ${horseTiles.length} 匹`;
      el('horse-explain-text').textContent = parityText;
    } else {
      el('horse-explain-text').textContent = `固定抓马：抓 ${horseTiles.length} 匹`;
    }
    el('horse-target-text').textContent = `${relation}中马：${horseHint}（中 ${horseResult.hitCount} 匹）`;

    const row = el('horse-cards-row');
    row.innerHTML = '';
    if (horseResult.results.length === 0) {
      row.innerHTML = '<span>牌墙无余牌，未抓马</span>';
    } else {
      horseResult.results.forEach((hr, idx) => {
        const card = document.createElement('div');
        card.className = `horse-card-item${hr.hit ? ' hit' : ''}`;
        card.innerHTML = `
          <div class="tile tile-meld">${renderTileFaceHTML(hr.type, { compact: true })}</div>
          <span class="horse-hit-badge ${hr.hit ? 'yes' : 'no'}">${hr.hit ? '中马!' : '未中'}</span>
        `;
        row.appendChild(card);
        setTimeout(() => sound.playHorseHit(hr.hit), 220 + idx * 240);
      });
    }
  }

  // Score grid
  el('settle-scores').innerHTML = game.players.map((p, idx) => {
    const d = deltas[idx];
    const sign = d > 0 ? `+${d}` : `${d}`;
    const cls = d > 0 ? 'delta-pos' : (d < 0 ? 'delta-neg' : '');
    return `
      <div class="score-card${idx === winnerSeat ? ' winner' : ''}">
        <div class="score-card-name">${p.name}${idx === game.dealerSeat ? ' (庄)' : ''}</div>
        <div class="score-card-delta ${cls}">${sign}</div>
        <div class="score-card-total">总分：${p.score}</div>
      </div>`;
  }).join('');

  openModal('modal-settlement');
}

// ================= RENDERING =================

function renderTable() {
  if (!game) return;
  renderHud();
  renderPlayersAndRivers();
  renderMomHand();
  renderMomActionsAndTing();
}

function renderHud() {
  el('hud-mode-tag').textContent = game.useHongzhongWild ? '广东 · 红中赖子' : '广东 · 无赖子';
  el('hud-diff-tag').textContent = settings.difficulty === 'easy' ? '轻松模式' : '标准模式';
  const rem = game.wall.length;
  el('hud-wall-count').textContent = rem;
  el('compass-wall').textContent = rem;
  el('compass-round').textContent = `第${game.roundNum}局`;

  const qitouHint = el('hud-qitou-hint');
  if (settings.horseMode === 'qitou') {
    qitouHint.textContent = rem % 2 === 1 ? '余单张→齐头抓3马' : '牌墙齐→齐头抓2马';
  } else {
    qitouHint.textContent = `固定抓 ${settings.horseMode} 匹马`;
  }
}

function renderPlayersAndRivers() {
  for (let s = 0; s < 4; s++) {
    const p = game.players[s];
    el(`score-${s}`).textContent = p.score;
    el(`dealer-${s}`).classList.toggle('hidden', s !== game.dealerSeat);
    el(`turn-${s}`).classList.toggle('active', s === game.currentSeat && game.phase !== 'ended');

    const seatEl = document.querySelector(`.seat[data-seat="${s}"] .player-badge`);
    if (seatEl) {
      seatEl.classList.toggle('active-turn', s === game.currentSeat && game.phase !== 'ended');
    }

    const hint = getSeatHorseHintText(s, game.dealerSeat);
    el(`horse-tag-${s}`).textContent = s === 0 ? `马位：${hint}` : hint;

    // Melds
    const meldsEl = el(`melds-${s}`);
    meldsEl.innerHTML = p.melds.map((m) => {
      const cnt = m.type === 'peng' ? 3 : 4;
      const tilesHtml = Array.from({ length: cnt }, (_, idx) => {
        if (m.type === 'angang' && idx < 3 && s !== 0) {
          return `<div class="tile tile-meld tile-meld-back"></div>`;
        }
        return `<div class="tile tile-meld">${renderTileFaceHTML(m.tileType, { compact: true })}</div>`;
      }).join('');
      return `<div class="meld-group">${tilesHtml}</div>`;
    }).join('');

    // Opponent hidden hands
    if (s === 2) {
      el('hand-2').innerHTML = Array.from({ length: p.hand.length }, () => '<div class="tile-back-mini"></div>').join('');
    } else if (s === 1 || s === 3) {
      el(`hand-${s}`).textContent = `${p.hand.length}张`;
    }

    // Discard river
    const riverEl = el(`river-${s}`);
    riverEl.innerHTML = p.discards.map((t, idx) => {
      const isLatest = game.lastDiscard && game.lastDiscard.seat === s && idx === p.discards.length - 1;
      const isWild = game.useHongzhongWild && t.type === TILE_ZHONG;
      return `<div class="tile tile-river${isLatest ? ' latest-discard' : ''}">${renderTileFaceHTML(t.type, { isWild, compact: true })}</div>`;
    }).join('');
  }
}

function renderMomHand() {
  const mom = game.players[0];
  const container = el('hand-0');
  const isMomTurnToDiscard = game.phase === 'playing' && game.currentSeat === 0 && mom.hand.length % 3 === 2;

  // Separate newly drawn tile to show on the right with a small gap
  let displayTiles = [];
  if (game.justDrawnId !== null) {
    const rest = sortHand(mom.hand.filter((t) => t.id !== game.justDrawnId), game.useHongzhongWild);
    const drawn = mom.hand.find((t) => t.id === game.justDrawnId);
    displayTiles = drawn ? rest.concat([drawn]) : sortHand(mom.hand, game.useHongzhongWild);
  } else {
    displayTiles = sortHand(mom.hand, game.useHongzhongWild);
  }

  // Precompute which discards put Mom into Ting
  const discardTingMap = (isMomTurnToDiscard && settings.showTingHint)
    ? getDiscardTingMap(mom.hand, mom.melds, { useHongzhongWild: game.useHongzhongWild })
    : new Map();

  container.innerHTML = '';
  displayTiles.forEach((tile) => {
    const div = document.createElement('div');
    const isWild = game.useHongzhongWild && tile.type === TILE_ZHONG;
    const isDrawn = tile.id === game.justDrawnId;
    const isSelected = tile.id === selectedTileId;
    const canTing = discardTingMap.has(tile.type);

    div.className = 'tile tile-hand';
    if (isDrawn) div.classList.add('drawn-gap');
    if (isSelected) div.classList.add('selected');
    if (canTing) div.classList.add('can-ting');
    div.dataset.id = tile.id;
    div.innerHTML = renderTileFaceHTML(tile.type, { isWild });

    if (isMomTurnToDiscard) {
      attachTileInteractions(div, tile);
    }
    container.appendChild(div);
  });

  // Update prompt text
  const promptEl = el('turn-prompt');
  if (game.phase === 'ended') {
    promptEl.textContent = '本局已结束';
  } else if (game.pendingMomActions) {
    promptEl.textContent = '请选择上方操作按钮';
  } else if (isMomTurnToDiscard) {
    promptEl.textContent = selectedTileId !== null
      ? '再点一次或上滑打出这张牌'
      : '轮到妈妈出牌（点选放大，再点打出）';
  } else {
    promptEl.textContent = `等待 ${game.players[game.currentSeat].name} 出牌...`;
  }
}

function attachTileInteractions(tileEl, tile) {
  let startY = 0;
  let moved = false;

  tileEl.addEventListener('pointerdown', (e) => {
    startY = e.clientY;
    moved = false;
  });

  tileEl.addEventListener('pointermove', (e) => {
    if (startY - e.clientY > 36) {
      moved = true;
      executeDiscard(0, tile.id);
    }
  });

  tileEl.addEventListener('click', () => {
    if (moved) return;
    sound.unlock();
    if (selectedTileId === tile.id) {
      executeDiscard(0, tile.id);
    } else {
      selectedTileId = tile.id;
      sound.playSelect();
      renderMomHand();
      renderMomActionsAndTing();
    }
  });
}

function countRemainingUnseen(tileType) {
  let seen = 0;
  // Mom's hand
  for (const t of game.players[0].hand) {
    if (t.type === tileType) seen++;
  }
  // All melds and discards on table
  for (const p of game.players) {
    for (const d of p.discards) {
      if (d.type === tileType) seen++;
    }
    for (const m of p.melds) {
      if (m.tileType === tileType) {
        seen += m.type === 'peng' ? 3 : 4;
      }
    }
  }
  return Math.max(0, 4 - seen);
}

function renderMomActionsAndTing() {
  const mom = game.players[0];
  const tingBanner = el('ting-banner');
  const tingList = el('ting-tiles-list');
  const actionBar = el('action-bar');

  // 1. Ting hint bar
  let waitsToShow = [];
  if (settings.showTingHint && game.phase !== 'ended') {
    if (mom.hand.length % 3 === 1) {
      waitsToShow = getWaitingTiles(mom.hand, mom.melds, { useHongzhongWild: game.useHongzhongWild });
    } else if (mom.hand.length % 3 === 2 && selectedTileId !== null) {
      const nextHand = mom.hand.filter((t) => t.id !== selectedTileId);
      waitsToShow = getWaitingTiles(nextHand, mom.melds, { useHongzhongWild: game.useHongzhongWild });
    }
  }

  if (waitsToShow.length > 0) {
    tingBanner.classList.remove('hidden');
    const preview = waitsToShow.slice(0, 9);
    tingList.innerHTML = preview.map((t) => {
      const rem = countRemainingUnseen(t);
      const isWild = game.useHongzhongWild && t === TILE_ZHONG;
      return `
        <div class="ting-item">
          <div class="tile tile-mini">${renderTileFaceHTML(t, { isWild, compact: true })}</div>
          <span class="ting-rem">剩${rem}</span>
        </div>`;
    }).join('') + (waitsToShow.length > 9 ? `<span class="ting-rem">等${waitsToShow.length}张</span>` : '');
  } else {
    tingBanner.classList.add('hidden');
  }

  // 2. Action buttons (Hu / Gang / Peng / Pass)
  if (!game.pendingMomActions) {
    actionBar.classList.add('hidden');
    actionBar.innerHTML = '';
    return;
  }

  actionBar.classList.remove('hidden');
  actionBar.innerHTML = '';
  const pending = game.pendingMomActions;

  pending.actions.forEach((act) => {
    const btn = document.createElement('button');
    if (act.kind === 'hu' || act.kind === 'qianggang_hu') {
      btn.className = 'btn-action btn-action-hu';
      btn.textContent = act.label;
      btn.addEventListener('click', () => {
        if (act.kind === 'hu') {
          executeWin(0, act.winTile, {
            isZimo: true,
            isGangShangHua: game.lastGangSeat === 0,
            huEval: act.huEval,
          });
        } else {
          executeWin(0, act.winTile, {
            isZimo: false,
            isQianggang: true,
            fromSeat: act.fromSeat,
            huEval: act.huEval,
          });
        }
      });
    } else if (act.kind === 'minggang' || act.kind === 'angang' || act.kind === 'bugang') {
      btn.className = 'btn-action btn-action-gang';
      btn.textContent = act.kind === 'minggang' ? '杠' : act.label;
      btn.addEventListener('click', () => {
        if (act.kind === 'minggang') {
          executeMingGang(0, pending.discardSeat, pending.tile);
        } else {
          executeSelfGang(0, act);
        }
      });
    } else if (act.kind === 'peng') {
      btn.className = 'btn-action btn-action-peng';
      btn.textContent = '碰';
      btn.addEventListener('click', () => {
        executePeng(0, pending.discardSeat, pending.tile);
      });
    }
    actionBar.appendChild(btn);
  });

  // Pass button
  const passBtn = document.createElement('button');
  passBtn.className = 'btn-action btn-action-pass';
  passBtn.textContent = '过';
  passBtn.addEventListener('click', () => {
    if (pending.type === 'claim') {
      resolveAiClaimsOrAdvance(pending.discardSeat, pending.tile);
    } else if (pending.type === 'qianggang') {
      finalizeBuGang(pending.buSeat);
    } else {
      // Self action passed -> Mom continues her turn to discard
      game.pendingMomActions = null;
      renderTable();
      persistGame();
    }
  });
  actionBar.appendChild(passBtn);
}

init();
