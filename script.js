const SUITS = ["m", "p", "s"];
const HONORS = ["E", "S", "W", "N", "R", "G", "B"];
const PLAYER_NAMES = ["你", "上家", "对家", "下家"];
const TILE_THEME_VERSION = "v11-majiangtupian";
/** 本地牌面目录（与 tileToAssetFile 文件名一致，如 Man1.png、Ton.png） */
const TILE_FACE_DIR = "majiangtupian";
const AI_DISCARD_DELAY_MS = 1500;
const USE_CUSTOM_TILES = false;

const state = {
  wall: [],
  players: [],
  scores: [100, 100, 100, 100],
  dealer: 0,
  matchOver: false,
  userAutoPlayMode: "off",
  tileSet: "Regular",
  turn: 0,
  waitingUserDiscard: false,
  gameOver: false,
  pendingAction: null,
  selectedSelfIndex: null,
  selfDrawIndex: null,
  unsettledDiscard: null,
  result: {
    visible: false,
    title: "",
    desc: "",
  },
  revealAllHands: false,
  /** 胡牌展示：赢家与胡的那张牌（结算时单独摆在其手牌前） */
  winPresentation: null,
  soundOn: true,
  /** 摸牌前（或吃碰后未打牌前）手牌的听口数；托管出牌时用于不破听、不降听 */
  prevUserTenpaiWaitCount: null,
  prompt: "",
  lastDiscard: null,
};
const tileArtCache = new Map();

function nextPlayer(playerIdx) {
  // 右手起转（顺时针）：0 -> 3 -> 2 -> 1 -> 0
  return (playerIdx + 3) % 4;
}

const el = {
  newGameBtn: document.getElementById("newGameBtn"),
  drawBtn: document.getElementById("drawBtn"),
  roundInfo: document.getElementById("roundInfo"),
  dealerInfo: document.getElementById("dealerInfo"),
  wallInfo: document.getElementById("wallInfo"),
  prompt: document.getElementById("prompt"),
  opButtons: document.getElementById("opButtons"),
  discardLanes: [
    document.getElementById("discard-0"),
    document.getElementById("discard-1"),
    document.getElementById("discard-2"),
    document.getElementById("discard-3"),
  ],
  floatingDiscard: document.getElementById("floatingDiscard"),
  selfTiles: document.getElementById("selfTiles"),
  resultModal: document.getElementById("resultModal"),
  resultTitle: document.getElementById("resultTitle"),
  resultWinTile: document.getElementById("resultWinTile"),
  resultDesc: document.getElementById("resultDesc"),
  resultScores: document.getElementById("resultScores"),
  resultBtn: document.getElementById("resultBtn"),
  autoPlayBtn: document.getElementById("autoPlayBtn"),
  autoPlayStatus: document.getElementById("autoPlayStatus"),
  soundBtn: document.getElementById("soundBtn"),
  themeBar: document.getElementById("themeBar"),
  scoreEls: [
    document.getElementById("score-0"),
    document.getElementById("score-1"),
    document.getElementById("score-2"),
    document.getElementById("score-3"),
  ],
};

function settleUnsettledDiscard() {
  state.unsettledDiscard = null;
}

function createWall() {
  const tiles = [];
  for (const suit of SUITS) {
    for (let n = 1; n <= 9; n += 1) {
      for (let k = 0; k < 4; k += 1) tiles.push(`${n}${suit}`);
    }
  }
  for (const h of HONORS) {
    for (let k = 0; k < 4; k += 1) tiles.push(h);
  }
  return shuffle(tiles);
}

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function tileOrder(tile) {
  if (tile.length === 2) {
    const n = Number(tile[0]);
    const base = { m: 0, p: 9, s: 18 }[tile[1]];
    return base + n - 1;
  }
  return 27 + HONORS.indexOf(tile);
}

function sortTiles(tiles) {
  tiles.sort((a, b) => tileOrder(a) - tileOrder(b));
}

function tileText(tile) {
  if (tile.length === 2) {
    const suitText = { m: "万", p: "筒", s: "条" }[tile[1]];
    return `${tile[0]}${suitText}`;
  }
  const honorText = {
    E: "东",
    S: "南",
    W: "西",
    N: "北",
    R: "中",
    G: "发",
    B: "白",
  };
  return honorText[tile];
}

function tileVisual(tile) {
  if (tile.length === 2) {
    const suitConfig = {
      m: { label: "万", cls: "suit-m" },
      p: { label: "筒", cls: "suit-p" },
      s: { label: "条", cls: "suit-s" },
    };
    const cfg = suitConfig[tile[1]];
    return {
      type: "number",
      rank: Number(tile[0]),
      suitLabel: cfg.label,
      cls: cfg.cls,
      suit: tile[1],
    };
  }
  const honorConfig = {
    E: { text: "东", cls: "honor-wind" },
    S: { text: "南", cls: "honor-wind" },
    W: { text: "西", cls: "honor-wind" },
    N: { text: "北", cls: "honor-wind" },
    R: { text: "中", cls: "honor-red" },
    G: { text: "发", cls: "honor-green" },
    B: { text: "白", cls: "honor-white" },
  };
  return { type: "honor", ...honorConfig[tile] };
}

function initPlayers() {
  return Array.from({ length: 4 }, () => ({
    hand: [],
    melds: [],
    discards: [],
  }));
}

function drawFromWall(playerIdx) {
  if (state.wall.length === 0) {
    endGame("牌墙摸完，流局。");
    return null;
  }
  const tile = state.wall.pop();
  state.players[playerIdx].hand.push(tile);
  sortTiles(state.players[playerIdx].hand);
  settleUnsettledDiscard();
  return tile;
}

function userDrawFromWall() {
  if (state.wall.length === 0) {
    endGame("牌墙摸完，流局。");
    return null;
  }
  const tile = state.wall.pop();
  state.players[0].hand.push(tile);
  state.selfDrawIndex = state.players[0].hand.length - 1;
  settleUnsettledDiscard();
  return tile;
}

