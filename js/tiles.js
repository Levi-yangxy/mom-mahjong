// Mahjong tile definitions, helpers, and traditional SVG/HTML renderer
// 136 tiles: Wan (0..8), Tiao (9..17), Tong (18..26), Winds E/S/W/N (27..30), Dragons Zhong/Fa/Bai (31..33)

export const SUIT_WAN = 'wan';
export const SUIT_TIAO = 'tiao';
export const SUIT_TONG = 'tong';
export const SUIT_HONOR = 'honor';

export const TILE_DONG = 27;
export const TILE_NAN = 28;
export const TILE_XI = 29;
export const TILE_BEI = 30;
export const TILE_ZHONG = 31;
export const TILE_FA = 32;
export const TILE_BAI = 33;

export const TOTAL_TILE_TYPES = 34;

const CN_NUMS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const HONOR_NAMES = ['东风', '南风', '西风', '北风', '红中', '发财', '白板'];
const HONOR_CHARS = ['東', '南', '西', '北', '中', '發', '白'];

export function getTileInfo(type) {
  if (type >= 0 && type <= 8) {
    const num = type + 1;
    return {
      type,
      suit: SUIT_WAN,
      num,
      name: `${CN_NUMS[type]}万`,
      shortName: `${CN_NUMS[type]}万`,
      speech: `${CN_NUMS[type]}万`,
    };
  }
  if (type >= 9 && type <= 17) {
    const num = type - 8;
    return {
      type,
      suit: SUIT_TIAO,
      num,
      name: `${CN_NUMS[num - 1]}条`,
      shortName: `${num}条`,
      speech: `${CN_NUMS[num - 1]}条`,
    };
  }
  if (type >= 18 && type <= 26) {
    const num = type - 17;
    return {
      type,
      suit: SUIT_TONG,
      num,
      name: `${CN_NUMS[num - 1]}筒`,
      shortName: `${num}筒`,
      speech: `${CN_NUMS[num - 1]}筒`,
    };
  }
  const idx = type - 27;
  return {
    type,
    suit: SUIT_HONOR,
    num: idx + 1,
    name: HONOR_NAMES[idx] || '未知',
    shortName: HONOR_CHARS[idx] || '?',
    speech: HONOR_NAMES[idx] || '',
  };
}

export function createFullDeck() {
  const deck = [];
  let id = 0;
  for (let type = 0; type < TOTAL_TILE_TYPES; type++) {
    for (let copy = 0; copy < 4; copy++) {
      deck.push({ id: id++, type });
    }
  }
  return deck;
}

