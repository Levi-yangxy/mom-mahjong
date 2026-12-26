// Pure Guangdong Mahjong rule engine:
// - 136 tiles, optional Hongzhong (红中) wildcard
// - No Chi; Peng / Ming Gang / An Gang / Bu Gang allowed
// - No Dianpao (Zimo & Qianggang Hu & Four Hongzhong instant win)
// - Qitouma (齐头马): odd remaining wall -> draw 3 horses; even -> draw 2 horses
// - Seat-based Horse Matching (B方案): relative to dealer (0: 1/5/9/东/中, 1: 2/6/南/发, 2: 3/7/西/白, 3: 4/8/北)
// - Next dealer = current round winner (on draw, dealer stays)

import {
  TOTAL_TILE_TYPES,
  TILE_DONG,
  TILE_NAN,
  TILE_XI,
  TILE_BEI,
  TILE_ZHONG,
  TILE_FA,
  TILE_BAI,
  getTileInfo,
} from './tiles.js';

export function countTypes(tiles) {
  const counts = new Int8Array(TOTAL_TILE_TYPES);
  for (let i = 0; i < tiles.length; i++) {
    const t = typeof tiles[i] === 'number' ? tiles[i] : tiles[i].type;
    counts[t]++;
  }
  return counts;
}

// Check if remaining counts (after pair removed) can form melds using at most `wilds` wildcards
function canFormMelds(counts, wilds, startIdx = 0) {
  let i = startIdx;
  while (i < TOTAL_TILE_TYPES && counts[i] === 0) i++;
  if (i === TOTAL_TILE_TYPES) {
    // Remaining wilds must form complete triplets
    return wilds % 3 === 0;
  }

  // Option 1: Triplet (AAA) using 0, 1, or 2 wildcards
  const c = counts[i];
  if (c >= 3) {
    counts[i] -= 3;
    if (canFormMelds(counts, wilds, i)) {
      counts[i] += 3;
      return true;
    }
    counts[i] += 3;
  }
  if (c === 2 && wilds >= 1) {
    counts[i] -= 2;
    if (canFormMelds(counts, wilds - 1, i)) {
      counts[i] += 2;
      return true;
    }
    counts[i] += 2;
  }
  if (c === 1 && wilds >= 2) {
    counts[i] -= 1;
    if (canFormMelds(counts, wilds - 2, i)) {
      counts[i] += 1;
      return true;
    }
    counts[i] += 1;
  }

  // Option 2: Sequence (ABC) for suited tiles (0..8, 9..17, 18..26)
  if (i < 27) {
    const suitBase = Math.floor(i / 9) * 9;
    const pos = i - suitBase;
    if (pos <= 6) {
      const need2 = counts[i + 1] > 0 ? 0 : 1;
      const need3 = counts[i + 2] > 0 ? 0 : 1;
      const needWild = need2 + need3;
      if (needWild <= wilds) {
        counts[i] -= 1;
        if (need2 === 0) counts[i + 1] -= 1;
        if (need3 === 0) counts[i + 2] -= 1;
        const ok = canFormMelds(counts, wilds - needWild, i);
        counts[i] += 1;
        if (need2 === 0) counts[i + 1] += 1;
        if (need3 === 0) counts[i + 2] += 1;
        if (ok) return true;
      }
    }
  }

  return false;
}

export function isSevenPairs(counts, wilds, meldsCount) {
  if (meldsCount > 0) return false;
  let total = wilds;
  let singles = 0;
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    total += counts[i];
    if (counts[i] % 2 === 1) singles++;
  }
  if (total !== 14) return false;
  return wilds >= singles && (wilds - singles) % 2 === 0;
}

export function isStandardHu(counts, wilds) {
  let total = wilds;
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) total += counts[i];
  if (total % 3 !== 2) return false;

  // Try using 2 wilds as the pair
  if (wilds >= 2) {
    if (canFormMelds(counts, wilds - 2, 0)) return true;
  }

  // Try each tile type as the pair (either 2 natural or 1 natural + 1 wild)
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      if (canFormMelds(counts, wilds, 0)) {
        counts[i] += 2;
        return true;
      }
      counts[i] += 2;
    } else if (counts[i] === 1 && wilds >= 1) {
      counts[i] -= 1;
      if (canFormMelds(counts, wilds - 1, 0)) {
        counts[i] += 1;
        return true;
      }
      counts[i] += 1;
    }
  }

  return false;
}