function startGame() {
  if (state.matchOver) {
    state.scores = [100, 100, 100, 100];
    state.matchOver = false;
    state.dealer = 0;
  }
  state.wall = createWall();
  state.players = initPlayers();
  state.turn = state.dealer;
  state.waitingUserDiscard = false;
  state.userAutoPlayMode = "off";
  state.gameOver = false;
  state.pendingAction = null;
  state.selectedSelfIndex = null;
  state.selfDrawIndex = null;
  state.unsettledDiscard = null;
  state.lastDiscard = null;
  state.revealAllHands = false;
  state.winPresentation = null;
  state.result.visible = false;
  state.soundOn = loadSoundOn();
  state.prevUserTenpaiWaitCount = null;
  state.prompt = `新局开始，${PLAYER_NAMES[state.dealer]}做庄。`;

  for (let r = 0; r < 13; r += 1) {
    for (let p = 0; p < 4; p += 1) drawFromWall(p);
  }
  drawFromWall(state.dealer);
  state.turn = state.dealer;
  if (state.dealer === 0) {
    state.waitingUserDiscard = true;
    state.selfDrawIndex = state.players[0].hand.length - 1;
    {
      const h = state.players[0].hand;
      const si = state.selfDrawIndex;
      const beforeDraw = h.filter((_, i) => i !== si);
      state.prevUserTenpaiWaitCount = countWinningWaits(
        beforeDraw,
        state.players[0].melds.length,
      ).length;
    }
    state.prompt = "新局开始，你做庄先打第一张牌。";
    render();
    maybeShowSelfTurnOps();
    if (state.userAutoPlayMode === "on") scheduleUserAutoDiscard();
    return;
  }
  state.waitingUserDiscard = false;
  state.selfDrawIndex = null;
  state.prompt = `新局开始，${PLAYER_NAMES[state.dealer]}做庄先打牌。`;
  render();
  aiDiscardAfterDelay(state.dealer);
}

function render() {
  el.roundInfo.textContent = state.gameOver
    ? "本局结束"
    : `当前轮到：${PLAYER_NAMES[state.turn]}`;
  if (el.dealerInfo) {
    el.dealerInfo.textContent = `当前庄家：${PLAYER_NAMES[state.dealer]}`;
  }
  el.wallInfo.textContent = `牌墙：${state.wall.length}`;
  el.prompt.textContent = state.prompt;
  el.drawBtn.disabled = true;
  if (state.gameOver) {
    el.newGameBtn.textContent = state.matchOver ? "重开整场" : "下一局";
  } else {
    el.newGameBtn.textContent = "新开一场";
  }
  if (el.autoPlayBtn) {
    if (state.userAutoPlayMode === "off") el.autoPlayBtn.textContent = "开始托管";
    if (state.userAutoPlayMode === "on") el.autoPlayBtn.textContent = "暂停托管";
    if (state.userAutoPlayMode === "paused") el.autoPlayBtn.textContent = "继续托管";
  }
  if (el.autoPlayStatus) {
    const statusText = {
      off: "托管：关闭",
      on: "托管：进行中",
      paused: "托管：已暂停",
    };
    el.autoPlayStatus.textContent = statusText[state.userAutoPlayMode] || "托管：关闭";
  }
  if (el.soundBtn) {
    el.soundBtn.textContent = state.soundOn ? "音效：开" : "音效：关";
  }
  for (let i = 0; i < 4; i += 1) {
    if (el.scoreEls[i]) el.scoreEls[i].textContent = `${state.scores[i]} 分`;
  }

  renderPlayerHands();
  renderMelds();
  renderDiscardPool();
  renderFloatingDiscard();
  renderResultModal();
}

function loadSoundOn() {
  try {
    const v = localStorage.getItem("mahjong_sound_on");
    if (v === "0") return false;
    if (v === "1") return true;
  } catch (_) {}
  return true;
}

function persistSoundOn(on) {
  try {
    localStorage.setItem("mahjong_sound_on", on ? "1" : "0");
  } catch (_) {}
}

let _audioCtx = null;
function getAudioCtx() {
  if (_audioCtx) return _audioCtx;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  _audioCtx = new Ctx();
  return _audioCtx;
}

function playTone(freq, durationMs, type = "sine", gainValue = 0.06) {
  if (!state.soundOn) return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  // iOS/部分浏览器需要用户手势后才能播放；这里尽量恢复一次
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.value = 0;
  osc.connect(gain);
  gain.connect(ctx.destination);
  const now = ctx.currentTime;
  const attack = 0.005;
  const release = Math.max(0.01, durationMs / 1000 / 2);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(gainValue, now + attack);
  gain.gain.linearRampToValueAtTime(0, now + durationMs / 1000);
  osc.start(now);
  osc.stop(now + durationMs / 1000 + release);
}

function playSfx(kind) {
  if (!state.soundOn) return;
  // 用不同音高/节奏区分动作
  if (kind === "discard") {
    playTone(330, 55, "triangle", 0.05);
    return;
  }
  if (kind === "chi") {
    playTone(392, 65, "sine", 0.055);
    playTone(494, 65, "sine", 0.05);
    return;
  }
  if (kind === "peng") {
    playTone(262, 80, "square", 0.04);
    playTone(262, 80, "square", 0.035);
    return;
  }
  if (kind === "gang") {
    playTone(196, 90, "square", 0.05);
    playTone(165, 90, "square", 0.045);
    return;
  }
  if (kind === "hu") {
    playTone(523, 90, "sine", 0.06);
    playTone(659, 120, "sine", 0.06);
    playTone(784, 150, "sine", 0.06);
  }
}

function renderResultModal() {
  if (!state.result.visible) {
    el.resultModal.classList.add("hidden");
    return;
  }
  el.resultModal.classList.remove("hidden");
  el.resultTitle.textContent = state.result.title;
  el.resultWinTile.innerHTML = "";
  if (state.winPresentation && state.winPresentation.tile) {
    el.resultWinTile.appendChild(createTileNode(state.winPresentation.tile, "result-winning-tile"));
  }
  el.resultDesc.textContent = state.result.desc;
  el.resultBtn.textContent = state.matchOver ? "重开整场" : "下一局";
  el.resultScores.innerHTML = "";
  for (let i = 0; i < 4; i += 1) {
    const row = document.createElement("div");
    row.className = "result-score-item";
    row.textContent = `${PLAYER_NAMES[i]}：${state.scores[i]} 分`;
    el.resultScores.appendChild(row);
  }
}

function createTileNode(tile, cls = "") {
  const div = document.createElement("div");
  div.className = `tile ${cls}`.trim();
  if (cls.includes("back")) {
    const back = document.createElement("img");
    back.className = "tile-art";
    back.alt = "牌背";
    back.src = getTileBackArt();
    div.appendChild(back);
    return div;
  }

  const visual = tileVisual(tile);
  div.classList.add(visual.cls);
  const img = document.createElement("img");
  img.className = "tile-art";
  img.alt = tileText(tile);
  img.src = getTileArt(tile);
  div.appendChild(img);
  return div;
}