export function shuffleDeck(deck, rng = Math.random) {
  const arr = deck.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortHand(hand, useHongzhongWild = true) {
  return hand.slice().sort((a, b) => {
    const aWild = useHongzhongWild && a.type === TILE_ZHONG ? 0 : 1;
    const bWild = useHongzhongWild && b.type === TILE_ZHONG ? 0 : 1;
    if (aWild !== bWild) return aWild - bWild;
    if (a.type !== b.type) return a.type - b.type;
    return a.id - b.id;
  });
}

// Render crisp traditional Mahjong tile face SVG for clear elder-friendly readability
export function renderTileFaceHTML(type, { isWild = false, compact = false } = {}) {
  const info = getTileInfo(type);
  let inner = '';

  if (info.suit === SUIT_WAN) {
    inner = `
      <div class="tile-wan">
        <span class="wan-num">${CN_NUMS[info.num - 1]}</span>
        <span class="wan-char">萬</span>
      </div>`;
  } else if (info.suit === SUIT_TIAO) {
    inner = renderTiaoSVG(info.num);
  } else if (info.suit === SUIT_TONG) {
    inner = renderTongSVG(info.num);
  } else {
    const char = HONOR_CHARS[type - 27];
    if (type === TILE_BAI) {
      inner = `<div class="tile-bai"><div class="bai-frame"></div></div>`;
    } else {
      let cls = 'honor-wind';
      if (type === TILE_ZHONG) cls = 'honor-zhong';
      else if (type === TILE_FA) cls = 'honor-fa';
      inner = `<div class="tile-honor ${cls}">${char}</div>`;
    }
  }

  const wildBadge = isWild ? '<span class="wild-badge">赖</span>' : '';
  const cornerLabel = !compact && info.suit !== SUIT_HONOR
    ? `<span class="tile-corner">${info.num}</span>`
    : '';

  return `${wildBadge}${cornerLabel}<div class="tile-face-inner">${inner}</div>`;
}

function renderTongSVG(n) {
  // Traditional circle (筒) layouts in a 44x58 viewBox
  const C = {
    blue: '#1c539e',
    red: '#c92a2a',
    green: '#1e7e3e',
  };
  const layouts = {
    1: [[22, 29, 13.5, C.red, true]],
    2: [[22, 16, 8.5, C.green], [22, 42, 8.5, C.blue]],
    3: [[12, 13, 7, C.blue], [22, 29, 7, C.red], [32, 45, 7, C.green]],
    4: [[13, 16, 7.5, C.blue], [31, 16, 7.5, C.green], [13, 42, 7.5, C.green], [31, 42, 7.5, C.blue]],
    5: [[12, 14, 6.6, C.blue], [32, 14, 6.6, C.green], [22, 29, 6.6, C.red], [12, 44, 6.6, C.green], [32, 44, 6.6, C.blue]],
    6: [[13, 12, 6.4, C.green], [31, 12, 6.4, C.green], [13, 30, 6.4, C.red], [31, 30, 6.4, C.red], [13, 46, 6.4, C.red], [31, 46, 6.4, C.red]],
    7: [[11, 10, 5.6, C.green], [22, 14, 5.6, C.green], [33, 18, 5.6, C.green], [13, 33, 6.2, C.red], [31, 33, 6.2, C.red], [13, 47, 6.2, C.red], [31, 47, 6.2, C.red]],
    8: [[13, 10, 5.8, C.blue], [31, 10, 5.8, C.blue], [13, 23, 5.8, C.blue], [31, 23, 5.8, C.blue], [13, 36, 5.8, C.blue], [31, 36, 5.8, C.blue], [13, 49, 5.8, C.blue], [31, 49, 5.8, C.blue]],
    9: [
      [10, 11, 5.5, C.green], [22, 11, 5.5, C.green], [34, 11, 5.5, C.green],
      [10, 29, 5.5, C.red], [22, 29, 5.5, C.red], [34, 29, 5.5, C.red],
      [10, 47, 5.5, C.blue], [22, 47, 5.5, C.blue], [34, 47, 5.5, C.blue],
    ],
  };

  const dots = layouts[n] || [];
  const circles = dots.map(([cx, cy, r, color, big]) => {
    if (big) {
      return `
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.green}" stroke="${C.red}" stroke-width="2.2"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.65}" fill="#fff" stroke="${C.red}" stroke-width="1.6"/>
        <circle cx="${cx}" cy="${cy}" r="${r * 0.34}" fill="${C.red}"/>`;
    }
    return `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.56}" fill="none" stroke="#fff" stroke-width="1.2"/>
      <circle cx="${cx}" cy="${cy}" r="${r * 0.22}" fill="#fff"/>`;
  }).join('');

  return `<svg class="tile-svg" viewBox="0 0 44 58" aria-hidden="true">${circles}</svg>`;
}

function renderTiaoSVG(n) {
  const G = '#1b7a3d';
  const R = '#c92a2a';
  const B = '#1c539e';

  if (n === 1) {
    // Classic 1-Tiao bird emblem (simplified traditional sparrow)
    return `
      <svg class="tile-svg" viewBox="0 0 44 58" aria-hidden="true">
        <ellipse cx="22" cy="34" rx="10" ry="12" fill="${G}"/>
        <circle cx="22" cy="18" r="7" fill="${G}"/>
        <polygon points="22,8 19,14 25,14" fill="${R}"/>
        <path d="M12,30 Q6,36 12,44 L18,38 Z" fill="${B}"/>
        <path d="M32,30 Q38,36 32,44 L26,38 Z" fill="${B}"/>
        <path d="M18,44 L14,53 L22,49 L30,53 L26,44 Z" fill="${R}"/>
        <circle cx="20" cy="17" r="1.4" fill="#fff"/>
        <circle cx="24" cy="17" r="1.4" fill="#fff"/>
        <path d="M17,31 Q22,36 27,31" fill="none" stroke="#ffd43b" stroke-width="2"/>
      </svg>`;
  }

  const stick = (x, y, h, color, angle = 0) => {
    const cx = x + 3;
    const cy = y + h / 2;
    const transform = angle ? ` transform="rotate(${angle} ${cx} ${cy})"` : '';
    return `<g${transform}>
      <rect x="${x}" y="${y}" width="6" height="${h}" rx="3" fill="${color}"/>
      <line x1="${x + 1}" y1="${cy}" x2="${x + 5}" y2="${cy}" stroke="#fff" stroke-width="1.3"/>
      <line x1="${cx}" y1="${y + 2}" x2="${cx}" y2="${y + h - 2}" stroke="rgba(255,255,255,0.45)" stroke-width="1"/>
    </g>`;
  };

  let sticks = '';
  if (n === 2) {
    sticks = stick(19, 8, 19, B) + stick(19, 31, 19, G);
  } else if (n === 3) {
    sticks = stick(19, 8, 19, B) + stick(10, 31, 19, G) + stick(28, 31, 19, G);
  } else if (n === 4) {
    sticks = stick(10, 8, 19, B) + stick(28, 8, 19, G) + stick(10, 31, 19, G) + stick(28, 31, 19, B);
  } else if (n === 5) {
    sticks = stick(8, 8, 18, G) + stick(30, 8, 18, B) + stick(19, 20, 18, R) + stick(8, 32, 18, B) + stick(30, 32, 18, G);
  } else if (n === 6) {
    sticks =
      stick(8, 8, 19, G) + stick(19, 8, 19, G) + stick(30, 8, 19, G) +
      stick(8, 31, 19, B) + stick(19, 31, 19, B) + stick(30, 31, 19, B);
  } else if (n === 7) {
    sticks =
      stick(19, 4, 15, R) +
      stick(8, 22, 15, G) + stick(19, 22, 15, B) + stick(30, 22, 15, G) +
      stick(8, 39, 15, G) + stick(19, 39, 15, B) + stick(30, 39, 15, G);
  } else if (n === 8) {
    sticks =
      stick(7, 7, 18, G) + stick(31, 7, 18, G) +
      stick(15, 11, 16, B, -22) + stick(23, 11, 16, B, 22) +
      stick(7, 33, 18, G) + stick(31, 33, 18, G) +
      stick(15, 31, 16, B, 22) + stick(23, 31, 16, B, -22);
  } else if (n === 9) {
    sticks =
      stick(7, 5, 14, R) + stick(19, 5, 14, B) + stick(31, 5, 14, G) +
      stick(7, 22, 14, R) + stick(19, 22, 14, B) + stick(31, 22, 14, G) +
      stick(7, 39, 14, R) + stick(19, 39, 14, B) + stick(31, 39, 14, G);
  }

  return `<svg class="tile-svg" viewBox="0 0 44 58" aria-hidden="true">${sticks}</svg>`;
}