// Check if all melds can be triplets only (碰碰胡)
function canFormTripletsOnly(counts, wilds) {
  let need = 0;
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    const r = counts[i] % 3;
    if (r === 1) need += 2;
    else if (r === 2) need += 1;
  }
  return need <= wilds && (wilds - need) % 3 === 0;
}

function isPengPengHu(counts, wilds) {
  if (wilds >= 2 && canFormTripletsOnly(counts, wilds - 2)) return true;
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    if (counts[i] >= 2) {
      counts[i] -= 2;
      const ok = canFormTripletsOnly(counts, wilds);
      counts[i] += 2;
      if (ok) return true;
    } else if (counts[i] === 1 && wilds >= 1) {
      counts[i] -= 1;
      const ok = canFormTripletsOnly(counts, wilds - 1);
      counts[i] += 1;
      if (ok) return true;
    }
  }
  return false;
}

function checkSuitPurity(counts, melds) {
  const suits = new Set();
  let hasHonor = false;
  const mark = (t) => {
    if (t < 9) suits.add(0);
    else if (t < 18) suits.add(1);
    else if (t < 27) suits.add(2);
    else hasHonor = true;
  };
  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    if (counts[i] > 0) mark(i);
  }
  for (const m of melds) {
    mark(m.tileType);
  }
  if (suits.size === 1 && !hasHonor) return 'qingyise';
  if (suits.size === 1 && hasHonor) return 'hunyise';
  return null;
}

/**
 * Evaluate whether a hand + melds can Hu.
 * Returns { canHu, patterns: [{ name, mult }], totalMult, isFourHongzhong }
 */
export function evaluateHu(handTiles, melds = [], { useHongzhongWild = true } = {}) {
  const counts = countTypes(handTiles);
  let wilds = 0;
  if (useHongzhongWild) {
    wilds = counts[TILE_ZHONG];
    counts[TILE_ZHONG] = 0;
  }

  // Rule: 4 Hongzhong instant win (when wildcard mode is enabled)
  if (useHongzhongWild && wilds === 4) {
    return {
      canHu: true,
      isFourHongzhong: true,
      patterns: [{ name: '四红中', mult: 4 }],
      totalMult: 4,
    };
  }

  const sevenPairs = isSevenPairs(counts, wilds, melds.length);
  const standard = isStandardHu(counts, wilds);
  if (!sevenPairs && !standard) {
    return { canHu: false, isFourHongzhong: false, patterns: [], totalMult: 0 };
  }

  const patterns = [];
  let mult = 1;

  if (sevenPairs) {
    patterns.push({ name: '七小对', mult: 2 });
    mult *= 2;
  } else if (isPengPengHu(counts, wilds)) {
    patterns.push({ name: '碰碰胡', mult: 2 });
    mult *= 2;
  }

  const purity = checkSuitPurity(counts, melds);
  if (purity === 'qingyise') {
    patterns.push({ name: '清一色', mult: 2 });
    mult *= 2;
  } else if (purity === 'hunyise') {
    patterns.push({ name: '混一色', mult: 2 });
    mult *= 2;
  }

  if (useHongzhongWild && wilds === 0) {
    patterns.push({ name: '无红中加倍', mult: 2 });
    mult *= 2;
  }

  if (patterns.length === 0) {
    patterns.push({ name: '推倒胡', mult: 1 });
  }

  return {
    canHu: true,
    isFourHongzhong: false,
    patterns,
    totalMult: Math.min(mult, 16), // Cap extreme multipliers for friendly scoring
  };
}

/**
 * Given a 13-tile (or 3n+1) hand, find all tile types that complete a Hu.
 */
export function getWaitingTiles(handTiles, melds = [], options = { useHongzhongWild: true }) {
  const waits = [];
  const baseCounts = countTypes(handTiles);
  let wilds = 0;
  if (options.useHongzhongWild) {
    wilds = baseCounts[TILE_ZHONG];
    baseCounts[TILE_ZHONG] = 0;
  }

  for (let t = 0; t < TOTAL_TILE_TYPES; t++) {
    if (options.useHongzhongWild && t === TILE_ZHONG) {
      if (wilds + 1 === 4 || isStandardHu(baseCounts, wilds + 1) || isSevenPairs(baseCounts, wilds + 1, melds.length)) {
        waits.push(t);
      }
    } else {
      baseCounts[t]++;
      if (isStandardHu(baseCounts, wilds) || isSevenPairs(baseCounts, wilds, melds.length)) {
        waits.push(t);
      }
      baseCounts[t]--;
    }
  }
  return waits;
}