function getTileBackArt() {
  const key = `back:${TILE_THEME_VERSION}:${TILE_FACE_DIR}`;
  if (tileArtCache.has(key)) return tileArtCache.get(key);
  const url = `./${TILE_FACE_DIR}/Back.png?v=${TILE_THEME_VERSION}`;
  tileArtCache.set(key, url);
  return url;
}

function getTileArt(tile) {
  const cacheKey = `${TILE_THEME_VERSION}:${tile}`;
  const themedKey = `${cacheKey}:${state.tileSet}`;
  if (tileArtCache.has(themedKey)) return tileArtCache.get(themedKey);
  if (USE_CUSTOM_TILES) {
    const customFile = tileToCustomAssetFile(tile);
    if (customFile) {
      const customUrl = `./assets/tiles-custom/${customFile}?v=${TILE_THEME_VERSION}`;
      tileArtCache.set(themedKey, customUrl);
      return customUrl;
    }
  }
  const fileName = tileToAssetFile(tile);
  const url = `./${TILE_FACE_DIR}/${fileName}?v=${TILE_THEME_VERSION}`;
  tileArtCache.set(themedKey, url);
  return url;
}

function tileToCustomAssetFile(tile) {
  if (tile.length === 2) {
    const n = Number(tile[0]);
    if (tile[1] === "m") return `man${n}.png`;
    if (tile[1] === "p") return `pin${n}.png`;
    return `sou${n}.png`;
  }
  const honorMap = {
    B: "white.png",
    G: "green.png",
    R: "red.png",
    E: "east.png",
    S: "south.png",
    W: "west.png",
    N: "north.png",
  };
  return honorMap[tile] || null;
}

function tileToAssetFile(tile) {
  if (tile.length === 2) {
    const n = Number(tile[0]);
    if (tile[1] === "m") return `Man${n}.png`;
    if (tile[1] === "p") return `Pin${n}.png`;
    return `Sou${n}.png`;
  }
  const honors = {
    E: "Ton.png",
    S: "Nan.png",
    W: "Shaa.png",
    N: "Pei.png",
    R: "Chun.png",
    G: "Hatsu.png",
    B: "Haku.png",
  };
  return honors[tile] || "Blank.png";
}

function buildTileSvg(tile) {
  const commonHeader = `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 110">
      <defs>
        <linearGradient id="faceBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="100%" stop-color="#f3f3ef"/>
        </linearGradient>
        <linearGradient id="sideBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#dfdfd8"/>
          <stop offset="100%" stop-color="#c7c7bf"/>
        </linearGradient>
        <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="1.1" flood-color="#000000" flood-opacity="0.22"/>
        </filter>
      </defs>
      <g filter="url(#shadow)">
        <rect x="4" y="5" width="72" height="100" rx="7" fill="url(#sideBg)" />
        <rect x="2" y="2" width="72" height="100" rx="7" fill="url(#faceBg)" stroke="#cfcfc9" stroke-width="1.2"/>
      </g>
  `;
  const foot = "</svg>";

  if (tile.length !== 2) {
    const txt = tileText(tile);
    const color = txt === "中" ? "#cf1f1f" : txt === "发" ? "#3f7f2f" : "#1f1f1f";
    return `
      ${commonHeader}
      <text x="38" y="69" text-anchor="middle" font-size="56" font-weight="700" fill="${color}" font-family="KaiTi, STKaiti, serif">${txt}</text>
      ${foot}
    `;
  }

  const rank = Number(tile[0]);
  const suit = tile[1];
  if (suit === "m") {
    const cn = ["一", "二", "三", "四", "五", "六", "七", "八", "九"][rank - 1];
    return `
      ${commonHeader}
      <text x="38" y="44" text-anchor="middle" font-size="32" font-weight="700" fill="#111" font-family="KaiTi, STKaiti, serif">${cn}</text>
      <text x="38" y="84" text-anchor="middle" font-size="39" font-weight="700" fill="#c91f1f" font-family="KaiTi, STKaiti, serif">萬</text>
      ${foot}
    `;
  }

  if (suit === "p") {
    const dots = renderTongSymbols(rank);
    return `${commonHeader}${dots}${foot}`;
  }

  const sticks = renderSuoSymbols(rank);
  return `${commonHeader}${sticks}${foot}`;
}

function renderTongSymbols(rank) {
  const positions = [
    [18, 26], [38, 26], [58, 26],
    [18, 52], [38, 52], [58, 52],
    [18, 78], [38, 78], [58, 78],
  ];
  const patterns = {
    1: [4],
    2: [1, 7],
    3: [1, 4, 7],
    4: [0, 2, 6, 8],
    5: [0, 2, 4, 6, 8],
    6: [0, 2, 3, 5, 6, 8],
    7: [0, 2, 3, 4, 5, 6, 8],
    8: [0, 1, 2, 3, 5, 6, 7, 8],
    9: [0, 1, 2, 3, 4, 5, 6, 7, 8],
  };
  const palette = ["#262626", "#c92a2a", "#3d8635"];
  return (patterns[rank] || [])
    .map((idx, i) => {
      const [x, y] = positions[idx];
      const c = palette[i % palette.length];
      return `
        <circle cx="${x}" cy="${y}" r="8.7" fill="#ffffff" stroke="#1b1b1b" stroke-width="0.8"/>
        <circle cx="${x}" cy="${y}" r="6.8" fill="#fbfbfb" stroke="${c}" stroke-width="2.1"/>
        <circle cx="${x}" cy="${y}" r="2.2" fill="${c}"/>
        <circle cx="${x}" cy="${y}" r="0.9" fill="#ffffff"/>
      `;
    })
    .join("");
}

function renderSuoSymbols(rank) {
  const positions = [
    [18, 26], [38, 26], [58, 26],
    [18, 50], [38, 50], [58, 50],
    [18, 74], [38, 74], [58, 74],
  ];
  return positions
    .slice(0, rank)
    .map(([x, y], i) => {
      const bodyColor = i % 4 === 3 ? "#d62e2e" : "#3f8b34";
      return `
        <rect x="${x - 3.8}" y="${y - 10}" width="7.6" height="20" rx="3.8" fill="${bodyColor}" stroke="#2d6a26" stroke-width="0.7"/>
        <line x1="${x}" y1="${y - 8}" x2="${x}" y2="${y + 8}" stroke="#f4f4f4" stroke-opacity="0.75" stroke-width="0.8"/>
        <circle cx="${x}" cy="${y - 6.5}" r="1.2" fill="${i % 2 === 0 ? "#d62e2e" : "#f5f5f5"}"/>
        <circle cx="${x}" cy="${y + 6.5}" r="1.2" fill="${i % 2 === 0 ? "#d62e2e" : "#f5f5f5"}"/>
      `;
    })
    .join("");
}

