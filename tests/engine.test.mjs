import test from 'node:test';
import assert from 'node:assert/strict';

import {
  TILE_DONG,
  TILE_NAN,
  TILE_XI,
  TILE_BEI,
  TILE_ZHONG,
  TILE_FA,
  TILE_BAI,
  createFullDeck,
} from '../js/tiles.js';
import {
  evaluateHu,
  getWaitingTiles,
  getHorseDrawCount,
  getHorseTargetOffset,
  evaluateHorses,
  chooseAiDiscard,
} from '../js/guangdong-engine.js';

const toTiles = (types) => types.map((type, id) => ({ id, type }));

test('Deck has exactly 136 tiles (34 types x 4)', () => {
  const deck = createFullDeck();
  assert.equal(deck.length, 136);
});

test('Standard Hu without wildcards', () => {
  // 1-2-3 Wan, 4-5-6 Tiao, 7-8-9 Tong, 3x Dong, 2x 5 Wan
  const hand = toTiles([0, 1, 2, 12, 13, 14, 24, 25, 26, TILE_DONG, TILE_DONG, TILE_DONG, 4, 4]);
  const res = evaluateHu(hand, [], { useHongzhongWild: false });
  assert.equal(res.canHu, true);
  assert.equal(res.isFourHongzhong, false);
});

test('Hu with Hongzhong wildcards (1 and 2 wilds)', () => {
  // Missing 3 Wan and one 5 Wan, replaced by 2 Hongzhong
  const hand = toTiles([0, 1, TILE_ZHONG, 12, 13, 14, 24, 25, 26, TILE_DONG, TILE_DONG, TILE_DONG, 4, TILE_ZHONG]);
  const res = evaluateHu(hand, [], { useHongzhongWild: true });
  assert.equal(res.canHu, true);
});

test('Four Hongzhong instant Hu when wildcard mode enabled', () => {
  const hand = toTiles([0, 3, 7, 10, 14, 19, 22, 26, TILE_DONG, TILE_NAN, TILE_ZHONG, TILE_ZHONG, TILE_ZHONG, TILE_ZHONG]);
  const res = evaluateHu(hand, [], { useHongzhongWild: true });
  assert.equal(res.canHu, true);
  assert.equal(res.isFourHongzhong, true);

  // Disabled wildcard mode -> random tiles + 4 Hongzhong should NOT Hu
  const resOff = evaluateHu(hand, [], { useHongzhongWild: false });
  assert.equal(resOff.canHu, false);
});

test('Seven Pairs Hu with wildcard', () => {
  const hand = toTiles([0, 0, 2, 2, 9, 9, 11, 11, 18, 18, 20, 20, 25, TILE_ZHONG]);
  const res = evaluateHu(hand, [], { useHongzhongWild: true });
  assert.equal(res.canHu, true);
  assert.ok(res.patterns.some((p) => p.name === '七小对'));
});

test('Waiting tiles (Ting) calculation', () => {
  // 1-2-3 Wan, 4-5-6 Tiao, 7-8-9 Tong, 3x Dong, single 5 Wan -> waits on 5 Wan (and Hongzhong if wild)
  const hand = toTiles([0, 1, 2, 12, 13, 14, 24, 25, 26, TILE_DONG, TILE_DONG, TILE_DONG, 4]);
  const waitsNoWild = getWaitingTiles(hand, [], { useHongzhongWild: false });
  assert.deepEqual(waitsNoWild, [4]);

  const waitsWild = getWaitingTiles(hand, [], { useHongzhongWild: true });
  assert.ok(waitsWild.includes(4));
  assert.ok(waitsWild.includes(TILE_ZHONG));
});

test('Qitouma (齐头马) parity: odd wall draws 3, even wall draws 2', () => {
  assert.equal(getHorseDrawCount(41, 'qitou'), 3);
  assert.equal(getHorseDrawCount(40, 'qitou'), 2);
  assert.equal(getHorseDrawCount(1, 'qitou'), 1);
  assert.equal(getHorseDrawCount(0, 'qitou'), 0);
  assert.equal(getHorseDrawCount(20, '4'), 4);
});

test('Seat-based Horse Matching (B方案) for all 4 seats', () => {
  // Offset 0 (庄家): 1,5,9,东,中
  assert.equal(getHorseTargetOffset(0), 0); // 1万
  assert.equal(getHorseTargetOffset(4), 0); // 5万
  assert.equal(getHorseTargetOffset(8), 0); // 9万
  assert.equal(getHorseTargetOffset(TILE_DONG), 0);
  assert.equal(getHorseTargetOffset(TILE_ZHONG), 0);

  // Offset 1 (下家): 2,6,南,发
  assert.equal(getHorseTargetOffset(1), 1); // 2万
  assert.equal(getHorseTargetOffset(14), 1); // 6条
  assert.equal(getHorseTargetOffset(TILE_NAN), 1);
  assert.equal(getHorseTargetOffset(TILE_FA), 1);

  // Offset 2 (对家): 3,7,西,白
  assert.equal(getHorseTargetOffset(2), 2); // 3万
  assert.equal(getHorseTargetOffset(24), 2); // 7筒
  assert.equal(getHorseTargetOffset(TILE_XI), 2);
  assert.equal(getHorseTargetOffset(TILE_BAI), 2);

  // Offset 3 (上家): 4,8,北
  assert.equal(getHorseTargetOffset(3), 3); // 4万
  assert.equal(getHorseTargetOffset(16), 3); // 8条
  assert.equal(getHorseTargetOffset(TILE_BEI), 3);

  // Suppose dealer is seat 2, winner is seat 3 (下家, offset 1)
  // Horses: 2万 (hit), 5万 (miss), 发财 (hit)
  const horses = toTiles([1, 4, TILE_FA]);
  const evalRes = evaluateHorses(horses, 3, 2);
  assert.equal(evalRes.winnerOffset, 1);
  assert.equal(evalRes.hitCount, 2);
  assert.equal(evalRes.results[0].hit, true);
  assert.equal(evalRes.results[1].hit, false);
  assert.equal(evalRes.results[2].hit, true);
});

test('AI never discards Hongzhong when wildcard mode is enabled', () => {
  const hand = toTiles([TILE_ZHONG, TILE_ZHONG, 0, 5, 11, 16, 20, 26, TILE_BEI, TILE_XI, 2, 7, 13, 22]);
  for (let i = 0; i < 10; i++) {
    const idx = chooseAiDiscard(hand, [], { useHongzhongWild: true, difficulty: 'standard' });
    assert.notEqual(hand[idx].type, TILE_ZHONG);
  }
});