/**
 * Given a 14-tile (3n+2) hand, map each discardable tileType -> array of waiting tileTypes.
 */
export function getDiscardTingMap(handTiles, melds = [], options = { useHongzhongWild: true }) {
  const map = new Map();
  const seen = new Set();
  for (let i = 0; i < handTiles.length; i++) {
    const t = typeof handTiles[i] === 'number' ? handTiles[i] : handTiles[i].type;
    if (seen.has(t)) continue;
    seen.add(t);
    const nextHand = handTiles.slice(0, i).concat(handTiles.slice(i + 1));
    const waits = getWaitingTiles(nextHand, melds, options);
    if (waits.length > 0) {
      map.set(t, waits);
    }
  }
  return map;
}

/**
 * Qitouma (齐头马) count rule:
 * Mahjong wall has 2 layers (top + bottom).
 * After Hu, if remaining wall tiles is odd (top tile taken, 1 bottom tile sticking out),
 * draw 3 tiles so the wall becomes neat/even; if already even, draw 2 tiles.
 * Supports fixed horse count override (2 / 4 / 6) if user changes setting.
 */
export function getHorseDrawCount(remainingWallCount, horseMode = 'qitou') {
  if (remainingWallCount <= 0) return 0;
  if (horseMode === 'qitou') {
    const desired = remainingWallCount % 2 === 1 ? 3 : 2;
    return Math.min(desired, remainingWallCount);
  }
  const fixed = Number(horseMode) || 2;
  return Math.min(fixed, remainingWallCount);
}

/**
 * Seat-based Horse Matching (B方案):
 * Relative to dealerSeat (0=庄家, 1=下家, 2=对家, 3=上家):
 * - Offset 0 (庄家): 1, 5, 9, 东, 中
 * - Offset 1 (下家): 2, 6, 南, 发
 * - Offset 2 (对家): 3, 7, 西, 白
 * - Offset 3 (上家): 4, 8, 北
 */
export function getHorseTargetOffset(tileType) {
  if (tileType < 27) {
    const num = (tileType % 9) + 1; // 1..9
    return (num - 1) % 4; // 1,5,9 -> 0; 2,6 -> 1; 3,7 -> 2; 4,8 -> 3
  }
  if (tileType === TILE_DONG || tileType === TILE_ZHONG) return 0;
  if (tileType === TILE_NAN || tileType === TILE_FA) return 1;
  if (tileType === TILE_XI || tileType === TILE_BAI) return 2;
  if (tileType === TILE_BEI) return 3;
  return 0;
}

export function getSeatRelationName(seatIndex, dealerSeat) {
  const offset = (seatIndex - dealerSeat + 4) % 4;
  return ['庄家', '下家', '对家', '上家'][offset];
}

export function getSeatHorseHintText(seatIndex, dealerSeat) {
  const offset = (seatIndex - dealerSeat + 4) % 4;
  return [
    '1、5、9、东、中',
    '2、6、南、发',
    '3、7、西、白',
    '4、8、北',
  ][offset];
}

export function evaluateHorses(horseTiles, winnerSeat, dealerSeat) {
  const winnerOffset = (winnerSeat - dealerSeat + 4) % 4;
  const results = horseTiles.map((tile) => {
    const type = typeof tile === 'number' ? tile : tile.type;
    const tileOffset = getHorseTargetOffset(type);
    return {
      tile,
      type,
      hit: tileOffset === winnerOffset,
      ownerLabel: ['庄家(1/5/9/东/中)', '下家(2/6/南/发)', '对家(3/7/西/白)', '上家(4/8/北)'][tileOffset],
    };
  });
  const hitCount = results.filter((r) => r.hit).length;
  return { results, hitCount, winnerOffset };
}

/**
 * Heuristic hand efficiency score for AI discard selection.
 * Higher score = closer to Hu / better tile connections.
 */