/** 胡牌结算时：胡的那张前置，其余手牌在后；自摸从手牌里去掉一张展示，点炮则手牌不含胡牌 */
function getHandTilesForDisplay(playerIdx) {
  const hand = state.players[playerIdx].hand;
  const wp = state.winPresentation;
  if (!state.gameOver || !wp || wp.winner !== playerIdx || !wp.tile) {
    return { pairs: hand.map((t, i) => ({ tile: t, originalIndex: i })), winTile: null };
  }
  const winTile = wp.tile;
  let removeAt = null;
  if (wp.removeIndex != null && hand[wp.removeIndex] === winTile) {
    removeAt = wp.removeIndex;
  } else {
    removeAt = hand.indexOf(winTile);
  }
  if (removeAt >= 0) {
    const pairs = [];
    for (let i = 0; i < hand.length; i += 1) {
      if (i === removeAt) continue;
      pairs.push({ tile: hand[i], originalIndex: i });
    }
    return { pairs, winTile };
  }
  return { pairs: hand.map((t, i) => ({ tile: t, originalIndex: i })), winTile };
}

function renderPlayerHands() {
  el.selfTiles.innerHTML = "";
  const { pairs, winTile } = getHandTilesForDisplay(0);
  if (winTile) {
    el.selfTiles.appendChild(createTileNode(winTile, "winning-tile winning-self"));
  }
  pairs.forEach(({ tile, originalIndex: idx }) => {
    const node = createTileNode(tile);
    if (state.selectedSelfIndex === idx && state.turn === 0 && state.waitingUserDiscard) {
      node.classList.add("selected");
    }
    if (state.selfDrawIndex === idx && state.turn === 0 && state.waitingUserDiscard) {
      node.classList.add("drawn-tile");
    }
    if (!state.gameOver && state.turn === 0 && state.waitingUserDiscard) {
      node.addEventListener("click", () => onSelfTileClick(idx));
    }
    el.selfTiles.appendChild(node);
  });

  for (let p = 1; p <= 3; p += 1) {
    const container = document.querySelector(`.tiles[data-player="${p}"]`);
    container.innerHTML = "";
    const count = state.players[p].hand.length;
    if (state.revealAllHands) {
      const disp = getHandTilesForDisplay(p);
      if (disp.winTile) {
        const seatCls =
          p === 1 ? "winning-left" : p === 2 ? "winning-top" : p === 3 ? "winning-right" : "";
        container.appendChild(createTileNode(disp.winTile, `winning-tile ${seatCls}`.trim()));
      }
      disp.pairs.forEach(({ tile }) => {
        container.appendChild(createTileNode(tile));
      });
      continue;
    }
    const visibleCount = p === 2 ? Math.min(count, 14) : Math.min(count, 8);
    for (let i = 0; i < visibleCount; i += 1) {
      container.appendChild(createTileNode(null, "back"));
    }
    if (count > visibleCount) {
      const badge = document.createElement("div");
      badge.className = "tile-count-badge";
      badge.textContent = `x${count}`;
      container.appendChild(badge);
    }
  }
}

function renderMelds() {
  for (let p = 0; p < 4; p += 1) {
    const container = document.querySelector(`.melds[data-player="${p}"]`);
    container.innerHTML = "";
    for (const meld of state.players[p].melds) {
      const wrap = document.createElement("div");
      wrap.className = "meld";
      meld.tiles.forEach((tile) => wrap.appendChild(createTileNode(tile)));
      container.appendChild(wrap);
    }
  }
}

function renderDiscardPool() {
  for (let p = 0; p < 4; p += 1) {
    const lane = el.discardLanes[p];
    lane.innerHTML = "";
    const discards = state.players[p].discards;
    for (let i = 0; i < discards.length; i += 1) {
      if (state.unsettledDiscard && state.unsettledDiscard.from === p && state.unsettledDiscard.index === i) {
        continue;
      }
      const t = discards[i];
      const node = createTileNode(t, "discard");
      node.classList.add("discard-node");
      if (i === discards.length - 1) {
        node.classList.add("discard-enter", `discard-from-${p}`);
      }
      lane.appendChild(node);
    }
  }
}

function renderFloatingDiscard() {
  const holder = el.floatingDiscard;
  holder.innerHTML = "";
  holder.className = "floating-discard-holder hidden";
  if (!state.unsettledDiscard) return;
  const node = createTileNode(state.unsettledDiscard.tile, "floating-discard");
  holder.appendChild(node);
  holder.classList.remove("hidden");
  holder.classList.add(`from-${state.unsettledDiscard.from}`);
}

function clearOpButtons() {
  el.opButtons.innerHTML = "";
}

function setOpButtons(buttons) {
  clearOpButtons();
  buttons.forEach(({ text, onClick }) => {
    const btn = document.createElement("button");
    btn.textContent = text;
    btn.addEventListener("click", onClick);
    el.opButtons.appendChild(btn);
  });
}

function onSelfTileClick(index) {
  if (state.userAutoPlayMode === "on") return;
  if (state.selectedSelfIndex === index) {
    userDiscard(index);
    return;
  }
  state.selectedSelfIndex = index;
  state.prompt = `已选中 ${tileText(state.players[0].hand[index])}，再次点击可打出。`;
  render();
}

function userDiscard(index) {
  if (state.gameOver || state.turn !== 0 || !state.waitingUserDiscard) return;
  const tiles = el.selfTiles.querySelectorAll(".tile");
  if (tiles[index]) tiles[index].classList.add("play-out");
  const hand = state.players[0].hand;
  setTimeout(() => {
    const [tile] = hand.splice(index, 1);
    sortTiles(hand);
    state.players[0].discards.push(tile);
    state.unsettledDiscard = { from: 0, index: state.players[0].discards.length - 1, tile };
    state.waitingUserDiscard = false;
    state.selectedSelfIndex = null;
    state.selfDrawIndex = null;
    state.lastDiscard = { tile, from: 0 };
    state.prompt = `你打出 ${tileText(tile)}。`;
    playSfx("discard");
    render();
    processAfterDiscard(0, tile);
  }, 90);
}

function userDraw() {
  if (state.gameOver || state.turn !== 0 || state.waitingUserDiscard) return;
  state.prevUserTenpaiWaitCount = countWinningWaits(
    state.players[0].hand.slice(),
    state.players[0].melds.length,
  ).length;
  const tile = userDrawFromWall();
  if (!tile) return;
  state.waitingUserDiscard = true;
  state.selectedSelfIndex = null;
  state.prompt = `你摸到 ${tileText(tile)}，请选择要打出的牌。`;
  render();
  maybeShowSelfTurnOps();
}

function startTurn(playerIdx) {
  if (state.gameOver) return;
  state.turn = playerIdx;
  clearOpButtons();

  if (playerIdx === 0) {
    state.prevUserTenpaiWaitCount = countWinningWaits(
      state.players[0].hand.slice(),
      state.players[0].melds.length,
    ).length;
    const tile = userDrawFromWall();
    if (!tile) return;
    state.prompt = state.userAutoPlayMode === "on"
      ? `轮到你，自动摸到 ${tileText(tile)}（托管中）。`
      : `轮到你，自动摸到 ${tileText(tile)}，请选择要打出的牌。`;
    state.waitingUserDiscard = true;
    state.selectedSelfIndex = null;
    render();
    maybeShowSelfTurnOps();
    if (state.userAutoPlayMode === "on" && !state.gameOver) {
      scheduleUserAutoDiscard();
    }
    return;
  }

  state.prompt = `${PLAYER_NAMES[playerIdx]}正在摸牌...`;
  render();
  setTimeout(() => aiTurn(playerIdx), 450);
}

function aiTurn(playerIdx) {
  if (state.gameOver) return;
  const draw = drawFromWall(playerIdx);
  if (!draw) return;
  render();

  const hand = state.players[playerIdx].hand;
  if (isWinningHand(hand, state.players[playerIdx].melds.length)) {
    const removeIdx = hand.indexOf(draw);
    endGame(`${PLAYER_NAMES[playerIdx]}自摸胡牌。`, {
      type: "zimo",
      winner: playerIdx,
      winTile: draw,
      winTileRemoveIndex: removeIdx >= 0 ? removeIdx : undefined,
    });
    return;
  }

  aiDiscardAfterDelay(playerIdx);
}

function aiDiscardAfterDelay(playerIdx) {
  setTimeout(() => {
    if (state.gameOver) return;
    const hand = state.players[playerIdx].hand;
    if (!hand || hand.length === 0) return;
    const discardIdx = chooseAiDiscardIndex(hand, state.players[playerIdx].melds.length);
    const [tile] = hand.splice(discardIdx, 1);
    state.players[playerIdx].discards.push(tile);
    state.unsettledDiscard = { from: playerIdx, index: state.players[playerIdx].discards.length - 1, tile };
    state.lastDiscard = { tile, from: playerIdx };
    state.prompt = `${PLAYER_NAMES[playerIdx]}打出 ${tileText(tile)}。`;
    playSfx("discard");
    render();
    processAfterDiscard(playerIdx, tile);
  }, AI_DISCARD_DELAY_MS);
}

function evaluateDiscardCandidates(hand, openMeldCount = 0) {
  const candidates = [];
  for (let i = 0; i < hand.length; i += 1) {
    const keepValue = evaluateKeepValue(hand, i);
    const leftHand = hand.slice();
    leftHand.splice(i, 1);
    const waits = countWinningWaits(leftHand, openMeldCount);
    candidates.push({
      idx: i,
      keepValue,
      waitCount: waits.length,
      isTing: waits.length > 0,
      order: tileOrder(hand[i]),
    });
  }
  return candidates;
}

function chooseAiDiscardIndex(hand, openMeldCount = 0) {
  const candidates = evaluateDiscardCandidates(hand, openMeldCount);

  // 优先保听：如果有能维持听牌的打牌方案，就不破听。
  const tingCandidates = candidates.filter((c) => c.isTing);
  if (tingCandidates.length > 0) {
    tingCandidates.sort((a, b) => {
      if (b.waitCount !== a.waitCount) return b.waitCount - a.waitCount;
      if (a.keepValue !== b.keepValue) return a.keepValue - b.keepValue;
      return b.order - a.order;
    });
    return tingCandidates[0].idx;
  }

  // 未听牌时按基础牌效率打孤张/废张。
  candidates.sort((a, b) => {
    if (a.keepValue !== b.keepValue) return a.keepValue - b.keepValue;
    return b.order - a.order;
  });
  return candidates[0].idx;
}

function chooseUserAutoDiscardIndex(hand, openMeldCount, prevTenpaiWaitFloor) {
  const candidates = evaluateDiscardCandidates(hand, openMeldCount);
  const tingCandidates = candidates.filter((c) => c.isTing);
  if (tingCandidates.length > 0) {
    let pool = tingCandidates;
    if (prevTenpaiWaitFloor != null && prevTenpaiWaitFloor > 0) {
      const guarded = tingCandidates.filter((c) => c.waitCount >= prevTenpaiWaitFloor);
      if (guarded.length > 0) pool = guarded;
    }
    pool.sort((a, b) => {
      if (b.waitCount !== a.waitCount) return b.waitCount - a.waitCount;
      if (a.keepValue !== b.keepValue) return a.keepValue - b.keepValue;
      return b.order - a.order;
    });
    return pool[0].idx;
  }
  candidates.sort((a, b) => {
    if (a.keepValue !== b.keepValue) return a.keepValue - b.keepValue;
    return b.order - a.order;
  });
  return candidates[0].idx;
}

function scheduleUserAutoDiscard() {
  if (state.userAutoPlayMode !== "on") return;
  if (state.gameOver || state.turn !== 0 || !state.waitingUserDiscard) return;
  setTimeout(() => {
    if (state.userAutoPlayMode !== "on") return;
    if (state.gameOver || state.turn !== 0 || !state.waitingUserDiscard) return;
    const hand = state.players[0].hand;
    const idx = chooseUserAutoDiscardIndex(
      hand,
      state.players[0].melds.length,
      state.prevUserTenpaiWaitCount,
    );
    userDiscard(idx);
  }, AI_DISCARD_DELAY_MS);
}

function evaluateKeepValue(hand, idx) {
  const tile = hand[idx];
  const same = hand.filter((t) => t === tile).length;
  let value = same * 3;
  if (tile.length === 2) {
    const n = Number(tile[0]);
    const suit = tile[1];
    const has = (x) => hand.includes(`${x}${suit}`);
    if (has(n - 1)) value += 2;
    if (has(n + 1)) value += 2;
    if (has(n - 2)) value += 1;
    if (has(n + 2)) value += 1;
    if (n === 1 || n === 9) value -= 1;
  } else {
    value -= 1;
  }
  return value;
}

function countWinningWaits(tiles13, openMeldCount = 0) {
  const waits = new Set();
  for (const t of allTileTypes()) {
    const test = [...tiles13, t];
    if (isWinningHand(test, openMeldCount)) waits.add(t);
  }
  return Array.from(waits);
}