export function evaluateHandStrength(handTiles, melds = [], options = { useHongzhongWild: true }) {
  const counts = countTypes(handTiles);
  let wilds = 0;
  if (options.useHongzhongWild) {
    wilds = counts[TILE_ZHONG];
    counts[TILE_ZHONG] = 0;
  }

  let score = wilds * 40;

  // Check immediate waits
  if (handTiles.length % 3 === 1) {
    const waits = getWaitingTiles(handTiles, melds, options);
    if (waits.length > 0) {
      return 500 + waits.length * 30 + wilds * 20;
    }
  }

  for (let i = 0; i < TOTAL_TILE_TYPES; i++) {
    const c = counts[i];
    if (c === 0) continue;
    if (c >= 3) score += 26;
    else if (c === 2) score += 13;

    if (i < 27) {
      const pos = i % 9;
      // Middle tiles (3..7) are more flexible
      if (pos >= 2 && pos <= 6) score += 2 * c;
      else if (pos === 1 || pos === 7) score += 1 * c;

      // Adjacent & gapped connections
      if (pos <= 7 && counts[i + 1] > 0) score += 9;
      if (pos <= 6 && counts[i + 2] > 0) score += 4;
      if (pos <= 6 && counts[i + 1] > 0 && counts[i + 2] > 0) score += 14;
    } else {
      // Isolated honors are less useful
      if (c === 1) score -= 5;
    }
  }

  return score;
}

/**
 * AI picks which tile index in `handTiles` to discard.
 * Never discards Hongzhong when wildcard mode is ON (unless forced).
 */
export function chooseAiDiscard(handTiles, melds = [], { useHongzhongWild = true, difficulty = 'easy' } = {}, rng = Math.random) {
  const candidates = [];
  for (let i = 0; i < handTiles.length; i++) {
    const tile = handTiles[i];
    if (useHongzhongWild && tile.type === TILE_ZHONG) continue;
    const nextHand = handTiles.slice(0, i).concat(handTiles.slice(i + 1));
    const strength = evaluateHandStrength(nextHand, melds, { useHongzhongWild });
    candidates.push({ index: i, type: tile.type, strength });
  }

  if (candidates.length === 0) return handTiles.length - 1;

  candidates.sort((a, b) => b.strength - a.strength);

  // In 'easy' mode, occasionally pick the 2nd or 3rd best discard so Mom has a relaxed experience
  if (difficulty === 'easy' && candidates.length >= 3 && rng() < 0.35) {
    const pickIdx = Math.min(candidates.length - 1, 1 + Math.floor(rng() * 2));
    return candidates[pickIdx].index;
  }

  return candidates[0].index;
}

/**
 * AI decides whether to Peng a discarded tile.
 */
export function shouldAiPeng(handTiles, melds, tileType, { useHongzhongWild = true, difficulty = 'easy' } = {}, rng = Math.random) {
  if (useHongzhongWild && tileType === TILE_ZHONG) return false;
  // Count how many of tileType in hand
  let matching = 0;
  for (const t of handTiles) {
    if (t.type === tileType) matching++;
  }
  if (matching < 2) return false;

  if (difficulty === 'easy') {
    // Easy AI pengs less aggressively
    return rng() < 0.45;
  }

  // Standard AI: peng if it improves or preserves hand strength after removing 2 + discarding 1
  const currentScore = evaluateHandStrength(handTiles, melds, { useHongzhongWild });
  let removed = 0;
  const afterPeng = [];
  for (const t of handTiles) {
    if (t.type === tileType && removed < 2) {
      removed++;
    } else {
      afterPeng.push(t);
    }
  }
  const newMelds = melds.concat([{ type: 'peng', tileType }]);
  const discardIdx = chooseAiDiscard(afterPeng, newMelds, { useHongzhongWild, difficulty: 'standard' }, rng);
  const finalHand = afterPeng.slice(0, discardIdx).concat(afterPeng.slice(discardIdx + 1));
  const nextScore = evaluateHandStrength(finalHand, newMelds, { useHongzhongWild }) + 24;
  return nextScore >= currentScore;
}

/**
 * Helper to check available self-gangs (An Gang & Bu Gang) for a player on their turn.
 */
export function getAvailableSelfGangs(handTiles, melds, { useHongzhongWild = true } = {}) {
  const actions = [];
  const counts = countTypes(handTiles);

  // An Gang (4 of a kind in hand; never gang Hongzhong when it's wildcard)
  for (let t = 0; t < TOTAL_TILE_TYPES; t++) {
    if (useHongzhongWild && t === TILE_ZHONG) continue;
    if (counts[t] === 4) {
      actions.push({ kind: 'angang', tileType: t, label: `暗杠 ${getTileInfo(t).name}` });
    }
  }

  // Bu Gang (existing Peng meld + 1 matching tile in hand)
  for (const m of melds) {
    if (m.type === 'peng' && counts[m.tileType] >= 1) {
      actions.push({ kind: 'bugang', tileType: m.tileType, label: `补杠 ${getTileInfo(m.tileType).name}` });
    }
  }

  return actions;
}