let _allTileTypesCache = null;
function allTileTypes() {
  if (_allTileTypesCache) return _allTileTypesCache;
  const all = [];
  for (const suit of SUITS) {
    for (let n = 1; n <= 9; n += 1) all.push(`${n}${suit}`);
  }
  for (const h of HONORS) all.push(h);
  _allTileTypesCache = all;
  return all;
}

function processAfterDiscard(from, tile) {
  if (state.gameOver) return;
  const claim = findClaim(from, tile);
  if (!claim) {
    startTurn(nextPlayer(from));
    return;
  }

  if (claim.player === 0) {
    showUserClaimOptions(claim);
    return;
  }

  executeClaim(claim);
}

function findClaim(from, tile) {
  const huCandidates = [];
  for (let step = 1; step <= 3; step += 1) {
    const p = (from + 4 - step) % 4;
    const hand = [...state.players[p].hand, tile];
    if (isWinningHand(hand, state.players[p].melds.length)) huCandidates.push(p);
  }
  if (huCandidates.length > 0) return { type: "hu", player: huCandidates[0], from, tile };

  // 玩家可选动作聚合：上家出牌时，允许“吃/碰/杠”同时展示（若都可行）
  if (from !== 0) {
    const userHand = state.players[0].hand;
    const userCnt = userHand.filter((t) => t === tile).length;
    const userChiOptions = from === 1 ? getChiOptions(userHand, tile) : [];
    if (userCnt >= 2 || userChiOptions.length > 0) {
      return {
        type: "choice",
        player: 0,
        from,
        tile,
        canPeng: userCnt >= 2,
        canGang: userCnt >= 3,
        chiOptions: userChiOptions,
      };
    }
  }

  // 其他 AI 的碰/杠判定
  for (let step = 1; step <= 3; step += 1) {
    const p = (from + 4 - step) % 4;
    if (p === 0) continue;
    const hand = state.players[p].hand;
    const cnt = hand.filter((t) => t === tile).length;
    if (cnt >= 3) return { type: "gang", player: p, from, tile };
    if (cnt >= 2) return { type: "peng", player: p, from, tile };
  }
  return null;
}

function showUserClaimOptions(claim) {
  if (state.userAutoPlayMode === "on") {
    if (claim.type === "hu") {
      executeClaim(claim);
      return;
    }
    state.pendingAction = null;
    state.prompt = `托管中：放弃 ${claim.type}，继续等待。`;
    render();
    startTurn(nextPlayer(claim.from));
    return;
  }
  state.pendingAction = claim;
  const buttons = [];

  if (claim.type === "hu") {
    buttons.push({ text: "胡", onClick: () => executeClaim(claim) });
  }
  if (claim.type === "gang") {
    buttons.push({ text: "杠", onClick: () => executeClaim(claim) });
  }
  if (claim.type === "peng") {
    buttons.push({ text: "碰", onClick: () => executeClaim(claim) });
  }
  if (claim.type === "choice") {
    if (claim.canGang) {
      buttons.push({ text: "杠", onClick: () => executeClaim({ ...claim, type: "gang" }) });
    }
    if (claim.canPeng) {
      buttons.push({ text: "碰", onClick: () => executeClaim({ ...claim, type: "peng" }) });
    }
    (claim.chiOptions || []).forEach((opt) => {
      buttons.push({
        text: `吃（${opt.sequence.map(tileText).join("")}）`,
        onClick: () => executeClaim({ ...claim, type: "chi", selectedChi: opt }),
      });
    });
  }
  if (claim.type === "chi") {
    claim.chiOptions.forEach((opt) => {
      buttons.push({
        text: `吃（${opt.sequence.map(tileText).join("")}）`,
        onClick: () => executeClaim({ ...claim, selectedChi: opt }),
      });
    });
  }
  buttons.push({
    text: "过",
    onClick: () => {
      state.pendingAction = null;
      clearOpButtons();
      state.prompt = "你选择过牌。";
      render();
      startTurn(nextPlayer(claim.from));
    },
  });

  state.prompt = `你可对 ${tileText(claim.tile)} 操作。`;
  setOpButtons(buttons);
}

function executeClaim(claim) {
  if (state.gameOver) return;
  state.pendingAction = null;
  clearOpButtons();

  const player = state.players[claim.player];
  const fromPlayer = state.players[claim.from];
  const discarded = fromPlayer.discards.pop();
  if (
    state.unsettledDiscard &&
    state.unsettledDiscard.from === claim.from &&
    state.unsettledDiscard.index === fromPlayer.discards.length
  ) {
    state.unsettledDiscard = null;
  }
  if (discarded !== claim.tile) {
    fromPlayer.discards.push(discarded);
    startTurn(nextPlayer(claim.from));
    return;
  }

  if (claim.type === "hu") {
    playSfx("hu");
    endGame(`${PLAYER_NAMES[claim.player]}胡牌（点炮胡，${PLAYER_NAMES[claim.from]}点炮）。`, {
      type: "dianpao",
      winner: claim.player,
      loser: claim.from,
      winTile: claim.tile,
    });
    return;
  }

  if (claim.type === "peng") {
    playSfx("peng");
    removeTiles(player.hand, [claim.tile, claim.tile]);
    player.melds.push({ type: "peng", tiles: [claim.tile, claim.tile, claim.tile] });
    state.turn = claim.player;
    state.prompt = `${PLAYER_NAMES[claim.player]}碰 ${tileText(claim.tile)}。`;
    render();
    afterClaimNeedDiscard(claim.player);
    return;
  }

  if (claim.type === "gang") {
    playSfx("gang");
    removeTiles(player.hand, [claim.tile, claim.tile, claim.tile]);
    player.melds.push({ type: "gang", tiles: [claim.tile, claim.tile, claim.tile, claim.tile] });
    state.turn = claim.player;
    state.prompt = `${PLAYER_NAMES[claim.player]}杠 ${tileText(claim.tile)}。`;
    render();
    if (claim.player === 0) {
      state.prevUserTenpaiWaitCount = countWinningWaits(
        state.players[0].hand.slice(),
        state.players[0].melds.length,
      ).length;
    }
    const draw = claim.player === 0 ? userDrawFromWall() : drawFromWall(claim.player);
    if (!draw) return;
    if (claim.player === 0) {
      state.waitingUserDiscard = true;
      state.prompt = `你杠后补牌 ${tileText(draw)}，请选择打牌。`;
      render();
      maybeShowSelfTurnOps();
    } else {
      render();
      setTimeout(() => afterClaimNeedDiscard(claim.player), AI_DISCARD_DELAY_MS);
    }
    return;
  }

  if (claim.type === "chi") {
    playSfx("chi");
    const choice = claim.selectedChi || claim.chiOptions[0];
    removeTiles(player.hand, choice.need);
    player.melds.push({ type: "chi", tiles: [...choice.sequence] });
    state.turn = claim.player;
    state.prompt = `${PLAYER_NAMES[claim.player]}吃 ${choice.sequence.map(tileText).join("")}。`;
    render();
    afterClaimNeedDiscard(claim.player);
  }
}

function afterClaimNeedDiscard(playerIdx) {
  if (state.gameOver) return;
  if (playerIdx === 0) {
    state.waitingUserDiscard = true;
    state.selectedSelfIndex = null;
    state.selfDrawIndex = null;
    state.prevUserTenpaiWaitCount = countWinningWaits(
      state.players[0].hand.slice(),
      state.players[0].melds.length,
    ).length;
    state.prompt =
      state.userAutoPlayMode === "on" ? "托管中：自动选择要打出的牌。" : "你已吃/碰/杠，请打出一张牌。";
    render();
    if (state.userAutoPlayMode === "on") scheduleUserAutoDiscard();
    return;
  }
  aiDiscardAfterDelay(playerIdx);
}

function removeTiles(hand, needed) {
  needed.forEach((tile) => {
    const idx = hand.indexOf(tile);
    if (idx >= 0) hand.splice(idx, 1);
  });
  sortTiles(hand);
}

function getChiOptions(hand, tile) {
  if (tile.length !== 2) return [];
  const n = Number(tile[0]);
  const suit = tile[1];
  const exists = (x) => hand.includes(`${x}${suit}`);
  const options = [];

  if (n >= 3 && exists(n - 2) && exists(n - 1)) {
    options.push({
      need: [`${n - 2}${suit}`, `${n - 1}${suit}`],
      sequence: [`${n - 2}${suit}`, `${n - 1}${suit}`, tile],
    });
  }
  if (n >= 2 && n <= 8 && exists(n - 1) && exists(n + 1)) {
    options.push({
      need: [`${n - 1}${suit}`, `${n + 1}${suit}`],
      sequence: [`${n - 1}${suit}`, tile, `${n + 1}${suit}`],
    });
  }
  if (n <= 7 && exists(n + 1) && exists(n + 2)) {
    options.push({
      need: [`${n + 1}${suit}`, `${n + 2}${suit}`],
      sequence: [tile, `${n + 1}${suit}`, `${n + 2}${suit}`],
    });
  }
  return options;
}

function getUserSelfDrawWinTile() {
  const hand = state.players[0].hand;
  if (state.selfDrawIndex != null && hand[state.selfDrawIndex]) return hand[state.selfDrawIndex];
  return hand.length > 0 ? hand[hand.length - 1] : null;
}

function getSelfGangOptions() {
  const player = state.players[0];
  const hand = player.hand;
  const counts = new Map();
  hand.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
  const options = [];

  // 暗杠：手里四张相同
  for (const [tile, cnt] of counts.entries()) {
    if (cnt >= 4) {
      options.push({ kind: "an", tile });
    }
  }

  // 补杠：已有碰，手里再摸到第4张
  player.melds.forEach((m, idx) => {
    if (m.type !== "peng") return;
    const tile = m.tiles[0];
    if (hand.includes(tile)) {
      options.push({ kind: "bu", tile, meldIndex: idx });
    }
  });

  return options;
}

function executeSelfGang(option) {
  if (state.gameOver || state.turn !== 0 || !state.waitingUserDiscard) return;
  const player = state.players[0];
  const hand = player.hand;
  const tile = option.tile;
  if (!tile) return;

  if (option.kind === "an") {
    if (hand.filter((t) => t === tile).length < 4) return;
    removeTiles(hand, [tile, tile, tile, tile]);
    player.melds.push({ type: "gang", tiles: [tile, tile, tile, tile] });
    state.prompt = `你暗杠 ${tileText(tile)}。`;
  } else if (option.kind === "bu") {
    if (!hand.includes(tile)) return;
    const m = player.melds[option.meldIndex];
    if (!m || m.type !== "peng") return;
    removeTiles(hand, [tile]);
    m.type = "gang";
    m.tiles = [tile, tile, tile, tile];
    state.prompt = `你补杠 ${tileText(tile)}。`;
  } else {
    return;
  }

  playSfx("gang");
  state.selectedSelfIndex = null;
  state.waitingUserDiscard = false;
  state.selfDrawIndex = null;
  render();

  state.prevUserTenpaiWaitCount = countWinningWaits(
    state.players[0].hand.slice(),
    state.players[0].melds.length,
  ).length;
  const draw = userDrawFromWall();
  if (!draw) return;
  state.waitingUserDiscard = true;
  state.prompt = `你杠后补牌 ${tileText(draw)}，请选择打牌。`;
  render();
  maybeShowSelfTurnOps();
  if (state.userAutoPlayMode === "on") scheduleUserAutoDiscard();
}

function maybeShowSelfTurnOps() {
  if (state.gameOver || state.turn !== 0 || !state.waitingUserDiscard) return;
  const hand = state.players[0].hand;
  const buttons = [];
  const canHu = isWinningHand(hand, state.players[0].melds.length);
  const gangOptions = getSelfGangOptions();

  if (canHu) {
    if (state.userAutoPlayMode === "on") {
      playSfx("hu");
      endGame("你自摸胡牌（托管）。", { type: "zimo", winner: 0, winTile: getUserSelfDrawWinTile() });
      return;
    }
    buttons.push({
      text: "自摸胡",
      onClick: () => {
        playSfx("hu");
        endGame("你自摸胡牌，恭喜！", { type: "zimo", winner: 0, winTile: getUserSelfDrawWinTile() });
      },
    });
  }

  // 托管：可补杠时自动补杠（不自动暗杠，避免乱改听口）
  if (state.userAutoPlayMode === "on" && !canHu) {
    const buGangs = gangOptions.filter((o) => o.kind === "bu");
    if (buGangs.length > 0) {
      setTimeout(() => executeSelfGang(buGangs[0]), 0);
      return;
    }
  }

  gangOptions.forEach((opt) => {
    const label = opt.kind === "an" ? `暗杠（${tileText(opt.tile)}）` : `补杠（${tileText(opt.tile)}）`;
    buttons.push({
      text: label,
      onClick: () => executeSelfGang(opt),
    });
  });

  if (buttons.length > 0) {
    setOpButtons(buttons);
  } else if (!state.pendingAction) {
    clearOpButtons();
  }
}

function applyScoreEvent(scoreEvent) {
  if (!scoreEvent) return "";
  if (scoreEvent.type === "zimo") {
    const winner = scoreEvent.winner;
    let gain = 0;
    for (let p = 0; p < 4; p += 1) {
      if (p === winner) continue;
      state.scores[p] -= 10;
      gain += 10;
    }
    state.scores[winner] += gain;
    return ` 自摸结算：${PLAYER_NAMES[winner]} +${gain}，其余各 -10。`;
  }
  if (scoreEvent.type === "dianpao") {
    const winner = scoreEvent.winner;
    const loser = scoreEvent.loser;
    state.scores[winner] += 20;
    state.scores[loser] -= 20;
    return ` 点炮结算：${PLAYER_NAMES[winner]} +20，${PLAYER_NAMES[loser]} -20。`;
  }
  return "";
}

function endGame(msg, scoreEvent = null) {
  const scoreText = applyScoreEvent(scoreEvent);
  if (scoreEvent && scoreEvent.winner != null) {
    state.dealer = scoreEvent.winner;
  }
  state.revealAllHands = /胡牌/.test(msg) || Boolean(scoreEvent);
  const savedSelfDrawIndex = state.selfDrawIndex;
  state.winPresentation = null;
  if (scoreEvent && scoreEvent.winTile != null && scoreEvent.winner != null) {
    let removeIndex = scoreEvent.winTileRemoveIndex;
    if (
      removeIndex == null &&
      scoreEvent.type === "zimo" &&
      scoreEvent.winner === 0 &&
      savedSelfDrawIndex != null
    ) {
      removeIndex = savedSelfDrawIndex;
    }
    state.winPresentation = {
      winner: scoreEvent.winner,
      tile: scoreEvent.winTile,
      removeIndex: removeIndex != null ? removeIndex : null,
    };
  }
  state.gameOver = true;
  state.waitingUserDiscard = false;
  state.selfDrawIndex = null;
  const outPlayer = state.scores.findIndex((s) => s <= 0);
  if (outPlayer >= 0) {
    state.matchOver = true;
    state.prompt = `${msg}${scoreText} ${PLAYER_NAMES[outPlayer]}积分归零，整场结束。`;
    state.result = {
      visible: true,
      title: "整场结束",
      desc: `${msg}${scoreText} ${PLAYER_NAMES[outPlayer]}积分归零。`,
    };
  } else {
    state.matchOver = false;
    state.prompt = `${msg}${scoreText}`;
    state.result = {
      visible: true,
      title: "本局结束",
      desc: `${msg}${scoreText}`,
    };
  }
  clearOpButtons();
  render();
}

function tileToIndex(tile) {
  return tileOrder(tile);
}

function isWinningHand(tiles, openMeldCount = 0) {
  const needTiles = (4 - openMeldCount) * 3 + 2;
  if (tiles.length !== needTiles) return false;

  const counts = Array(34).fill(0);
  for (const t of tiles) counts[tileToIndex(t)] += 1;

  for (let i = 0; i < 34; i += 1) {
    if (counts[i] < 2) continue;
    counts[i] -= 2;
    if (canSplitToMelds(counts)) {
      counts[i] += 2;
      return true;
    }
    counts[i] += 2;
  }
  return false;
}

function canSplitToMelds(counts) {
  const first = counts.findIndex((c) => c > 0);
  if (first === -1) return true;

  if (counts[first] >= 3) {
    counts[first] -= 3;
    if (canSplitToMelds(counts)) {
      counts[first] += 3;
      return true;
    }
    counts[first] += 3;
  }

  if (first < 27) {
    const pos = first % 9;
    if (pos <= 6 && counts[first + 1] > 0 && counts[first + 2] > 0) {
      counts[first] -= 1;
      counts[first + 1] -= 1;
      counts[first + 2] -= 1;
      if (canSplitToMelds(counts)) {
        counts[first] += 1;
        counts[first + 1] += 1;
        counts[first + 2] += 1;
        return true;
      }
      counts[first] += 1;
      counts[first + 1] += 1;
      counts[first + 2] += 1;
    }
  }

  return false;
}

function applyTheme(tileSet, uiTheme) {
  state.tileSet = tileSet;
  document.body.classList.remove("theme-regular", "theme-black", "theme-paper", "theme-contrast");
  document.body.classList.add(uiTheme);
  if (el.themeBar) {
    const themeButtons = el.themeBar.querySelectorAll(".theme-btn");
    themeButtons.forEach((btn) => {
      const active = btn.dataset.tileSet === tileSet && btn.dataset.uiTheme === uiTheme;
      btn.classList.toggle("active", active);
    });
  }
  render();
}

el.newGameBtn.addEventListener("click", startGame);
el.resultBtn.addEventListener("click", startGame);
el.drawBtn.addEventListener("click", userDraw);
if (el.autoPlayBtn) {
  el.autoPlayBtn.addEventListener("click", () => {
    if (state.userAutoPlayMode === "off") {
      state.userAutoPlayMode = "on";
      state.prompt = "已开始托管。";
    } else if (state.userAutoPlayMode === "on") {
      state.userAutoPlayMode = "paused";
      if (state.turn === 0 && state.waitingUserDiscard) {
        const hand = state.players[0].hand;
        if (hand.length > 0) {
          const fallback = hand.length - 1;
          state.selectedSelfIndex = state.selfDrawIndex != null ? state.selfDrawIndex : fallback;
          state.prompt = `托管已暂停，已为你选中 ${tileText(hand[state.selectedSelfIndex])}。`;
        } else {
          state.prompt = "托管已暂停。";
        }
      } else {
        state.prompt = "托管已暂停。";
      }
    } else {
      state.userAutoPlayMode = "on";
      state.prompt = "托管已继续。";
    }
    render();
    if (state.userAutoPlayMode === "on") scheduleUserAutoDiscard();
  });
}
if (el.soundBtn) {
  // 初始化读取一次
  state.soundOn = loadSoundOn();
  el.soundBtn.addEventListener("click", () => {
    state.soundOn = !state.soundOn;
    persistSoundOn(state.soundOn);
    state.prompt = state.soundOn ? "音效已开启。" : "音效已关闭。";
    render();
    // 开启时给个轻提示音（需要用户手势，正好满足条件）
    if (state.soundOn) playSfx("discard");
  });
}
if (el.themeBar) {
  el.themeBar.addEventListener("click", (evt) => {
    const btn = evt.target.closest(".theme-btn");
    if (!btn) return;
    applyTheme(btn.dataset.tileSet, btn.dataset.uiTheme);
  });
}
