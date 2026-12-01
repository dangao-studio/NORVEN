/* 諾文小鎮：體素房間
 * 每個房間用 0.1 公尺的小方塊真的堆出來：地板、牆、家具、擺設。
 * 每顆方塊依旁邊有沒有東西決定明暗（角落陰影），再加一點隨機深淺。
 * 家具的座位位置沿用 town3d 的 furn()，這裡只負責「長什麼樣子」。
 */
(function () {
  "use strict";
  const N = window.NOVUM = window.NOVUM || {};
  const V = 0.1;

  /* ── 方塊格子 ── */
  function Grid() { this.m = new Map(); }
  const K = (x, y, z) => ((x + 512) * 1024 + (y + 512)) * 1024 + (z + 512);
  Grid.prototype.set = function (x, y, z, c, f) { this.m.set(K(x, y, z), { x, y, z, c, f: f || 0 }); };
  Grid.prototype.has = function (x, y, z) { return this.m.has(K(x, y, z)); };
  Grid.prototype.get = function (x, y, z) { return this.m.get(K(x, y, z)); };
  const F_GLOW = 1, F_WIN = 2, F_NOAO = 4, F_WATER = 8, F_DECK = 16;   // 水面（不能走）、棧橋／木棧道（可以走上去）

  // 用公尺描述一個方塊範圍（x、z 為中心，y 為底），轉成格子
  function fill(G, x0, y0, z0, x1, y1, z1, c, f, pat) {
    const ix0 = Math.round(x0 / V), ix1 = Math.max(ix0 + 1, Math.round(x1 / V));
    const iy0 = Math.round(y0 / V), iy1 = Math.max(iy0 + 1, Math.round(y1 / V));
    const iz0 = Math.round(z0 / V), iz1 = Math.max(iz0 + 1, Math.round(z1 / V));
    for (let x = ix0; x < ix1; x++) for (let y = iy0; y < iy1; y++) for (let z = iz0; z < iz1; z++) {
      const cc = pat ? pat(x - ix0, y - iy0, z - iz0, ix1 - ix0, iy1 - iy0, iz1 - iz0) : c;
      if (cc != null) G.set(x, y, z, cc, f);
    }
  }

  /* ── 把一個家具的方塊放進房間（處理旋轉） ── */
  function placer(G, ox, oz, rotDeg, lights) {
    const a = ((rotDeg || 0) % 360 + 360) % 360, q = Math.round(a / 90) % 4;
    const tr = (x, z) => q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x];
    const B = (w, h, d, c, x, y, z, f, pat) => {
      x = x || 0; y = y || 0; z = z || 0;
      const [cx, cz] = tr(x, z), sw = q % 2 ? d : w, sd = q % 2 ? w : d;
      const wx = ox + cx, wz = oz + cz;
      let P = pat;
      if (pat && q) P = (i, j, k, ni, nj, nk) => { const r = q === 1 ? [nk - 1 - k, i] : q === 2 ? [ni - 1 - i, nk - 1 - k] : [k, ni - 1 - i]; return pat(r[0], j, r[1], q % 2 ? nk : ni, nj, q % 2 ? ni : nk); };
      fill(G, wx - sw / 2, y, wz - sd / 2, wx + sw / 2, y + h, wz + sd / 2, c, f, P);
    };
    B.light = (x, y, z, color, power) => { const [cx, cz] = tr(x, z); lights.push({ x: ox + cx, y, z: oz + cz, color, power: power || 1 }); };
    B.paint = (w, d, c, x, z, pat, f) => {   // 畫在地板那一層（地毯、法陣、水面）
      const [cx, cz] = tr(x || 0, z || 0), sw = q % 2 ? d : w, sd = q % 2 ? w : d;
      fill(G, ox + cx - sw / 2, -V, oz + cz - sd / 2, ox + cx + sw / 2, 0, oz + cz + sd / 2, c, F_NOAO | (f || 0), pat);
    };
    return B;
  }
  const pick = (arr, i) => arr[((i % arr.length) + arr.length) % arr.length];
  const hashI = (a, b, c) => { let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ── 常用的小零件 ── */
  const BOOKS = [0xB8423A, 0x3E6E8E, 0xD8A740, 0x5E8A58, 0x8E5E9A, 0xE8E0CC, 0x6E4A30];
  function books(B, x0, x1, y, z, d, seed, pal) {
    let x = x0, i = seed || 0;
    while (x < x1 - 0.05) { const h = 0.2 + ((i * 7) % 3) * 0.05; B(0.1, h, d, pick(pal || BOOKS, i * 3 + 1), x + 0.05, y, z); x += 0.1; if ((i * 5) % 7 === 3) x += 0.1; i++; }
  }
  // 椅子（v3.31）：座面頂端 0.45（town3d 用 topAt 量座位高度）；照房間風格：E 西式橫條靠背、C 明式官帽椅、J 細木條椅、Y 金屬管椅
  let CUR_ST = "E";
  function chairV(B, x, z, fx, fz, c) {
    const st = CUR_ST;
    const wood = st === "C" ? 0x5A2E22 : st === "J" ? 0xC4A27A : st === "Y" ? 0x8A8E96 : 0x6B4A30, seat = st === "Y" ? 0x2A2E36 : st === "C" ? 0x6A3426 : c;
    // 沿著靠背方向放東西：u 是靠背橫向的位置，b 是往後多少（0.2 = 靠背那一排）
    const at = (u, b) => fx ? [x - fx * b, z + u] : [x + u, z - fz * b];
    const P = (w, h, u, y, b, cc, f) => { const [px, pz] = at(u, b); B(fx ? 0.1 : w, h, fx ? w : 0.1, cc, px, y, pz, f || 0); };
    B(0.5, 0.1, 0.5, seat, x, 0.35, z, 0, (i, j, k, ni, nj, nk) => (st === "E" || st === "C") && (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(seat, 0x000000, 0.15) : seat);
    for (const u of [-0.2, 0.2]) for (const b of [-0.2, 0.2]) { const [px, pz] = at(u, b); B(0.1, 0.35, 0.1, st === "Y" ? 0x5A5E66 : mix(wood, 0x000000, 0.1), px, 0, pz); }
    if (st === "C") {   // 明式官帽椅：後柱高出、搭腦兩頭出頭、中間一片靠背板、扶手
      for (const u of [-0.2, 0.2]) P(0.1, 0.6, u, 0.45, 0.2, wood);
      P(0.7, 0.1, 0, 1.05, 0.2, wood); P(0.2, 0.5, 0, 0.5, 0.22, mix(wood, 0xFFFFFF, 0.08));
      for (const u of [-0.2, 0.2]) { P(0.1, 0.2, u, 0.45, -0.2, wood); for (let b = -0.2; b <= 0.21; b += 0.1) P(0.1, 0.1, u, 0.65, b, wood); }
      P(0.4, 0.1, 0, 0.1, -0.2, wood);   // 腳踏棖
    } else if (st === "J") {   // 細木條：三根細直條＋上橫木
      for (const u of [-0.2, 0.2]) P(0.1, 0.45, u, 0.45, 0.2, wood);
      for (const u of [-0.1, 0, 0.1]) P(0.1, 0.3, u, 0.5, 0.2, mix(wood, 0xFFFFFF, 0.1));
      P(0.5, 0.1, 0, 0.8, 0.2, wood);
    } else if (st === "Y") {   // 金屬管椅：一體的靠背框，上緣一條亮光
      for (const u of [-0.2, 0.2]) P(0.1, 0.45, u, 0.45, 0.2, 0xB8BCC4);
      P(0.5, 0.3, 0, 0.5, 0.22, 0x2A2E36); P(0.5, 0.1, 0, 0.85, 0.2, 0x4AE8FF, F_GLOW);
    } else {   // 西式：兩根後柱、上橫木、兩條直條
      for (const u of [-0.2, 0.2]) P(0.1, 0.55, u, 0.45, 0.2, wood);
      P(0.5, 0.1, 0, 0.9, 0.2, wood); for (const u of [-0.07, 0.07]) P(0.1, 0.35, u, 0.55, 0.2, mix(wood, 0xFFFFFF, 0.08));
    }
  }
  // 桌面抬高：原本 0.6 的桌面改成 0.75（lim 以上的零件一起往上移，桌腳拉長），椅子不受影響
  function lift(B, lim, dy) {
    const L = (w, h, d, c, x, y, z, f, pat) => {
      y = y || 0;
      if (y >= lim - 0.001) return B(w, h, d, c, x, y + dy, z, f, pat);
      if (y < 0.001 && Math.abs(h - lim) < 0.001) return B(w, h + dy, d, c, x, y, z, f, pat);
      return B(w, h, d, c, x, y, z, f, pat);
    };
    L.light = (x, y, z, col, pw) => B.light(x, y >= lim ? y + dy : y, z, col, pw);
    L.paint = B.paint;
    return L;
  }
  function candleV(B, x, y, z, tall) {
    B(0.1, tall || 0.2, 0.1, 0xF2EAD8, x, y, z); B(0.1, 0.1, 0.1, 0xFFC04A, x, y + (tall || 0.2), z, F_GLOW);
  }
  function leaves(B, x, y, z, r, seed) {
    for (let i = 0; i < 14; i++) { const a = hashI(seed, i, 1) * 6.28, d = hashI(seed, i, 2) * r; B(0.2, 0.2, 0.2, pick([0x5E9A4E, 0x4E8A44, 0x7AB05E], i), x + Math.cos(a) * d, y + hashI(seed, i, 3) * r * 1.2, z + Math.sin(a) * d); }
  }

  /* ── 家具 ── */
  // 櫃子的一層：一段書、一個小東西、再一段書……（瓶罐、盒子、小盆栽、相框、小擺飾）
  const KNICK = [0x8EE0C8, 0xE8A0B0, 0xF0D890, 0xC8A0E8, 0xE8E0D0, 0x9AC0E0];
  function trinket(B, x, y, z, k) {
    switch (k % 6) {
      case 0: B(0.1, 0.2, 0.1, pick(KNICK, k), x, y, z); B(0.1, 0.1, 0.1, 0xD8D0C0, x, y + 0.2, z); break;            // 瓶子
      case 1: B(0.2, 0.1, 0.2, pick([0xB8683E, 0x6A8AA8, 0xC8B090], k), x, y, z); B(0.1, 0.1, 0.1, pick(KNICK, k + 2), x, y + 0.1, z); break;   // 小盒子
      case 2: B(0.1, 0.1, 0.1, 0xB8683E, x, y, z); B(0.2, 0.1, 0.2, 0x5E9A4E, x, y + 0.1, z); B(0.1, 0.1, 0.1, 0x7AB05E, x, y + 0.2, z); break;   // 小盆栽
      case 3: B(0.2, 0.2, 0.1, 0x6A4630, x, y, z - 0.05); B(0.1, 0.1, 0.1, pick(KNICK, k + 1), x, y + 0.05, z); break;   // 小相框
      case 4: B(0.1, 0.1, 0.1, pick(KNICK, k + 3), x, y, z); B(0.1, 0.1, 0.1, pick(KNICK, k + 4), x, y + 0.1, z); break;   // 小擺飾
      default: B(0.2, 0.1, 0.2, 0xE8E0D0, x, y, z); B(0.1, 0.1, 0.1, 0x8A5E3E, x, y + 0.1, z);                          // 杯子
    }
  }
  // 書櫃的一層（v3.32 生活感）：書高低不齊、偶爾一本斜靠、一疊平放的書、留一點空隙、小擺飾
  function shelfRow(B, x0, x1, y, z, seed, pal, booksOnly) {
    let x = x0, i = seed || 0, lastUp = false;
    while (x < x1 - 0.05) {
      const r = hashI(i, seed, 4);
      if (!booksOnly && r < 0.2 && x < x1 - 0.2) { trinket(B, x + 0.1, y, z, i + seed); x += 0.25; lastUp = false; }
      else if (r < 0.32 && x < x1 - 0.25) {   // 一疊平放的書（兩三本，大小不一）
        const n = 2 + (i % 2); for (let k = 0; k < n; k++) B(0.2 + (k === 0 ? 0.1 : 0), 0.1, 0.2 - (k === n - 1 ? 0.05 : 0), pick(pal || BOOKS, i * 3 + k * 2), x + 0.12 + (k % 2) * 0.03, y + k * 0.1, z);
        x += 0.3; lastUp = false;
      } else if (r < 0.38 && lastUp && x < x1 - 0.15) {   // 斜靠在旁邊那本上：底下往外、上面往裡
        const c = pick(pal || BOOKS, i * 3 + 1); B(0.1, 0.1, 0.2, c, x + 0.05, y, z); B(0.1, 0.1, 0.2, c, x + 0.05, y + 0.1, z); B(0.1, 0.1, 0.2, c, x - 0.03, y + 0.2, z);
        x += 0.15; lastUp = false;
      } else if (r > 0.95) { x += 0.15; lastUp = false; }   // 空隙
      else { const h = 0.2 + ((i * 7) % 3) * 0.05 + (hashI(i, seed, 8) < 0.2 ? 0.05 : 0); B(0.1, h, 0.2 - (hashI(i, seed, 9) < 0.3 ? 0.05 : 0), pick(pal || BOOKS, i * 3 + 1), x + 0.05, y, z); x += 0.1; lastUp = true; if ((i * 5) % 7 === 3) x += 0.1; }
      i++;
    }
  }
  function shelfTop(B, x0, x1, y, z, seed) { for (let x = x0 + 0.05, k = 0; x < x1; x += 0.3, k++) if (hashI(k, seed, 6) < 0.7) trinket(B, x, y, z, k * 3 + seed); }
  /* ── 生活感（v3.32）：床上的小抱枕、掀開的被角、歪一點的枕頭、床尾的拖鞋；沙發扶手上搭一條毯子；
   * 書桌上攤開的書、馬克杯、筆。不放在座位和床中間（town3d 用 topAt 量坐、躺的高度） */
  function bedLife(B, c, sd, sheet) {
    // 枕頭前面一個小抱枕（顏色跟被子對比一點），有的床兩個
    const cu = pick([0xE8B860, 0xD88A8A, 0x8AB0C8, 0xB8D0A0, 0xC8A8D8], sd), cu2 = mix(cu, 0xFFFFFF, 0.3);
    B(0.2, 0.2, 0.1, cu, (sd % 2 ? -0.18 : 0.18), 0.4, -0.45, 0, (i, j) => (i + j) % 2 ? cu : cu2);
    if (sd % 3 === 0) B(0.2, 0.1, 0.2, cu2, (sd % 2 ? 0.12 : -0.12), 0.45, -0.42);
    const side = sd % 2 ? 1 : -1;   // 被子一角掀開，露出床單
    for (let i = 0; i < 3; i++) for (let k = 0; k <= i; k++) B(0.1, 0.1, 0.1, sheet || 0xF4F0E8, side * (0.4 - k * 0.1), 0.35, -0.25 + i * 0.1);
    B(0.3, 0.1, 0.2, mix(0xFFFFFF, c, 0.15), side * -0.2, 0.5, -0.6);   // 歪一點、疊上去的枕頭
    if (sd % 3 !== 2) { const sc = pick([0xE8A0A0, 0x9AB8D8, 0xD8C8A0, 0xB8A0D0], sd); B(0.1, 0.1, 0.2, sc, -0.15, 0, 1.05); B(0.1, 0.1, 0.2, sc, 0.0, 0, 1.1); }   // 拖鞋
  }
  function sofaLife(B, c, sd) {
    const t = pick([0xD8C8A0, 0x9AB8A8, 0xC88E8E, 0xA8A0C8], sd), t2 = mix(t, 0xFFFFFF, 0.25), side = sd % 2 ? 1 : -1;
    for (let k = 0; k < 6; k++) B(0.2, 0.1, 0.1, k % 2 ? t : t2, side * 0.85, 0.65, -0.3 + k * 0.1);   // 搭在扶手上的毯子
    for (let y = 0.25; y < 0.65; y += 0.1) for (let k = 0; k < 6; k++) B(0.1, 0.1, 0.1, k % 2 ? t : t2, side * 0.98, y, -0.3 + k * 0.1);
  }
  function deskLife(Bt, sd, y, own) {
    const pc = pick(BOOKS, sd);
    if (!own) {   // 攤開的書：兩頁白紙、中間書背，旁邊一支筆
      Bt(0.2, 0.1, 0.25, 0xF4F0E4, -0.17, y, 0.05); Bt(0.2, 0.1, 0.25, 0xEDE6D6, 0.05, y, 0.05); Bt(0.1, 0.1, 0.25, pc, -0.06, y, 0.05);
      Bt(0.1, 0.1, 0.1, 0x3A3A3A, -0.16, y + 0.1, 0.0); Bt(0.1, 0.1, 0.1, 0x3A3A3A, -0.08, y + 0.1, 0.05);
      Bt(0.2, 0.1, 0.3, pick(BOOKS, sd + 3), -0.38, y, -0.12); Bt(0.2, 0.1, 0.3, pick(BOOKS, sd + 5), -0.37, y + 0.1, -0.1);   // 闔起來疊著的兩本
    }
    const mug = pick([0xF4F0E8, 0xD86A4A, 0x5A8AA8, 0xE8C84A], sd + 1);   // 馬克杯（有把手）
    Bt(0.1, 0.1, 0.1, mug, 0.25, y, 0.1); Bt(0.1, 0.1, 0.1, mug, 0.25, y + 0.1, 0.1); Bt(0.1, 0.1, 0.1, mug, 0.33, y + 0.05, 0.1);
  }
  /* ── 跟著房間風格的家具（v3.31）──
   * o.st：E 歐式（預設，也是更細的版本）、C 中式（明式紅木）、J 日式（淺木、紙、榻榻米）、Y 賽博（金屬、發光條）
   * 尺寸、座位和床面高度跟原本一樣（town3d 的座位、睡覺位置不用改）；布料用房間配好的顏色 c */
  const RW = 0x5A2E22, RW2 = 0x6E3A2A, RWD = 0x3E1E16, LAQ = 0x9A2A22, BRASS = 0xC8A050;   // 中式：紅木、朱漆、銅件
  const JW = 0xC4A27A, JW2 = 0xD4B48C, JWD = 0x8A6A48, PAPER = 0xF4EEDC, TAT = 0xC8C08A;      // 日式：淺木、紙、榻榻米
  const MT = 0x3A3E46, MT2 = 0x22252C, MTL = 0x8A8E96, NEON = 0x4AE8FF, NEON2 = 0xFF4AC8;     // 賽博：金屬、霓虹
  const FURN_ST = {
    bed: {
      E: (o, B, c) => {
        const fr = o.frame || 0x6B4E3A, frD = mix(fr, 0x000000, 0.2), frL = mix(fr, 0xFFFFFF, 0.12);
        for (const sx of [-0.45, 0.45]) for (const sz of [-0.85, 0.85]) B(0.1, 0.1, 0.1, frD, sx, 0, sz);
        B(1.0, 0.15, 1.8, fr, 0, 0.1, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || i === ni - 1) && k % 6 === 0 ? frD : fr);
        B(0.9, 0.1, 1.7, 0xF4F0E8, 0, 0.25, 0);
        B(1.0, 0.1, 1.2, c, 0, 0.35, 0.25, 0, (i, j, k) => (i + k * 2) % 7 === 0 ? mix(c, 0x000000, 0.1) : c);   // 被子
        for (const sx of [-0.5, 0.5]) B(0.1, 0.15, 1.2, mix(c, 0x000000, 0.08), sx, 0.2, 0.25);                 // 被子垂下來
        B(1.0, 0.1, 0.2, 0xF4F0E8, 0, 0.36, -0.42);                                                           // 反折的被單
        B(1.0, 0.1, 0.3, mix(c, 0xFFFFFF, 0.35), 0, 0.45, 0.65, 0, i => i % 3 ? mix(c, 0xFFFFFF, 0.35) : mix(c, 0xFFFFFF, 0.55));   // 床尾的毯子
        for (const sx of [-0.22, 0.22]) B(0.4, 0.15, 0.25, 0xFFFFFF, sx, 0.35, -0.65, 0, (i, j) => j === 1 ? 0xF4F0E8 : 0xFFFFFF);
        B(1.1, 1.0, 0.1, fr, 0, 0, -0.9, 0, (i, j, k, ni, nj) => (j === nj - 1 || i === 0 || i === ni - 1) ? frD : (j > 4 && j < nj - 2 && i > 1 && i < ni - 2 && (i - 2) % 4 !== 3) ? frL : fr);
        B(1.2, 0.1, 0.2, frD, 0, 1.0, -0.9);
        B(1.1, 0.55, 0.1, fr, 0, 0, 0.9, 0, (i, j, k, ni, nj) => (j === nj - 1 || i === 0 || i === ni - 1) ? frD : fr);
        bedLife(B, c, o.seed || 0);
      },
      C: (o, B, c) => {   // 架子床：四根柱子、頂上的楣板、床頭和兩側的欄板、錦緞被
        for (const sx of [-0.5, 0.5]) for (const sz of [-0.9, 0.9]) B(0.1, 2.1, 0.1, RW, sx, 0, sz);
        B(1.1, 0.25, 1.9, RW2, 0, 0, 0, 0, (i, j) => j === 0 ? RWD : RW2);
        B(1.1, 0.1, 1.9, RW, 0, 2.0, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? RW : null);
        for (const sz of [-0.9, 0.9]) B(1.1, 0.2, 0.1, LAQ, 0, 1.8, sz, 0, i => i % 3 === 1 ? BRASS : LAQ);
        for (const sx of [-0.5, 0.5]) B(0.1, 0.2, 1.9, LAQ, sx, 1.8, 0, 0, (i, j, k) => k % 4 === 1 ? BRASS : LAQ);
        B(1.0, 0.8, 0.1, RW, 0, 0.25, -0.9, 0, (i, j) => (i + j) % 3 === 0 || j === 7 ? RW : null);   // 床頭欄板（格子）
        for (const sx of [-0.5, 0.5]) B(0.1, 0.4, 0.8, RW, sx, 0.25, -0.5, 0, (i, j, k) => (j + k) % 3 === 0 || j === 3 ? RW : null);
        B(1.0, 0.1, 1.8, 0xF0E4C8, 0, 0.25, 0);
        B(1.0, 0.1, 1.2, c, 0, 0.35, 0.25, 0, (i, j, k) => (i + k) % 5 === 0 ? BRASS : (i % 4 === 0 ? mix(c, 0x000000, 0.15) : c));
        B(0.6, 0.15, 0.25, 0xF0D8A8, 0, 0.35, -0.65, 0, (i, j, k) => i === 0 || i === 5 ? LAQ : 0xF0D8A8);
        bedLife(B, c, o.seed || 0, 0xF0E4C8);
      },
      J: (o, B, c) => {   // 低床：木頭平台比床墊寬一圈、厚床墊、紙門樣式的床頭板
        B(1.1, 0.2, 1.8, JW, 0, 0, 0, 0, (i, j) => j === 0 ? JWD : JW);   // 大小跟原本的床一樣（1.1×1.8），不會擠到旁邊的東西
        B(0.9, 0.15, 1.6, 0xF8F4EC, 0, 0.2, 0.05);
        B(0.9, 0.1, 1.05, c, 0, 0.35, 0.3, 0, (i, j, k) => k % 4 === 0 ? mix(c, 0xFFFFFF, 0.2) : c);
        B(0.55, 0.1, 0.25, 0xFFFFFF, 0, 0.35, -0.55);
        B(1.1, 0.9, 0.1, PAPER, 0, 0.2, -0.85, 0, (i, j, k, ni, nj) => (i === 0 || i === ni - 1 || j === 0 || j === nj - 1 || i % 4 === 0 || j % 3 === 0) ? JWD : PAPER);
        bedLife(B, c, o.seed || 0, 0xF8F4EC);
      },
      Y: (o, B, c) => {   // 金屬床架：底下一圈發光條、斜切的床頭板中間一道光
        B(1.0, 0.15, 1.8, MT, 0, 0.05, 0); B(0.9, 0.05, 1.7, NEON, 0, 0, 0, F_GLOW, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? NEON : null);
        B(0.9, 0.15, 1.7, 0xC8CCD4, 0, 0.2, 0);
        B(0.95, 0.1, 1.2, c, 0, 0.35, 0.25, 0, (i, j, k) => k === 3 ? NEON2 : c);
        B(0.6, 0.1, 0.25, 0xE0E4EA, 0, 0.35, -0.65);
        B(1.1, 1.0, 0.1, MT2, 0, 0, -0.9, 0, (i, j, k, ni, nj) => j === 6 && i > 0 && i < ni - 1 ? NEON : (j === nj - 1 && (i < 2 || i > ni - 3)) ? null : MT2);
        B(0.1, 0.1, 0.1, NEON, 0, 0.6, -0.9, F_GLOW); B.light(0, 0.7, -0.6, NEON, 0.3);
        bedLife(B, c, o.seed || 0, 0xC8CCD4);
      }
    },
    sofa: {
      E: (o, B, c) => {   // 沙發：四隻小腳、兩塊座墊、兩塊靠墊、圓弧扶手、抱枕
        const d = mix(c, 0x000000, 0.15), l = mix(c, 0xFFFFFF, 0.1);
        for (const sx of [-0.8, 0.8]) for (const sz of [-0.25, 0.25]) B(0.1, 0.1, 0.1, 0x3A2A22, sx, 0, sz);
        B(1.8, 0.2, 0.7, d, 0, 0.1, 0);
        for (const sx of [-0.36, 0.36]) B(0.7, 0.1, 0.55, l, sx, 0.3, 0.05, 0, (i, j, k, ni, nj, nk) => (i === 0 || i === ni - 1) ? c : l);
        for (const sx of [-0.36, 0.36]) B(0.7, 0.4, 0.2, c, sx, 0.4, -0.25, 0, (i, j) => j === 3 ? l : c);
        B(1.8, 0.5, 0.1, d, 0, 0.3, -0.35);
        for (const sx of [-0.85, 0.85]) { B(0.2, 0.45, 0.8, d, sx, 0.1, -0.05); B(0.2, 0.1, 0.8, l, sx, 0.55, -0.05); }
        B(0.3, 0.3, 0.1, o.pillow || 0xF4E1A6, -0.5, 0.45, -0.12); B(0.3, 0.3, 0.1, mix(o.pillow || 0xF4E1A6, 0xFFFFFF, 0.3), 0.55, 0.45, -0.12, 0, (i, j) => (i + j) % 2 ? mix(o.pillow || 0xF4E1A6, 0xFFFFFF, 0.3) : (o.pillow || 0xF4E1A6));
        B(0.3, 0.2, 0.1, mix(o.pillow || 0xF4E1A6, 0x000000, 0.15), -0.35, 0.45, -0.05);   // 第二個抱枕歪靠在前面
        sofaLife(B, c, o.seed || 0);
      },
      C: (o, B, c) => {   // 羅漢床：紅木台座、三面圍板（格子窗花）、座褥
        for (const sx of [-0.9, 0.9]) for (const sz of [-0.3, 0.3]) B(0.1, 0.2, 0.1, RWD, sx, 0, sz);
        B(1.9, 0.15, 0.8, RW2, 0, 0.2, 0, 0, (i, j) => j === 0 ? RW : RW2);
        B(1.8, 0.1, 0.7, c, 0, 0.35, 0.02, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? BRASS : c);
        B(1.9, 0.55, 0.1, RW, 0, 0.35, -0.38, 0, (i, j, k, ni, nj) => (j === nj - 1 || i === 0 || i === ni - 1) ? RW : ((i + j) % 3 === 0 ? RW2 : null));
        for (const sx of [-0.92, 0.92]) B(0.1, 0.35, 0.8, RW, sx, 0.35, 0, 0, (i, j, k, ni, nj, nk) => (j === nj - 1 || k === 0 || k === nk - 1) ? RW : ((j + k) % 3 === 0 ? RW2 : null));
        B(0.3, 0.2, 0.1, LAQ, -0.6, 0.45, -0.3); B(0.3, 0.2, 0.1, 0xD8B060, 0.6, 0.45, -0.3);
      },
      J: (o, B, c) => {   // 和風矮沙發：淺木框、木條扶手、厚坐墊
        B(1.8, 0.15, 0.75, JW, 0, 0.1, 0); for (const sx of [-0.85, 0.85]) for (const sz of [-0.3, 0.3]) B(0.1, 0.1, 0.1, JWD, sx, 0, sz);
        B(1.6, 0.15, 0.65, c, 0, 0.25, 0.03, 0, (i, j, k, ni) => i === Math.floor(ni / 2) ? mix(c, 0x000000, 0.12) : c);
        B(1.6, 0.35, 0.15, mix(c, 0xFFFFFF, 0.08), 0, 0.4, -0.28);
        for (const sx of [-0.85, 0.85]) B(0.1, 0.45, 0.75, JW, sx, 0.25, 0, 0, (i, j, k) => j === 4 || k % 2 === 0 ? JW : null);
        B(1.8, 0.1, 0.1, JW, 0, 0.75, -0.35);
        B(0.3, 0.3, 0.1, mix(c, 0xFFFFFF, 0.35), -0.5, 0.4, -0.15); sofaLife(B, c, (o.seed || 0) + 1);
      },
      Y: (o, B, c) => {   // 低矮的模組沙發：深色底座、底下一圈霓虹、斜角扶手
        B(1.8, 0.15, 0.75, MT2, 0, 0.05, 0); B(1.7, 0.05, 0.65, NEON2, 0, 0, 0, F_GLOW, (i, j, k, ni, nj, nk) => (i === 0 || k === nk - 1 || i === ni - 1) ? NEON2 : null);
        const d = mix(c, 0x1A1A22, 0.4);
        for (const sx of [-0.4, 0.4]) B(0.75, 0.15, 0.6, d, sx, 0.2, 0.05);
        B(1.8, 0.45, 0.15, mix(d, 0x000000, 0.2), 0, 0.3, -0.3, 0, (i, j, k, ni, nj) => j === nj - 2 ? NEON : mix(d, 0x000000, 0.2));
        for (const sx of [-0.85, 0.85]) B(0.15, 0.35, 0.75, MT, sx, 0.2, 0);
        B(0.3, 0.25, 0.1, NEON, 0.5, 0.35, -0.18, F_GLOW);
        sofaLife(B, c, o.seed || 0);
      }
    },
    nightstand: {
      E: (o, B, c) => {
        const cc = c || 0x7A5638, d = mix(cc, 0x000000, 0.2);
        for (const sx of [-0.2, 0.2]) for (const sz of [0.05, 0.35]) B(0.1, 0.1, 0.1, d, sx, 0, sz);
        B(0.5, 0.4, 0.4, cc, 0, 0.1, 0.2, 0, (i, j, k, ni, nj, nk) => j === 1 ? d : (k === nk - 1 && i === 2 && (j === 0 || j === 2)) ? 0xD8B060 : cc);
        B(0.6, 0.1, 0.5, mix(cc, 0xFFFFFF, 0.1), 0, 0.5, 0.2);
        B(0.2, 0.1, 0.2, 0x8A7A6A, 0.1, 0.6, 0.15); B(0.1, 0.2, 0.1, 0xC8B088, 0.1, 0.7, 0.15);
        B(0.3, 0.2, 0.3, pick([0xFFE6A8, 0xFFD8B0, 0xF8D0A0], o.seed || 0), 0.1, 0.9, 0.15, F_GLOW); B(0.2, 0.1, 0.2, mix(pick([0xFFE6A8, 0xFFD8B0, 0xF8D0A0], o.seed || 0), 0x000000, 0.1), 0.1, 1.1, 0.15);
        B.light(0.1, 1.0, 0.2, 0xFFB060, 0.35);
        B(0.2, 0.1, 0.2, pick(BOOKS, o.seed || 1), -0.12, 0.6, 0.25); B(0.2, 0.1, 0.2, pick(BOOKS, (o.seed || 1) + 2), -0.12, 0.7, 0.25);
      },
      C: (o, B, c) => {
        B(0.5, 0.55, 0.4, RW, 0, 0, 0.2, 0, (i, j, k, ni, nj, nk) => j === 0 ? RWD : (k === nk - 1 && (i === 2) && j > 1) ? RWD : (k === nk - 1 && i > 0 && i < 4 && j === 3) ? BRASS : RW);
        B(0.6, 0.1, 0.5, RW2, 0, 0.55, 0.2);
        B(0.2, 0.3, 0.2, 0x3A6A8A, -0.1, 0.65, 0.2, 0, (i, j) => j === 1 ? 0xF4F0E4 : 0x3A6A8A);   // 青花瓶
        B(0.2, 0.3, 0.2, LAQ, 0.15, 0.65, 0.15, F_GLOW); B(0.1, 0.1, 0.1, BRASS, 0.15, 0.95, 0.15); B.light(0.15, 0.8, 0.2, 0xFF9A4A, 0.3);
      },
      J: (o, B, c) => {
        B(0.5, 0.45, 0.4, JW, 0, 0, 0.2, 0, (i, j, k, ni, nj, nk) => j === 0 ? JWD : (k === nk - 1 && j === 2) ? JWD : JW);
        B(0.5, 0.1, 0.4, JW2, 0, 0.45, 0.2);
        B(0.2, 0.3, 0.2, PAPER, 0.1, 0.55, 0.15, F_GLOW, (i, j) => j === 2 ? JWD : PAPER); B.light(0.1, 0.7, 0.2, 0xFFC890, 0.3);   // 小行燈
        B(0.1, 0.1, 0.1, 0x6A5A4A, -0.12, 0.55, 0.25); B(0.1, 0.1, 0.1, 0xE8E0D0, -0.12, 0.65, 0.25);
      },
      Y: (o, B, c) => {
        B(0.5, 0.5, 0.4, MT, 0, 0, 0.2, 0, (i, j, k, ni, nj, nk) => (k === nk - 1 && j === 2) ? NEON : MT);
        B(0.5, 0.1, 0.4, MT2, 0, 0.5, 0.2);
        B(0.2, 0.2, 0.2, NEON, 0.1, 0.6, 0.15, F_GLOW, (i, j, k) => (i + j + k) % 2 ? NEON : null); B.light(0.1, 0.8, 0.2, NEON, 0.3);
        B(0.2, 0.1, 0.1, 0x1A1A22, -0.12, 0.6, 0.25); B(0.1, 0.1, 0.1, NEON2, -0.12, 0.7, 0.25, F_GLOW);
      }
    },
    coffeetable: {
      E: (o, B, c) => {
        const cc = c || 0x6B4A30, d = mix(cc, 0x000000, 0.2);
        B(1.0, 0.1, 0.6, cc, 0, 0.35, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? d : cc);
        for (const dx of [-0.4, 0.4]) for (const dz of [-0.2, 0.2]) B(0.1, 0.35, 0.1, d, dx, 0, dz);
        B(0.8, 0.1, 0.4, mix(cc, 0x000000, 0.1), 0, 0.1, 0); B(0.3, 0.1, 0.2, pick(BOOKS, (o.seed || 2) + 3), -0.2, 0.2, 0);
        B(0.4, 0.1, 0.3, 0xC8B088, -0.2, 0.45, 0.05); B(0.1, 0.1, 0.1, 0xF4F0E8, -0.3, 0.55, 0.05); B(0.1, 0.1, 0.1, 0xE8A0A0, -0.15, 0.55, 0.1);
        B(0.3, 0.1, 0.2, pick(BOOKS, o.seed || 2), 0.2, 0.45, 0.05); B(0.2, 0.1, 0.2, 0xB8683E, 0.3, 0.55, -0.15); leaves(B, 0.3, 0.65, -0.15, 0.12, o.seed || 3);
      },
      C: (o, B, c) => {   // 炕桌：彎腳、茶盤和茶壺茶杯
        B(1.0, 0.1, 0.6, RW, 0, 0.3, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? RWD : RW);
        B(0.9, 0.1, 0.5, RW2, 0, 0.2, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? RW2 : null);
        for (const dx of [-0.42, 0.42]) for (const dz of [-0.22, 0.22]) { B(0.1, 0.2, 0.1, RW, dx, 0, dz); B(0.1, 0.1, 0.1, RW, dx + (dx > 0 ? 0.05 : -0.05), 0, dz); }
        B(0.5, 0.1, 0.3, RWD, 0, 0.4, 0); B(0.2, 0.2, 0.2, 0x8A4A2A, 0, 0.5, 0); B(0.1, 0.1, 0.1, 0x8A4A2A, 0.12, 0.6, 0);
        for (const dx of [-0.15, 0.15]) B(0.1, 0.1, 0.1, 0xF4F0E4, dx, 0.5, 0.1);
      },
      J: (o, B, c) => {   // 圓矮桌（ちゃぶ台）、茶具、兩旁的坐墊
        B(0.9, 0.1, 0.9, JW, 0, 0.3, 0, 0, (i, j, k, ni) => { const d = Math.hypot(i - ni / 2 + 0.5, k - ni / 2 + 0.5); return d > ni / 2 ? null : d > ni / 2 - 1.2 ? JWD : JW; });
        for (const [dx, dz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) B(0.1, 0.3, 0.1, JWD, dx, 0, dz);
        B(0.2, 0.2, 0.2, 0x5A6A5A, 0, 0.4, 0); B(0.1, 0.1, 0.1, 0x5A6A5A, 0.12, 0.5, 0);
        for (const [dx, dz] of [[-0.2, 0.15], [0.2, 0.15]]) B(0.1, 0.1, 0.1, 0xE8E0D0, dx, 0.4, dz);
        for (const sx of [-0.8, 0.8]) B(0.5, 0.1, 0.5, c, sx, 0, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(c, 0x000000, 0.15) : c);
      },
      Y: (o, B, c) => {   // 深色玻璃矮桌，邊緣一圈光
        B(1.0, 0.1, 0.6, 0x2A3A48, 0, 0.35, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? NEON : 0x2A3A48);
        B(0.6, 0.35, 0.2, MT, 0, 0, 0);
        B(0.2, 0.1, 0.1, 0x1A1A22, -0.2, 0.45, 0); B(0.1, 0.2, 0.1, 0xE0E4EA, 0.25, 0.45, 0.1); B(0.2, 0.1, 0.2, NEON2, 0.1, 0.45, -0.1, F_GLOW);
      }
    },
    sideboard: {
      E: (o, B, c) => {
        const cc = c || 0x7A5638, d = mix(cc, 0x000000, 0.2), l = mix(cc, 0xFFFFFF, 0.1);
        B(1.4, 0.1, 0.45, d, 0, 0, 0.2);
        B(1.4, 0.7, 0.5, cc, 0, 0.1, 0.2, 0, (i, j, k, ni, nj, nk) => { if (k !== nk - 1) return cc; if (j === 4 || i === 7) return d; if (j < 4 && (i === 1 || i === 6 || i === 8 || i === 13 || j === 0 || j === 3)) return l; if ((j === 5 && (i === 3 || i === 10)) || (j === 2 && (i === 6 || i === 8))) return 0xD8B060; return cc; });
        B(1.5, 0.1, 0.6, l, 0, 0.8, 0.2);
        B(0.2, 0.3, 0.2, pick([0xE8E0D0, 0x5A7A9A, 0xB8683E], o.seed || 0), -0.5, 0.9, 0.2); B(0.2, 0.2, 0.2, pick([0xF07AA0, 0xF4C840, 0xFFFFFF], o.seed || 1), -0.5, 1.2, 0.2);
        B(0.3, 0.3, 0.1, 0x6A4630, -0.1, 0.9, 0.05); B(0.1, 0.2, 0.1, 0x8AB0C8, -0.1, 0.95, 0.1);
        books(B, 0.15, 0.45, 0.9, 0.2, 0.2, o.seed || 2); trinket(B, 0.6, 0.9, 0.25, (o.seed || 0) + 4);
      },
      C: (o, B, c) => {   // 翹頭條案：高腳、兩端翹起，上面一對青花瓶和一個香爐
        for (const sx of [-0.62, 0.62]) for (const sz of [0.02, 0.38]) B(0.1, 0.8, 0.1, RW, sx, 0, sz);
        B(1.3, 0.1, 0.1, RW2, 0, 0.2, 0.38); B(1.3, 0.15, 0.1, RW, 0, 0.65, 0.42, 0, i => i % 4 === 1 ? LAQ : RW);
        B(1.5, 0.1, 0.5, RW, 0, 0.8, 0.2); for (const sx of [-0.75, 0.75]) B(0.1, 0.1, 0.5, RW, sx, 0.9, 0.2);
        for (const sx of [-0.45, 0.45]) { B(0.2, 0.35, 0.2, 0x3A6A8A, sx, 0.9, 0.2, 0, (i, j) => j === 2 ? 0xF4F0E4 : 0x3A6A8A); B(0.1, 0.1, 0.1, 0xF4F0E4, sx, 1.25, 0.2); }
        B(0.2, 0.1, 0.2, BRASS, 0, 0.9, 0.2); B(0.1, 0.1, 0.1, BRASS, 0, 1.0, 0.2); B(0.1, 0.1, 0.1, 0xC8C8C8, 0, 1.1, 0.2);
      },
      J: (o, B, c) => {   // 階梯櫃（箪笥）：一階一階、鐵把手
        B(1.4, 0.4, 0.5, JW, 0, 0, 0.2, 0, (i, j, k, ni, nj, nk) => k === nk - 1 && (j === 0 || i === 7) ? JWD : (k === nk - 1 && j === 2 && (i === 3 || i === 10)) ? 0x2A2A2A : JW);
        B(0.7, 0.4, 0.5, JW, -0.35, 0.4, 0.2, 0, (i, j, k, ni, nj, nk) => k === nk - 1 && j === 0 ? JWD : (k === nk - 1 && j === 2 && i === 3) ? 0x2A2A2A : JW);
        B(0.7, 0.1, 0.5, JW2, 0.35, 0.4, 0.2); B(0.7, 0.1, 0.5, JW2, -0.35, 0.8, 0.2);
        B(0.2, 0.2, 0.2, 0x5A6A5A, 0.4, 0.5, 0.2); B(0.1, 0.3, 0.1, 0x6A9A58, 0.4, 0.7, 0.2); B(0.1, 0.2, 0.1, 0x8AB060, 0.45, 0.8, 0.25);
        B(0.3, 0.1, 0.2, 0xE8E0D0, -0.4, 0.9, 0.2);
      },
      Y: (o, B, c) => {   // 金屬矮櫃：底下一條燈、表面分格
        B(1.4, 0.75, 0.5, MT, 0, 0.05, 0.2, 0, (i, j, k, ni, nj, nk) => (k === nk - 1 && (i % 5 === 0)) ? MT2 : MT);
        B(1.3, 0.05, 0.45, NEON, 0, 0, 0.2, F_GLOW, (i, j, k, ni, nj, nk) => k === nk - 1 ? NEON : null);
        B(1.45, 0.05, 0.55, MTL, 0, 0.8, 0.2);
        B(0.4, 0.3, 0.1, 0x1A1A22, -0.3, 0.85, 0.05); B(0.3, 0.2, 0.1, NEON, -0.3, 0.9, 0.1, F_GLOW);
        B(0.2, 0.2, 0.2, MTL, 0.4, 0.85, 0.2); B(0.1, 0.1, 0.1, NEON2, 0.4, 1.05, 0.2, F_GLOW);
      }
    },
    lamp: {
      E: (o, B, c) => { B(0.3, 0.1, 0.3, 0x3B3F4A, 0, 0, 0); B(0.1, 1.3, 0.1, 0x6A5A4A, 0, 0.1, 0); B(0.4, 0.2, 0.4, 0xF4E6C8, 0, 1.3, 0, F_GLOW); B(0.3, 0.2, 0.3, 0xF4E6C8, 0, 1.5, 0, F_GLOW); B(0.1, 0.1, 0.1, 0xC8A050, 0, 1.7, 0); B.light(0, 1.5, 0, 0xFFB060, 0.7); },
      C: (o, B, c) => { B(0.4, 0.1, 0.4, RWD, 0, 0, 0); B(0.1, 1.4, 0.1, RW, 0, 0.1, 0); B(0.4, 0.1, 0.1, RW, 0.15, 1.5, 0); B(0.3, 0.4, 0.3, LAQ, 0.3, 1.0, 0, F_GLOW, (i, j) => j === 0 || j === 3 ? BRASS : LAQ); B(0.1, 0.2, 0.1, BRASS, 0.3, 0.8, 0); B.light(0.3, 1.2, 0, 0xFF8A4A, 0.6); },
      J: (o, B, c) => { for (const [dx, dz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) B(0.1, 0.2, 0.1, JWD, dx, 0, dz); B(0.4, 0.7, 0.4, PAPER, 0, 0.2, 0, F_GLOW, (i, j, k, ni, nj, nk) => (i === 0 && k === 0) || (i === ni - 1 && k === 0) || (i === 0 && k === nk - 1) || (i === ni - 1 && k === nk - 1) || j === 0 || j === nj - 1 || j === 3 ? JWD : PAPER); B.light(0, 0.6, 0, 0xFFC890, 0.6); },
      Y: (o, B, c) => { B(0.3, 0.1, 0.3, MT2, 0, 0, 0); B(0.1, 1.6, 0.1, NEON, 0, 0.1, 0, F_GLOW); B(0.2, 0.1, 0.2, MT, 0, 1.7, 0); B.light(0, 1.0, 0, NEON, 0.6); }
    },
    // 中式屏風、日式榻榻米角落、賽博的懸浮螢幕：只有那個風格的房間會自動多擺一件
    pscreen: { any: (o, B, c) => { for (let p = 0; p < 4; p++) { const x = -0.6 + p * 0.4, z = (p % 2) * 0.1; B(0.4, 1.7, 0.1, RW, x, 0, z, 0, (i, j, k, ni, nj) => (i === 0 || i === ni - 1 || j === 0 || j === nj - 1 || j === 3) ? RW : (j > 4 && j < nj - 2 ? (hashI(i + p * 4, j, 7) < 0.12 ? 0x5A7A5A : (j > 9 && j < 12 && i === 2 ? LAQ : 0xE8DCC0)) : RW2)); } } },
    tatami: { any: (o, B, c) => {
      B.paint(1.8, 1.8, TAT, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1 || i === 9) ? 0x3A4A3A : (k % 2 ? TAT : mix(TAT, 0x000000, 0.06)));
      B(0.8, 0.1, 0.8, JW, 0.4, 0.3, -0.3, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? JWD : JW);
      for (const [dx, dz] of [[0.1, -0.6], [0.7, -0.6], [0.1, 0], [0.7, 0]]) B(0.1, 0.3, 0.1, JWD, dx, 0, dz);
      B(0.2, 0.2, 0.2, 0x5A6A5A, 0.4, 0.4, -0.3); B(0.1, 0.1, 0.1, 0xE8E0D0, 0.65, 0.4, -0.15);
      for (const [dx, dz] of [[-0.5, -0.3], [0.4, 0.45]]) B(0.5, 0.1, 0.5, c || 0x8A3A34, dx, 0, dz, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(c || 0x8A3A34, 0x000000, 0.15) : (c || 0x8A3A34));
    } },
    holo: { any: (o, B, c) => {
      B(1.0, 0.6, 0.1, NEON, 0, 1.3, 0.1, F_GLOW, (i, j, k, ni, nj) => (i === 0 || j === 0 || i === ni - 1 || j === nj - 1) ? NEON : (j % 2 === 1 && i > 1 && i < 2 + ((j * 3) % 6)) ? 0xE8FFFF : null);
      B(0.4, 0.3, 0.1, NEON2, 0.45, 1.0, 0.15, F_GLOW, (i, j, k, ni, nj) => (i === 0 || j === 0 || i === ni - 1 || j === nj - 1 || (i + j) % 3 === 0) ? NEON2 : null);
      B.light(0, 1.5, 0.4, NEON, 0.35);
    } }
  };
  // 書櫃、書桌、餐桌：結構換風格，上面的東西（書、碗、檯燈）照原本畫
  function shelfBody(B, st, h, fc) {
    if (st === "C") {   // 博古架：一格一格大小不同
      const cells = (i, j, nj) => { const r = Math.floor(j / 4); return j % 4 === 0 || i === 0 || i === 9 || (r % 2 ? i === 4 : i === 6) || (r === 1 && j % 2 === 0 && i > 6); };
      B(1.0, h, 0.4, RW, 0, 0, 0.15, 0, (i, j, k, ni, nj, nk) => (k === 0 || cells(i, j, nj) || j >= nj - 1) ? RW : null);
      B(1.1, 0.1, 0.45, RW2, 0, h, 0.15); return true;
    }
    if (st === "J") { B(1.0, h, 0.35, JW, 0, 0, 0.17, 0, (i, j, k, ni, nj, nk) => (k === 0 ? JW2 : (i === 0 || i === ni - 1 || j % 4 === 0 || j === nj - 1) ? JW : null)); return true; }
    if (st === "Y") { B(1.0, h, 0.4, MT, 0, 0, 0.15, 0, (i, j, k, ni, nj, nk) => k === 0 ? MT2 : ((i === 0 || i === ni - 1) ? MT : (j % 4 === 0 ? (k === nk - 1 ? NEON : MTL) : null))); return true; }
    // 歐式：頂上一圈出挑的線板、底下踢腳
    B(1.0, h, 0.4, fc, 0, 0, 0.15, 0, (i, j, k) => k > 0 && i > 0 && i < 9 && j > 0 && j % 4 !== 0 && j < h / V - 1 ? 0x2A1E16 : fc);
    B(1.1, 0.1, 0.45, mix(fc, 0x000000, 0.15), 0, h, 0.15); B(1.0, 0.1, 0.42, mix(fc, 0x000000, 0.2), 0, 0, 0.16);
    return true;
  }
  function tableBody(Bt, st, w, c) {
    if (st === "C") {   // 八仙桌：紅木桌面、牙板、羅鍋棖
      Bt(w + 0.1, 0.1, 0.8, RW, 0, 0.5, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? RWD : RW);
      Bt(w, 0.1, 0.7, RW2, 0, 0.4, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? RW2 : null);
      for (const dx of [-w / 2 + 0.05, w / 2 - 0.05]) for (const dz of [-0.3, 0.3]) Bt(0.1, 0.5, 0.1, RW, dx, 0, dz);
      Bt(w - 0.2, 0.1, 0.1, RWD, 0, 0.3, 0.3); Bt(w - 0.2, 0.1, 0.1, RWD, 0, 0.3, -0.3);
      return;
    }
    if (st === "J") { Bt(w, 0.1, 0.7, JW, 0, 0.5, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || i === ni - 1) ? JWD : (k % 3 === 0 ? JW2 : JW)); for (const dx of [-w / 2 + 0.1, w / 2 - 0.1]) for (const dz of [-0.25, 0.25]) Bt(0.1, 0.5, 0.1, JWD, dx, 0, dz); return; }
    if (st === "Y") { Bt(w, 0.1, 0.7, 0x9ACAD8, 0, 0.5, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? NEON : 0x9ACAD8); Bt(0.2, 0.5, 0.2, MTL, 0, 0, 0); Bt(w - 0.2, 0.1, 0.5, MT, 0, 0, 0); return; }
    Bt(w + 0.1, 0.1, 0.8, c, 0, 0.5, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(c, 0x000000, 0.15) : c);
    Bt(w - 0.1, 0.1, 0.6, mix(c, 0x000000, 0.12), 0, 0.4, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(c, 0x000000, 0.12) : null);
    for (const dx of [-w / 2 + 0.05, w / 2 - 0.05]) for (const dz of [-0.3, 0.3]) { Bt(0.1, 0.5, 0.1, 0x5A4632, dx, 0, dz); Bt(0.1, 0.1, 0.1, 0x4A3828, dx, 0.2, dz); }
  }
  function deskBody(Bt, st, c) {
    if (st === "C") {   // 書案：兩頭翹起、腳間有橫棖；筆筒、硯台
      Bt(1.1, 0.1, 0.55, RW, 0, 0.6, 0); for (const sx of [-0.55, 0.55]) Bt(0.1, 0.1, 0.55, RW, sx, 0.7, 0);
      for (const sx of [-0.45, 0.45]) { Bt(0.1, 0.6, 0.1, RW, sx, 0, -0.2); Bt(0.1, 0.6, 0.1, RW, sx, 0, 0.2); Bt(0.1, 0.1, 0.4, RWD, sx, 0.15, 0); }
      Bt(0.8, 0.1, 0.1, RW2, 0, 0.5, -0.22);
      Bt(0.1, 0.2, 0.1, 0x5A6A5A, 0.35, 0.7, -0.15); Bt(0.1, 0.1, 0.1, 0x2A2A2A, 0.35, 0.9, -0.15); Bt(0.2, 0.1, 0.2, 0x2A2A2A, -0.3, 0.7, 0.05); return true;
    }
    if (st === "J") { Bt(1.0, 0.1, 0.5, JW, 0, 0.6, 0); Bt(0.1, 0.6, 0.5, JW, -0.45, 0, 0); Bt(0.1, 0.6, 0.5, JW, 0.45, 0, 0); Bt(0.8, 0.1, 0.4, JW2, 0, 0.2, -0.05); return false; }
    if (st === "Y") {   // 金屬桌、兩個發光螢幕、發光鍵盤
      Bt(1.1, 0.1, 0.55, MT, 0, 0.6, 0, 0, (i, j, k, ni, nj, nk) => k === nk - 1 ? NEON : MT); Bt(0.1, 0.6, 0.5, MTL, -0.5, 0, 0); Bt(0.1, 0.6, 0.5, MTL, 0.5, 0, 0);
      for (const sx of [-0.22, 0.22]) { Bt(0.4, 0.3, 0.1, NEON, sx, 0.8, -0.18, F_GLOW, (i, j, k, ni, nj) => (i === 0 || j === 0 || i === ni - 1 || j === nj - 1) ? MT2 : (j === 1 && i < 3 ? 0xE8FFFF : NEON)); Bt(0.1, 0.1, 0.1, MT, sx, 0.7, -0.18); }
      Bt(0.5, 0.1, 0.2, MT2, 0, 0.7, 0.08, 0, i => i % 2 ? NEON2 : MT2); Bt.light(0, 0.95, 0, NEON, 0.4); return true;
    }
    Bt(1.1, 0.1, 0.55, c, 0, 0.6, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === nk - 1 || i === ni - 1) ? mix(c, 0x000000, 0.12) : c);
    Bt(0.1, 0.6, 0.5, c, -0.45, 0, 0);
    Bt(0.35, 0.6, 0.5, mix(c, 0x000000, 0.1), 0.35, 0, 0, 0, (i, j, k, ni, nj, nk) => k === nk - 1 && (j === 2 || j === 4) ? mix(c, 0x000000, 0.3) : (k === nk - 1 && i === 1 && (j === 1 || j === 3 || j === 5)) ? 0xD8B060 : mix(c, 0x000000, 0.1));
    return false;
  }
  function vfurn(type, o, B, c, ctx) {
    const wood = 0x8E6A45;
    CUR_ST = o.st || "E";
    const fst = FURN_ST[type];
    if (fst) { const f = fst[CUR_ST] || fst.any || fst.E; if (f) { f(o, B, c); return; } }
    switch (type) {
      case "hammock": {   // 夠一個人整個躺平：布面 1.8 × 0.8，中間低、兩頭翹起來，用繩子掛在柱子上
        const rope = 0x8A7A68, stripe = (i, j, k) => (i + k) % 3 ? c : mix(c, 0xFFFFFF, 0.3);
        B(0.1, 1.5, 0.1, 0x3A2A3A, -1.1, 0, 0); B(0.1, 1.5, 0.1, 0x3A2A3A, 1.1, 0, 0);
        B(1.2, 0.1, 0.8, c, 0, 0.4, 0, 0, stripe);
        B(0.3, 0.1, 0.8, c, -0.75, 0.5, 0, 0, stripe); B(0.3, 0.1, 0.8, c, 0.75, 0.5, 0, 0, stripe);
        B(0.1, 0.1, 0.8, c, -0.9, 0.6, 0); B(0.1, 0.1, 0.8, c, 0.9, 0.6, 0);
        for (const sx of [-1, 1]) for (let t = 0; t < 4; t++) B(0.1, 0.1, 0.1, rope, sx * (0.95 + t * 0.05), 0.7 + t * 0.2, 0);
        B(0.4, 0.1, 0.5, 0xFFFFFF, 0.65, 0.6, 0); break; }
      case "beanbag":
        B(0.7, 0.2, 0.7, c, 0, 0, 0); B(0.5, 0.1, 0.5, c, 0, 0.2, 0); B(0.5, 0.3, 0.2, mix(c, 0x000000, 0.15), 0, 0.2, -0.25); break;
      case "gamechair":
        B(0.5, 0.1, 0.5, 0x22262E, 0, 0.3, 0); B(0.1, 0.3, 0.1, 0x555A66, 0, 0, 0); B(0.5, 0.1, 0.1, 0x555A66, 0, 0, 0); B(0.1, 0.1, 0.5, 0x555A66, 0, 0, 0);
        B(0.5, 0.8, 0.1, 0x22262E, 0, 0.4, -0.22, 0, (i, j) => (i === 0 || i === 4 || j === 7) ? 0x8EEA3A : 0x22262E); break;
      case "bench2": {   // 公園長椅（v3.30）：木條座面＋靠背、鑄鐵椅腳和扶手；style "stone"：石頭長凳。len 長度（預設 1.3）
        const L = o.len || 1.3, iron = 0x2E3238, ironL = 0x3E434C;
        if (o.st && o.style !== "stone") {   // 室內的長凳跟著房間風格（不要公園鐵椅）
          const st = o.st, w0 = st === "C" ? RW : st === "J" ? JW : st === "Y" ? MT : 0x7A5638, wl = mix(w0, 0xFFFFFF, 0.1), wd = mix(w0, 0x000000, 0.2);
          B(L, 0.1, 0.45, wl, 0, 0.35, 0, 0, (i, j, k, ni, nj, nk) => (k === 0 || k === nk - 1) ? w0 : (st === "Y" && k === nk - 2 ? NEON : wl));
          for (const sx of [-(L / 2 - 0.12), L / 2 - 0.12]) { B(0.1, 0.35, 0.1, wd, sx, 0, 0.15); B(0.1, 0.35, 0.1, wd, sx, 0, -0.15); B(0.1, 0.1, 0.3, wd, sx, 0.1, 0); }
          if (st === "C") { B(L - 0.1, 0.1, 0.1, wd, 0, 0.25, 0.18); for (const sx of [-(L / 2), L / 2]) B(0.1, 0.1, 0.45, w0, sx, 0.35, 0); }
          if (st === "E") B(L, 0.4, 0.1, w0, 0, 0.45, -0.2, 0, (i, j) => j === 3 || i % 4 === 0 ? w0 : null);
          break;
        }
        if (o.style === "stone") {
          const sc = c || 0x9A9488;
          B(L, 0.1, 0.5, mix(sc, 0xFFFFFF, 0.1), 0, 0.35, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || i === ni - 1 || k === 0 || k === nk - 1) ? sc : mix(sc, 0xFFFFFF, 0.12));
          for (const sx of [-(L / 2 - 0.2), L / 2 - 0.2]) B(0.3, 0.35, 0.4, mix(sc, 0x000000, 0.1), sx, 0, 0, 0, (i, j) => j === 0 ? mix(sc, 0x000000, 0.2) : mix(sc, 0x000000, 0.1));
          break;
        }
        const wd = c || 0x8A5A3A, wd2 = mix(wd, 0x000000, 0.18), wd3 = mix(wd, 0xFFFFFF, 0.1);
        for (let s = 0; s < 3; s++) B(L, 0.1, 0.1, s === 1 ? wd3 : wd, 0, 0.4, -0.15 + s * 0.15, 0, i => (i + s * 2) % 9 === 0 ? wd2 : (s === 1 ? wd3 : wd));
        for (let s = 0; s < 2; s++) B(L, 0.1, 0.1, s ? wd : wd3, 0, 0.6 + s * 0.2, -0.24);
        const ends = [-(L / 2 - 0.1), L / 2 - 0.1]; if (L > 1.6) ends.push(0);
        for (const sx of ends) {
          B(0.1, 0.4, 0.1, iron, sx, 0, 0.12); B(0.1, 0.4, 0.1, iron, sx, 0, -0.18);       // 前後腳
          B(0.1, 0.1, 0.4, ironL, sx, 0.3, -0.03);                                         // 座面下的橫桿
          B(0.1, 0.5, 0.1, iron, sx, 0.5, -0.26);                                          // 靠背柱
          if (sx !== 0) { B(0.1, 0.1, 0.4, iron, sx, 0.6, -0.05); B(0.1, 0.2, 0.1, iron, sx, 0.4, 0.12); B(0.1, 0.1, 0.1, ironL, sx, 0.6, 0.16); }   // 扶手
          B(0.1, 0.1, 0.1, ironL, sx, 0, 0.18); B(0.1, 0.1, 0.1, ironL, sx, 0, -0.24);     // 腳底的捲邊
        }
        break; }
      case "table": {
        const Bt = lift(B, 0.5, 0.15);
        const n = o.seats == null ? 2 : o.seats, w = n > 2 ? 1.2 : 0.8;
        tableBody(Bt, CUR_ST, w, c);
        const seats = [[-(w / 2 + 0.35), 0], [w / 2 + 0.35, 0], [0, 0.7], [0, -0.7]].slice(0, n);
        seats.forEach(([x, z]) => chairV(B, x, z, z ? 0 : (x < 0 ? 1 : -1), z ? (z < 0 ? 1 : -1) : 0, 0x7A5A40));
        if (o.bowls) for (let i = 0; i < 3; i++) { Bt(0.2, 0.1, 0.2, 0xF4F0E8, -0.35 + i * 0.35, 0.6, 0); Bt(0.1, 0.1, 0.1, 0xE8A040, -0.35 + i * 0.35, 0.7, 0); }
        if (o.donuts) for (let i = 0; i < 3; i++) Bt(0.2, 0.1, 0.2, [0xE8A87C, 0xF2B5C9, 0x8E5A3A][i], -0.25 + i * 0.25, 0.6, 0);
        if (o.ramen) { Bt(0.3, 0.1, 0.3, 0xD8402A, 0, 0.6, 0); Bt(0.2, 0.1, 0.2, 0xF4D890, 0, 0.7, 0); }
        if (o.noodle) { Bt(0.2, 0.2, 0.2, 0xF4F0E8, 0.1, 0.6, 0); Bt(0.4, 0.1, 0.3, 0xE8DCC8, -0.2, 0.6, 0.1); }
        if (o.cake) { Bt(0.3, 0.2, 0.3, 0xF4E8E0, 0, 0.6, 0); Bt(0.1, 0.1, 0.1, 0xD8282A, 0, 0.8, 0); }
        if (o.tea) { Bt(0.1, 0.1, 0.1, 0xF4F0E8, -0.2, 0.6, 0); Bt(0.2, 0.2, 0.2, 0xF4F0E8, 0.15, 0.6, 0); }
        break; }
      case "longtable": {
        const Bt = lift(B, 0.5, 0.15);
        Bt(2.6, 0.1, 0.8, c, 0, 0.5, 0, 0, (i, j, k) => (k === 0 || k === 7) ? mix(c, 0x000000, 0.15) : c);
        for (const dx of [-1.2, 1.2]) for (const dz of [-0.3, 0.3]) Bt(0.1, 0.5, 0.1, 0x4E3624, dx, 0, dz);
        for (const x of [-0.85, 0, 0.85]) chairV(B, x, 0.7, 0, -1, 0x7A5A40);
        if (o.chairsBack) for (const x of [-0.85, 0, 0.85]) chairV(B, x, -0.7, 0, 1, 0x7A5A40);
        Bt(0.3, 0.1, 0.2, 0xF4F0E8, -0.9, 0.6, 0); Bt(0.2, 0.1, 0.2, 0xF4F0E8, -0.85, 0.7, 0); Bt(0.1, 0.2, 0.1, 0xF4F0E8, -0.3, 0.6, -0.1);
        Bt(0.4, 0.1, 0.3, 0x3E6E8E, 0.3, 0.6, 0.1); Bt(0.1, 0.3, 0.1, 0x3B3F4A, 0.9, 0.6, -0.1); Bt(0.3, 0.1, 0.3, 0xFFE6A8, 0.9, 0.9, -0.1, F_GLOW);
        if (o.lampLight !== false) Bt.light(0.9, 1.0, -0.1, 0xFFB060, 0.6);
        break; }
      case "desk": {
        const Bt = lift(B, 0.6, 0.1);
        const own = deskBody(Bt, CUR_ST, c);   // 中式書案、賽博螢幕桌自己帶桌上的東西
        chairV(B, 0, 0.6, 0, -1, 0x6B5A4A);
        deskLife(Bt, o.seed || 0, 0.7, own);
        if (o.papers) for (let i = 0; i < 3; i++) Bt(0.2, 0.1 + i * 0.1, 0.3, 0xF4F0E8, -0.3 + i * 0.25, 0.7, -0.1);
        if (o.lamp !== false && CUR_ST === "J") { Bt(0.2, 0.3, 0.2, PAPER, 0.38, 0.7, -0.12, F_GLOW, (i, j) => j === 2 ? JWD : PAPER); Bt.light(0.38, 0.85, -0.1, 0xFFC890, 0.45); }
        else if (o.lamp !== false && CUR_ST !== "Y") { Bt(0.1, 0.3, 0.1, 0x3B3F4A, 0.4, 0.7, -0.15); Bt(0.2, 0.1, 0.2, 0xFFE6A8, 0.4, 1.0, -0.1, F_GLOW); Bt.light(0.4, 1.0, -0.1, 0xFFB060, 0.5); }
        break; }
      case "magicdesk": {
        const Bt = lift(B, 0.6, 0.1);
        Bt(1.2, 0.1, 0.6, c, 0, 0.6, 0); Bt(0.1, 0.6, 0.6, c, -0.55, 0, 0); Bt(0.1, 0.6, 0.6, c, 0.55, 0, 0);
        chairV(B, 0, 0.65, 0, -1, 0x4A2A30);
        Bt(0.4, 0.1, 0.3, 0xE8D8B0, -0.2, 0.7, 0, 0, (i, j, k) => (i + k) % 3 === 0 ? 0x8E2A3A : 0xE8D8B0);   // 畫著法陣的羊皮紙
        Bt(0.3, 0.1, 0.2, 0x5A1E2E, 0.25, 0.7, -0.1); Bt(0.3, 0.1, 0.2, 0x3A1A4A, 0.25, 0.8, -0.1);   // 魔法書
        Bt(0.1, 0.2, 0.1, 0x8EE0C8, 0.45, 0.7, 0.1, F_GLOW); Bt(0.1, 0.1, 0.1, 0xC88EE8, 0.35, 0.7, 0.15, F_GLOW);   // 玻璃瓶
        Bt(0.1, 0.1, 0.1, 0xB89BFF, -0.45, 0.7, -0.15, F_GLOW);   // 水晶
        candleV(B, -0.45, 0.7, 0.15, 0.2); Bt.light(-0.45, 0.95, 0.15, 0xFFA040, 0.7);
        break; }
      case "classroom": {
        const Bt = lift(B, 0.5, 0.15);
        const rows = o.rows || 2, cols = o.cols || 3;
        for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
          const x = (k - (cols - 1) / 2) * 1.4, z = (r - (rows - 1) / 2) * 1.05;
          Bt(0.8, 0.1, 0.4, c, x, 0.5, z - 0.15); Bt(0.1, 0.5, 0.4, 0x6B6E78, x - 0.35, 0, z - 0.15); Bt(0.1, 0.5, 0.4, 0x6B6E78, x + 0.35, 0, z - 0.15);
          Bt(0.3, 0.1, 0.2, pick(BOOKS, r * 3 + k), x + 0.1, 0.6, z - 0.15);
          chairV(B, x, z + 0.35, 0, -1, 0x6B5A4A);
        }
        const bz = -(rows - 1) / 2 * 1.05 - 0.75;
        Bt(2.4, 1.0, 0.1, 0x2F4A3A, 0, 0.9, bz, 0, (i, j) => (i === 0 || i === 23 || j === 0 || j === 9) ? 0x8E6A45 : 0x2F4A3A);
        Bt(0.6, 0.1, 0.1, 0xF4F0E8, -0.3, 1.5, bz + 0.05); Bt(0.4, 0.1, 0.1, 0xF4F0E8, 0.4, 1.3, bz + 0.05); Bt(0.8, 0.1, 0.1, 0xF4F0E8, 0, 1.1, bz + 0.05);
        Bt(0.8, 0.8, 0.4, 0x8E6A45, 1.6, 0, bz + 0.4);
        break; }
      case "shelf": {
        const h = o.h || 1.7, fc = c;
        shelfBody(B, CUR_ST, h, fc);
        for (let r = 0; r < Math.floor(h / 0.4); r++) shelfRow(B, -0.4, 0.4, 0.1 + r * 0.4, 0.2, r * 5 + (o.seed || 0), o.pal, o.mostlyBooks);
        shelfTop(B, -0.4, 0.4, h, 0.2, o.seed || 0);
        if (o.jars) for (let i = 0; i < 3; i++) B(0.1, 0.2, 0.1, [0x8EE0C8, 0xC88EE8, 0xE8C88E][i], -0.3 + i * 0.3, 0.1 + 2 * 0.4, 0.25, i === 1 ? F_GLOW : 0);
        if (o.candle) { candleV(B, 0.3, h, 0.15, 0.2); B.light(0.3, h + 0.3, 0.2, 0xFFA040, 0.6); }
        break; }
      case "counter": {
        const h = o.low ? 0.75 : 0.95;
        B(1.6, h, 0.5, c, 0, 0, 0, 0, (i, j) => j % 2 === 0 && j > 0 ? mix(c, 0x000000, 0.12) : c); B(1.8, 0.1, 0.6, 0xD8CBB8, 0, h, 0);
        for (const x of [-0.45, 0.45]) { B(0.4, 0.1, 0.4, 0x5A3B26, x, o.low ? 0.35 : 0.6, 0.65); B(0.1, o.low ? 0.35 : 0.6, 0.1, 0x3B3F4A, x, 0, 0.65); }
        for (let i = 0; i < 3; i++) B(0.1, 0.2, 0.1, [0xE8A87C, 0xC0603F, 0xF4F0E8][i], -0.5 + i * 0.35, h + 0.1, -0.1);
        if (o.register) { B(0.3, 0.2, 0.2, 0x3B3F4A, 0.55, h + 0.1, 0); B(0.2, 0.1, 0.1, 0x8EE0A8, 0.55, h + 0.3, -0.05, F_GLOW); }
        break; }
      case "stove":
        B(0.8, 0.8, 0.6, 0x3B3F4A, 0, 0, 0); B(0.8, 0.1, 0.6, 0x22252C, 0, 0.8, 0);
        B(0.3, 0.2, 0.3, 0x9A9A9A, -0.15, 0.9, 0); B(0.2, 0.1, 0.2, 0xFF7A3A, 0.2, 0.9, 0.05, F_GLOW);
        B(0.6, 0.2, 0.1, 0x22252C, 0, 0.2, 0.3, 0, (i) => i % 2 ? 0xFF8A3A : 0x22252C); break;
      case "oven":   // 烤麵包的磚窯
        B(1.0, 1.0, 0.8, 0xA8644C, 0, 0, 0, 0, (i, j, k) => ((j % 2 ? i : i + 1) % 3 === 0 || j % 2 === 0) ? 0x8A4E3A : 0xA8644C);
        B(0.8, 0.2, 0.6, 0xA8644C, 0, 1.0, 0); B(0.6, 0.1, 0.4, 0xA8644C, 0, 1.2, 0); B(0.2, 0.6, 0.2, 0x6E4A30, 0, 1.3, -0.1);
        B(0.4, 0.4, 0.1, 0x1E1614, 0, 0.3, 0.4); B(0.2, 0.1, 0.1, 0xFF8A2A, 0, 0.3, 0.42, F_GLOW); B(0.1, 0.2, 0.1, 0xFFC84A, 0.1, 0.3, 0.42, F_GLOW);
        B.light(0, 0.5, 0.6, 0xFF9A4A, 0.8); break;
      case "pans":
        B(1.2, 0.1, 0.1, 0x3B3F4A, 0, 1.8, 0.05);
        for (let i = 0; i < 4; i++) { B(0.1, 0.3, 0.1, 0x3B3F4A, -0.45 + i * 0.3, 1.5, 0.05); B(0.3, 0.2, 0.1, [0x9A9A9A, 0xC07040, 0x9A9A9A, 0x3B3F4A][i], -0.45 + i * 0.3, 1.3, 0.05); } break;
      case "breadrack":
        B(0.9, 1.4, 0.4, 0x6B4A30, 0, 0, 0.15, 0, (i, j, k) => k > 0 && i > 0 && i < 8 && j % 4 !== 0 ? 0x2A1E16 : 0x6B4A30);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 3; i++) B(0.2, 0.1, 0.2, pick([0xD8A050, 0xC08040, 0xE8C070], r + i), -0.25 + i * 0.25, 0.1 + r * 0.4, 0.2); break;
      case "menuboard":
        B(0.8, 0.9, 0.1, 0x2A2A2A, 0, 1.2, 0.05, 0, (i, j) => (i === 0 || i === 7 || j === 0 || j === 8) ? 0x8E6A45 : 0x2A2A2A);
        for (let j = 0; j < 4; j++) B(0.4 + (j % 2) * 0.1, 0.1, 0.1, j % 2 ? 0xF4D890 : 0xF4F0E8, -0.05, 1.35 + j * 0.15, 0.1); break;
      case "catbed":
        B(0.5, 0.1, 0.4, 0xC85A4A, 0, 0, 0); B(0.5, 0.2, 0.1, 0xC85A4A, 0, 0.1, -0.15);
        B(0.3, 0.2, 0.2, 0xE8A050, 0, 0.1, 0.05); B(0.1, 0.1, 0.1, 0xE8A050, -0.1, 0.3, 0.05); B(0.1, 0.1, 0.1, 0xE8A050, 0.1, 0.3, 0.05); break;
      case "drums":
        B(0.6, 0.6, 0.3, c, 0, 0, 0.1, 0, (i, j) => (i === 0 || i === 5 || j === 0 || j === 5) ? 0xE8E4DC : c);
        B(0.3, 0.1, 0.3, 0xE8E4DC, -0.45, 0.5, -0.05); B(0.1, 0.5, 0.1, 0x9A9A9A, -0.45, 0, -0.05);
        B(0.3, 0.2, 0.3, c, 0.2, 0.6, -0.05); B(0.3, 0.2, 0.3, c, -0.15, 0.6, -0.05);
        B(0.1, 1.0, 0.1, 0x9A9A9A, 0.55, 0, -0.1); B(0.5, 0.1, 0.5, 0xD8B04A, 0.55, 1.0, -0.1);
        B(0.1, 1.1, 0.1, 0x9A9A9A, -0.6, 0, -0.3); B(0.4, 0.1, 0.4, 0xD8B04A, -0.6, 1.1, -0.3);
        B(0.3, 0.1, 0.3, 0x2B2B2B, 0, 0.35, -0.5); B(0.1, 0.35, 0.1, 0x2B2B2B, 0, 0, -0.5); break;
      case "bench":
        B(1.2, 0.1, 0.6, c, 0, 0.7, 0);
        for (const dx of [-0.55, 0.55]) for (const dz of [-0.25, 0.25]) B(0.1, 0.7, 0.1, 0x3B3F4A, dx, 0, dz);
        B(0.2, 0.2, 0.2, 0x5A5A5A, -0.4, 0.8, -0.1); B(0.3, 0.1, 0.1, 0xC0C0C0, 0.1, 0.8, 0.05); B(0.1, 0.1, 0.1, 0xD8B04A, 0.35, 0.8, -0.15);
        if (o.radio) { B(0.4, 0.3, 0.2, 0x8A5A3A, -0.1, 0.8, -0.1); B(0.2, 0.2, 0.1, 0x3B3F4A, -0.15, 0.85, 0.0); B(0.1, 0.1, 0.1, 0xFF6A3A, 0.05, 0.9, 0.0, F_GLOW); }
        if (o.anvil) { B(0.3, 0.2, 0.2, 0x4A4A52, 0.3, 0.8, -0.1); B(0.1, 0.1, 0.1, 0xFF8A3A, 0.3, 1.0, -0.1, F_GLOW); }
        break;
      case "toolwall":
        B(1.3, 0.9, 0.1, 0xB59570, 0, 1.3, 0.05, 0, (i, j) => (i + j) % 2 ? 0xB59570 : 0xA8885F);   // 掛在工作台上方（台面上的東西最高到 1.2 公尺）
        for (let i = 0; i < 6; i++) B(0.1, 0.2 + (i % 3) * 0.1, 0.1, [0x9A9A9A, 0xC0603F, 0x2FA85C][i % 3], -0.5 + i * 0.2, 1.5, 0.12); break;
      case "rug": {
        const w = o.w || 1.6, d = o.d || 1.2, c2 = o.c2 || 0xD8A75A;
        B.paint(w, d, c, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? c2 : ((i + k) % 4 === 0 ? mix(c, 0xFFFFFF, 0.15) : c)); break; }
      case "ritual": {   // 地上的法陣
        const r = o.r || 0.7, col = o.glow || 0xB04AE8;
        B.paint(r * 2, r * 2, 0, 0, 0, (i, j, k, ni) => { const dx = i - ni / 2 + 0.5, dz = k - ni / 2 + 0.5, d = Math.hypot(dx, dz); return Math.abs(d - ni / 2 + 1) < 0.7 || Math.abs(d - ni / 3) < 0.5 || Math.abs(dx) + Math.abs(dz) === Math.floor(ni / 3) ? col : null; });
        for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; candleV(B, Math.cos(a) * (r + 0.1), 0, Math.sin(a) * (r + 0.1), 0.2 + (i % 2) * 0.1); }
        B.light(0, 0.4, 0, o.lightC || 0xFF9A4A, 0.9); break; }
      case "skulls":   // 牆上的羊頭骨
        for (let i = 0; i < (o.n || 3); i++) {
          const x = (i - ((o.n || 3) - 1) / 2) * 0.5, y = 1.4 + (i % 2) * 0.2;
          B(0.3, 0.3, 0.2, 0xE8DCC8, x, y, 0.1); B(0.2, 0.1, 0.1, 0xE8DCC8, x, y - 0.1, 0.15);
          B(0.1, 0.1, 0.1, 0x2A1E1E, x - 0.1, y + 0.15, 0.2); B(0.1, 0.1, 0.1, 0x2A1E1E, x + 0.1, y + 0.15, 0.2);
          B(0.1, 0.2, 0.1, 0xC8B898, x - 0.2, y + 0.2, 0.1); B(0.1, 0.1, 0.1, 0xC8B898, x - 0.25, y + 0.1, 0.15);
          B(0.1, 0.2, 0.1, 0xC8B898, x + 0.2, y + 0.2, 0.1); B(0.1, 0.1, 0.1, 0xC8B898, x + 0.25, y + 0.1, 0.15);
        } break;
      case "dimbox":   // 白的「通往別的維度的箱子」
        B(0.7, 0.5, 0.5, 0x2A1E3A, 0, 0, 0, 0, (i, j, k) => (i === 0 || i === 6 || j === 0) ? 0x7A4AA8 : 0x2A1E3A);
        B(0.5, 0.1, 0.3, 0xC88EFF, 0, 0.5, 0, F_GLOW); B(0.7, 0.4, 0.1, 0x2A1E3A, 0, 0.5, -0.25);
        B(0.1, 0.1, 0.1, 0xE8C8FF, -0.1, 0.8, 0.05, F_GLOW); B(0.1, 0.1, 0.1, 0xE8C8FF, 0.15, 0.95, 0, F_GLOW);
        B.light(0, 0.7, 0, 0xB070FF, 0.8); break;
      case "labelwall":   // 貼歪的標籤
        for (let i = 0; i < 6; i++) B(0.2, 0.1, 0.1, [0xF4F0E4, 0xF6E08A, 0xF2A8C8][i % 3], -0.5 + i * 0.2, 1.0 + (i * 37 % 5) * 0.12, 0.05); break;
      case "junk":   // 白撿回來的小東西、果醬罐
        B(0.6, 0.3, 0.5, 0x5A3B4A, 0, 0, 0); B(0.1, 0.2, 0.1, 0xD83A4A, -0.2, 0.3, 0); B(0.1, 0.2, 0.1, 0xD83A4A, -0.1, 0.3, 0.1);
        B(0.2, 0.1, 0.2, 0xE8C060, 0.1, 0.3, -0.1); B(0.1, 0.3, 0.1, 0x8EA0C8, 0.2, 0.3, 0.1); B(0.2, 0.2, 0.1, 0xF2B5C9, 0, 0.4, -0.1); break;
      case "clock":
        B(0.4, 0.4, 0.1, 0x3A2A22, 0, 1.6, 0.05); B(0.2, 0.2, 0.1, 0xF4F0E4, 0, 1.7, 0.1); B(0.1, 0.1, 0.1, 0x2A1E1E, 0, 1.75, 0.13); break;
      case "altar":
        B(1.0, 0.6, 0.5, 0x2A1A2A, 0, 0, 0, 0, (i, j) => j === 5 ? 0x5A1E2E : 0x2A1A2A);
        B(0.3, 0.1, 0.2, 0xC8B868, 0, 0.6, 0, F_GLOW);   // 發光的禁書
        B(0.2, 0.2, 0.2, 0xE8DCC8, 0.35, 0.6, -0.1); B(0.1, 0.1, 0.1, 0x2A1E1E, 0.3, 0.7, -0.0);
        candleV(B, -0.35, 0.6, -0.1, 0.3); candleV(B, 0.35, 0.8, -0.1, 0.1);
        B.light(0, 0.9, 0, 0xFF8A3A, 0.9); break;
      case "banners":   // 符號布條
        for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.6; B(0.3, 0.9, 0.1, 0x3A1A2A, x, 1.0, 0.05, 0, (a, b) => (b === 4 && a === 1) || (b === 6 && a !== 1) ? 0xB04AE8 : 0x3A1A2A); } break;
      case "candles":
        for (let i = 0; i < (o.n || 4); i++) candleV(B, (i % 2) * 0.2 - 0.1, (o.y || 0), Math.floor(i / 2) * 0.2 - 0.1, 0.1 + (i % 3) * 0.1);
        B.light(0, (o.y || 0) + 0.4, 0, 0xFF9A4A, o.power || 0.8); break;
      case "herbs":
        B(1.0, 0.1, 0.1, 0x5A4632, 0, 2.0, 0.1);
        for (let i = 0; i < 5; i++) B(0.1, 0.3 + (i % 2) * 0.1, 0.1, pick([0x6E8A4E, 0x8A6E4E, 0x9A8AC8], i), -0.4 + i * 0.2, 1.6, 0.1); break;
      case "telescope":
        B(0.1, 0.8, 0.1, 0x3B3F4A, 0, 0, 0); B(0.1, 0.1, 0.4, 0x3B3F4A, 0, 0.1, 0); B(0.4, 0.1, 0.1, 0x3B3F4A, 0, 0.1, 0);
        B(0.2, 0.2, 0.6, 0xD8B04A, 0, 0.8, 0.1); break;
      case "vanity":
        B(0.8, 0.6, 0.4, c, 0, 0, 0); B(0.6, 0.7, 0.1, 0xC8E0F0, 0, 0.7, -0.15, 0, (i, j) => (i === 0 || i === 5 || j === 6) ? c : 0xC8E0F0);
        B(0.1, 0.1, 0.1, 0xF07A9A, -0.2, 0.6, 0.05); B(0.1, 0.2, 0.1, 0xE8C0E0, 0.2, 0.6, 0.05); break;
      case "computer": {   // 多螢幕電腦桌（科技風）
        const Bt = lift(B, 0.6, 0.1);
        Bt(1.4, 0.1, 0.6, 0x22262E, 0, 0.6, 0); Bt(0.1, 0.6, 0.6, 0x22262E, -0.65, 0, 0); Bt(0.1, 0.6, 0.6, 0x22262E, 0.65, 0, 0);
        Bt(1.4, 0.1, 0.1, 0x8EEA3A, 0, 0.55, 0.3, F_GLOW);
        for (const [x, ry] of [[-0.45, 0], [0, 0], [0.45, 0]]) { Bt(0.4, 0.3, 0.1, 0x111418, x, 0.8, -0.2); Bt(0.3, 0.2, 0.1, x ? 0x4AC8E8 : 0x8EEA3A, x, 0.85, -0.15, F_GLOW); Bt(0.1, 0.1, 0.1, 0x111418, x, 0.7, -0.2); }
        Bt(0.5, 0.1, 0.2, 0x333844, 0, 0.7, 0.1); Bt(0.1, 0.1, 0.1, 0x8EEA3A, 0.25, 0.7, 0.1, F_GLOW);
        Bt.light(0, 1.0, 0.2, 0x7AE8C8, 0.8);
        // 電競椅
        Bt(0.5, 0.1, 0.5, 0x22262E, 0, 0.4, 0.6); Bt(0.1, 0.4, 0.1, 0x555A66, 0, 0, 0.6);
        Bt(0.5, 0.7, 0.1, 0x22262E, 0, 0.5, 0.85, 0, (i, j) => (i === 0 || i === 4) ? 0x8EEA3A : 0x22262E);
        break; }
      case "servers":
        for (let k = 0; k < 2; k++) B(0.5, 1.6, 0.5, 0x1A1E26, -0.3 + k * 0.6, 0, 0, 0, (i, j, kk, ni, nj, nk) => kk === nk - 1 && j % 2 === 1 && i > 0 && i < 4 ? ((i + j + k) % 3 === 0 ? 0x8EEA3A : (i + j) % 4 === 0 ? 0x4AC8E8 : 0x2A303A) : 0x1A1E26, F_GLOW * 0);
        for (let j = 0; j < 7; j++) { B(0.1, 0.1, 0.1, pick([0x8EEA3A, 0x4AC8E8, 0xFF5A3A], j), -0.4, 0.2 + j * 0.2, 0.26, F_GLOW); B(0.1, 0.1, 0.1, pick([0x4AC8E8, 0x8EEA3A], j), 0.2, 0.3 + j * 0.2, 0.26, F_GLOW); }
        break;
      case "ledstrip":
        B(o.w || 3, 0.1, 0.1, o.c || 0x8EEA3A, 0, o.y || 2.2, 0.05, F_GLOW); break;
      case "arm":   // 機械手臂工作台
        B(1.0, 0.7, 0.6, 0x3A3F4A, 0, 0, 0); B(1.0, 0.1, 0.6, 0x555A66, 0, 0.7, 0);
        B(0.2, 0.2, 0.2, 0x8EEA3A, 0.3, 0.8, -0.1); B(0.1, 0.4, 0.1, 0xC8C8D0, 0.3, 1.0, -0.1); B(0.4, 0.1, 0.1, 0xC8C8D0, 0.15, 1.4, -0.1); B(0.1, 0.2, 0.1, 0xFFB040, -0.05, 1.2, -0.1);
        B(0.3, 0.1, 0.2, 0x2FA85C, -0.25, 0.8, 0.05); B(0.1, 0.1, 0.1, 0xFF5A3A, -0.35, 0.9, 0.05, F_GLOW); break;
      case "cables":
        for (let i = 0; i < 12; i++) B(0.1, 0.1, 0.1, i % 3 ? 0x2A2E36 : 0x8EEA3A, -0.6 + i * 0.1, 0, Math.sin(i) * 0.15); break;
      case "medkit":
        B(0.4, 0.3, 0.2, 0xF4F0E8, 0, 0.9, 0.1); B(0.2, 0.1, 0.1, 0xD8282A, 0, 1.0, 0.15); B(0.1, 0.2, 0.1, 0xD8282A, 0, 0.95, 0.15); break;
      case "plant":
        B(0.3, 0.3, 0.3, 0xB86A45, 0, 0, 0); B(0.3, 0.1, 0.3, 0x4A3020, 0, 0.3, 0); leaves(B, 0, 0.4, 0, 0.25, Math.round((o.seed || 3) * 7)); break;
      case "dryplant":
        B(0.3, 0.3, 0.3, 0x3A2A2A, 0, 0, 0); for (let i = 0; i < 6; i++) B(0.1, 0.3 + (i % 3) * 0.1, 0.1, pick([0x6A4A3A, 0x4A3A3A, 0x7A5A4A], i), -0.1 + (i % 3) * 0.1, 0.3, -0.05 + Math.floor(i / 3) * 0.1); break;
      case "poster":
        B(0.6, 0.8, 0.1, c, 0, 1.0, 0.05, 0, (i, j) => (j > 2 && j < 7 && i > 0 && i < 5) ? (o.c2 || 0xF4F0E8) : c); break;
      case "oillamp": {   // 油燈：黃銅底座、玻璃燈罩裡一點火光；books:true 底下墊一疊書
        let y = 0;
        if (o.books) { for (let i = 0; i < 3; i++) B(0.3 - (i % 2) * 0.1, 0.1, 0.2, pick(BOOKS, i + (o.seed || 0)), (i % 2) * 0.05, i * 0.1, 0); y = 0.3; }
        const brass = 0xC89A4A;
        B(0.2, 0.1, 0.2, brass, 0, y, 0); B(0.1, 0.1, 0.1, mix(brass, 0x000000, 0.2), 0, y + 0.1, 0);
        B(0.2, 0.2, 0.2, 0xFFD890, 0, y + 0.2, 0, F_GLOW); B(0.1, 0.1, 0.1, 0x3B3F4A, 0, y + 0.4, 0);
        B.light(0, y + 0.3, 0, 0xFFA040, 0.45); break; }
      case "island": {   // 店中間的展示台：一圈小商品
        const cc = c || 0x7A5638;
        B(1.4, 0.8, 0.8, cc, 0, 0, 0, 0, (i, j) => j % 3 === 0 ? mix(cc, 0x000000, 0.15) : cc); B(1.5, 0.1, 0.9, mix(cc, 0xFFFFFF, 0.12), 0, 0.8, 0);
        for (let k = 0; k < 4; k++) trinket(B, -0.5 + k * 0.33, 0.9, -0.2, k + (o.seed || 0) * 3);
        books(B, -0.6, 0.1, 0.9, 0.2, 0.2, o.seed || 4); trinket(B, 0.4, 0.9, 0.2, (o.seed || 0) + 9);
        break; }
      case "curio": {   // 玻璃展示櫃：一格一格擺滿收藏
        const cc = c || 0x5A3B26;
        B(0.9, 1.9, 0.4, cc, 0, 0, 0.15, 0, (i, j, k, ni, nj, nk) => (i === 0 || i === ni - 1 || j === 0 || j === nj - 1 || j % 5 === 0) ? cc : k === nk - 1 ? null : 0x2A1E16);
        for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) trinket(B, -0.25 + k * 0.25, 0.1 + r * 0.5, 0.2, r * 7 + k + (o.seed || 0));
        B(0.7, 0.4, 0.1, 0xC8E0E8, 0, 1.4, 0.35, F_WIN);
        break; }
      case "frames": {   // 牆上一組大小不一的相框
        const fr = [[-0.35, 1.5, 0.3, 0.4], [0.05, 1.65, 0.3, 0.3], [0.35, 1.45, 0.2, 0.3], [-0.05, 1.3, 0.2, 0.2], [0.3, 1.85, 0.2, 0.2]];
        fr.forEach(([x, y, w, h], i) => { B(w + 0.1, h + 0.1, 0.1, i % 2 ? 0x6A4630 : 0xD8B060, x, y, 0.05); B(w - 0.1 > 0 ? w - 0.1 : 0.1, h - 0.1 > 0 ? h - 0.1 : 0.1, 0.1, pick([0x8AB0C8, 0xE8B0A0, 0x9AC08A, 0xF0D890, 0xB8A0D8], i + (o.seed || 0)), x, y + 0.1, 0.1); });
        break; }
      case "wallshelf":   // 牆上的層板，放書、小盆栽、瓶子
        B(1.0, 0.1, 0.3, c || 0x8A5E3E, 0, 1.4, 0.15); B(0.1, 0.2, 0.2, 0x3B3F4A, -0.4, 1.3, 0.1); B(0.1, 0.2, 0.2, 0x3B3F4A, 0.4, 1.3, 0.1);
        books(B, -0.45, 0.05, 1.5, 0.15, 0.2, o.seed || 3);
        B(0.2, 0.2, 0.2, 0xB8683E, 0.2, 1.5, 0.15); B(0.2, 0.2, 0.2, 0x5E9A4E, 0.2, 1.7, 0.15); B(0.1, 0.2, 0.1, pick([0x8EE0C8, 0xE8A0B0, 0xF0D890], o.seed || 1), 0.4, 1.5, 0.15);
        break;
      case "hangplant":   // 掛在牆上的垂吊植物
        B(0.1, 0.3, 0.1, 0x3B3F4A, 0, 1.8, 0.1); B(0.3, 0.2, 0.3, 0xB8683E, 0, 1.6, 0.2);
        for (let i = 0; i < 6; i++) B(0.1, 0.2 + (i % 3) * 0.1, 0.1, pick([0x5E9A4E, 0x4E8A44, 0x7AB05E], i), -0.15 + (i % 4) * 0.1, 1.35 - (i % 3) * 0.1, 0.15 + (i % 2) * 0.1);
        break;
      case "pots":   // 牆邊一排小盆栽
        for (let i = 0; i < 3; i++) { const x = -0.25 + i * 0.25, h = 0.2 + (i % 2) * 0.1; B(0.2, h, 0.2, pick([0xB8683E, 0xE8E0D0, 0x5A7A9A], i + (o.seed || 0)), x, 0, 0.15); leaves(B, x, h, 0.15, 0.15 + (i % 2) * 0.05, i * 5 + (o.seed || 0)); }
        break;
      case "sconce":   // 壁燈：掛在牆上的小燈
        B(0.1, 0.3, 0.1, 0x3B3F4A, 0, 1.5, 0.05); B(0.3, 0.1, 0.2, 0x3B3F4A, 0, 1.75, 0.1); B(0.2, 0.2, 0.2, 0xFFE6A8, 0, 1.6, 0.15, F_GLOW);
        B.light(0, 1.7, 0.35, 0xFFB060, 0.6); break;
      case "candle":
        B(0.3, 0.5, 0.3, 0x3B2E2A, 0, 0, 0); candleV(B, 0, 0.5, 0, 0.2); B.light(0, 0.8, 0, 0xFFA040, 0.8); break;
      case "perch":
        B(0.1, 1.2, 0.1, 0x5A4632, 0, 0, 0); B(0.4, 0.1, 0.1, 0x5A4632, 0, 1.2, 0);
        B(0.3, 0.3, 0.2, 0x8A6A4A, 0, 1.3, 0); B(0.1, 0.1, 0.1, 0xFFD24A, -0.05, 1.5, 0.1, F_GLOW); B(0.1, 0.1, 0.1, 0xFFD24A, 0.07, 1.5, 0.1, F_GLOW); break;
      case "cauldron":
        B(0.6, 0.4, 0.6, 0x22252C, 0, 0.1, 0); B(0.4, 0.1, 0.4, 0x22252C, 0, 0, 0); B(0.4, 0.1, 0.4, 0x5ED38A, 0, 0.5, 0, F_GLOW);
        B(0.1, 0.1, 0.1, 0xA8F0C0, 0.05, 0.7, 0, F_GLOW); B.light(0, 0.8, 0, 0x5ED38A, 0.7); break;
      case "crystal":
        B(0.4, 0.3, 0.4, 0x3B2E2A, 0, 0.6, 0); B(0.2, 0.2, 0.2, 0xB89BFF, 0, 0.9, 0, F_GLOW); B(0.1, 0.6, 0.1, 0x3B2E2A, 0, 0, 0); break;
      case "mount":
        B(0.4, 0.4, 0.1, 0x5A4632, 0, 1.3, 0.05); B(0.2, 0.2, 0.2, 0x8A6A4A, 0, 1.5, 0.15); B(0.1, 0.1, 0.1, 0x2A1E1E, -0.05, 1.6, 0.25);
        B(0.1, 0.3, 0.1, 0xE8DCC8, -0.15, 1.7, 0.15); B(0.1, 0.3, 0.1, 0xE8DCC8, 0.15, 1.7, 0.15); break;
      case "butterflies":
        B(0.6, 0.5, 0.1, 0x3A2A22, 0, 1.2, 0.05); B(0.5, 0.4, 0.1, 0xC8D8E0, 0, 1.25, 0.1);
        B(0.1, 0.1, 0.1, 0x4A8AD8, -0.1, 1.4, 0.15); B(0.1, 0.1, 0.1, 0xE8A040, 0.1, 1.3, 0.15); B(0.1, 0.1, 0.1, 0x8E5E9A, 0, 1.5, 0.15); break;
      case "typewriter": {
        const Bt = lift(B, 0.6, 0.1);
        Bt(0.6, 0.1, 0.4, 0x5A4632, 0, 0.6, 0); Bt(0.1, 0.6, 0.4, 0x5A4632, -0.25, 0, 0); Bt(0.1, 0.6, 0.4, 0x5A4632, 0.25, 0, 0);
        Bt(0.3, 0.1, 0.2, 0x2A2A2E, 0, 0.7, 0); Bt(0.2, 0.2, 0.1, 0xF4F0E8, 0, 0.8, -0.05); break; }
      case "record":
        B(0.6, 0.5, 0.4, 0x3A2A22, 0, 0, 0); B(0.4, 0.1, 0.4, 0x1A1A1E, 0, 0.5, 0); B(0.1, 0.1, 0.1, 0xD83A4A, 0, 0.6, 0); break;
      case "amp":
        B(0.5, 0.6, 0.4, 0x22252C, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => k === nk - 1 && i > 0 && i < 4 && j > 0 && j < 5 ? 0x3B3F4A : 0x22252C); B(0.1, 0.1, 0.1, 0xFF5A3A, 0.15, 0.5, 0.2, F_GLOW); break;
      case "sheets":   // 散在地上的鼓譜、衣服堆
        B.paint(0.3, 0.2, 0xF4F0E8, -0.3, 0); B.paint(0.2, 0.3, 0xF4F0E8, 0.1, 0.2); B.paint(0.3, 0.2, 0xF4F0E8, 0.3, -0.2);
        B(0.4, 0.1, 0.3, 0x3A3A44, -0.2, 0, -0.3); B(0.3, 0.1, 0.2, 0xB8282A, -0.15, 0.1, -0.3); B(0.1, 0.1, 0.3, 0xD8B88A, 0.4, 0, 0.3); break;
      case "tank":
        B(1.0, 0.4, 0.4, 0x3B3F4A, 0, 0, 0.2); B(1.0, 0.5, 0.4, 0x2E8B9A, 0, 0.4, 0.2, F_GLOW, (i, j) => j === 0 ? 0xD8C890 : (i === 3 && j < 3) ? 0x3E8A4E : (i + j) % 7 === 0 ? 0xFF9A4A : 0x2E8B9A);
        B.light(0, 0.7, 0.3, 0x4AB8D8, 0.5); break;
      case "rods":
        for (let i = 0; i < 3; i++) B(0.1, 1.8, 0.1, 0x3B2E2A, -0.2 + i * 0.2, 0, 0.1); B(0.8, 0.1, 0.1, 0x5A4632, 0, 1.2, 0.05); break;
      case "lifebuoy":
        B(0.5, 0.5, 0.1, 0xF4F0E8, 0, 1.2, 0.05, 0, (i, j) => (i > 0 && i < 4 && j > 0 && j < 4) ? null : ((i + j) % 2 ? 0xD8282A : 0xF4F0E8)); break;
      case "net":
        B(0.4, 0.3, 0.3, 0x8A6A4A, 0, 0, 0); B(0.3, 0.1, 0.3, 0x5A8A9A, 0, 0.3, 0); B(0.8, 0.6, 0.1, 0xC8B888, 0.5, 1.1, 0.05, 0, (i, j) => (i + j) % 2 ? 0xC8B888 : null); break;
      case "fridge":
        B(0.7, 1.8, 0.6, 0xF4F0E8, 0, 0, 0, 0, (i, j) => j === 11 ? 0xD8D4CC : 0xF4F0E8); B(0.1, 0.5, 0.1, 0x9A9A9A, 0.25, 0.9, 0.32);
        for (let i = 0; i < 4; i++) B(0.1, 0.1, 0.1, [0xE0578A, 0xF2C14E, 0x2FA85C, 0x4A6FA5][i], -0.15 + (i % 2) * 0.2, 1.3 + Math.floor(i / 2) * 0.2, 0.32); break;
      case "snacks":
        B(0.6, 0.2, 0.4, 0xE8C060, 0, 0, 0); B(0.3, 0.3, 0.2, 0xD8402A, -0.1, 0.2, 0); B(0.2, 0.2, 0.2, 0x4AA8E8, 0.2, 0.2, 0.05); B(0.2, 0.1, 0.2, 0xF2B5C9, 0, 0.5, 0); break;
      case "stars":
        for (let i = 0; i < 8; i++) B(0.1, 0.1, 0.1, 0xE8D8FF, Math.cos(i * 1.7) * 0.8, 2.0 + (i % 3) * 0.15, Math.sin(i * 1.7) * 0.6, F_GLOW); break;
      case "starwall":
        for (let i = 0; i < 5; i++) B(0.1, 0.1, 0.1, 0xF4D35E, -0.4 + i * 0.2, 1.2 + (i % 2) * 0.3, 0.05); break;
      case "chimes":
        B(0.6, 0.1, 0.1, 0x5A4632, 0, 1.9, 0); for (let i = 0; i < 5; i++) B(0.1, 0.3 + (i % 3) * 0.1, 0.1, 0xC0C0C0, -0.24 + i * 0.12, 1.5, 0); break;
      case "display_rack":   // 金工作品展示架
        B(0.8, 1.2, 0.3, 0x3B3F4A, 0, 0, 0.1, 0, (i, j, k) => k > 0 && i > 0 && i < 7 && j % 4 !== 0 ? 0x22252C : 0x3B3F4A);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 2; i++) B(0.1, 0.2, 0.1, pick([0xC8C8D0, 0xD8B04A, 0xB87050], r + i), -0.15 + i * 0.3, 0.1 + r * 0.4, 0.15); break;
      case "lights": {
        const w = o.w || 3.0;
        for (let i = 0; i < 14; i++) B(0.1, 0.1, 0.1, pick([0xFFE08A, 0xFF9A6A, 0x9AD8FF, 0xFFE08A], i), -w / 2 + i * (w / 13), 2.0 - Math.round(Math.sin(i / 13 * Math.PI) * 1.5) * 0.1, 0.1, F_GLOW);
        break; }
      case "display":
        B(0.9, 0.7, 0.5, 0xE8DCC8, 0, 0, 0); B(0.9, 0.1, 0.5, 0xD8CBB8, 0, 0.7, 0);
        B(0.9, 0.4, 0.1, 0xCFE8F0, 0, 0.8, 0.2); B(0.1, 0.4, 0.5, 0xCFE8F0, -0.4, 0.8, 0); B(0.1, 0.4, 0.5, 0xCFE8F0, 0.4, 0.8, 0); B(0.9, 0.1, 0.5, 0xCFE8F0, 0, 1.2, 0);
        for (let i = 0; i < 3; i++) B(0.2, 0.2, 0.2, (o.items || [0xF2B5C9, 0xE8A87C, 0xF4E1A6])[i], -0.25 + i * 0.25, 0.8, 0);
        if (o.light) B.light(0, 1.0, 0, 0xFFE6C8, 0.3);
        break;
      case "statue":
        B(0.5, 0.4, 0.5, 0xC8C0B0, 0, 0, 0); B(0.3, 0.6, 0.3, 0xD8D0C0, 0, 0.4, 0); B(0.2, 0.2, 0.2, 0xD8D0C0, 0, 1.0, 0); B(0.1, 0.3, 0.1, 0xD8D0C0, 0.2, 0.7, 0); break;
      case "newsstand": {   // 書報攤（v3.30）：木頭攤子、斜放的雜誌架、成疊的報紙、條紋雨遮、側邊海報（真實公尺，除以 o.k）
        const K = o.k || 1, S = v => Math.round(v / K * 1000) / 1000;
        const b = (w, h, d, cc, x, y, z, f, p) => B(S(w), S(h), S(d), cc, S(x), S(y), S(z), f || 0, p);
        const wd = 0x7A5A3E, wd2 = 0x5E4430, aw = o.c || 0x2F6B5A;
        b(1.8, 0.9, 0.7, wd, 0, 0, 0, 0, (i, j) => j === 0 ? wd2 : (i % 6 === 0 ? wd2 : wd));
        b(1.9, 0.1, 0.8, 0xC8B088, 0, 0.9, 0.05);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) b(0.2, 0.3, 0.1, pick([0xC0603F, 0x4A6FA5, 0xE0B54A, 0x2F8A6A, 0xD98AA0, 0x7C5CC4, 0xF4F0E4, 0x3A3A3A], i * 3 + r * 5 + 1), -0.75 + i * 0.25, 1.0 + r * 0.32, -0.3 + r * 0.08);
        for (let r = 0; r < 3; r++) b(1.8, 0.1, 0.1, wd2, 0, 0.95 + r * 0.32, -0.25 + r * 0.08);
        for (let i = 0; i < 3; i++) { b(0.4, 0.1 + i * 0.05 > 0.15 ? 0.2 : 0.1, 0.3, 0xE8E4DA, -0.55 + i * 0.5, 1.0, 0.25); b(0.4, 0.1, 0.3, 0xD8D4CA, -0.55 + i * 0.5, 1.2, 0.25); }
        for (const sx of [-0.9, 0.9]) b(0.1, 1.5, 0.1, wd2, sx, 0.9, -0.3);
        b(2.2, 0.1, 1.2, aw, 0, 2.4, 0.15, 0, i => i % 4 < 2 ? aw : 0xF4F0E4); b(2.2, 0.2, 0.1, aw, 0, 2.2, 0.75, 0, i => i % 4 < 2 ? aw : 0xF4F0E4);
        b(0.1, 0.8, 0.6, 0xF4E8C8, 0.95, 1.2, 0, 0, (i, j, k) => (j % 3 === 1 && k > 0 && k < 5) ? 0x8A3A34 : 0xF4E8C8);
        b(0.3, 0.4, 0.3, 0x3A6E9A, -1.15, 0, 0.4); b(0.4, 0.1, 0.4, 0x2A4E6A, -1.15, 0.4, 0.4);   // 小凳子
        b(0.2, 0.2, 0.2, 0xFFE6A8, 0, 2.2, 0.2, F_GLOW); B.light(0, S(2.0), S(0.4), 0xFFD08A, 0.35);
        break; }
      case "clothes":
        B(0.1, 1.7, 0.1, 0x9A9A9A, -0.5, 0, 0); B(0.1, 1.7, 0.1, 0x9A9A9A, 0.5, 0, 0); B(1.1, 0.1, 0.1, 0x9A9A9A, 0, 1.7, 0);
        for (let i = 0; i < 5; i++) B(0.1, 0.8 - (i % 2) * 0.2, 0.4, (o.pal || [0xC2455A, 0x4A6FA5, 0xF2C14E, 0x2F5D50, 0xE8DCC8])[i % 5], -0.36 + i * 0.18, 0.9 + (i % 2) * 0.2, 0); break;
      case "mirror":
        B(0.5, 1.3, 0.1, 0xD8B04A, 0, 0, 0.05); B(0.3, 1.1, 0.1, 0xC8E0F0, 0, 0.1, 0.1); break;
      case "mannequin":
        B(0.1, 0.8, 0.1, 0x3B3F4A, 0, 0, 0); B(0.3, 0.1, 0.3, 0x3B3F4A, 0, 0, 0); B(0.4, 0.5, 0.2, c || 0xC2455A, 0, 0.8, 0); B(0.2, 0.2, 0.2, 0xE8DCC8, 0, 1.3, 0); break;
      case "caseboard":
        B(1.8, 1.1, 0.1, 0x5A3B26, 0, 0.9, 0.05); B(1.6, 0.9, 0.1, 0x2F5A44, 0, 1.0, 0.06);
        [[-0.6, 1.6], [-0.2, 1.7], [0.2, 1.5], [0.5, 1.6], [-0.4, 1.2], [0.1, 1.1], [0.5, 1.2]].forEach(([x, y], i) => B(0.2, 0.2, 0.1, i % 3 === 1 ? 0xF6E08A : 0xF4F0E4, x, y, 0.12));
        [[-0.4, 1.7], [-0.3, 1.65], [0, 1.6], [0.1, 1.55], [0.3, 1.55], [-0.5, 1.4], [-0.3, 1.3], [-0.1, 1.2], [0.3, 1.15]].forEach(([x, y]) => B(0.1, 0.1, 0.1, 0xD8282A, x, y, 0.13));
        break;
      case "clippings":   // 案件剪報牆
        for (let i = 0; i < 6; i++) B(0.2, 0.3, 0.1, i % 2 ? 0xF4F0E4 : 0xE8DCC0, -0.5 + i * 0.2, 1.2 + (i % 3) * 0.15, 0.05);
        B(0.1, 0.1, 0.1, 0xD8282A, -0.3, 1.5, 0.1); B(0.1, 0.1, 0.1, 0xD8282A, 0.1, 1.45, 0.1); break;
      case "fireplace":
        B(1.1, 1.3, 0.5, 0x9A5A44, 0, 0, 0.15, 0, (i, j) => ((j % 2 === 0 ? i : i + 1) % 3 === 0 || j % 2 === 0) ? 0x8A4E3A : 0xA8644C);
        B(1.3, 0.1, 0.6, 0x6E4A30, 0, 1.3, 0.15); B(0.7, 0.7, 0.2, 0x1E1614, 0, 0.1, 0.35);
        B(0.5, 0.1, 0.1, 0x4A3020, 0, 0.1, 0.4); B(0.2, 0.2, 0.1, 0xFF8A2A, -0.1, 0.2, 0.4, F_GLOW); B(0.2, 0.3, 0.1, 0xFFC84A, 0.05, 0.2, 0.4, F_GLOW); B(0.1, 0.2, 0.1, 0xFF6A2A, 0.2, 0.2, 0.4, F_GLOW);
        B(0.1, 0.3, 0.1, 0xF0C04A, -0.4, 1.4, 0.15); B(0.2, 0.2, 0.2, 0xF4F0E4, 0.4, 1.4, 0.15);
        B.light(0, 0.4, 0.7, 0xFF9A4A, 1.1); break;
      case "stairs":
        for (let i = 0; i < 9; i++) B(0.7, (i + 1) * 0.1, 0.1, i % 2 ? 0x8A5E3E : 0x7A5236, 0, 0, 0.4 - i * 0.1);
        break;
      case "crates":
        B(0.6, 0.5, 0.6, 0x9C7A55, 0, 0, 0, 0, (i, j, k) => (i === 0 || i === 5 || j === 0 || j === 4) ? 0x7A5A3A : 0x9C7A55);
        B(0.5, 0.4, 0.5, 0x8A6A4A, 0.1, 0.5, -0.05); B(0.5, 0.5, 0.5, 0x9C7A55, 0.6, 0, 0.1, 0, (i, j) => (i === 0 || i === 4 || j === 0 || j === 4) ? 0x7A5A3A : 0x9C7A55); break;
      case "graffiti": {   // 塗鴉牆（v3.30）：一面水泥牆，大大的泡泡字＋外框、亮點、滴下來的顏料，旁邊一顆星星（seed 換字和配色）
        const sd = o.seed || 0, WW = 3.0, HH = 1.9;
        const wall = 0x8A8A86, PAL = [[0xFF5AA8, 0xFFB0D8], [0x4AC8E8, 0xB8F0FF], [0xF4D35E, 0xFFF0A8], [0x8EEA3A, 0xD8FFA8], [0xFF8A3A, 0xFFD0A0]];
        const p1 = PAL[sd % 5], p2 = PAL[(sd + 2) % 5];
        const WORDS = ["PERO", "NOVA", "YO!", "ZAP", "LOVE"], word = WORDS[sd % WORDS.length];
        const F = { P: ["111", "101", "111", "100", "100"], E: ["111", "100", "110", "100", "111"], R: ["110", "101", "110", "101", "101"], O: ["111", "101", "101", "101", "111"], N: ["101", "111", "111", "111", "101"], V: ["101", "101", "101", "101", "010"], A: ["010", "101", "111", "101", "101"], Y: ["101", "101", "010", "010", "010"], "!": ["010", "010", "010", "000", "010"], Z: ["111", "001", "010", "100", "111"], L: ["100", "100", "100", "100", "111"] };
        const nx = Math.round(WW / V), ny = Math.round(HH / V), pix = new Map();
        const gw = word.length * 7 - 1, gx0 = Math.floor((nx - gw) / 2), gy0 = 5;   // 字的位置（格）
        [...word].forEach((ch, li) => { const g = F[ch] || F.O; for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r][q] === "1") for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) pix.set((gx0 + li * 7 + q * 2 + a) + "," + (gy0 + (4 - r) * 2 + b), 1); });
        const at = (i, j) => pix.has(i + "," + j);
        B(WW, HH, 0.2, wall, 0, 0, 0, 0, (i, j, k) => {
          if (k === 0) return j === 0 ? mix(wall, 0x000000, 0.2) : wall;
          const h = hashI(i, j, sd + 7);
          if (at(i, j)) { const top = j >= gy0 + 6; return (h < 0.05) ? 0xFFFFFF : top ? p1[1] : p1[0]; }
          let ol = false; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (at(i + di, j + dj)) { ol = true; break; }
          if (ol) return 0x1A1A22;
          if (j < gy0 && j > 0 && at(i, gy0) && hashI(i, 3, sd) < 0.35 && gy0 - j < 1 + hashI(i, 4, sd) * 4) return p1[0];   // 滴下來
          const sx = i - (gx0 + gw + 3), sy = j - (gy0 + 13); if (Math.abs(sx) + Math.abs(sy) * 0.6 < 2.2 || (Math.abs(sx) < 0.6 && Math.abs(sy) < 3.5) || (Math.abs(sy) < 0.6 && Math.abs(sx) < 3.5)) return p2[0];   // 星星
          if (j > ny - 4 && h < 0.3) return mix(p2[0], wall, 0.6);   // 舊的、褪色的噴漆
          return h < 0.08 ? mix(wall, 0x000000, 0.08) : h > 0.94 ? mix(wall, 0xFFFFFF, 0.08) : wall;
        });
        B(WW + 0.2, 0.1, 0.3, mix(wall, 0x000000, 0.15), 0, HH, 0);
        break; }
      case "spray":
        for (let i = 0; i < 4; i++) B(0.1, 0.2, 0.1, [0xE8402A, 0x4AC8E8, 0xF4D35E, 0x8EEA3A][i], -0.15 + i * 0.1, 0, 0); break;
      case "vending":
        B(0.7, 1.6, 0.6, 0xD8402A, 0, 0, 0); B(0.5, 0.9, 0.1, 0xCFE8F0, -0.05, 0.6, 0.3, F_GLOW, (i, j) => j % 3 === 0 ? 0xE8E0D0 : pick([0x4AA8E8, 0xF4D35E, 0x8EEA3A, 0xF2B5C9], i + j));
        B.light(0, 1.0, 0.5, 0xCFE8FF, 0.4); break;
      case "lockers":
        for (let i = 0; i < 4; i++) B(0.3, 1.6, 0.4, i % 2 ? 0x4A6E9A : 0x557AA8, -0.45 + i * 0.3, 0, 0.15, 0, (a, j) => j === 12 && a === 2 ? 0xC8C8D0 : null);
        break;
      case "board":   // 公布欄
        B(1.2, 0.8, 0.1, 0xB88A5A, 0, 1.0, 0.05); for (let i = 0; i < 5; i++) B(0.2, 0.3, 0.1, pick([0xF4F0E4, 0xF6E08A, 0xF2B5C9, 0xA8D8F0], i), -0.4 + i * 0.2, 1.2 + (i % 2) * 0.15, 0.1); break;
      case "globe":
        B(0.1, 0.8, 0.1, 0x5A4632, 0, 0, 0); B(0.3, 0.3, 0.3, 0x4A8AC8, 0, 0.8, 0, 0, (i, j, k) => (i + j * 2 + k) % 3 === 0 ? 0x6EA85A : 0x4A8AC8); break;
      case "podium":
        B(0.6, 0.9, 0.4, 0x6B4A30, 0, 0, 0); B(0.7, 0.1, 0.5, 0x8E6A45, 0, 0.9, 0); break;
      case "ladder":
        B(0.1, 2.0, 0.1, 0x8E6A45, -0.2, 0, 0); B(0.1, 2.0, 0.1, 0x8E6A45, 0.2, 0, 0); for (let i = 0; i < 6; i++) B(0.3, 0.1, 0.1, 0x8E6A45, 0, 0.2 + i * 0.3, 0); break;
      case "filing":
        B(0.6, 1.3, 0.5, 0x8A9098, 0, 0, 0, 0, (i, j) => j % 3 === 0 ? 0x6A7078 : (i === 2 || i === 3) && j % 3 === 1 ? 0xC8C8D0 : 0x8A9098); break;
      case "boxes":
        B(0.4, 0.3, 0.3, 0xD8C8A8, 0, 0, 0); B(0.4, 0.3, 0.3, 0xC8B898, 0.05, 0.3, 0); B(0.3, 0.2, 0.3, 0xD8C8A8, 0.45, 0, 0.05); break;
      case "scrolls":
        B(1.0, 1.2, 0.4, 0x5A3B26, 0, 0, 0.15, 0, (i, j, k) => k > 0 && i > 0 && i < 9 && j % 3 !== 0 ? 0x2A1E16 : 0x5A3B26);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) B(0.2, 0.1, 0.3, 0xE8D8B0, -0.3 + i * 0.2, 0.1 + r * 0.3, 0.2); break;
      case "map":
        B(0.8, 0.6, 0.1, 0xD8C090, 0, 1.2, 0.05, 0, (i, j) => (hashI(i, j, 4) < 0.25 ? 0xA88A5A : 0xD8C090)); B(0.1, 0.1, 0.1, 0xD8282A, 0.1, 1.5, 0.1); break;
      case "radios":
        for (let i = 0; i < 4; i++) { B(0.3, 0.3, 0.2, pick([0x8A5A3A, 0x4A6E5A, 0xC8B088, 0x6A4A6A], i), -0.45 + i * 0.3, 1.0, 0.1); B(0.1, 0.1, 0.1, 0xFF8A3A, -0.4 + i * 0.3, 1.1, 0.21, i % 2 ? F_GLOW : 0); }
        B(1.3, 0.1, 0.3, 0x5A4632, 0, 0.9, 0.1); break;
      case "readchair":
        B(0.7, 0.3, 0.7, c, 0, 0.1, 0); B(0.7, 0.6, 0.2, mix(c, 0x000000, 0.15), 0, 0.3, -0.25); B(0.1, 0.4, 0.7, mix(c, 0x000000, 0.15), -0.3, 0.1, 0); B(0.1, 0.4, 0.7, mix(c, 0x000000, 0.15), 0.3, 0.1, 0); break;
      case "bookpile":
        for (let i = 0; i < 5; i++) B(0.3, 0.1, 0.2, pick(BOOKS, i + (o.seed || 0)), (i % 2) * 0.05, i * 0.1, 0); B(0.3, 0.1, 0.2, pick(BOOKS, 3), 0.4, 0, 0.1); B(0.3, 0.1, 0.2, pick(BOOKS, 5), 0.4, 0.1, 0.1); break;
      case "fitting":
        B(0.9, 1.8, 0.1, 0x8E6A45, 0, 0, -0.4); B(0.1, 1.8, 0.9, 0x8E6A45, -0.45, 0, 0); B(0.8, 1.6, 0.1, 0xC2455A, 0, 0.1, 0.4, 0, (i, j) => j > 13 ? 0x9A3348 : (i + j) % 4 ? 0xC2455A : 0xB03C50); break;
      case "parts":
        B(1.0, 1.4, 0.4, 0x5A5E66, 0, 0, 0.15, 0, (i, j, k) => k > 0 && i > 0 && i < 9 && j % 4 !== 0 ? 0x2A2E36 : 0x5A5E66);
        for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) B(0.1, 0.1, 0.1, pick([0xC8C8D0, 0xD8B04A, 0xB87050, 0x2FA85C], r + i), -0.3 + i * 0.2, 0.1 + r * 0.4, 0.2); break;
      case "welder": {   // 焊接推車（v3.30）：兩支氣瓶、主機上的錶、電纜捲、面罩、一點火花
        const cart = 0x3A5A8A;
        B(0.8, 0.1, 0.5, 0x2E3238, 0, 0.2, 0); for (const sx of [-0.3, 0.3]) B(0.1, 0.2, 0.2, 0x1A1A1A, sx, 0, 0.2);
        B(0.5, 0.5, 0.4, cart, -0.1, 0.3, 0, 0, (i, j) => j === 4 ? mix(cart, 0xFFFFFF, 0.2) : cart);
        for (const [sx, dial] of [[-0.25, 0xF4F0E4], [0.0, 0xF4F0E4]]) { B(0.1, 0.1, 0.1, dial, sx, 0.6, 0.2); B(0.1, 0.1, 0.1, 0x1A1A1A, sx, 0.6, 0.25); }
        B(0.1, 0.1, 0.1, 0xFF4A3A, 0.05, 0.45, 0.2, F_GLOW);
        for (const [sx, gc] of [[0.25, 0x2E7A4A], [0.38, 0xC0302A]]) { B(0.1, 1.0, 0.2, gc, sx, 0.3, -0.05); B(0.1, 0.1, 0.1, 0xB8BCC4, sx, 1.3, -0.05); }
        for (let a = 0; a < 12; a++) { const t = a / 12 * Math.PI * 2; B(0.1, 0.1, 0.1, 0x1A1A1A, -0.1 + Math.round(Math.cos(t) * 2) / 10, 0.95 + Math.round(Math.sin(t) * 1.5) / 10, 0.25); }
        B(0.3, 0.3, 0.1, 0x2A2A2E, -0.15, 0.8, -0.1); B(0.2, 0.1, 0.1, 0x3AB8A8, -0.15, 0.9, -0.05);   // 面罩
        for (const [x, y] of [[0.5, 0.1], [0.55, 0.2], [0.45, 0.15], [0.6, 0.05]]) B(0.1, 0.1, 0.1, 0xFFC84A, x, y, 0.2, F_GLOW);
        B.light(0.5, 0.3, 0.3, 0xFFB04A, 0.35);
        break; }
      case "sign":
        B(0.1, 1.0, 0.1, 0x5A4632, 0, 0, 0); B(0.7, 0.4, 0.1, c || 0x8E6A45, 0, 1.0, 0, 0, (i, j) => (j === 1 && i > 0 && i < 6) ? 0xF4F0E4 : (c || 0x8E6A45)); break;
      case "well":
        B(0.8, 0.5, 0.8, 0x9A9488, 0, 0, 0, 0, (i, j, k) => (i > 0 && i < 7 && k > 0 && k < 7) ? (j === 4 ? 0x3E7A9A : null) : ((i + j + k) % 3 ? 0x9A9488 : 0x8A8478));
        B(0.1, 0.8, 0.1, 0x5A4632, -0.35, 0.5, 0); B(0.1, 0.8, 0.1, 0x5A4632, 0.35, 0.5, 0); B(0.9, 0.2, 0.4, 0x8A4E3A, 0, 1.3, 0); break;
      case "stonelamp":
        B(0.3, 0.6, 0.3, 0xA8A498, 0, 0, 0); B(0.5, 0.1, 0.5, 0xA8A498, 0, 0.6, 0); B(0.3, 0.2, 0.3, 0xFFE6A8, 0, 0.7, 0, F_GLOW); B(0.5, 0.1, 0.5, 0xA8A498, 0, 0.9, 0); B.light(0, 0.8, 0, 0xFFB060, 0.5); break;
      case "streetlamp":
        B(0.1, 2.0, 0.1, 0x2E3238, 0, 0, 0); B(0.3, 0.1, 0.3, 0x2E3238, 0, 0, 0); B(0.3, 0.3, 0.3, 0xFFE6A8, 0, 2.0, 0, F_GLOW); B(0.4, 0.1, 0.4, 0x2E3238, 0, 2.3, 0); B.light(0, 2.0, 0, 0xFFB060, 0.6); break;
      case "tree": {   // 樹（v3.30；v3.37.1 簡化）：真實公尺（除以 o.k）。kind：broad 闊葉（預設）、conifer 針葉、birch 白樺、cherry 櫻花、maple 楓樹
        // 全鎮共用同一套樹：樹冠用 20 公分一塊的實心方塊（不做鏤空外殼），面數少很多，看起來還是方塊樹
        const K = o.k || 1, S = v => Math.round(v / K * 1000) / 1000, sd = o.seed || 1, sc = o.s || 1;
        const kind = o.kind || ["broad", "broad", "conifer", "broad", "birch", "broad", "broad", "conifer"][sd % 8];
        const LEAF = { broad: [0x4E8A3E, 0x5E9A48, 0x6EAA52, 0x7DB85C], conifer: [0x2E6A44, 0x3A7A4E, 0x46885A, 0x528E5E], birch: [0x7AA84E, 0x8AB85A, 0x9AC466, 0x6E9A44], cherry: [0xF2B5C9, 0xF8C8D8, 0xE8A0B8, 0xFFDDE8], maple: [0xD8642A, 0xE8823A, 0xC8502A, 0xF0A04A] }[kind] || o.leaf;
        const trunkC = kind === "birch" ? 0xE8E4DA : 0x6A4A30, th = (kind === "conifer" ? 1.0 : 2.0) * sc;
        const lv = (x, y, z, c) => B(S(0.2), S(0.2), S(0.2), c, S(x), S(y), S(z));
        B(S(0.4), S(0.2), S(0.4), mix(trunkC, 0x000000, 0.15), 0, 0, 0);
        B(S(0.2), S(th + 0.4), S(0.2), trunkC, 0, S(0.2), 0, 0, kind === "birch" ? ((i, j) => hashI(j, 1, sd) < 0.25 ? 0x3A3A3A : trunkC) : null);
        if (kind === "conifer") {   // 一層一層的圓錐
          const H = 3.6 * sc;
          for (let y = 0.8; y < 0.8 + H; y += 0.2) {
            const t = (y - 0.8) / H, layer = ((y - 0.8) / 0.6) % 1, r = (1.3 * (1 - t) + 0.2) * (0.78 + 0.22 * (1 - layer)) * sc, m = Math.ceil(r / 0.2);
            for (let i = -m; i <= m; i++) for (let k = -m; k <= m; k++) { if (Math.hypot(i, k) * 0.2 > r) continue; const h = hashI(i * 7 + k, Math.round(y * 5), sd); lv(i * 0.2, y, k * 0.2, LEAF[((layer > 0.66 ? 0 : t > 0.6 ? 3 : 1) + (h < 0.3 ? 1 : 0)) & 3]); }
          }
          lv(0, 0.8 + H, 0, LEAF[3]);
          break;
        }
        // 闊葉：幾個大小不一的球疊成一團（實心），上亮下暗、一叢一叢深淺
        const cy = th + 1.1 * sc, rot = hashI(sd, 1, 2) * 6.28, cs = Math.cos(rot), sn = Math.sin(rot);
        const blobs = [[0, cy, 0, 1.05], [0.85, cy - 0.3, 0.3, 0.75], [-0.8, cy - 0.15, -0.35, 0.8], [0.15, cy + 0.75, -0.15, 0.7], [-0.35, cy - 0.35, 0.8, 0.65], [0.45, cy + 0.25, -0.75, 0.65]]
          .map(([x, y, z, r], bi) => [(x * cs - z * sn) * sc, y, (x * sn + z * cs) * sc, r * sc * (0.85 + 0.3 * hashI(bi, 7, sd))]);
        const lo = cy - 1.3 * sc, hi = cy + 1.6 * sc, mR = Math.ceil(1.9 * sc / 0.2);
        for (let i = -mR; i <= mR; i++) for (let k = -mR; k <= mR; k++) for (let y = lo; y < hi; y += 0.2) {
          const x = i * 0.2, z = k * 0.2;
          let dmin = 9;
          for (const [bx, by, bz, r] of blobs) { const d = Math.hypot(x - bx, (y - by) * 1.15, z - bz) - r; if (d < dmin) dmin = d; }
          const h = hashI(i * 31 + k, Math.round(y * 5), sd);
          if (dmin > -0.05 + (h - 0.5) * 0.2) continue;
          const t = (y - lo) / (hi - lo), clump = hashI(i >> 1, Math.round(y * 2.5), (k >> 1) + sd);
          lv(x, y, z, LEAF[Math.max(0, Math.min(3, Math.floor(t * 2.4 + clump * 1.4 + h * 0.5 - 0.4)))]);
        }
        if (kind === "cherry") for (let i = 0; i < 10; i++) B(S(0.1), S(0.1), S(0.1), 0xF8C8D8, S((hashI(i, 1, sd) - 0.5) * 2.4), 0, S((hashI(i, 2, sd) - 0.5) * 2.4));   // 落在地上的花瓣
        break; }
      case "bush": {   // 灌木（v3.30）：一團不規則的葉子，上亮下暗，偶爾開小花（真實公尺，除以 o.k）
        const K = o.k || 1, S = v => Math.round(v / K * 1000) / 1000, sd = o.seed || 3;
        const LEAF = [0x447A3C, 0x4E8A44, 0x5E9A4E, 0x6EAA58];
        for (let i = -5; i <= 5; i++) for (let k = -4; k <= 4; k++) for (let j = 0; j < 8; j++) {
          const x = i * 0.1, z = k * 0.1, y = j * 0.1, d = Math.hypot(x / 0.55, (y - 0.3) / 0.45, z / 0.42) + 0.25 * vnoise(i + 9, k * 3 + j * 7, 2, sd);
          if (d > 1.1 || d < 0.75) continue;
          const h = hashI(i * 13 + k, j, sd);
          B(S(0.1), S(0.1), S(0.1), h > 0.97 && j > 3 ? pick([0xF07A9A, 0xFFFFFF, 0xF4D35E], i + k) : LEAF[Math.min(3, Math.floor(j / 2.4 + h * 0.8))], S(x), S(y), S(z));
        }
        break; }
      case "flowers": for (let i = 0; i < 10; i++) { const x = (i % 5) * 0.15 - 0.3, z = Math.floor(i / 5) * 0.2 - 0.1; B(0.1, 0.2, 0.1, 0x4E8A44, x, 0, z); B(0.1, 0.1, 0.1, pick([0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8], i), x, 0.2, z); } break;
      case "fountain": {   // 噴水池（v3.30）：圓形石池、池邊有寬的坐沿、中間兩層水盤和往下流的水。wk：池子放寬幾倍
        // 都用真實公尺畫（除以 o.k，因為戶外會整件放大 k 倍）：池子直徑 3.2×wk、池邊高 0.6（town3d spotsOf 的座位照這個）
        const K = o.k || 1, S = v => Math.round(v / K * 1000) / 1000, R = 1.6 * (o.wk || 1);
        const st = 0xD8D0C0, st2 = 0xC4BCAC, st3 = 0xB0A898, wat = 0x4A98BC, wat2 = 0x8AD0EC, foam = 0xE8F4F8;
        const vx = (x, y, z, c, f) => B(S(0.1), S(0.1), S(0.1), c, S(x), S(y), S(z), f || 0);
        const n = Math.round(R / 0.1);
        for (let i = -n; i < n; i++) for (let k = -n; k < n; k++) {
          const x = (i + 0.5) * 0.1, z = (k + 0.5) * 0.1, r = Math.hypot(x, z);
          if (r > R) continue;
          if (r > R - 0.35) {   // 池邊：外側一圈深色，坐沿頂端淺色
            for (let y = 0; y < 0.6; y += 0.1) vx(x, y, z, y < 0.1 ? st3 : r > R - 0.1 ? st2 : st, 0);
            vx(x, 0.5, z, r > R - 0.12 || r < R - 0.3 ? st2 : mix(st, 0xFFFFFF, 0.25));
          } else {
            const h = hashI(i, k, 3), ring = Math.abs(r - 0.75) < 0.06 || Math.abs(r - 1.2 * (o.wk || 1)) < 0.05;
            vx(x, 0.3, z, ring || h < 0.06 ? wat2 : h < 0.12 ? foam : wat, 0);
            vx(x, 0, z, 0x6A8A98, 0);
          }
        }
        // 中間的柱子和兩層水盤
        for (let y = 0.4; y < 2.6; y += 0.1) { const w = y < 0.7 ? 0.5 : y < 1.6 ? 0.3 : 0.2; B(S(w), S(0.1), S(w), y > 1.0 && y < 1.2 ? st2 : st, 0, S(y), 0); }
        const bowl = (yb, rb, rr) => {
          const m = Math.round(rb / 0.1);
          for (let i = -m; i < m; i++) for (let k = -m; k < m; k++) {
            const x = (i + 0.5) * 0.1, z = (k + 0.5) * 0.1, r = Math.hypot(x, z); if (r > rb) continue;
            vx(x, yb, z, r > rb - 0.12 ? st2 : st);
            if (r > rb - 0.12) vx(x, yb + 0.1, z, st);
            else vx(x, yb + 0.1, z, hashI(i, k, 9) < 0.15 ? wat2 : wat, F_GLOW);
            // 從盤邊流下來的水：一條一條，不是整圈
            if (r > rb - 0.12 && hashI(i, k, 5) < rr) for (let y = yb - 0.1; y > (yb > 1.5 ? 1.05 : 0.35); y -= 0.1) vx(x * 1.08, y, z * 1.08, (Math.round(y * 10) + i) % 3 ? wat2 : foam, F_GLOW);
          }
        };
        bowl(1.0, 0.9, 0.22); bowl(1.8, 0.5, 0.3);
        vx(0, 2.0, 0, st); vx(0, 2.1, 0, wat2, F_GLOW); vx(0, 2.2, 0, foam, F_GLOW); vx(0, 2.3, 0, wat2, F_GLOW);
        B.light(0, S(1.2), 0, 0x8ADCFF, 0.35);
        break; }
      case "water": B.paint(o.w || 2, o.d || 1.5, 0x3E7A9A, 0, 0, (i, j, k) => hashI(i, k, 3) < 0.12 ? 0x5AA8C8 : 0x3E7A9A, F_WATER); break;
      case "path": B.paint(o.w || 1, o.d || 3, o.c || 0xB8A888, 0, 0, (i, j, k) => (i + (k % 2)) % 3 === 0 ? mix(o.c || 0xB8A888, 0x000000, 0.12) : (o.c || 0xB8A888)); break;
      case "rocks":
        B(0.6, 0.4, 0.5, 0x6A6870, 0, 0, 0); B(0.4, 0.3, 0.3, 0x7A7880, 0.1, 0.4, 0); B(0.4, 0.3, 0.4, 0x5A5860, 0.5, 0, 0.2); break;
      case "dock":
      { const dl = o.l || 1.6; B(0.8, 0.2, dl, 0x8A6A4A, 0, 0.1, 0, F_DECK, (i, j, k) => k % 2 ? 0x8A6A4A : 0x7A5A3A); for (let z = -dl / 2 + 0.1; z <= dl / 2 - 0.1 + 1e-6; z += Math.max(0.6, (dl - 0.2) / Math.max(1, Math.round((dl - 0.2) / 0.8)))) for (const x of [-0.35, 0.35]) B(0.1, 0.3, 0.1, 0x5A4632, x, 0, z, F_DECK); } break;
      /* ── 戶外擺設（v3.29）：真實尺寸，公尺 ── */
      case "planter": {   // 花台：木框或石框的長花箱，上面種花、矮灌木（len 長度、c 框色、fl 花色）
        const L = o.len || 1.6, fc = o.c || 0x8A6A4A, fl = o.fl || [0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8];
        B(L, 0.5, 0.6, fc, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => j === nj - 1 ? mix(fc, 0xFFFFFF, 0.15) : (i % 6 === 0 ? mix(fc, 0x000000, 0.15) : fc));
        B(L - 0.2, 0.1, 0.4, 0x5A4030, 0, 0.4, 0);
        const n = Math.round(L / 0.1);
        for (let i = 1; i < n - 1; i++) for (let k = 0; k < 4; k++) {
          const h = hashI(i, k, o.seed || 3), x = -L / 2 + i * 0.1 + 0.05, z = -0.15 + k * 0.1;
          if (h < 0.55) { const hh = 0.1 + Math.floor(h * 4) * 0.1; B(0.1, hh, 0.1, h < 0.3 ? 0x4E8A44 : 0x62A050, x, 0.5, z); if (h < 0.22) B(0.1, 0.1, 0.1, pick(fl, i + k), x, 0.5 + hh, z); }
        }
        break; }
      case "hedge": {   // 樹籬：len 長、h 高
        const L = o.len || 2, H = o.h || 0.8;
        B(L, H, 0.6, 0x4E8A44, 0, 0, 0, 0, (i, j, k) => { const h = hashI(i, j * 7 + k, o.seed || 5); return (j === Math.round(H / V) - 1 && h < 0.25) ? null : h < 0.3 ? 0x5E9A4E : h < 0.55 ? 0x4E8A44 : h < 0.8 ? 0x447A3C : 0x6AA858; });
        break; }
      case "fence": {   // 矮欄杆：len 長、c 顏色、wood 木頭欄杆
        const L = o.len || 2, fc = o.c || (o.wood ? 0x8A6A4A : 0x2E3238), n = Math.max(2, Math.round(L / 0.6));
        for (let i = 0; i <= n; i++) B(0.1, 0.9, 0.1, fc, -L / 2 + i * L / n, 0, 0);
        B(L, 0.1, 0.1, fc, 0, 0.8, 0); B(L, 0.1, 0.1, fc, 0, 0.4, 0);
        if (!o.wood) for (let x = -L / 2 + 0.15; x < L / 2 - 0.1; x += 0.2) B(0.1, 0.3, 0.1, fc, x, 0.5, 0);
        break; }
      case "parasol": {   // 戶外桌：小圓桌、兩張椅子、條紋大陽傘（c 傘色）
        const pc = o.c || 0xD8402A;
        B(0.1, 0.7, 0.1, 0x3A3A3E, 0, 0, 0); B(0.7, 0.1, 0.7, 0xF0E8DC, 0, 0.7, 0);
        for (const sx of [-1, 1]) { B(0.4, 0.1, 0.4, 0x3A3A3E, sx * 0.6, 0.4, 0); B(0.1, 0.4, 0.4, 0x3A3A3E, sx * 0.8, 0.4, 0); B(0.1, 0.4, 0.1, 0x3A3A3E, sx * 0.6, 0, 0); }
        B(0.1, 1.5, 0.1, 0xE8E0D0, 0, 0.8, 0);
        B(1.9, 0.1, 1.9, pc, 0, 2.3, 0, 0, (i, j, k) => { const dx = i - 9, dz = k - 9; if (dx * dx + dz * dz > 92) return null; return Math.floor((Math.atan2(dz, dx) + Math.PI) / (Math.PI / 4)) % 2 ? pc : 0xF4F0E4; });
        B(1.3, 0.1, 1.3, pc, 0, 2.4, 0, 0, (i, j, k) => { const dx = i - 6, dz = k - 6; return dx * dx + dz * dz > 40 ? null : (Math.floor((Math.atan2(dz, dx) + Math.PI) / (Math.PI / 4)) % 2 ? pc : 0xF4F0E4); });
        B(0.1, 0.2, 0.1, 0xE8E0D0, 0, 2.5, 0);
        break; }
      case "cart": {   // 小吃推車：兩個輪子、櫃台、遮陽傘、一顆亮燈（c 顏色）
        const cc = o.c || 0x3E7A9A;
        B(1.4, 0.8, 0.7, cc, 0, 0.2, 0, 0, (i, j) => j === 7 ? 0xF4F0E4 : cc);
        for (const sx of [-0.55, 0.55]) B(0.1, 0.4, 0.4, 0x2A2A2A, sx, 0, 0.35);
        B(1.5, 0.1, 0.8, 0xD8CBB8, 0, 1.0, 0); B(0.1, 0.1, 0.8, 0x5A4632, -0.85, 0.9, 0);
        for (let i = 0; i < 4; i++) B(0.2, 0.1, 0.2, pick([0xE8A040, 0xD8402A, 0xF4D890, 0x8A5A3A], i + (o.seed || 0)), -0.45 + i * 0.3, 1.1, 0);
        B(0.1, 1.2, 0.1, 0x5A4632, 0.6, 1.1, -0.3);
        B(1.6, 0.1, 1.0, cc, 0.1, 2.3, 0, 0, i => i % 3 ? mix(cc, 0xFFFFFF, 0.2) : 0xF4F0E4);
        B(0.2, 0.2, 0.2, 0xFFD07A, -0.4, 2.0, 0.3, F_GLOW); B.light(-0.4, 1.9, 0.3, 0xFFB060, 0.5);
        if (o.steam) for (let i = 0; i < 3; i++) B(0.1, 0.1, 0.1, 0xE8E8EC, -0.2 + i * 0.1, 1.3 + i * 0.15, 0.05 * i);
        break; }
      case "blanket": {   // 舊物攤：地上鋪一塊布，擺舊貨（c 布色）
        const bc = o.c || 0x8A3A34, s = o.seed || 1;
        B.paint(1.8, 1.3, bc, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? mix(bc, 0xF4E0B0, 0.5) : (i + k) % 6 === 0 ? mix(bc, 0x000000, 0.15) : bc);
        B(0.3, 0.3, 0.3, 0x9C7A55, -0.6, 0, -0.35);                                     // 木箱
        B(0.2, 0.3, 0.2, pick([0x5A8AA8, 0xC8A050, 0x8A5A8A], s), -0.15, 0, -0.3); B(0.1, 0.1, 0.1, 0xF4F0E4, -0.15, 0.3, -0.3);   // 花瓶
        for (let i = 0; i < 4; i++) B(0.3, 0.1, 0.2, pick(BOOKS, i + s), 0.35, i * 0.1, -0.3);                                       // 一疊書
        B(0.3, 0.2, 0.3, 0x6A5A48, 0.6, 0, 0.3); B(0.1, 0.1, 0.1, 0xD8B04A, 0.6, 0.2, 0.3);                                         // 舊收音機
        B(0.2, 0.1, 0.2, 0xC8C0B0, -0.4, 0, 0.3); B(0.2, 0.1, 0.2, 0xB8A890, -0.15, 0, 0.35);                                       // 盤子
        B(0.1, 0.4, 0.1, 0x8A6A4A, 0.1, 0, 0.25); B(0.3, 0.2, 0.3, pick([0xE8D8B0, 0xC88E8E], s + 1), 0.1, 0.4, 0.25);               // 小檯燈
        break; }
      case "barrel": B(0.6, 0.9, 0.6, o.c || 0x7A5A3A, 0, 0, 0, 0, (i, j) => j === 1 || j === 7 ? 0x3A3A3E : (i % 2 ? (o.c || 0x7A5A3A) : mix(o.c || 0x7A5A3A, 0x000000, 0.12))); if (o.fire) { B(0.4, 0.1, 0.4, 0xFF8A2A, 0, 0.9, 0, F_GLOW); B(0.2, 0.2, 0.2, 0xFFC84A, 0, 1.0, 0, F_GLOW); B.light(0, 1.2, 0, 0xFF8A3A, 0.7); } else B(0.4, 0.1, 0.4, mix(o.c || 0x7A5A3A, 0xFFFFFF, 0.1), 0, 0.9, 0); break;
      case "cone": B(0.4, 0.1, 0.4, 0x2A2A2E, 0, 0, 0); B(0.3, 0.2, 0.3, 0xF07A2A, 0, 0.1, 0); B(0.2, 0.2, 0.2, 0xF4F0E4, 0, 0.3, 0); B(0.1, 0.2, 0.1, 0xF07A2A, 0, 0.5, 0); break;
      case "pallet":
        B(1.2, 0.2, 1.0, 0xB89A70, 0, 0, 0, 0, (i, j, k) => j === 0 && k % 3 ? null : 0xB89A70);
        if (o.load !== false) { B(0.5, 0.4, 0.4, 0xC8A878, -0.3, 0.2, -0.2); B(0.4, 0.3, 0.4, 0xD8C8A8, 0.3, 0.2, 0.2); B(0.4, 0.3, 0.3, 0xC8A878, -0.25, 0.6, -0.2); }
        break;
      case "scrap": {   // 廢鐵零件堆
        for (let i = 0; i < 26; i++) { const h = hashI(i, 3, o.seed || 2), x = (hashI(i, 1, 9) - 0.5) * 1.0, z = (hashI(i, 2, 9) - 0.5) * 0.8, y = Math.floor(hashI(i, 4, 9) * (0.5 - Math.abs(x) * 0.6) * 10) / 10; B(0.2 + (h < 0.3 ? 0.1 : 0), 0.1, 0.1 + (h > 0.7 ? 0.1 : 0), h < 0.35 ? 0x8A8E96 : h < 0.6 ? 0xA8643A : h < 0.8 ? 0x5A5E66 : 0xC8B04A, x, Math.max(0, y), z); }
        B(0.3, 0.3, 0.1, 0xB8903A, 0.2, 0.3, 0, 0, (a, b) => (a === 1 && b === 1) ? null : 0xB8903A);
        break; }
      case "neon": {   // 立式霓虹招牌：柱子＋發光看板（c 霓虹色）
        const nc = o.c || 0xFF5AA8;
        B(0.1, 2.0, 0.1, 0x2E3238, 0, 0, 0);
        B(1.0, 0.6, 0.1, 0x1A1C22, 0, 2.0, 0); B(1.0, 0.6, 0.1, nc, 0, 2.0, 0.1, F_GLOW, (i, j) => (i === 0 || j === 0 || i === 9 || j === 5) || (j > 1 && j < 4 && i > 1 && i < 8 && i % 3 !== 1) ? nc : null);
        B.light(0, 2.3, 0.4, nc, 0.5); break; }
      case "crystals": {   // 發光水晶群（c 顏色）
        const cc = o.c || 0x9ADCFF;
        const sp = [[0, 0, 1.0], [0.25, 0.1, 0.6], [-0.2, 0.15, 0.7], [0.1, -0.2, 0.45], [-0.3, -0.15, 0.35]];
        for (const [x, z, h] of sp) { B(0.2, h, 0.2, cc, x, 0, z, F_GLOW); B(0.1, 0.1, 0.1, mix(cc, 0xFFFFFF, 0.5), x, h, z, F_GLOW); }
        B(0.6, 0.1, 0.5, 0x4A4650, 0, 0, 0);
        B.light(0, 0.8, 0, cc, 1.4); break; }
      case "stalag": {   // 石筍
        for (const [x, z, h, w] of [[0, 0, 1.4, 0.3], [0.3, 0.1, 0.8, 0.2], [-0.25, 0.2, 0.6, 0.2], [0.1, -0.25, 0.5, 0.2]]) for (let y = 0; y < h; y += 0.1) { const ww = Math.max(0.1, Math.round(w * (1 - y / h) * 10 + 0.4) / 10); B(ww, 0.1, ww, y / h > 0.7 ? 0x6E6A76 : 0x5A5662, x, y, z); }
        break; }
      case "shrooms": {   // 發光蘑菇
        for (let i = 0; i < 5; i++) { const x = (hashI(i, 1, o.seed || 4) - 0.5) * 0.6, z = (hashI(i, 2, o.seed || 4) - 0.5) * 0.5, h = 0.1 + Math.floor(hashI(i, 3, 4) * 3) * 0.1; B(0.1, h, 0.1, 0xD8D0C0, x, 0, z); B(0.2, 0.1, 0.2, o.c || 0x8AF0C8, x, h, z, F_GLOW); }
        B.light(0, 0.4, 0, o.c || 0x8AF0C8, 0.7); break; }
      case "boat": {   // 小木船（放在水面上，沿 z 長 2.2 公尺）
        const bc = o.c || 0x8A5A3A, dk = mix(bc, 0x000000, 0.3);
        for (let k = 0; k < 22; k++) {
          const z = -1.05 + k * 0.1, hw = Math.max(1, Math.round((0.45 - Math.pow(Math.abs(z) / 1.1, 2) * 0.35) / V));
          B(0.1, 0.1, 0.1, dk, 0, 0, z);
          for (let i = -hw + 1; i < hw; i++) B(0.1, 0.1, 0.1, dk, i * V, 0, z);
          for (const sx of [-hw, hw]) B(0.1, 0.3, 0.1, k % 6 === 0 ? dk : bc, sx * V, 0, z);
          if (k === 0 || k === 21) for (let i = -hw; i <= hw; i++) B(0.1, 0.3, 0.1, bc, i * V, 0, z);
        }
        B(0.7, 0.1, 0.2, mix(bc, 0xFFFFFF, 0.15), 0, 0.2, 0.2);
        B(0.1, 0.1, 1.4, 0xC8B088, 0.5, 0.3, -0.1); B(0.1, 0.1, 1.4, 0xC8B088, -0.5, 0.3, -0.1);
        break; }
      case "reeds": for (let i = 0; i < 14; i++) { const x = (hashI(i, 1, o.seed || 6) - 0.5) * 0.9, z = (hashI(i, 2, o.seed || 6) - 0.5) * 0.5, h = 0.4 + Math.floor(hashI(i, 3, 6) * 5) * 0.1; B(0.1, h, 0.1, i % 3 ? 0x6A8A48 : 0x8A9A58, x, 0, z); if (i % 4 === 0) B(0.1, 0.2, 0.1, 0x7A5A3A, x, h, z); } break;
      case "lily": for (let i = 0; i < 6; i++) { const x = (hashI(i, 1, o.seed || 2) - 0.5) * (o.w || 1.6), z = (hashI(i, 2, o.seed || 2) - 0.5) * (o.d || 1.0); B(0.2, 0.1, 0.2, 0x5A9A4E, x, 0, z, F_NOAO); if (i % 3 === 0) B(0.1, 0.1, 0.1, 0xF2B5C9, x, 0.1, z, F_NOAO); } break;
      case "bollard": B(0.2, 0.7, 0.2, o.c || 0x3A3E46, 0, 0, 0); B(0.2, 0.1, 0.2, 0xD8B04A, 0, 0.5, 0); break;
      case "mailbox": B(0.1, 0.8, 0.1, 0x2E3238, 0, 0, 0); B(0.4, 0.5, 0.4, o.c || 0x2E7A4A, 0, 0.8, 0); B(0.4, 0.1, 0.4, mix(o.c || 0x2E7A4A, 0x000000, 0.2), 0, 1.3, 0); B(0.2, 0.1, 0.1, 0x1A1A1A, 0, 1.1, 0.2); break;
      case "phonebooth": {
        const pc = o.c || 0xC0302A;
        B(0.9, 2.3, 0.9, pc, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => (j > 6 && j < 20 && (i > 1 && i < ni - 2 || k > 1 && k < nk - 2) && (k === nk - 1 || i === 0 || i === ni - 1)) ? ((j % 4 === 0 || i % 3 === 0) ? pc : 0xCFE8F0) : (i > 0 && i < ni - 1 && k > 0 && k < nk - 1 && j > 0 && j < nj - 1) ? null : pc);
        B(1.0, 0.1, 1.0, pc, 0, 2.3, 0); B(0.6, 0.2, 0.1, 0xF4F0E4, 0, 2.05, 0.46, F_GLOW); B.light(0, 1.8, 0, 0xFFE6B0, 0.4);
        break; }
      case "shelter": {   // 候車亭：頂棚、背板、長椅（len 長、c 顏色）
        const L = o.len || 3, sc = o.c || 0x3A5A7A;
        for (const sx of [-L / 2 + 0.05, L / 2 - 0.05]) B(0.1, 2.3, 0.1, sc, sx, 0, -0.45);
        B(L + 0.2, 0.1, 1.3, sc, 0, 2.3, -0.1); B(L + 0.2, 0.1, 1.3, mix(sc, 0xFFFFFF, 0.3), 0, 2.2, -0.1, 0, (i, j, k) => k === 12 ? 0xFFE6A8 : null);
        B(L - 0.2, 1.4, 0.1, 0xCFE8F0, 0, 0.6, -0.5, 0, (i, j) => i % 10 === 0 || j === 0 ? sc : 0xCFE8F0);
        B(L - 0.4, 0.1, 0.4, 0x8A6A4A, 0, 0.45, -0.25); for (const sx of [-L / 2 + 0.4, L / 2 - 0.4]) B(0.1, 0.45, 0.3, sc, sx, 0, -0.25);
        B(0.8, 1.0, 0.1, 0xF4F0E4, L / 2 - 0.6, 1.0, -0.44, F_GLOW, (i, j) => j % 3 === 0 ? 0x5A7A9A : 0xF4F0E4);
        B.light(0, 2.0, 0, 0xFFE6B0, 0.5); break; }
      case "ticket": B(0.6, 1.5, 0.5, o.c || 0x4A6E8A, 0, 0, 0); B(0.4, 0.3, 0.1, 0x9ADCFF, 0, 1.0, 0.25, F_GLOW); B(0.2, 0.1, 0.1, 0x1A1A1A, 0, 0.6, 0.25); B(0.3, 0.1, 0.1, 0xF4D35E, 0, 1.4, 0.25); break;
      case "luggage": B(0.4, 0.6, 0.3, o.c || 0x8A3A34, 0, 0, 0); B(0.2, 0.1, 0.1, 0x2A2A2A, 0, 0.6, 0); B(0.3, 0.4, 0.3, 0x3A5A7A, 0.4, 0, 0.05); B(0.4, 0.3, 0.3, 0xC8A050, 0.05, 0, 0.4); break;
      case "arch": {   // 入口拱門＋名牌（w 寬、c 顏色）
        const AW = o.w || 3, ac = o.c || 0x5A3B26;
        for (const sx of [-AW / 2, AW / 2]) { B(0.3, 2.8, 0.3, ac, sx, 0, 0); B(0.4, 0.2, 0.4, mix(ac, 0x000000, 0.2), sx, 0, 0); }
        B(AW + 0.6, 0.2, 0.4, ac, 0, 2.8, 0); B(AW + 0.2, 0.1, 0.3, mix(ac, 0xFFFFFF, 0.2), 0, 3.0, 0);
        B(1.4, 0.4, 0.1, o.sign || 0xE8D8B0, 0, 2.35, 0.2, 0, (i, j) => (j === 1 || j === 2) && i > 1 && i < 12 && i % 3 ? mix(ac, 0x000000, 0.3) : (o.sign || 0xE8D8B0));
        if (o.lamps) for (const sx of [-AW / 2, AW / 2]) { B(0.2, 0.3, 0.2, 0xFF7A4A, sx, 2.4, 0.3, F_GLOW); B.light(sx, 2.4, 0.4, 0xFFA060, 0.4); }
        break; }
      case "kiosk": {   // 小亭子（賣報、賣花、賣票）：c 顏色
        const kc = o.c || 0x2E6A5A;
        B(1.4, 1.0, 1.0, kc, 0, 0, 0); B(1.4, 0.1, 1.2, 0xD8CBB8, 0, 1.0, 0.1);
        for (const [sx, sz] of [[-0.65, -0.45], [0.65, -0.45], [-0.65, 0.45], [0.65, 0.45]]) B(0.1, 1.2, 0.1, kc, sx, 1.1, sz);
        B(1.7, 0.1, 1.4, kc, 0, 2.3, 0.05); B(1.3, 0.2, 1.0, mix(kc, 0xFFFFFF, 0.2), 0, 2.4, 0.05);
        B(1.2, 0.3, 0.1, 0xF4F0E4, 0, 1.95, 0.5, F_GLOW, (i, j) => j === 1 && i > 1 && i < 10 && i % 2 ? kc : 0xF4F0E4);
        for (let i = 0; i < 4; i++) B(0.2, 0.2, 0.1, pick(o.goods || [0xF07A9A, 0xF4D35E, 0x9ADCFF, 0xF4F0E4], i), -0.45 + i * 0.3, 1.1, 0.3);
        B.light(0, 1.9, 0.6, 0xFFE0B0, 0.4); break; }
      case "lamp2": {   // 雙頭鑄鐵路燈（歐式）
        B(0.2, 0.3, 0.2, 0x2E3238, 0, 0, 0); B(0.1, 2.6, 0.1, 0x2E3238, 0, 0.3, 0); B(1.0, 0.1, 0.1, 0x2E3238, 0, 2.7, 0);
        for (const sx of [-0.45, 0.45]) { B(0.1, 0.1, 0.1, 0x2E3238, sx, 2.6, 0); B(0.3, 0.3, 0.3, 0xFFE6A8, sx, 2.25, 0, F_GLOW); B(0.3, 0.1, 0.3, 0x2E3238, sx, 2.55, 0); B.light(sx, 2.3, 0, 0xFFB060, 0.45); }
        break; }
      case "lantpost": {   // 燈籠柱（中式、日式）：木柱上掛一個紅燈籠
        const lc = o.c || 0xD8402A;
        B(0.2, 2.4, 0.2, 0x5A3B26, 0, 0, 0); B(0.6, 0.1, 0.1, 0x5A3B26, 0.2, 2.3, 0);
        B(0.3, 0.4, 0.3, lc, 0.4, 1.8, 0, F_GLOW, (i, j) => j === 0 || j === 3 ? 0x2A1E16 : lc); B(0.1, 0.1, 0.1, 0x2A1E16, 0.4, 2.2, 0);
        B.light(0.4, 1.9, 0, 0xFF8A4A, 0.45); break; }
      case "signpost": {   // 路標：幾片指向不同方向的木牌
        B(0.1, 2.0, 0.1, 0x5A4632, 0, 0, 0);
        [[0.3, 1.8, 0xE8D8B0], [-0.3, 1.55, 0xC8A878], [0.25, 1.3, 0xD8C8A0]].forEach(([dx, y, cc]) => B(0.6, 0.2, 0.1, cc, dx, y, 0.05, 0, (i, j) => i === (dx > 0 ? 5 : 0) && j === 1 ? null : cc));
        break; }
      case "flowerbed": {   // 花圃：一片低矮的花（w、d 大小，fl 花色）
        const fw = o.w || 2, fd = o.d || 1.2, fl = o.fl || [0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8, 0xF0A04A];
        B.paint(fw, fd, 0x5A4030, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? 0xA8A090 : 0x5A4030);
        B(fw, 0.1, fd, 0xA8A090, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? 0xB8B0A0 : null);
        const ni = Math.round(fw / V), nk = Math.round(fd / V);
        for (let i = 1; i < ni - 1; i++) for (let k = 1; k < nk - 1; k++) {
          const h = hashI(i, k, o.seed || 8); if (h > 0.62) continue;
          const x = -fw / 2 + (i + 0.5) * V, z = -fd / 2 + (k + 0.5) * V, band = Math.floor((i + k * 0.5) / 4);
          B(0.1, 0.1 + (h < 0.2 ? 0.1 : 0), 0.1, 0x4E8A44, x, 0, z);
          if (h < 0.34) B(0.1, 0.1, 0.1, pick(fl, band + (o.seed || 0)), x, h < 0.2 ? 0.2 : 0.1, z);
        }
        break; }
      case "pond": {   // 小池塘：石頭圍邊、水面、幾片荷葉（w、d）
        const pw = o.w || 2.4, pd = o.d || 1.6;
        B.paint(pw, pd, 0x3E7A9A, 0, 0, (i, j, k, ni, nj, nk) => { const ex = (i + 0.5) / ni * 2 - 1, ez = (k + 0.5) / nk * 2 - 1, r = ex * ex + ez * ez; return r > 1 ? null : r > 0.72 ? 0x9A9488 : hashI(i, k, 3) < 0.1 ? 0x5AA8C8 : 0x3E7A9A; }, F_WATER);
        B(pw, 0.1, pd, 0x9A9488, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => { const ex = (i + 0.5) / ni * 2 - 1, ez = (k + 0.5) / nk * 2 - 1, r = ex * ex + ez * ez; return r > 1 || r < 0.72 ? null : hashI(i, k, 4) < 0.5 ? 0xA8A498 : 0x8A8478; });
        for (let i = 0; i < 4; i++) { const a = i * 1.7 + (o.seed || 0), x = Math.cos(a) * pw * 0.22, z = Math.sin(a) * pd * 0.2; B(0.2, 0.1, 0.2, 0x5A9A4E, x, -0.05, z, F_NOAO); if (i === 1) B(0.1, 0.1, 0.1, 0xF2B5C9, x, 0.05, z, F_NOAO); }
        break; }
      case "bridge": {   // 小拱橋（l 長，沿 z）：木頭橋面、兩邊扶手；可以走上去
        const L = o.l || 2.4, n = Math.round(L / V);
        for (let k = 0; k < n; k++) { const z = -L / 2 + (k + 0.5) * V, t = k / (n - 1), y = Math.round(Math.sin(t * Math.PI) * 3) * V; B(1.2, 0.1, 0.1, k % 2 ? 0x8A6A4A : 0x7A5A3A, 0, y + 0.1, z, F_DECK); if (k % 4 === 0) for (const sx of [-0.55, 0.55]) B(0.1, 0.6, 0.1, 0x6A4A30, sx, y + 0.1, z, F_DECK); for (const sx of [-0.55, 0.55]) B(0.1, 0.1, 0.1, 0x6A4A30, sx, y + 0.7, z, F_DECK); }
        break; }
      case "pavilion": {   // 涼亭：四根柱子、兩層屋頂、中間長椅（c 屋頂色）
        const rc = o.c || 0x3A5A4A, S = 2.4;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B(0.2, 2.4, 0.2, 0x8A3A2A, sx * S / 2, 0, sz * S / 2);
        for (let l = 0; l < 4; l++) B(S + 0.8 - l * 0.6, 0.15, S + 0.8 - l * 0.6, l % 2 ? mix(rc, 0xFFFFFF, 0.1) : rc, 0, 2.4 + l * 0.15, 0);
        B(0.2, 0.3, 0.2, 0xD8B04A, 0, 3.0, 0);
        for (const sz of [-1, 1]) { B(S - 0.4, 0.1, 0.4, 0x8A6A4A, 0, 0.45, sz * (S / 2 - 0.3)); B(0.1, 0.45, 0.3, 0x5A3B26, -S / 2 + 0.4, 0, sz * (S / 2 - 0.3)); B(0.1, 0.45, 0.3, 0x5A3B26, S / 2 - 0.4, 0, sz * (S / 2 - 0.3)); }
        B(0.2, 0.2, 0.2, 0xFFD07A, 0, 2.2, 0, F_GLOW); B.light(0, 2.1, 0, 0xFFB060, 0.5);
        break; }
      case "tram": {   // 停靠的路面電車（沿 x 長 o.len 公尺，c 車身色）
        const L = o.len || 5, tc = o.c || 0xC8A050;
        B(L, 0.4, 2.0, 0x3A3A3E, 0, 0.1, 0);
        B(L, 2.0, 2.0, tc, 0, 0.5, 0, 0, (i, j, k, ni, nj, nk) => (j >= 9 && j <= 15 && (k === 0 || k === nk - 1) && i % 8 > 0 && i % 8 < 7) ? 0xCFE8F0 : j === 8 ? 0xF4F0E4 : j < 4 ? mix(tc, 0x000000, 0.25) : tc);
        B(L - 0.2, 0.2, 1.8, 0x8A8680, 0, 2.5, 0, 0, (i, j, k) => k % 6 === 0 ? 0x7A7670 : 0x8A8680); B(0.1, 0.6, 0.1, 0x2A2A2E, 0, 2.7, 0); B(1.0, 0.1, 0.1, 0x2A2A2E, 0, 3.3, 0);
        for (const sx of [-L / 2 + 0.6, L / 2 - 0.6]) for (const sz of [-0.85, 0.85]) B(0.4, 0.3, 0.1, 0x2A2A2A, sx, 0, sz);
        B(0.4, 0.3, 0.1, 0xFFE6A8, L / 2 - 0.05, 0.9, 0, F_GLOW);
        break; }
      case "clockpost": B(0.3, 0.3, 0.3, 0x2E3238, 0, 0, 0); B(0.1, 2.4, 0.1, 0x2E3238, 0, 0.3, 0); B(0.6, 0.6, 0.3, 0x2E3238, 0, 2.6, 0); for (const sz of [-0.16, 0.16]) B(0.4, 0.4, 0.1, 0xF4ECDC, 0, 2.7, sz, 0, (i, j) => (i === 1 && j >= 1) || (j === 2 && i >= 2) ? 0x2A2420 : 0xF4ECDC); break;
      case "puddle": B.paint(o.w || 1.0, o.d || 0.6, 0x4A5A6A, 0, 0, (i, j, k, ni, nj, nk) => { const ex = (i + 0.5) / ni * 2 - 1, ez = (k + 0.5) / nk * 2 - 1; return ex * ex + ez * ez > 1 - hashI(i, k, 7) * 0.3 ? null : hashI(i, k, 2) < 0.12 ? 0x7A8A9A : 0x4A5A6A; }); break;
      case "manhole": B.paint(0.7, 0.7, 0x4A4E56, 0, 0, (i, j, k) => { const dx = i - 3, dz = k - 3; return dx * dx + dz * dz > 10 ? null : (dx * dx + dz * dz > 6 || (dx + dz) % 2 === 0) ? 0x3A3E46 : 0x55595F; }); break;
      case "stage": {   // 小舞台（表演廣場）：木地板＋前緣燈
        const sw = o.w || 5, sd = o.d || 2.4;
        B(sw, 0.4, sd, 0x5A4632, 0, 0, 0, F_DECK, (i, j, k, ni, nj, nk) => j === nj - 1 ? (k % 2 ? 0x7A5A3A : 0x6A4A30) : 0x3A2E26);
        for (let x = -sw / 2 + 0.3; x < sw / 2; x += 0.6) B(0.1, 0.1, 0.1, 0xFFE6A8, x, 0.3, sd / 2 + 0.05, F_GLOW);
        B.light(0, 1.0, sd / 2 + 0.5, 0xFFC890, 0.7); break; }
      case "colonnade": {   // 騎樓：一排柱子撐著的頂棚（沿 x 長 len、深 d），後面一道店面牆（c 柱色、wall 牆色）
        const L = o.len || 6, Dp = o.d || 2.2, cc = o.c || 0xD8C8A8, wc = o.wall || 0xC8B498, n = Math.max(2, Math.round(L / 2.2));
        B(L, 3.0, 0.2, wc, 0, 0, -Dp / 2, 0, (i, j) => j < 2 ? mix(wc, 0x000000, 0.25) : (j > 8 && j < 24 && i % 22 > 3 && i % 22 < 18) ? (j % 5 === 0 || i % 22 === 10 ? mix(wc, 0x000000, 0.3) : 0xE8D8B0) : (j === 26 ? mix(wc, 0x000000, 0.12) : wc));
        for (let i = 0; i <= n; i++) { const x = -L / 2 + 0.15 + i * (L - 0.3) / n; B(0.3, 3.0, 0.3, cc, x, 0, Dp / 2 - 0.15); B(0.4, 0.2, 0.4, mix(cc, 0x000000, 0.12), x, 2.8, Dp / 2 - 0.15); }
        B(L + 0.2, 0.3, Dp + 0.2, mix(cc, 0x000000, 0.08), 0, 3.0, 0); B(L + 0.4, 0.1, Dp + 0.4, mix(cc, 0x000000, 0.2), 0, 3.3, 0);
        for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; B(0.2, 0.1, 0.2, 0xFFE6A8, x, 2.9, 0, F_GLOW); B.light(x, 2.7, 0.2, 0xFFC080, 0.35); }
        if (o.signs) for (let i = 0; i < n; i++) { const x = -L / 2 + (i + 0.5) * L / n; B(1.4, 0.4, 0.1, pick(o.signs, i), x, 2.35, -Dp / 2 + 0.15, 0, (a, b) => (b === 1 || b === 2) && a > 1 && a < 12 && a % 3 ? 0xF4F0E4 : pick(o.signs, i)); }
        break; }
      case "birds": for (let i = 0; i < (o.n || 4); i++) { const x = (hashI(i, 1, o.seed || 3) - 0.5) * 1.4, z = (hashI(i, 2, o.seed || 3) - 0.5) * 1.0, c0 = pick([0x8A8E96, 0x9A9EA6, 0x6E727A], i); B(0.2, 0.1, 0.1, c0, x, 0, z); B(0.1, 0.1, 0.1, c0, x + 0.1, 0.1, z); B(0.1, 0.1, 0.1, 0x4A7A6A, x + 0.1, 0.1, z + 0.05); } break;
      case "stall": {   // 攤位（v3.34.6 照港邊魚市攤的樣子重做）：攤台＋上面的貨、木柱、條紋遮陽篷和前緣垂邊；
        // 旁邊有 A 字黑板立牌、疊兩層的木箱、保冷箱或水桶，柱子上掛一盞燈。真實公尺畫（除以 o.k，戶外會整件放大 k 倍）
        const K = o.k || 1, S = v => Math.round(v / K * 1000) / 1000, cc = c || 0xD8402A, sd = o.seed || 0;
        const Bs = (w, h, d, col, x, y, z, f, pat) => B(S(w), S(h), S(d), col, S(x), S(y), S(z), f, pat);
        Bs(1.5, 0.8, 0.6, 0x8A6440, 0, 0, 0, 0, (i, j) => j % 3 === 2 ? 0x7A5638 : 0x8A6440);   // 攤台（木板）
        Bs(1.56, 0.06, 0.66, 0x6A4A30, 0, 0.8, 0);
        const goods = [[0xE8A040, 0xC8582E], [0xF2B5C9, 0xF4F0E4], [0xD8402A, 0xF4D890], [0x9AB0C0, 0xE89A8A]][sd % 4];
        for (let i = 0; i < 4; i++) Bs(0.26, 0.1, 0.2, goods[i % 2], -0.54 + i * 0.36, 0.86, -0.1);
        for (let i = 0; i < 3; i++) Bs(0.22, 0.08, 0.16, goods[(i + 1) % 2], -0.36 + i * 0.36, 0.86, 0.16);
        for (const x of [-0.72, 0.72]) Bs(0.08, 2.0, 0.08, 0x5A4632, x, 0, -0.26);
        // 遮陽篷：五條，顏色和白色交錯；前緣一條垂邊
        for (let i = 0; i < 5; i++) Bs(0.34, 0.06, 1.0, i % 2 ? 0xF4F0E4 : cc, -0.68 + i * 0.34, 2.0, 0.06);
        Bs(1.7, 0.16, 0.05, cc, 0, 1.84, 0.56);
        // A 字黑板立牌
        Bs(0.42, 0.62, 0.05, 0x6A4A30, -1.02, 0, 0.36); Bs(0.34, 0.44, 0.02, 0x2E3A32, -1.02, 0.1, 0.39);
        for (let i = 0; i < 3; i++) Bs(0.24 - i * 0.05, 0.03, 0.01, 0xF4F0E4, -1.02, 0.42 - i * 0.1, 0.4);
        // 木箱兩層、保冷箱或水桶
        Bs(0.4, 0.3, 0.34, 0x9A7450, 1.0, 0, -0.08); Bs(0.36, 0.26, 0.3, 0xA88458, 1.02, 0.3, -0.1);
        if (sd % 2) { Bs(0.44, 0.32, 0.3, 0x3A7ABA, 1.02, 0, 0.32); Bs(0.48, 0.05, 0.34, 0x2A5A8A, 1.02, 0.32, 0.32); }
        else { Bs(0.24, 0.26, 0.24, 0x5A7A8A, 0.98, 0, 0.36); Bs(0.26, 0.03, 0.26, 0x3A5A6A, 0.98, 0.26, 0.36); }
        // 掛燈
        Bs(0.04, 0.24, 0.04, 0x2E2E32, 0.72, 1.62, 0.3); Bs(0.16, 0.18, 0.16, 0xFF9A4A, 0.72, 1.44, 0.3, F_GLOW);
        B.light(0, S(1.6), S(0.4), 0xFFA060, 0.6); break; }
      case "lanterns": { const n = o.n || 8, L = (n - 1) * 0.43; for (let i = 0; i < n; i++) B(0.2, 0.2, 0.2, o.c ? (i % 2 ? o.c : mix(o.c, 0xFFFFFF, 0.3)) : (i % 2 ? 0xFF7A4A : 0xFFB04A), -L / 2 + i * 0.43, (o.y || 2.4) - (i % 2) * 0.1, 0, F_GLOW); if (o.n) B.light(0, (o.y || 2.4) - 0.2, 0, o.c || 0xFF9A4A, 0.5); break; }
      case "platform": B(o.w || 3, 0.4, o.d || 1.2, 0xA8A498, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => k === nk - 1 ? 0xF4D35E : 0xA8A498); break;
      case "rails": for (const z of [-0.25, 0.25]) B(o.w || 3, 0.1, 0.1, 0x6A6E78, 0, 0.1, z); for (let i = 0; i < 8; i++) B(0.2, 0.1, 0.8, 0x6A4A30, -1.4 + i * 0.4, 0, 0); break;
      case "clocktower": if (o.big) {   // 鐘塔廣場的大鐘塔（v3.30，k 1.25 後約 17 公尺高）：三層台階、粗石基座和拱門、隅石塔身、圓鐘面、鐘樓拱窗裡有鐘、銅綠尖頂和風向雞
        const ST = 0xD8C8A5, ST2 = 0xC4B492, ST3 = 0xB0A07E, DARK = 0x6A5A46, GOLD = 0xD8B04A, COP = 0x4A8A74, COP2 = 0x3A7462, COPL = 0x6AA88E;
        const vx = (x, y, z, c, f) => B(0.1, 0.1, 0.1, c, x, y, z, f || 0);
        const FACES = [[0, 1], [0, -1], [1, 0], [-1, 0]];
        const onFace = (dx, dz, off, u, y, c, f) => dz ? vx(u, y, dz * off, c, f) : vx(dx * off, y, u, c, f);
        // 台階
        B(4.4, 0.15, 4.4, ST3, 0, 0, 0); B(4.0, 0.15, 4.0, ST2, 0, 0.15, 0); B(3.6, 0.15, 3.6, ST, 0, 0.3, 0);
        // 基座：粗石（一層一層錯縫），每面一個拱門或拱窗
        B(3.2, 3.2, 3.2, ST2, 0, 0.45, 0, 0, (i, j, k, ni, nj, nk) => { const edge = i === 0 || k === 0 || i === ni - 1 || k === nk - 1; if (!edge) return null; const u = (i === 0 || i === ni - 1) ? k : i; return (j % 4 === 3) || ((u + (Math.floor(j / 4) % 2) * 3) % 6 === 0) ? ST3 : ST2; });
        FACES.forEach(([dx, dz], fi) => {
          const door = fi < 2, w = door ? 0.8 : 0.6, top = door ? 2.4 : 2.6, bot = door ? 0.45 : 1.4;
          for (let u = -w - 0.2; u <= w + 0.2 + 1e-6; u += 0.1) for (let y = bot; y < top + w + 0.25; y += 0.1) {
            const au = Math.abs(u), inArch = au <= w + 1e-6 && (y < top || Math.hypot(u, y - top) < w);
            const rim = !inArch && (y >= top ? Math.hypot(u, y - top) < w + 0.2 : au < w + 0.2);
            const uu = Math.round(u * 10) / 10, yy = Math.round(y * 10) / 10;
            if (inArch) onFace(dx, dz, 1.6, uu, yy, door ? 0x4A3020 : 0xF4D8A0, door ? 0 : F_WIN);
            else if (rim) onFace(dx, dz, 1.65, uu, yy, ST, 0);
          }
          if (door) { for (let u = -0.9; u <= 0.9; u += 0.1) onFace(dx, dz, 1.75, Math.round(u * 10) / 10, 0.45, ST, 0); onFace(dx, dz, 1.6, 0.4, 1.3, GOLD, 0); }
        });
        B(3.4, 0.2, 3.4, ST, 0, 3.65, 0);   // 基座的腰線
        // 塔身：四角隅石（一塊亮一塊暗、長短交錯），中間兩排細長拱窗
        B(2.8, 5.6, 2.8, ST, 0, 3.85, 0, 0, (i, j, k, ni, nj, nk) => {
          const ci = i === 0 || i === ni - 1, ck = k === 0 || k === nk - 1; if (!ci && !ck) return null;
          const u = ci ? k : i, n = ci ? nk : ni, fromC = Math.min(u, n - 1 - u), band = Math.floor(j / 3) % 2;
          if (fromC < (band ? 3 : 2)) return band ? 0xE8DCC0 : ST2;
          if (j === 26) return ST2;
          return (j % 3 === 0 && hashI(u, j, 3) < 0.3) ? mix(ST, 0x000000, 0.05) : ST;
        });
        FACES.forEach(([dx, dz]) => { for (const [b0, t0] of [[4.6, 5.8], [7.1, 8.3]]) for (let u = -0.2; u <= 0.2 + 1e-6; u += 0.1) for (let y = b0; y < t0 + 0.25; y += 0.1) { const yy = Math.round(y * 10) / 10, uu = Math.round(u * 10) / 10; if (y >= t0 && Math.hypot(uu, yy - t0) > 0.25) continue; onFace(dx, dz, 1.4, uu, yy, 0x3A4A5A, F_WIN); } for (let u = -0.3; u <= 0.3 + 1e-6; u += 0.1) { onFace(dx, dz, 1.45, Math.round(u * 10) / 10, 4.5, ST2, 0); onFace(dx, dz, 1.45, Math.round(u * 10) / 10, 7.0, ST2, 0); } });
        // 鐘的那一層：上下兩道出挑的簷口，四面圓鐘
        B(3.3, 0.2, 3.3, ST2, 0, 9.45, 0); B(3.5, 0.15, 3.5, ST, 0, 9.65, 0);
        B(3.1, 2.1, 3.1, 0xE0D2B0, 0, 9.8, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? ((i % 6 === 0 || k % 6 === 0) ? ST2 : 0xE0D2B0) : null);
        FACES.forEach(([dx, dz]) => {
          const cy = 10.85, R = 0.8;
          for (let u = -R - 0.1; u <= R + 0.1 + 1e-6; u += 0.1) for (let y = cy - R - 0.1; y <= cy + R + 0.1 + 1e-6; y += 0.1) {
            const uu = Math.round(u * 10) / 10, yy = Math.round(y * 100) / 100, d = Math.hypot(uu, yy - cy); if (d > R + 0.1) continue;
            const a = Math.atan2(yy - cy, uu), tick = d > R - 0.22 && d < R - 0.05 && Math.abs(Math.sin(a * 6)) < 0.18;
            onFace(dx, dz, 1.6, uu, yy, d > R - 0.05 ? GOLD : tick ? 0x2A2420 : 0xF6F0DE, d > R - 0.05 ? 0 : F_GLOW);
          }
          for (let t = 0; t <= 0.45; t += 0.1) onFace(dx, dz, 1.68, Math.round(-t * 0.7 * 10) / 10, Math.round((cy + t * 0.7) * 10) / 10, 0x1A1A1A, 0);   // 時針（十點）
          for (let t = 0; t <= 0.65; t += 0.1) onFace(dx, dz, 1.68, Math.round(t * 0.55 * 10) / 10, Math.round((cy + t * 0.85) * 10) / 10, 0x1A1A1A, 0);  // 分針
          onFace(dx, dz, 1.7, 0, Math.round(cy * 10) / 10, GOLD, 0);
        });
        B(3.6, 0.2, 3.6, ST2, 0, 11.9, 0); B(3.4, 0.1, 3.4, ST, 0, 12.1, 0);
        for (const [sx, sz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) { B(0.3, 0.5, 0.3, ST2, sx, 12.1, sz); B(0.1, 0.3, 0.1, GOLD, sx, 12.6, sz); }   // 角上的小尖塔
        // 鐘樓：四根角柱、每面一個拱窗、欄杆，中間吊一口鐘
        for (const [sx, sz] of [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]]) B(0.5, 1.7, 0.5, ST, sx, 12.2, sz, 0, (i, j) => j % 4 === 0 ? ST2 : ST);
        FACES.forEach(([dx, dz]) => { for (let u = -0.9; u <= 0.9 + 1e-6; u += 0.1) { const uu = Math.round(u * 10) / 10; onFace(dx, dz, 1.3, uu, 12.2, ST2, 0); if (Math.round(u * 10) % 2 === 0) onFace(dx, dz, 1.3, uu, 12.3, ST, 0); onFace(dx, dz, 1.3, uu, 12.4, ST2, 0); if (Math.hypot(uu, 0) > 0.5) for (let y = 13.3; y < 13.9; y += 0.1) { const yy = Math.round(y * 10) / 10; if (Math.hypot(uu, yy - 13.2) > 0.75) onFace(dx, dz, 1.3, uu, yy, ST, 0); } } });
        for (let y = 12.6; y < 13.4; y += 0.1) { const r = 0.15 + (y - 12.6) * 0.0; const w = y < 12.8 ? 0.6 : y < 13.1 ? 0.5 : 0.4; B(w, 0.1, w, GOLD, 0, y, 0); }
        B(0.1, 0.3, 0.1, 0x3A3A3E, 0, 13.4, 0); B(0.2, 0.1, 0.2, mix(GOLD, 0x000000, 0.2), 0, 12.5, 0);
        B(3.0, 0.2, 3.0, ST2, 0, 13.9, 0);
        // 尖頂：銅綠的四角錐，四面各一個小老虎窗，頂上金色尖和風向雞
        for (let l = 0; l < 30; l++) { const w = 3.2 - l * 0.1, y = 14.1 + l * 0.1; if (w < 0.2) break; B(w, 0.1, w, l % 4 === 0 ? COP2 : COP, 0, y, 0, 0, (i, j, k, ni, nj, nk) => (i === 0 || k === 0 || i === ni - 1 || k === nk - 1) ? ((i + k + l) % 5 === 0 ? COPL : (l % 4 === 0 ? COP2 : COP)) : null); }
        FACES.forEach(([dx, dz]) => { for (let u = -0.3; u <= 0.3 + 1e-6; u += 0.1) for (let y = 14.4; y < 15.2; y += 0.1) { const uu = Math.round(u * 10) / 10, yy = Math.round(y * 10) / 10; const roofTop = 15.2 - Math.abs(uu) * 1.5; if (yy > roofTop) continue; const edge = Math.abs(uu) > 0.25 || yy > roofTop - 0.15; onFace(dx, dz, 1.35, uu, yy, edge ? COP2 : 0xF4D8A0, edge ? 0 : F_WIN); } });
        B(0.1, 0.9, 0.1, GOLD, 0, 17.0, 0); B(0.3, 0.1, 0.3, GOLD, 0, 17.3, 0);
        B(0.5, 0.1, 0.1, 0x2A2A2E, 0, 17.8, 0); B(0.1, 0.1, 0.5, 0x2A2A2E, 0, 17.8, 0); B(0.3, 0.2, 0.1, 0x2A2A2E, 0.05, 17.95, 0);   // 風向雞
        B.light(0, 10.8, 1.9, 0xFFF0C0, 0.4);
        break;
      } B(1.2, 2.4, 1.2, 0xC8B898, 0, 0, 0, 0, (i, j, k) => (j % 3 === 0) ? 0xB8A888 : 0xC8B898); B(0.6, 0.6, 0.1, 0xF4F0E4, 0, 1.6, 0.6, F_GLOW); B(0.1, 0.3, 0.1, 0x2A2A2A, 0, 1.8, 0.65); break;
      case "hydrant": {   // 消防栓（v3.30）：真實大小 0.75 公尺，底座、圓身、兩側出水口、圓頂和頂上的螺帽
        const rc = o.c || 0xC8302A, rd = mix(rc, 0x000000, 0.25), cap = 0xE0B04A;
        B(0.4, 0.1, 0.4, rd, 0, 0, 0); B(0.3, 0.5, 0.3, rc, 0, 0.1, 0, 0, (i, j) => j === 3 ? rd : rc);
        for (const sx of [-0.2, 0.2]) { B(0.1, 0.2, 0.2, rc, sx, 0.3, 0); B(0.1, 0.1, 0.1, cap, sx * 1.4, 0.35, 0); }
        B(0.2, 0.1, 0.1, cap, 0, 0.35, 0.2);
        B(0.4, 0.1, 0.4, rd, 0, 0.6, 0); B(0.2, 0.1, 0.2, cap, 0, 0.7, 0); B(0.1, 0.1, 0.1, rd, 0, 0.8, 0);
        break; }
      case "trash": {   // 公共垃圾桶（v3.30）：0.9 公尺，直條金屬桶身、上面一圈蓋子和投口、正面一條標示
        const tc = o.c || 0x3E6A54, td = mix(tc, 0x000000, 0.25), tl = mix(tc, 0xFFFFFF, 0.15);
        B(0.5, 0.1, 0.5, td, 0, 0, 0);
        B(0.5, 0.7, 0.5, tc, 0, 0.1, 0, 0, (i, j, k, ni, nj, nk) => (i > 0 && i < ni - 1 && k > 0 && k < nk - 1) ? 0x2A2A2A : (j === 4 ? 0xE8E0C8 : (i + k) % 2 ? tc : tl));
        B(0.6, 0.1, 0.6, td, 0, 0.8, 0); B(0.4, 0.1, 0.4, tc, 0, 0.9, 0, 0, (i, j, k) => (i === 1 || i === 2) && (k === 1 || k === 2) ? 0x1A1A1A : tc);
        break; }
      case "machine": {   // 機械市集的機器（v3.30）：鉚釘鐵櫃、側邊的大飛輪、壓力錶、管線、黃黑警示條、亮著的指示燈
        const mc = 0x5A6A7A, md = mix(mc, 0x000000, 0.25), ml = mix(mc, 0xFFFFFF, 0.15);
        B(1.0, 0.1, 0.8, 0x2E3238, 0, 0, 0);
        B(0.9, 1.0, 0.7, mc, 0, 0.1, 0, 0, (i, j, k, ni, nj, nk) => j === 0 ? ((i + k) % 2 ? 0xE0B04A : 0x1A1A1A) : (j === nj - 1 ? ml : ((i === 0 || i === ni - 1) && j % 3 === 1) ? 0xB8BCC4 : (k === nk - 1 && i > 1 && i < 5 && j > 3 && j < 8 ? md : mc)));
        // 正面的錶和燈
        B(0.2, 0.2, 0.1, 0xF4F0E4, 0.2, 0.7, 0.35); B(0.1, 0.1, 0.1, 0xC0302A, 0.25, 0.75, 0.4);
        B(0.1, 0.1, 0.1, 0x8EEA3A, 0.3, 0.45, 0.36, F_GLOW); B(0.1, 0.1, 0.1, 0xFFB04A, 0.15, 0.45, 0.36, F_GLOW);
        // 側邊的飛輪
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const d = Math.hypot(i, j); if (d > 4.4 || (d < 3.4 && d > 1.2 && (Math.abs(i) > 0.5 && Math.abs(j) > 0.5))) continue; B(0.1, 0.1, 0.1, d > 3.4 ? 0x3A3A3E : 0x6A6E78, 0.5, 0.6 + j * 0.1, i * 0.1); }
        // 頂上的管子和煙囪
        B(0.1, 0.5, 0.1, 0x8A8E96, -0.3, 1.1, -0.2); B(0.4, 0.1, 0.1, 0x8A8E96, -0.15, 1.5, -0.2); B(0.2, 0.3, 0.2, md, 0.1, 1.1, 0.1); B(0.3, 0.1, 0.3, 0x3A3A3E, 0.1, 1.4, 0.1);
        B.light(0.2, 0.6, 0.6, 0x8EEA3A, 0.2);
        break; }
      case "gears": {   // 齒輪招牌（v3.30）：兩根柱子撐著木板，上面三顆有齒的齒輪咬在一起（黃銅、鐵、銅）
        B(0.1, 2.2, 0.1, 0x3A3A3E, -0.85, 0, 0); B(0.1, 2.2, 0.1, 0x3A3A3E, 0.85, 0, 0);
        B(1.8, 1.0, 0.1, 0x5A4632, 0, 1.2, -0.05, 0, (i, j) => (i === 0 || j === 0 || i === 17 || j === 9) ? 0x3A2E22 : (j % 3 === 0 ? 0x4E3C2A : 0x5A4632));
        const gear = (cx, cy, r, teeth, col) => {
          const m = Math.ceil(r / 0.1) + 1;
          for (let i = -m; i <= m; i++) for (let j = -m; j <= m; j++) {
            const x = i * 0.1, y = j * 0.1, d = Math.hypot(x, y), a = Math.atan2(y, x), tooth = Math.cos(a * teeth) > 0.3;
            const out = r + (tooth ? 0.08 : -0.02);
            if (d > out || (d < r * 0.35 && d > 0.06)) continue;
            B(0.1, 0.1, 0.1, d < 0.07 ? 0x2A2A2A : d > r - 0.05 ? mix(col, 0x000000, 0.15) : (Math.abs(Math.sin(a * 2)) < 0.25 && d < r - 0.05 ? mix(col, 0x000000, 0.25) : col), cx + x, cy + y, 0.05);
          }
        };
        gear(-0.4, 1.7, 0.36, 8, 0xC8A040); gear(0.2, 1.55, 0.24, 6, 0x9AA0A8); gear(0.55, 1.85, 0.18, 5, 0xB8703A);
        break; }
      case "awning": B(o.w || 1.6, 0.1, 0.6, c || 0xD8402A, 0, o.y || 2.0, 0.3, 0, i => i % 2 ? (c || 0xD8402A) : 0xF4F0E4); break;
      case "bike": {   // 腳踏車（v3.30）：側面看得出兩個輪子、三角車架、座墊、把手、前籃（c 車架色）
        const fc = o.c || pick([0x3A6E9A, 0xC0503A, 0x4E8A5A, 0xE0B04A, 0xF4F0E4], o.seed || 0), tire = 0x2A2A2E, rim = 0xB8BCC4;
        const vx = (x, y, cc) => B(0.1, 0.1, 0.1, cc, x, y, 0);
        for (const cx of [-0.45, 0.45]) {
          for (let a = 0; a < 32; a++) { const t = a / 32 * Math.PI * 2, x = cx + Math.cos(t) * 0.3, y = 0.3 + Math.sin(t) * 0.3; vx(Math.round(x * 10) / 10, Math.round(y * 10) / 10, tire); }
          for (let a = 0; a < 8; a++) { const t = a / 8 * Math.PI * 2; vx(Math.round((cx + Math.cos(t) * 0.15) * 10) / 10, Math.round((0.3 + Math.sin(t) * 0.15) * 10) / 10, rim); }
          vx(cx, 0.3, rim);
        }
        const line = (x0, y0, x1, y1, cc) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.07); for (let i = 0; i <= n; i++) vx(Math.round((x0 + (x1 - x0) * i / n) * 10) / 10, Math.round((y0 + (y1 - y0) * i / n) * 10) / 10, cc); };
        line(-0.45, 0.3, -0.05, 0.3, fc); line(-0.05, 0.3, -0.15, 0.7, fc); line(-0.15, 0.6, 0.3, 0.6, fc); line(-0.05, 0.3, 0.3, 0.6, fc); line(0.3, 0.7, 0.45, 0.3, fc); line(-0.45, 0.3, -0.15, 0.6, fc);
        B(0.3, 0.1, 0.2, 0x2A2A2A, -0.2, 0.8, 0); B(0.1, 0.1, 0.1, 0x5A5A5A, -0.15, 0.7, 0);   // 座墊
        B(0.1, 0.2, 0.1, 0x5A5A5A, 0.3, 0.7, 0); B(0.1, 0.1, 0.5, 0x2A2A2A, 0.3, 0.9, 0);    // 把手
        if (o.basket !== false && (o.seed || 0) % 2 === 0) B(0.3, 0.2, 0.3, 0xB8945A, 0.5, 0.7, 0, 0, (i, j, k, ni, nj, nk) => (i > 0 && i < ni - 1 && k > 0 && k < nk - 1 && j > 0) ? null : 0xB8945A);
        B(0.1, 0.1, 0.1, 0xC8C8D0, -0.05, 0.2, 0.1);   // 踏板
        break; }
      case "bunting": for (let i = 0; i < 10; i++) B(0.1, 0.2, 0.1, pick([0xF07A9A, 0xF4D35E, 0x4AC8E8, 0x8EEA3A], i), -1.4 + i * 0.3, 2.2, 0); break;
      case "mag": B(0.2, 0.3, 0.1, 0xC0603F, 0, 0, 0); break;
      /* ── 居民可以自己去用的東西（data/doings.js） ── */
      case "swing": {   // 鞦韆：兩根 A 字架、上面一根橫桿、兩個木頭座板用繩子吊著
        const fr = 0x3A6E9A;
        for (const sx of [-1.1, 1.1]) { B(0.1, 2.0, 0.1, fr, sx, 0, -0.35); B(0.1, 2.0, 0.1, fr, sx, 0, 0.35); B(0.1, 0.1, 0.8, fr, sx, 1.9, 0); B(0.1, 0.1, 0.5, fr, sx, 1.0, 0); }
        B(2.3, 0.1, 0.1, mix(fr, 0x000000, 0.2), 0, 2.0, 0);
        for (const x of [-0.45, 0.45]) {
          B(0.5, 0.1, 0.3, 0x9A6A40, x, 0.4, 0, 0, (i, j, k) => (i + k) % 3 ? 0x9A6A40 : 0x8A5A34);
          for (const dx of [-0.2, 0.2]) B(0.1, 1.5, 0.1, 0xB8B0A0, x + dx, 0.5, 0);
        }
        break; }
      case "picnic": {  // 野餐墊：紅白格子布、兩個坐墊、一個藤籃
        B.paint(1.6, 1.2, 0xD84A4A, 0, 0, (i, j, k) => ((i >> 1) + (k >> 1)) % 2 ? 0xF4F0E4 : 0xD84A4A);
        for (const x of [-0.42, 0.42]) B(0.4, 0.1, 0.4, x < 0 ? 0xF4D35E : 0x8EC8E8, x, 0.1, 0.1);
        B(0.4, 0.2, 0.3, 0xB88A5A, 0, 0, -0.4, 0, (i, j) => j === 1 ? 0x9A6A3A : 0xB88A5A); B(0.1, 0.2, 0.1, 0x8A5A34, -0.15, 0.2, -0.4); B(0.1, 0.2, 0.1, 0x8A5A34, 0.15, 0.2, -0.4); B(0.4, 0.1, 0.1, 0x8A5A34, 0, 0.4, -0.4);
        B(0.1, 0.1, 0.1, 0xE84A4A, 0.25, 0.1, -0.25); B(0.2, 0.1, 0.2, 0xF4E1A6, -0.3, 0.1, -0.3);
        break; }
      case "viewer": {  // 投幣望遠鏡：腳架、投幣箱、兩個鏡筒朝前
        const m = 0x3A7A6A;
        B(0.4, 0.1, 0.4, 0x5A5A62, 0, 0, 0); B(0.1, 1.0, 0.1, m, 0, 0.1, 0);
        B(0.3, 0.3, 0.3, m, 0, 1.0, 0, 0, (i, j, k) => (k === 0 && j === 1 && i === 1) ? 0xD8B04A : m);
        B(0.1, 0.2, 0.4, mix(m, 0x000000, 0.25), -0.1, 1.1, 0.25); B(0.1, 0.2, 0.4, mix(m, 0x000000, 0.25), 0.1, 1.1, 0.25);
        B(0.1, 0.1, 0.1, 0xCFE8F0, -0.1, 1.2, 0.45, F_GLOW); B(0.1, 0.1, 0.1, 0xCFE8F0, 0.1, 1.2, 0.45, F_GLOW);
        break; }
      case "claw": {    // 夾娃娃機：玻璃箱裡一堆布偶、上面一個爪子、前面的搖桿
        const m = 0xE86AA8;
        B(0.8, 0.8, 0.8, m, 0, 0, 0, 0, (i, j, k, ni, nj, nk) => (k === nk - 1 && j === 4 && i > 1 && i < 6) ? 0x2A2A32 : m);
        B(0.8, 0.8, 0.8, 0xCFE8F0, 0, 0.8, 0, F_GLOW, (i, j, k, ni, nj, nk) => {
          if (i > 0 && i < ni - 1 && k > 0 && k < nk - 1 && j > 0) return j < 3 ? pick([0xF4D35E, 0x8EC8E8, 0xF2B5C9, 0xFFFFFF, 0xA8E08A], i * 3 + k * 5 + j) : null;
          return (i === 0 || i === ni - 1) && (k === 0 || k === nk - 1) ? m : (j === 0 ? m : 0xCFE8F0);
        });
        B(0.8, 0.2, 0.8, m, 0, 1.6, 0); B(0.1, 0.2, 0.1, 0xC0C0C8, 0, 1.4, 0); B(0.3, 0.1, 0.1, 0xC0C0C8, 0, 1.3, 0);
        B(0.1, 0.2, 0.1, 0x2A2A32, -0.2, 0.8, 0.45); B(0.1, 0.1, 0.1, 0xE84A4A, -0.2, 1.0, 0.45); B(0.1, 0.1, 0.1, 0xF4D35E, 0.15, 0.85, 0.45, F_GLOW);
        B.light(0, 1.2, 0.3, 0xFFC8E8, 0.4); break; }
      case "arcade": {  // 街機台：發光的螢幕、按鈕、側面貼紙
        const m = 0x2A2C4A;
        B(0.7, 1.8, 0.6, m, 0, 0, 0, 0, (i, j, k, ni) => (i === 0 || i === ni - 1) && j > 4 && j < 14 && (j + k) % 4 === 0 ? 0x8EEA3A : m);
        B(0.5, 0.4, 0.1, 0x3AA8E8, 0, 1.1, 0.3, F_GLOW, (i, j) => (i + j * 2) % 5 === 0 ? 0xF4D35E : (j === 1 && i === 2) ? 0xFF4AC8 : 0x3AA8E8);
        B(0.7, 0.1, 0.3, mix(m, 0xFFFFFF, 0.15), 0, 0.9, 0.35);
        B(0.1, 0.1, 0.1, 0xE84A4A, -0.15, 1.0, 0.4, F_GLOW); B(0.1, 0.1, 0.1, 0x8EEA3A, 0.05, 1.0, 0.4, F_GLOW); B(0.1, 0.1, 0.1, 0xF4D35E, 0.2, 1.0, 0.4, F_GLOW);
        B(0.5, 0.2, 0.1, 0xFF4AC8, 0, 1.6, 0.3, F_GLOW);
        B.light(0, 1.2, 0.5, 0x7AC8FF, 0.4); break; }
      case "kettle": {  // 小茶水櫃：熱水壺、杯子、一疊泡麵或茶罐
        const w = c || 0x8E6A45;
        B(0.7, 0.7, 0.4, w, 0, 0, 0, 0, (i, j) => j === 3 ? mix(w, 0x000000, 0.2) : w);
        B(0.2, 0.3, 0.2, 0xE8E4DC, -0.2, 0.7, 0); B(0.1, 0.1, 0.1, 0x3A3A42, -0.2, 1.0, 0); B(0.1, 0.1, 0.1, 0xE8E4DC, -0.05, 0.85, 0);
        B(0.1, 0.1, 0.1, 0xF4F0E4, 0.05, 0.7, 0.1); B(0.1, 0.1, 0.1, 0xC2455A, 0.15, 0.7, 0.1);
        for (let i = 0; i < 3; i++) B(0.2, 0.1, 0.2, [0xE84A4A, 0xF4D35E, 0xE84A4A][i], 0.22, 0.7 + i * 0.1, -0.05);
        break; }
      case "tackle": {  // 釣具箱：打開的蓋子、一格一格的浮標和魚鉤，旁邊一捆線
        B(0.7, 0.3, 0.4, 0x2E6A5A, 0, 0, 0); B(0.7, 0.3, 0.1, 0x2E6A5A, 0, 0.3, -0.2);
        for (let i = 0; i < 5; i++) B(0.1, 0.1, 0.1, pick([0xE84A4A, 0xF4D35E, 0xFFFFFF, 0x4AA8E8], i), -0.25 + i * 0.12, 0.3, 0.05);
        B(0.2, 0.1, 0.2, 0xC8C0A8, 0.45, 0, 0.1); B(0.1, 0.1, 0.1, 0x8A8A92, 0.45, 0.1, 0.1);
        break; }
    }
  }
  function mix(a, b, k) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (Math.round(ar + (br - ar) * k) << 16) | (Math.round(ag + (bg - ag) * k) << 8) | Math.round(ab + (bb - ab) * k);
  }

  // 平滑的雜訊（0～1）：s 格一個控制點，雙線性內插，給地面做大塊的深淺變化
  function vnoise(x, z, s, seed) {
    const gx = Math.floor(x / s), gz = Math.floor(z / s), fx = x / s - gx, fz = z / s - gz;
    const a = hashI(gx, gz, seed), b = hashI(gx + 1, gz, seed), c = hashI(gx, gz + 1, seed), d = hashI(gx + 1, gz + 1, seed);
    const ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz);
    return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz;
  }
  /* 戶外地面（v3.29）：大塊深淺、石板一塊一塊不同色、磚縫、草地有斑塊和小野花、柏油有補丁和裂縫 */
  const GROUND = {
    grass: (x, z, h) => {
      // v3.35.1：跟小鎮島上的草地同一套：4 格（40 公分＝小鎮 0.25 單位）一格一個色，大塊深淺＋乾黃斑＋每格跳動＋偶爾乾草色
      if (h > 0.996) return pick([0xF4D35E, 0xFFFFFF, 0xF2B5C9], Math.floor(h * 1000));
      const i = Math.floor(x / 4), j = Math.floor(z / 4), n = vnoise(i, j, 16, 3), m = vnoise(i, j, 8, 7), q = hashI(i, j, 9);
      let c = n < 0.38 ? 0x6A9248 : n < 0.68 ? 0x78A052 : 0x86AC5C;
      if (m < 0.2) c = mix(c, 0xA0A058, 0.45);
      return q < 0.28 ? mix(c, 0x000000, 0.14) : q > 0.8 ? mix(c, 0xFFFFFF, 0.12) : q > 0.75 ? mix(c, 0xC8B868, 0.35) : c;
    },
    stone: (x, z, h) => {   // 錯縫的長方石板，每塊一個色調，縫是深灰
      const row = Math.floor(z / 3), off = row % 2 ? 2 : 0, col = Math.floor((x + off) / 4);
      if (z % 3 === 0 || (x + off) % 4 === 0) return 0x8A8478;
      const t = hashI(col, row, 21), moss = vnoise(x, z, 7, 22) < 0.16;
      const c = t < 0.3 ? 0xB8B0A0 : t < 0.6 ? 0xC4BCAC : t < 0.85 ? 0xACA494 : 0xA8A090;
      return moss ? mix(c, 0x6E8A50, 0.35) : h < 0.15 ? mix(c, 0x000000, 0.07) : c;
    },
    tile: (x, z, h) => {   // v3.35.1：跟鐘塔廣場同樣的強度：40 公分方磚、每塊四種色調、磚縫深，偶爾一塊深色點綴或青苔
      if (x % 4 === 0 || z % 4 === 0) return 0x8E887C;
      const tx = Math.floor(x / 4), tz = Math.floor(z / 4), t = hashI(tx, tz, 31), moss = vnoise(x, z, 7, 32) < 0.14;
      if ((tx + tz) % 5 === 0 && (tx - tz) % 3 === 0) return 0x9A7E68;
      const c = t < 0.3 ? 0xC8C0B0 : t < 0.6 ? 0xBAB2A2 : t < 0.85 ? 0xD2CABA : 0xAEA696;
      return moss ? mix(c, 0x6E8A50, 0.3) : h < 0.12 ? mix(c, 0x000000, 0.07) : c;
    },
    cave: (x, z, h) => { const n = vnoise(x, z, 6, 41); const c = n < 0.3 ? 0x45414C : n < 0.65 ? 0x524E59 : 0x5C5864; return h < 0.08 ? 0x3A3842 : h > 0.95 ? mix(c, 0x6A90A8, 0.25) : c; },
    plank: (x, z, h) => z % 3 === 0 ? 0x6E4E34 : (h < 0.5 ? 0x9A7450 : 0x8E6A48),
    asphalt: (x, z, h) => {
      const n = vnoise(x, z, 8, 51), patch = vnoise(x, z, 14, 52) > 0.78;
      const crack = vnoise(x * 0.5 + z * 0.9, z * 0.5 - x * 0.3, 5, 53);
      if (Math.abs(crack - 0.5) < 0.012) return 0x3E4248;
      const c = patch ? 0x50545C : n < 0.4 ? 0x5A5E66 : n < 0.75 ? 0x60646C : 0x666A72;
      return h < 0.2 ? mix(c, 0x000000, 0.06) : h > 0.9 ? mix(c, 0xFFFFFF, 0.06) : c;
    }
  };
  const CURB = { stone: 0xA8A49C, tile: 0xB0ACA2, asphalt: 0x9A9890, grass: 0x9A9488 };
  /* 戶外地面的小東西（家具都擺好之後）：草地長草叢和小花、石板路上幾片落葉、洞穴地上小石頭；
   * 只長在沒被家具、步道、水面蓋到的地面，都在 20 公分以下（不擋路） */
  function groundLife(G, th) {
    const gnd = th._gnd; if (!gnd) return;
    const g = th.ground || "grass", sd = th.seed || 3;
    for (const [k, c0] of gnd) {
      const [x, z] = k.split(",").map(Number), v = G.get(x, -1, z);
      if (!v || v.c !== c0 || G.has(x, 0, z) || G.has(x, 1, z)) continue;
      const h = hashI(x, z, sd + 77);
      if (g === "grass") {
        const n = vnoise(x, z, 5, sd + 3);
        // v3.34.3：草叢密一點、有一片片顏色淺的苜蓿、小花多一點、偶爾一顆小石頭或一朵蘑菇
        const cl = vnoise(x, z, 9, sd + 11);
        if (cl > 0.72 && h > 0.5) v.c = mix(c0, 0xB8D88A, 0.28);
        if (h < 0.06 + n * 0.07) { G.set(x, 0, z, h < 0.03 ? 0x4E8A44 : 0x7AB05E, F_NOAO); if (h < 0.018) G.set(x, 1, z, 0x5E9A4E, F_NOAO); }
        else if (h > 0.99) { G.set(x, 0, z, 0x4E8A44, F_NOAO); G.set(x, 1, z, pick([0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8, 0xF4A040], x + z), F_NOAO); }
        else if (h > 0.986 && h <= 0.988) G.set(x, 0, z, pick([0x8A8C88, 0x9A9890, 0x7A7C78], x), F_NOAO);
        else if (h > 0.9845 && h <= 0.9855 && n > 0.5) { G.set(x, 0, z, 0xE8E0D0, F_NOAO); G.set(x, 1, z, 0xC8503A, F_NOAO); }
      } else if (g === "stone" || g === "tile") {
        if (h < 0.006) v.c = pick([0xC8743A, 0xD89A4A, 0x9A5A3A], x * 3 + z);           // 落葉
        else if (h > 0.997 && vnoise(x, z, 7, 22) < 0.2) G.set(x, 0, z, 0x5E8A44, F_NOAO);   // 石縫裡的小草
      } else if (g === "asphalt") {
        if (h < 0.004) v.c = pick([0xB8743A, 0xD8D0C0, 0x8A6A4A], x + z * 5);            // 落葉、紙屑
      } else if (g === "cave") {
        if (h < 0.01) G.set(x, 0, z, h < 0.005 ? 0x6E6A76 : 0x3E3A44, F_NOAO);
        else if (h > 0.9985) { G.set(x, 0, z, 0x7AC8E8, F_NOAO | F_GLOW); }                  // 地上的小螢光
      }
    }
  }
  /* ── 房間的殼：地板、兩面牆、窗 ── */
  function shell(G, W, D, th) {
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), H = th.outdoor ? 0 : (th.ceil ? Math.round(th.ceil / V) : 26);
    // 右後角切掉一塊（L 形房間）：cut = [寬, 深]（公尺）
    const cw = th.cut ? Math.round(th.cut[0] / V) : 0, cd = th.cut ? Math.round(th.cut[1] / V) : 0;
    const inCut = (x, z) => cw && x >= nx - cw && z < cd;
    const fl = th.floor || [0xB07D52, 0xA06F47, 0xB98858], seam = th.seam || 0x7E5636;
    for (let x = -2; x < nx; x++) for (let z = -2; z < nz; z++) {
      let c;
      if (th.outdoor) {
        const h = hashI(x, z, 5), g = th.ground || "grass", gf = GROUND[g] || GROUND.grass; c = gf(x, z, h);
        // 外圍一圈路緣石（草地是一圈小石頭），讓地點有個邊
        const edge = Math.min(x, z, nx - 1 - x, nz - 1 - z);
        if (CURB[g] && edge <= 1 && !th.noCurb) c = edge === 0 ? mix(CURB[g], 0x000000, 0.12) : (g === "grass" && h < 0.3 ? 0x6E8A50 : CURB[g]);
      }
      else c = floorPat(th.floorPat, x, z, fl, seam);
      if (!th.outdoor && inCut(x, z)) continue;
      G.set(x0 + x, -1, z0 + z, c, F_NOAO);
      G.set(x0 + x, -2, z0 + z, th.outdoor ? 0x7A5A3A : 0x6E4A30, F_NOAO);
    }
    if (th.outdoor) {
      // 路緣石凸起一格（10 公分，不擋路）；草地不凸。夜市在小鎮上擺在馬路上（noFloor）就不做
      const g = th.ground || "grass";
      if (CURB[g] && g !== "grass" && !th.noCurb && !th.noFloor) for (let x = 0; x < nx; x++) for (let z = 0; z < nz; z++) {
        if (Math.min(x, z, nx - 1 - x, nz - 1 - z) !== 0) continue;
        G.set(x0 + x, 0, z0 + z, (x + z) % 6 < 3 ? CURB[g] : mix(CURB[g], 0x000000, 0.06), F_NOAO);
      }
      th._gnd = new Map(); for (let x = 2; x < nx - 2; x++) for (let z = 2; z < nz - 2; z++) { const v = G.get(x0 + x, -1, z0 + z); if (v) th._gnd.set((x0 + x) + "," + (z0 + z), v.c); }
      return;
    }
    const wall = th.wall, wall2 = th.wall2 || mix(th.wall, 0x000000, 0.06), wain = th.wain || 0x82593A, trim = th.trim || 0x5A3B26, cap = th.cap || mix(th.wall, 0xFFFFFF, 0.25);
    const wy = th.wainH != null ? th.wainH : 8, wp = th.wallPat, wc3 = th.wall3 || mix(wall, 0xFFFFFF, 0.3);
    const paper = (u, y, base) => wallPat(wp, u, y, base, wc3);
    const wc = (u, y, base) => y < wy ? ((u % 6 === 0) ? mix(wain, 0x000000, 0.1) : wain) : y === wy ? trim : y >= H - 1 ? cap : paper(u, y, base);
    for (let x = -2; x < nx; x++) for (let y = -1; y < H; y++) for (let z = -2; z < 0; z++) {
      if (inCut(x, 0)) { if (z === -1 || z === -2) G.set(x0 + x, y, z0 + cd + z, wc(x, y, wall), 0); continue; }
      G.set(x0 + x, y, z0 + z, wc(x, y, wall), 0);
    }
    // L 形的內轉角牆
    if (cw) for (let z = -2; z < cd; z++) for (let y = -1; y < H; y++) for (let k = 0; k < 2; k++) G.set(x0 + nx - cw - 1 - k + 1, y, z0 + z, wc(z, y, wall2), 0);
    for (let z = 0; z < nz; z++) for (let y = -1; y < H; y++) for (let x = -2; x < 0; x++) G.set(x0 + x, y, z0 + z, wc(z, y, wall2), 0);
    // 主燈顏色
    if (th.lampC) th._lampC = th.lampC;
    // 窗戶：每間房一種造型，大中小混著開在左牆和後牆
    if (th.window !== false) windows(G, th, x0, z0, nx, nz, cw, cd);
    upperDeco(G, th, W, D, th._big ? (th._big.side === "L" ? "B" : "L") : "LB");
  }

  /* ── 挑高房間的上半面牆（th.upper：A 線板／B 線板＋高窗／C 線板＋高層板）──
   * 天花板 3.6 公尺以上才做。2.9 公尺一道腰線、上面一圈色帶（每段有框）、天花板下面一圈階梯狀的冠頂線板。
   * sides："LB"（shell 用）或 "RF"（outerWalls 用）。突出牆面的方塊在 UPPER_Y 以上，算那面牆（跟著變透明） */
  const UPPER_Y = 29;
  const upperOn = th => !th.outdoor && !!th.upper && (th.ceil ? Math.round(th.ceil / V) : 26) >= 36;
  function upperDeco(G, th, W, D, sides) {
    if (!upperOn(th)) return;
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), x1 = x0 + nx, z1 = z0 + nz;
    const H = Math.round(th.ceil / V), RY = UPPER_Y, ver = th.upper;
    const cw = th.cut ? Math.round(th.cut[0] / V) : 0, cd = th.cut ? Math.round(th.cut[1] / V) : 0;
    const wall = th.wall, trim = th.trim || 0x5A3B26, cap = th.cap || mix(wall, 0xFFFFFF, 0.25), wc3 = th.wall3 || mix(wall, 0xFFFFFF, 0.3);
    const band = mix(wall, wc3, 0.45), bandLine = mix(band, trim, 0.35), crown = mix(cap, trim, 0.25), crownD = mix(crown, 0x000000, 0.12);
    // 每面牆：沿牆的 u、往房間裡的深度 d（0＝貼著牆的第一格），face(u, y) 是牆面那一格
    const walls = [];
    if (sides.includes("L")) walls.push({ s: "L", n: nz, at: (u, y, d) => [x0 + d, y, z0 + u], face: (u, y) => [x0 - 1, y, z0 + u] });
    if (sides.includes("B")) {
      walls.push({ s: "B", n: nx - cw, at: (u, y, d) => [x0 + u, y, z0 + d], face: (u, y) => [x0 + u, y, z0 - 1] });
      if (cw) walls.push({ s: "B", n: cw, cut: 1, at: (u, y, d) => [x1 - cw + u, y, z0 + cd + d], face: (u, y) => [x1 - cw + u, y, z0 + cd - 1] });
    }
    if (sides.includes("R")) walls.push({ s: "R", n: nz - cd, at: (u, y, d) => [x1 - 1 - d, y, z0 + cd + u], face: (u, y) => [x1, y, z0 + cd + u] });
    if (sides.includes("F")) walls.push({ s: "F", n: nx, at: (u, y, d) => [x0 + u, y, z1 - 1 - d], face: (u, y) => [x0 + u, y, z1] });
    const put = (w, u, y, d, c, f) => { const [x, yy, z] = w.at(u, y, d); if (!G.has(x, yy, z)) G.set(x, yy, z, c, f || 0); };
    put.G = G;
    const isWin = (w, u, y) => { const v = G.get(...w.face(u, y)); return !v || (v.f & F_WIN) || v.c === (th.frame || 0xF4EEE2); };
    let wi = 0;
    for (const w of walls) {
      const seg = Math.max(10, Math.round(w.n / Math.max(1, Math.round(w.n / 14))));
      // 色帶：腰線到冠頂之間的牆面換色，每段一個框
      for (let u = 0; u < w.n; u++) for (let y = RY + 1; y < H - 2; y++) {
        const v = G.get(...w.face(u, y)); if (!v || (v.f & F_WIN)) continue;
        const k = u % seg, edge = (k === 2 || k === seg - 2) && y >= RY + 3 && y <= H - 5 || (y === RY + 3 || y === H - 5) && k >= 2 && k <= seg - 2;
        v.c = edge && ver !== "D" ? bandLine : band;
      }
      for (let u = 0; u < w.n; u++) {
        if (!isWin(w, u, RY)) put(w, u, RY, 0, trim);          // 腰線
        put(w, u, H - 1, 0, crown); put(w, u, H - 1, 1, crownD); put(w, u, H - 2, 0, crownD);   // 冠頂線板
      }
      if (ver === "D") { upperMix(w, put, H, RY, th, wi++); continue; }
      if (w.s !== "L" && w.s !== "B" || w.cut) continue;
      if (ver === "B") {
        // 高窗：色帶裡一排小方窗（晚上會亮），避開下面的大窗
        const ww = 4, hh = Math.min(5, H - RY - 6), y0 = RY + 2 + Math.max(0, Math.floor((H - 3 - RY - 2 - hh) / 2));
        if (hh < 3) continue;
        for (let u0 = Math.floor(seg / 2) - 2; u0 + ww < w.n - 1; u0 += seg) {
          for (let i = -1; i <= ww; i++) for (let j = -1; j <= hh; j++) {
            const [fx, fy, fz] = w.face(u0 + i, y0 + j), v = G.get(fx, fy, fz); if (!v) continue;
            const fr = i === -1 || i === ww || j === -1 || j === hh || i === (ww >> 1) && ww > 3;
            G.set(fx, fy, fz, fr ? (th.frame || 0xF4EEE2) : 0xFFE6A8, fr ? 0 : F_WIN);
          }
          for (let i = -1; i <= ww; i++) put(w, u0 + i, y0 - 2, 0, th.frame || 0xF4EEE2);   // 窗台
        }
      }
      if (ver === "C") {
        // 高層板：腰線上一整條木層板，上面擺書、罐子、盆栽、盒子
        const wood = th.wain || 0x82593A, wd = mix(wood, 0x000000, 0.15);
        const lo = cw && w.s === "B" ? 0 : 0;
        for (let u = lo; u < w.n; u++) { put(w, u, RY + 1, 0, wood); put(w, u, RY + 1, 1, wood); put(w, u, RY + 1, 2, wd); if (u % 9 === 4) { put(w, u, RY, 1, wd); put(w, u, RY - 1, 0, wd); } }
        const pal = [0x8A3A34, 0x3A5A7A, 0x5A7A4A, 0xC8A050, 0x6A4A7A, 0xD8C8A8, 0x2E2E36];
        for (let u = 1; u < w.n - 1;) {
          const h = hashI(u, w.s.charCodeAt(0), th.seed || 3), kind = h < 0.42 ? "book" : h < 0.6 ? "jar" : h < 0.74 ? "plant" : h < 0.86 ? "box" : "gap";
          const y = RY + 2;
          if (kind === "book") { const n = 3 + Math.floor(hashI(u, 7, 9) * 5); for (let i = 0; i < n && u < w.n - 1; i++, u++) { const c = pal[Math.floor(hashI(u, 3, 5) * pal.length)], bh = 3 + Math.floor(hashI(u, 5, 7) * 2); for (let y2 = y; y2 < y + bh; y2++) { put(w, u, y2, 0, c); put(w, u, y2, 1, c); } } u++; continue; }
          if (kind === "jar") { const c = [0xA8C8C0, 0xC89A6A, 0xE8E0D0][Math.floor(h * 30) % 3]; for (let i = 0; i < 2; i++) { put(w, u + i, y, 1, c); put(w, u + i, y + 1, 1, c); put(w, u + i, y, 0, c); } put(w, u, y + 2, 1, mix(c, 0x000000, 0.3)); u += 4; continue; }
          if (kind === "plant") { put(w, u, y, 1, 0xA85A3A); put(w, u + 1, y, 1, 0xA85A3A); for (const [a, b, c] of [[0, 1, 1], [1, 1, 1], [-1, 2, 1], [2, 2, 0], [0, 2, 2], [1, 3, 1], [-1, 1, 0], [2, 1, 1]]) put(w, u + a, y + b, c, a % 2 ? 0x4E7A3E : 0x62904A); for (let y2 = y - 1; y2 > y - 5; y2--) if (hashI(u, y2, 1) < 0.7) put(w, u + (y2 % 2), y2, 2, 0x4E7A3E); u += 5; continue; }
          if (kind === "box") { const c = pal[Math.floor(h * 70) % pal.length]; for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { put(w, u + i, y + j, 0, c); put(w, u + i, y + j, 1, c); } u += 5; continue; }
          u += 3;
        }
      }
    }
  }

  /* ── 挑高房間的牆面擺設（th.upper = "D"）──
   * 一間房裡每種東西只出現一次：掛畫的配色、畫的內容、畫框、尺寸都不重複；上半面牆的時鐘、高窗、層板…也各一個。
   * 整間房的清單用 seed 洗牌（th._deco），所以同一間房每次進來都一樣，不同房間不一樣 */
  const ART_PAL = [
    [0x8EC0E0, 0xF4E0B0, 0x6A9A58, 0x4E7A44, 0xF0C060],   // 晴天草地
    [0xE8A878, 0xF6D8A8, 0x7A5A8A, 0x4A3A5A, 0xF8E8C0],   // 黃昏
    [0x2E3A5A, 0x4A5A8A, 0xE8E0C8, 0x8AA0C0, 0xF4D070],   // 夜晚
    [0xD8D0C0, 0xA8B8A0, 0x5A6A50, 0x3A4A3A, 0xC86A4A],   // 灰綠
    [0x3A2A2A, 0x8A5A3A, 0xD8B080, 0x5A3A2A, 0xF0D8A0],   // 古典深褐
    [0xE8D8E0, 0xB8A0C8, 0x6A8AA8, 0x485A78, 0xF0B8B0],   // 粉藍
    [0xF4ECD8, 0xD86A4A, 0x3A6A8A, 0x2A3A4A, 0xE8B83A],   // 米白紅藍
    [0x5A7A6A, 0xC8D8C0, 0x8A6A4A, 0x3A4A40, 0xE8D8A8],   // 森林
    [0xF0E8D4, 0xB8B4AC, 0x7A7872, 0x3A3A3A, 0xC03A2A],   // 宣紙水墨（中日式）
    [0xEEE4CC, 0xA8C0A0, 0x6A8A80, 0x3E4A48, 0xD8604A],   // 淡彩（中日式）
    [0xD8B870, 0xE8D8A8, 0x5A7A5A, 0x2E3A30, 0xB84A3A],   // 金箔屏風（中日式）
    [0x1A1E36, 0xFF5AA8, 0x5AE8FF, 0x4A2A6A, 0xFFD24A],   // 霓虹夜（賽博）
    [0x14181C, 0x8AFF6A, 0x2AA8A0, 0x2A3440, 0xE8E8F0]    // 終端綠（賽博）
  ];
  // 每種風格能用的配色、畫的內容（中日式不畫油畫人像，賽博不畫靜物花瓶）
  const ART_BY_STYLE = {
    E: { pals: [0, 1, 2, 3, 4, 5, 6, 7], kinds: ["land", "portrait", "still", "sea", "moon"] },
    C: { pals: [8, 9, 10, 3], kinds: ["land", "bamboo", "moon", "still"] },
    J: { pals: [8, 9, 10, 5], kinds: ["land", "bamboo", "moon", "circles"] },
    Y: { pals: [11, 12, 2, 6], kinds: ["blocks", "circles", "moon", "sea"] }
  };
  
  // 顏色 ↔ HSL（0～1）
  const toHSL = c => { const r = (c >> 16 & 255) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h / 6, s, l]; };
  const fromHSL = (h, s, l) => { const k = n => (n + h * 12) % 12, a = s * Math.min(l, 1 - l), f = n => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)); return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255); };
  const hueD = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };
  /* 讓畫、掛毯、層板上的顏色跟壁紙搭：色相往壁紙（或它的對比色）靠一點、彩度跟著壁紙收、整體混一點牆色 */
  function harmonize(pal, th) {
    const [hw, sw] = toHSL(th.wall || 0xE8D3B4), trim = th.trim || 0x5A3B26;
    return pal.map(c => {
      let [h, s, l] = toHSL(c);
      const tgt = hueD(h, hw) <= hueD(h, (hw + 0.5) % 1) ? hw : (hw + 0.5) % 1;   // 靠近壁紙色相，或對比色
      let dh = tgt - h; if (dh > 0.5) dh -= 1; if (dh < -0.5) dh += 1;
      h = (h + dh * 0.35 + 1) % 1;
      s = Math.min(s, 0.25 + sw * 1.1) * 0.9;
      let o = fromHSL(h, s, l);
      o = mix(o, th.wall || 0xE8D3B4, 0.18);
      if (l < 0.3) o = mix(o, trim, 0.3);
      return o;
    });
  }
  // 發光的東西（霓虹、螢幕）：選色相最接近壁紙或它對比色的那個
  function neonFor(th, list) {
    const [hw] = toHSL(th.wall || 0xE8D3B4), d = c => { const [h] = toHSL(c); return Math.min(hueD(h, hw), hueD(h, (hw + 0.5) % 1)); };
    return list.slice().sort((a, b) => d(a) - d(b))[0];
  }
  function decoState(th) {
    if (th._deco) return th._deco;
    const sd = th.seed || 7, sh = (arr, k) => arr.map((v, i) => [hashI(sd, i, k), v]).sort((p, q) => p[0] - q[0]).map(q => q[1]);
    const st = th.style || "E", wall = th.wall || 0xE8D3B4, [hw] = toHSL(wall);
    const AS = ART_BY_STYLE[st] || ART_BY_STYLE.E;
    // 配色：先挑跟壁紙色相相近（同色系）或對比的，再洗牌
    const score = i => { const [h, s] = toHSL(ART_PAL[i][0]), d = Math.min(hueD(h, hw), hueD(h, (hw + 0.5) % 1)); return s < 0.12 ? 0.05 : d; };
    const good = AS.pals.slice().sort((a, b) => score(a) - score(b)).slice(0, Math.max(3, AS.pals.length - 2));
    const pals = sh(good, 1).map(i => harmonize(ART_PAL[i], th));
    // 畫框：用房間本身的飾條、護牆板、壁紙深色，歐式多一個金框
    const cand = [th.trim || 0x5A3B26, th.wain || 0x82593A, mix(wall, 0x000000, 0.5), th.frame || 0xF4EEE2, st === "E" ? 0xC89A4A : st === "Y" ? 0x3A3E46 : 0x2A2420, mix(th.trim || 0x5A3B26, wall, 0.4)];
    const frames = [];
    for (const c of cand) if (frames.every(f => Math.abs((f >> 16 & 255) - (c >> 16 & 255)) + Math.abs((f >> 8 & 255) - (c >> 8 & 255)) + Math.abs((f & 255) - (c & 255)) > 60)) frames.push(c);
    return th._deco = { used: new Set(), pals, kinds: sh(AS.kinds, 2), frames: sh(frames, 3), sizes: sh([[9, 6], [12, 8], [7, 10], [15, 9], [8, 8], [6, 5], [10, 13]], 4), art: 0 };
  }
  // 一幅畫：set(i, j, d, 顏色) 以左下角為原點
  function drawArt(set, pw, ph, kind, pal, fr, k) {
    const thick = pw * ph >= 90 ? 2 : 1;
    for (let i = 0; i < pw; i++) for (let j = 0; j < ph; j++) {
      if (i < thick || j < thick || i >= pw - thick || j >= ph - thick) {
        set(i, j, 0, fr);
        if (thick > 1 && (i === 0 || j === 0 || i === pw - 1 || j === ph - 1)) set(i, j, 1, mix(fr, 0x000000, 0.18));
        continue;
      }
      const a = (i - thick + 0.5) / (pw - 2 * thick), b = (j - thick + 0.5) / (ph - 2 * thick), asp = (ph - 2 * thick) / (pw - 2 * thick);
      let c;
      if (kind === "land") { const hill = 0.34 + 0.15 * Math.sin(a * 5 + k); c = b > hill + 0.12 ? (Math.hypot(a - 0.74, (b - 0.76) * asp) < 0.11 ? pal[4] : pal[0]) : b > hill ? pal[2] : pal[3]; }
      else if (kind === "portrait") { const hx = Math.abs(a - 0.5), head = Math.hypot(hx / asp * 1.2, b - 0.62) < 0.19, body = b < 0.4 && hx < 0.36 - b * 0.25; c = head ? pal[1] : body ? pal[3] : pal[0]; }
      else if (kind === "still") { const vase = Math.abs(a - 0.5) < 0.12 && b > 0.16 && b < 0.5, fl = Math.hypot(a - 0.5, (b - 0.68) * asp) < 0.18; c = b < 0.16 ? pal[3] : vase ? pal[2] : fl ? pal[4] : pal[0]; }
      else if (kind === "sea") { const wave = 0.42 + 0.04 * Math.sin(a * 9 + k); c = b > wave ? (b > 0.8 ? mix(pal[0], 0xFFFFFF, 0.25) : pal[0]) : b > wave - 0.08 ? mix(pal[3], 0xFFFFFF, 0.35) : pal[3]; if (b > wave && Math.abs(a - 0.3) < 0.03 && b < wave + 0.3) c = pal[1]; }
      else if (kind === "moon") { c = Math.hypot(a - 0.68, (b - 0.72) * asp) < 0.13 ? pal[4] : b < 0.22 + 0.08 * Math.sin(a * 7 + k) ? pal[3] : pal[0]; if (c === pal[0] && hashI(i, j, k) < 0.05) c = pal[2]; }
      else if (kind === "bamboo") { const st2 = [0.22, 0.5, 0.74].find(x => Math.abs(a - x) < 0.035), joint = st2 != null && Math.abs((b * 6) % 1 - 0.5) > 0.42, leaf = Math.abs(b - 0.75 - 0.25 * (a - 0.5)) < 0.04 && a > 0.3 && a < 0.9; c = st2 != null ? (joint ? pal[3] : pal[2]) : leaf ? pal[2] : (a > 0.82 && b < 0.2 && b > 0.1) ? pal[4] : pal[0]; }
      else if (kind === "circles") { const d1 = Math.hypot(a - 0.38, (b - 0.42) * asp), d2 = Math.hypot(a - 0.66, (b - 0.62) * asp); c = d1 < 0.24 ? pal[1] : d2 < 0.18 ? pal[4] : pal[2]; }
      else { c = a < 0.38 ? pal[1] : b > 0.55 ? pal[4] : pal[2]; }   // 三大塊色
      set(i, j, 0, c);
    }
  }
  /* 上半面牆：每面牆最多一件，種類整間不重複，有的牆留白 */
  function upperMix(w, put, H, RY, th, wi, force) {
    const ds = decoState(th), st = th.style || "E", seed = (th.seed || 7) * 31 + wi * 977;
    const R = k => hashI(seed, k, wi + 11);
    const y0 = RY + 2, y1 = H - 4, bh = y1 - y0 + 1;
    if (bh < 5 || w.n < 16 || (!force && R(0) < 0.12)) return;   // 少數的牆上面留白
    const rk = th.roomKind || "home", east = st === "C" || st === "J";
    // 上半面牆能放的東西：先看房間用途，再看風格
    const pool = rk === "school" ? ["clock", "hwin", "shelf", east ? "scroll" : "plant"]
      : rk === "hall" ? (east ? ["scroll", "fan", "hwin", "clock"] : st === "Y" ? ["screen", "clock", "hwin"] : ["clock", "hwin", "tapestry"])
      : rk === "work" ? (st === "Y" ? ["screen", "neon", "clock", "shelf"] : ["clock", "shelf", "hwin"])
      : rk === "shop" ? (st === "Y" ? ["neon", "screen", "plant", "clock"] : east ? ["fan", "scroll", "plant", "clock", "hwin"] : ["clock", "plant", "shelf", "hwin", "tapestry"])
      : (east ? ["scroll", "fan", "hwin", "shelf", "plant", "clock"] : st === "Y" ? ["neon", "screen", "shelf", "clock", "plant", "hwin"] : ["clock", "hwin", "shelf", "tapestry", "plant"]);
    const free = pool.filter(t => !ds.used.has(t));
    if (!free.length && !force) return;
    const it = force || free[Math.floor(R(1) * free.length)]; ds.used.add(it);
    if (w.n >= 60 && !w._second) { const w2 = Object.assign({}, w, { n: Math.floor(w.n / 2), _second: true }), w1 = Object.assign({}, w, { n: Math.floor(w.n / 2), _second: true }); w2.at = (u, y, d) => w.at(u + w1.n, y, d); w2.face = (u, y) => w.face(u + w1.n, y); upperMix(w1, put, H, RY, th, wi * 7 + 1, it); upperMix(w2, put, H, RY, th, wi * 7 + 2); return; }
    const fr = ds.frames[0], wood = th.wain || 0x82593A;
    const at = (wd) => Math.max(2, Math.min(w.n - wd - 2, Math.round(w.n * (0.25 + R(2) * 0.5) - wd / 2)));
    if (it === "clock") {
      const r = 3, cx = at(7) + r, cy = y0 + Math.floor(bh / 2);
      for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const d = Math.hypot(i, j); if (d > r + 0.3) continue; put(w, cx + i, cy + j, 0, d > r - 0.7 ? fr : (i === 0 && j > 0 && j < r - 0.5) || (j === 0 && i > 0 && i < r - 1) ? 0x2A2420 : 0xF4ECDC); }
    } else if (it === "hwin") {
      const ww = 6, hh = Math.min(6, bh - 1), u0 = at(ww + 2), yb = y0 + Math.floor((bh - hh) / 2), G0 = put.G;
      for (let i = -1; i <= ww; i++) for (let j = -1; j <= hh; j++) {
        const [fx, fy, fz] = w.face(u0 + i, yb + j), v = G0.get(fx, fy, fz); if (!v) continue;
        const f = i === -1 || i === ww || j === -1 || j === hh || i === (ww >> 1);
        G0.set(fx, fy, fz, f ? (th.frame || 0xF4EEE2) : 0xFFE6A8, f ? 0 : F_WIN);
      }
      for (let i = -2; i <= ww + 1; i++) put(w, u0 + i, yb - 2, 0, th.frame || 0xF4EEE2);
    } else if (it === "shelf") {   // 短層板：一組書、一個罐子、一盆小植物
      const len = 14, u0 = at(len), yb = y0 + 1, pal = ds.pals[ds.pals.length - 1];
      for (let i = 0; i < len; i++) { put(w, u0 + i, yb, 0, wood); put(w, u0 + i, yb, 1, wood); put(w, u0 + i, yb, 2, mix(wood, 0x000000, 0.15)); }
      put(w, u0 + 1, yb - 1, 0, mix(wood, 0, 0.25)); put(w, u0 + len - 2, yb - 1, 0, mix(wood, 0, 0.25));
      for (let i = 0; i < 5; i++) for (let j = 1; j <= (i === 2 ? 4 : 3); j++) { put(w, u0 + 2 + i, yb + j, 0, i % 2 ? pal[1] : pal[3]); put(w, u0 + 2 + i, yb + j, 1, i % 2 ? pal[1] : pal[3]); }
      for (let j = 1; j <= 2; j++) { put(w, u0 + 8, yb + j, 1, 0xE8E0D0); put(w, u0 + 9, yb + j, 1, 0xE8E0D0); }
      put(w, u0 + 11, yb + 1, 1, 0xA85A3A); put(w, u0 + 11, yb + 2, 1, 0x5A8A48); put(w, u0 + 10, yb + 3, 1, 0x6A9A50); put(w, u0 + 12, yb + 3, 1, 0x6A9A50); put(w, u0 + 11, yb + 3, 2, 0x5A8A48);
    } else if (it === "tapestry") {   // 掛毯：一根桿子、兩色寬條紋、底下流蘇
      const tw = 7, th2 = Math.min(bh + 2, 10), u0 = at(tw), top = y1 + 1, pal = ds.pals[Math.max(0, ds.pals.length - 2)];
      for (let i = -1; i <= tw; i++) put(w, u0 + i, top, 1, 0xC89A4A);
      for (let i = 0; i < tw; i++) for (let j = 0; j < th2; j++) { if (j === th2 - 1 && i % 2) continue; put(w, u0 + i, top - 1 - j, 0, j === th2 - 1 ? pal[2] : (j >= 3 && j <= 4) ? pal[4] : pal[3]); }
    } else if (it === "plant") {
      const cx = at(5) + 2, py = y0 + Math.floor(bh * 0.5);
      for (let y = py + 2; y < H - 2; y++) put(w, cx, y, 2, 0x5A4A3A);
      for (let i = -1; i <= 1; i++) { put(w, cx + i, py, 2, 0xB86A44); put(w, cx + i, py + 1, 2, 0xB86A44); }
      for (const [a, b, c] of [[-1, 2, 2], [1, 2, 2], [0, 2, 1], [-2, 1, 2], [2, 0, 2], [-2, -1, 2], [2, -2, 2], [-2, -3, 2], [1, -1, 3], [0, 3, 2]]) put(w, cx + a, py + b, c, (a + b) % 2 ? 0x4E7A3E : 0x6A9A50);
    } else if (it === "scroll") {   // 掛軸
      const sw = 6, sh = Math.min(bh + 1, 11), u0 = at(sw), top = y0 + sh - 1 + Math.floor((bh - sh) / 2);
      for (let i = -1; i <= sw; i++) { put(w, u0 + i, top + 1, 1, 0x3A2418); put(w, u0 + i, top - sh, 1, 0x3A2418); }
      for (let i = 0; i < sw; i++) for (let j = 0; j < sh; j++) {
        const edge = i === 0 || i === sw - 1, mt = !edge && j > 3 && j < sh - 1 && (sh - 1 - j) < 3 - Math.abs(i - 2.5) * 1.1;
        put(w, u0 + i, top - j, 0, edge ? 0x6A4A30 : (i === sw - 2 && j === sh - 3) ? 0xC03A2A : mt ? 0x5A5A5A : 0xF0E6CC);
      }
    } else if (it === "fan") {
      const r = Math.min(5, bh - 1), cx = at(r * 2 + 1) + r, cy = y0 + Math.floor((bh - r) / 2), c = [0xF0E0C0, 0xE8C0C8, 0xC8D8E8][Math.floor(R(3) * 3)];
      for (let i = -r; i <= r; i++) for (let j = 0; j <= r; j++) { const d = Math.hypot(i, j); if (d > r + 0.3 || d < 1.6) continue; put(w, cx + i, cy + j, 0, d > r - 0.7 ? 0x6A4A30 : c); }
      put(w, cx, cy, 0, 0x6A4A30);
    } else if (it === "neon") {   // 霓虹招牌：發光外框＋三個字塊
      const nw = 11, nh = Math.min(bh, 5), u0 = at(nw), yb = y0 + Math.floor((bh - nh) / 2), c = neonFor(th, [0xFF5AA8, 0x5AE8FF, 0xFFD24A, 0xB07AFF]);
      for (let i = 0; i < nw; i++) for (let j = 0; j < nh; j++) { const edge = i === 0 || j === 0 || i === nw - 1 || j === nh - 1, glyph = !edge && i % 3 !== 1 && j > 0 && j < nh - 1; put(w, u0 + i, yb + j, edge ? 0 : glyph ? 1 : 0, edge || glyph ? c : 0x1A1C22, edge || glyph ? F_GLOW : 0); }
    } else if (it === "screen") {
      const sw2 = 8, sh2 = Math.min(bh, 6), u0 = at(sw2), yb = y0 + Math.floor((bh - sh2) / 2), c = neonFor(th, [0x3AA8C8, 0x5AC87A, 0xC87A3A]);
      for (let i = 0; i < sw2; i++) for (let j = 0; j < sh2; j++) { const edge = i === 0 || j === 0 || i === sw2 - 1 || j === sh2 - 1; put(w, u0 + i, yb + j, 0, edge ? 0x22252C : j === sh2 - 2 && i > 1 && i < sw2 - 3 ? mix(c, 0xFFFFFF, 0.5) : c, edge ? 0 : F_GLOW); }
    }
  }

  /* 牆面中段的掛畫（家具擺好之後才掛）：每面牆最多一幅、整間最多三幅（小房間兩幅），
   * 配色、內容、畫框、尺寸都不重複；掛在前面家具的上方，大小不同所以高低自然錯開。
   * 回傳每幅畫的方塊（給 withWallItems 算進那面牆，跟著牆變透明） */
  function midArt(G, th, W, D) {
    if (!upperOn(th) || th.upper !== "D") return [];
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), x1 = x0 + nx, z1 = z0 + nz;
    const H = Math.round(th.ceil / V), st = th.style || "E", sd = th.seed || 7, ds = decoState(th);
    const cw = th.cut ? Math.round(th.cut[0] / V) : 0, cd = th.cut ? Math.round(th.cut[1] / V) : 0;
    let walls = [
      { s: "L", n: nz, at: (u, y, d) => [x0 + d, y, z0 + u], face: (u, y) => [x0 - 1, y, z0 + u] },
      { s: "B", n: nx - cw, at: (u, y, d) => [x0 + u, y, z0 + d], face: (u, y) => [x0 + u, y, z0 - 1] },
      { s: "R", n: nz - cd, at: (u, y, d) => [x1 - 1 - d, y, z0 + cd + u], face: (u, y) => [x1, y, z0 + cd + u] },
      { s: "F", n: nx, at: (u, y, d) => [x0 + u, y, z1 - 1 - d], face: (u, y) => [x0 + u, y, z1], door: [-x0 - 7, -x0 + 6] }
    ];
    walls = walls.map((w, i) => [hashI(sd, i, 21), w]).sort((p, q) => p[0] - q[0]).map(q => q[1]);
    const rk = th.roomKind || "home";
    // 掛畫數量：館藏最多、學校和工坊少一點
    const cap = Math.min((W * D < 44 ? 3 : 5) + (rk === "hall" ? 1 : rk === "school" || rk === "work" ? -2 : 0), ds.pals.length, ds.kinds.length, ds.frames.length, ds.sizes.length), out = [];   // 不夠不重複就少掛
    // 第一輪每面牆一幅，第二輪夠長的牆再多一幅
    for (const w of [...walls, ...walls.filter(w => w.n >= 60)]) {
      if (ds.art >= cap) break;
      const k = ds.art;
      let [pw, ph] = ds.sizes[k];
      if ((st === "C" || st === "J") && k === 0) { pw = 6; ph = 12; }   // 中日式第一幅是直長的畫軸尺寸
      // 從牆中間往兩邊找空位
      const mid = Math.round(w.n / 2 - pw / 2), tries = [];
      for (let t = 0; t < w.n; t += 2) { tries.push(mid + t); if (t) tries.push(mid - t); }
      let spot = null;
      for (const u of tries) {
        if (u < 3 || u + pw > w.n - 3) continue;
        if (w.door && u + pw > w.door[0] - 2 && u < w.door[1] + 2) continue;
        let top = -1;
        for (let i = -1; i <= pw; i++) for (let y = 0; y < UPPER_Y - 1; y++) for (let d = 0; d <= 2; d++) { const [x, yy, z] = w.at(u + i, y, d); if (G.has(x, yy, z) && y > top) top = y; }
        const yb = Math.max(14, top + 4);
        if (yb + ph > H - 4) continue;
        let ok = true;
        for (let i = -2; i <= pw + 1 && ok; i++) for (let j = -2; j <= ph + 1 && ok; j++) {
          const v = G.get(...w.face(u + i, yb + j)); if (!v || (v.f & F_WIN) || v.c === (th.frame || 0xF4EEE2)) { ok = false; break; }
          for (let d = 0; d <= 3; d++) { const [x, y, z] = w.at(u + i, yb + j, d); if (G.has(x, y, z) && !(y === UPPER_Y && d === 0) && !(y >= H - 2)) { ok = false; break; } }
        }
        if (ok) { spot = [u, yb]; break; }
      }
      if (!spot) continue;
      const [u, yb] = spot, vox = [];
      const set = (i, j, d, c) => { const [x, y, z] = w.at(u + i, yb + j, d); G.set(x, y, z, c, 0); vox.push([x, y, z]); };
      drawArt(set, pw, ph, ds.kinds[k % ds.kinds.length], ds.pals[k % ds.pals.length], ds.frames[k % ds.frames.length], sd + k);
      out.push(vox); ds.art++;
    }
    return out;
  }

  /* ── 右牆、前牆（前牆中間一扇門）──
   * 回傳 sideOf(x, y, z)：牆上的方塊屬於哪一面（L 左、B 後、R 右、F 前），踢腳板以下和地板是 null（永遠不透明） */
  function outerWalls(G, W, D, th) {
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), x1 = x0 + nx, z1 = z0 + nz;
    const H = th.ceil ? Math.round(th.ceil / V) : 26;
    const cw = th.cut ? Math.round(th.cut[0] / V) : 0, cd = th.cut ? Math.round(th.cut[1] / V) : 0;
    const wall = th.wall, wall2 = th.wall2 || mix(th.wall, 0x000000, 0.06), wain = th.wain || 0x82593A, trim = th.trim || 0x5A3B26, cap = th.cap || mix(th.wall, 0xFFFFFF, 0.25);
    const wy = th.wainH != null ? th.wainH : 8, wp = th.wallPat, wc3 = th.wall3 || mix(wall, 0xFFFFFF, 0.3);
    const wc = (u, y, base) => y < wy ? ((u % 6 === 0) ? mix(wain, 0x000000, 0.1) : wain) : y === wy ? trim : y >= H - 1 ? cap : wallPat(wp, u, y, base, wc3);
    const put = (x, y, z, c) => { if (!G.has(x, y, z)) G.set(x, y, z, c, 0); };
    const zr0 = cw ? z0 + cd - 2 : z0 - 2;
    // 右牆
    for (let x = x1; x < x1 + 2; x++) for (let z = zr0; z < z1 + 2; z++) {
      for (let y = -2; y < 0; y++) put(x, y, z, y === -1 ? 0x6E4A30 : 0x5E3E28);
      for (let y = 0; y < H; y++) put(x, y, z, wc(z - z0, y, wall2));
    }
    // 前牆：門寬 1 公尺、高 2.1 公尺，門框、門板、門把
    const dx0 = -5, dx1 = 4, dh = 21;
    for (let z = z1; z < z1 + 2; z++) for (let x = x0 - 2; x < x1; x++) {
      for (let y = -2; y < 0; y++) put(x, y, z, y === -1 ? 0x6E4A30 : 0x5E3E28);
      for (let y = 0; y < H; y++) {
        const inDoor = x >= dx0 && x <= dx1 && y < dh, frame = (x === dx0 - 1 || x === dx1 + 1) && y <= dh || (x >= dx0 - 1 && x <= dx1 + 1 && y === dh);
        if (inDoor) { if (z === z1 + 1) put(x, y, z, (x === dx0 || x === dx1 || y === 0 || y === dh - 1) ? 0x5A3C26 : 0x6A4A30); continue; }
        put(x, y, z, frame ? trim : wc(x - x0, y, wall));
      }
    }
    put(dx1 - 1, 10, z1, 0xD8A840);
    upperDeco(G, th, W, D, "RF");
    const base = 2, up = upperOn(th);
    return (x, y, z) => {
      if (y < base) return null;
      if (up && y >= UPPER_Y - 4) {   // 上半面牆的線板、高層板：離牆 4 格內算那面牆
        const dB = cw && x >= x1 - cw ? z - z0 - cd : z - z0;
        const near = [["L", x - x0], ["B", dB], ["R", x1 - 1 - x], ["F", z1 - 1 - z]].filter(q => q[1] >= 0 && q[1] < 4).sort((p, q) => p[1] - q[1]);
        if (near.length) return near[0][0];   // 牆角兩面都近的時候，算最近的那面
      }
      if (x < x0) return "L";
      if (z < z0) return "B";
      if (x >= x1) return "R";
      if (z >= z1) return "F";
      if (cw && z < z0 + cd && x >= x1 - cw - 1) return z >= z0 + cd - 2 && x > x1 - cw ? "B" : "R";
      return null;
    };
  }

  /* 貼著某面牆的家具算那面牆的一部分：掛牆的裝飾一律算；其他東西要離牆 0.2 公尺內而且高過 1.1 公尺（書櫃、衣櫃這種） */
  const WALLHANG = /^(frames|wallshelf|sconce|pans|mirror|clock|poster|map|board|hangplant|banners|herbs|dryplant|graffiti|gears|lights|lanterns|bunting|stars|caseboard|chimes|clippings|labelwall|ledstrip|lifebuoy|menuboard|mount|net|starwall|toolwall|sign|butterflies)$/;
  function withWallItems(sideOf, items, W, D, th) {
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), x1 = x0 + nx, z1 = z0 + nz;
    const cw = th.cut ? Math.round(th.cut[0] / V) : 0, cd = th.cut ? Math.round(th.cut[1] / V) : 0;
    const own = new Map();
    for (const it of items) {
      let a = 1e9, b = -1e9, c = 1e9, d = -1e9, top = -1e9;
      for (const [x, y, z] of it.vox) { if (x < a) a = x; if (x > b) b = x; if (z < c) c = z; if (z > d) d = z; if (y > top) top = y; }
      const near = [["L", a - x0], ["B", c - z0], ["R", x1 - 1 - b], ["F", z1 - 1 - d]];
      if (cw) { if (c < z0 + cd && b >= x1 - cw - 6 && b <= x1 - cw - 2) near.push(["R", x1 - cw - 2 - b]); if (a >= x1 - cw && c >= z0 + cd) near.push(["B", c - (z0 + cd)]); }
      // 長邊沿著哪個方向，就是貼哪一種牆（左右長→後牆或前牆，前後長→左牆或右牆）；差不多方的都可以
      const wx = b - a, wz = d - c, cand = near.filter(([k]) => wx > wz * 1.5 ? (k === "B" || k === "F") : wz > wx * 1.5 ? (k === "L" || k === "R") : true);
      cand.sort((p, q) => p[1] - q[1]);
      if (!cand.length) continue;
      const [side, dist] = cand[0];
      if (!(WALLHANG.test(it.type) ? dist <= 4 : dist <= 2 && top >= 11)) continue;
      for (const [x, y, z] of it.vox) own.set(x + "," + y + "," + z, side);
    }
    return (x, y, z) => sideOf(x, y, z) || (y >= 0 ? own.get(x + "," + y + "," + z) || null : null);
  }

  /* ── 天花板主燈 ──
   * dome 碗型吊燈、chandelier 燭台吊燈、flush 吸頂燈、lantern 紙燈籠、bulbs 燈泡串、industrial 工業風燈罩
   * 燈光是柔和的點光（不投影子），所以不會有從上往下打的硬陰影 */
  const CEIL_STYLES = ["dome", "chandelier", "flush", "lantern", "bulbs", "industrial"];
  // 吊燈類（吸頂燈以外）：挑高的房間可以把燈往下垂（th.lampDrop 公尺），吊桿／電線跟著接到天花板
  const isHanging = style => style !== "flush";
  const ceilStyleOf = th => CEIL_STYLES.indexOf(th.ceilStyle) >= 0 ? th.ceilStyle : CEIL_STYLES[(th.seed || 0) % CEIL_STYLES.length];
  function ceilLamp(G, lx, lz, H0, style, th, lights) {
    const drop = isHanging(style) ? Math.max(0, Math.round((th.lampDrop || 0) / V)) : 0, H = H0 - drop;
    const top = [];
    const set = (x, y, z, c, f) => { G.set(lx + x, y, lz + z, c, f || 0); if (y === H - 1) top.push([x, z, c]); };
    const glowC = th.bulbC || 0xFFE6B0, metal = th.lampMetal || 0x3A3430, brass = 0xC89A4A, col = th.lampC || 0xFFB870;
    let ly = H - 6;
    switch (style) {
      case "chandelier": {
        for (let y = H - 4; y < H; y++) set(0, y, 0, brass);
        for (let y = H - 7; y < H - 4; y++) set(0, y, 0, brass);
        for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) { const d = Math.hypot(dx, dz); if (d > 2.4 && d < 3.5) set(dx, H - 7, dz, brass); }
        for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, x = Math.round(Math.cos(a) * 3), z = Math.round(Math.sin(a) * 3); set(x, H - 6, z, 0xF4ECDC); set(x, H - 5, z, glowC, F_GLOW); }
        set(0, H - 8, 0, brass); ly = H - 6; break; }
      case "flush": {
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.abs(dx) + Math.abs(dz) < 4) set(dx, H - 1, dz, (Math.abs(dx) < 2 && Math.abs(dz) < 2) ? glowC : 0xF4F0E8, (Math.abs(dx) < 2 && Math.abs(dz) < 2) ? F_GLOW : 0);
        ly = H - 2; break; }
      case "lantern": {
        for (let y = H - 5; y < H; y++) set(0, y, 0, 0x3A3430);
        const cy = H - 8;
        for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) if (Math.hypot(dx, dy * 1.15, dz) < 2.6) set(dx, cy + dy, dz, (dy + 2) % 2 ? mix(th.lanternC || 0xF8E0B8, 0xC07040, 0.15) : (th.lanternC || 0xF8E0B8), F_GLOW);
        set(0, cy + 3, 0, 0x3A3430); set(0, cy - 3, 0, 0x3A3430); ly = cy; break; }
      case "bulbs": {
        for (const [x, z, n] of [[-2, -1, 5], [1, -2, 8], [0, 2, 6], [2, 1, 4]]) { for (let y = H - n; y < H; y++) set(x, y, z, 0x2A2420); set(x, H - n - 1, z, glowC, F_GLOW); }
        ly = H - 7; break; }
      case "industrial": {
        for (let y = H - 5; y < H; y++) set(0, y, 0, 0x2A2420);
        const sh = th.shade || 0x2E4A3E;
        set(0, H - 6, 0, sh); for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(dx, H - 7, dz, sh);
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 2) set(dx, H - 8, dz, sh);
        set(0, H - 8, 0, glowC, F_GLOW); ly = H - 9; break; }
      default: {   // dome
        for (let y = H - 5; y < H; y++) set(0, y, 0, metal);
        const sh = th.shade || 0xE8D8C0;
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(dx, H - 6, dz, sh);
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === 2 && Math.abs(dx) + Math.abs(dz) < 4) set(dx, H - 7, dz, sh);
        for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) set(dx, H - 8, dz, glowC, F_GLOW);
        ly = H - 9;
      }
    }
    if (drop) for (const [x, z, c] of top) for (let y = H; y < H0; y++) G.set(lx + x, y, lz + z, c, 0);
    lights.push({ x: (lx + 0.5) * V, y: ly * V, z: (lz + 0.5) * V, color: col, power: 1.3, ceil: true });
  }

  /* ── 窗戶 ──
   * 造型：square 方窗、grid 格子窗、arch 拱窗、tall 細長窗、round 圓窗、wide 橫長窗
   * mask(i, j, w, h)：0 牆、1 窗框、2 玻璃 */
  const WIN = {
    square: { sz: [[7, 7], [11, 10], [15, 12]], y: 9, mask: (i, j, w, h) => (i === 0 || j === 0 || i === w - 1 || j === h - 1 || i === (w >> 1) || (w > 12 && j === (h >> 1))) ? 1 : 2 },
    grid: { sz: [[7, 10], [10, 13], [13, 13]], y: 8, mask: (i, j, w, h) => (i % 3 === 0 || j % 3 === 0 || i === w - 1 || j === h - 1) ? 1 : 2 },
    arch: { sz: [[7, 12], [9, 15], [11, 17]], y: 7, mask: (i, j, w, h) => {
      const r = (w - 1) / 2, cy = h - 1 - r;
      if (j > cy) { const d = Math.hypot(i - r, j - cy); if (d > r + 0.4) return 0; if (d > r - 0.6) return 1; }
      return (i === 0 || i === w - 1 || j === 0 || i === Math.round(r) || j === Math.round(cy)) ? 1 : 2; } },
    tall: { sz: [[5, 13], [5, 16], [7, 18]], y: 5, mask: (i, j, w, h) => (i === 0 || j === 0 || i === w - 1 || j === h - 1 || j === h - 5) ? 1 : 2 },
    round: { sz: [[9, 9], [11, 11], [13, 13]], y: 11, mask: (i, j, w) => {
      const r = (w - 1) / 2, d = Math.hypot(i - r, j - r);
      return d > r + 0.4 ? 0 : d > r - 0.7 ? 1 : (i === Math.round(r) || j === Math.round(r)) ? 1 : 2; } },
    wide: { sz: [[14, 6], [19, 7], [24, 7]], y: 12, mask: (i, j, w, h) => (i === 0 || j === 0 || i === w - 1 || j === h - 1 || i % 5 === 0) ? 1 : 2 }
  };
  /* v3.40.1 落地窗樣式：cell(i, j, w, h, pi, pw) → 0 牆、1 框、2 玻璃、3 實心板、4 把手
   * i/j：整面窗裡的位置（j=0 地板），pi/pw：這一片（一扇）裡的位置和寬度；inner：往房間裡多加一格的東西 */
  const archCell = (pi, pw, j, h, plain) => {   // 一片頂上做圓拱，回傳 null 表示不在拱的範圍裡（plain：拱裡面不分格）
    const r = (pw - 1) / 2, cy = h - 1 - r;
    if (j <= cy) return null;
    const d = Math.hypot(pi - r, j - cy); return d > r + 0.4 ? 0 : d > r - 0.7 ? 1 : (!plain && pi === Math.round(r) ? 1 : 2);
  };
  // 參考 Pinterest 上咖啡店、圖書館的落地窗：玻璃都是大片的（一片約 1 公尺寬、2 公尺高），
  // 橫框最多一兩道（上面一道氣窗），直框只在每一大片之間；格子不要多
  const BIGWIN = {
    // 店面櫥窗：下面 30 公分木作腰板、大片玻璃、上方一道氣窗
    shop: { pw: 13, fr: th => th.trim || 0x5A3B26, solid: th => th.wain || 0x8E5A3A,
      cell: (i, j, w, h, pi) => i === 0 || pi === 0 ? 1 : j < 3 ? (j === 2 ? 1 : 3) : j === h - 6 ? 1 : 2,
      inner: (i, j, w, h, pi, pw, put, th) => { if (j === 2 && i > 0 && i < w - 1) put(2, th.trim || 0x5A3B26); } },
    // 法式落地門：白框、下面踢腳板、每扇頂上一個大圓拱，中間不分格；兩頭收著白紗簾
    french: { pw: 11, fr: () => 0xF4F0E6, solid: () => 0xE4DED0,
      cell: (i, j, w, h, pi, pw) => { if (pi === 0 || i === 0) return 1; const a = archCell(pi, pw, j, h, true); if (a != null) return a; return j < 3 ? (j === 2 ? 1 : 3) : 2; },
      inner: (i, j, w, h, pi, pw, put, th) => { if ((i < 3 || i > w - 4) && j < h - 2) put(j, (i + j) % 3 ? (th.curtain || 0xF6F2EA) : mix(th.curtain || 0xF6F2EA, 0x000000, 0.08)); } },
    // 工業鋼框：黑色細鋼條，每一大片再對分成兩直排、上下三段（下段矮、上段是氣窗）
    steel: { pw: 12, fr: () => 0x2A2C30,
      cell: (i, j, w, h, pi, pw) => i === 0 || pi === 0 || pi === (pw >> 1) || j === 5 || j === h - 7 ? 1 : 2,
      glass: 0xFFEAB8 },
    // 現代帷幕：深灰鋁框、整片大玻璃、下緣厚一點、上面一道氣窗
    curtain: { pw: 15, fr: () => 0x3E434A,
      cell: (i, j, w, h, pi) => i === 0 || pi === 0 || j < 2 || j === h - 7 ? 1 : 2,
      glass: 0xF4ECD0 },
    // 拱形長窗：一扇一扇高高的拱窗，中間留牆墩（墩往房裡凸一格），只在起拱的地方一道橫框
    arch: { pw: 13, fr: th => th.frame || 0xE8E0D0,
      cell: (i, j, w, h, pi, pw) => { if (pi < 2) return 0; const q = pi - 2, qw = pw - 2; const a = archCell(q, qw, j, h, true); if (a != null) return a; const cy = h - 1 - (qw - 1) / 2; return q === 0 || q === qw - 1 || j === 0 || j === Math.round(cy) ? 1 : 2; },
      inner: (i, j, w, h, pi, pw, put, th) => { if (pi < 2 && i > 1 && i < w - 2) put(j, j === h - 2 || j < 2 ? (th.trim || 0x5A3B26) : mix(th.wall || 0xE8DCC8, 0x000000, 0.06)); } },
    // 木框：原木色粗框、大片玻璃、腰部一道橫木（北歐、和風都適合）
    lattice: { pw: 11, fr: () => 0x8A6440, solid: () => 0x6B4A30,
      cell: (i, j, w, h, pi) => i === 0 || pi === 0 || pi === 1 || j < 2 || j === 8 ? 1 : 2,
      glass: 0xFFF0CC },
    // 推拉門：銀色鋁框、兩扇一組，中間重疊處框比較粗，有把手，下面一道軌道
    slide: { pw: 15, fr: () => 0xB8BCC2,
      cell: (i, j, w, h, pi, pw) => i === 0 || pi < 2 || j < 2 ? 1 : pi === pw - 3 && Math.abs(j - (h >> 1)) < 3 ? 4 : 2,
      inner: (i, j, w, h, pi, pw, put) => { if (j === 0) put(0, 0x6A6E74); } }
  };
  function windows(G, th, x0, z0, nx, nz, cw, cd) {
    const seed = th.seed || ((th.wall || 0) % 9973), H = th.ceil ? Math.round(th.ceil / V) : 26;
    const keys = Object.keys(WIN), style = WIN[th.winStyle] ? th.winStyle : keys[seed % keys.length], S = WIN[style];
    const frame = th.frame || 0xF4EEE2, out = th._winBlock = new Map();
    th._wins = [];   // 窗戶的位置（公尺）：給房間的陽光和光柱用
    // v3.40 落地窗：整面牆（避開樓梯、床、櫃台這些搬不走的）從地板開到天花板下
    // v3.40.1 七種樣式（BIGWIN），th.bigStyle 指定，沒指定就照 seed 挑
    if (th._big) {
      const { side, a0, a1 } = th._big, w = a1 - a0, h = H - 3;
      const keys = Object.keys(BIGWIN), sty = BIGWIN[th.bigStyle] || BIGWIN[keys[seed % keys.length]];
      const fc = sty.fr(th), sc = sty.solid ? sty.solid(th) : fc;
      th._wins.push(side === "L" ? { side, x: x0 * V, u0: (z0 + a0) * V, u1: (z0 + a1) * V, y0: 0, y1: h * V } : { side, z: z0 * V, u0: (x0 + a0) * V, u1: (x0 + a1) * V, y0: 0, y1: h * V });
      const at = (i, k) => side === "L" ? [x0 - k, z0 + a0 + i] : [x0 + a0 + i, z0 - k];
      // v3.40.2 不要一整排：有的分組留一段牆，有的是同一扇窗裡幾片比較矮（窗台墊高、上面留牆，框連在一起）
      // th.bigLayout：full 一整排、pairs 兩片一組留空隙、trio 中間高兩邊矮（連在一起）、step 一高一矮（連在一起）、mid 兩頭高中間矮
      const LAYS = ["step", "trio", "pairs", "mid", "trio"], lay = th.bigLayout || LAYS[seed % LAYS.length];
      const GAP = 4, SHORT = { b: 6, t: h - 4 };   // 矮的那片：窗台 60 公分、上面留 40 公分牆
      const groups = [], np = Math.max(2, Math.round(w / sty.pw));
      if (lay === "pairs") {
        const gw = 2 * sty.pw, ng = Math.max(1, Math.floor((w + GAP) / (gw + GAP))), tot = ng * gw + (ng - 1) * GAP, off = Math.floor((w - tot) / 2);
        for (let g = 0; g < ng; g++) { const s0 = off + g * (gw + GAP); groups.push({ s: s0, e: s0 + gw, hq: () => ({ b: 0, t: h }) }); }
        if (off > sty.pw) { groups[0].s -= Math.min(off - 2, sty.pw); groups[groups.length - 1].e += Math.min(off - 2, sty.pw); }
      } else {
        const tallOf = q => lay === "full" ? true : lay === "step" ? q % 2 === 0 : lay === "trio" ? Math.abs(q - (np - 1) / 2) < Math.max(1, np / 4) : lay === "mid" ? (q === 0 || q === np - 1) : true;
        groups.push({ s: 0, e: w, n: np, hq: q => tallOf(q) ? { b: 0, t: h } : SHORT });
      }
      for (const G0 of groups) {
        const gw = G0.e - G0.s, n = G0.n || Math.max(1, Math.round(gw / sty.pw)), edges = [];
        for (let q = 0; q <= n; q++) edges.push(Math.round(q * gw / n));
        const H0 = []; for (let q = 0; q < n; q++) H0.push(G0.hq(q));
        for (let q = 0; q < n; q++) {
          const { b, t } = H0[q], gh = t - b, pw = edges[q + 1] - edges[q];
          for (let li = edges[q]; li < edges[q + 1]; li++) for (let lj = 0; lj < gh; lj++) {
            const i = G0.s + li, j = b + lj, pi = li - edges[q];
            const m = li === gw - 1 || lj === gh - 1 ? 1 : sty.cell(li, lj, gw, gh, pi, pw);
            for (let k = 1; k <= 2; k++) {
              const [x, z] = at(i, k);
              if (m === 0) continue;
              if (m === 2) { if (k === 1) G.set(x, j, z, sty.glass || 0xFFE6A8, F_WIN); else G.m.delete(K(x, j, z)); }
              else G.set(x, j, z, m === 3 ? (lj % 3 === 0 ? mix(sc, 0x000000, 0.12) : sc) : m === 4 ? 0xC8A040 : (lj === 0 ? mix(fc, 0x000000, 0.25) : fc), 0);
            }
            if (sty.inner) sty.inner(li, lj, gw, gh, pi, pw, (y, c) => { const [x, z] = at(i, 0); G.set(x, b + y, z, c, 0); }, th);
          }
          // 跟旁邊那片高度不一樣：交界那一直排，高出來（或低出來）的部分也補上框，框才連得起來
          if (q > 0) { const P = H0[q - 1]; for (let j = Math.min(P.b, b); j < Math.max(P.t, t); j++) if (j < b || j >= t) for (let k = 1; k <= 2; k++) { const [x, z] = at(G0.s + edges[q], k); G.set(x, j, z, fc, 0); } }
          // 墊高的那片：窗台往房裡凸一格
          if (b > 0) for (let li = edges[q] - (q === 0 ? 1 : 0); li <= edges[q + 1] - (q === n - 1 ? 0 : 1); li++) { const [x, z] = at(G0.s + li, 0); G.set(x, b - 1, z, fc, 0); }
          for (let li = edges[q] - 2; li < edges[q + 1] + 2; li++) for (let d = 0; d < 6; d++) { const i = G0.s + li, [x, z] = side === "L" ? [x0 + d, z0 + a0 + i] : [x0 + a0 + i, z0 + d], kk = (x + 512) * 1024 + (z + 512), o = out.get(kk); out.set(kk, o ? [Math.min(o[0], b), Math.max(o[1], t)] : [b, t]); }
        }
      }
    }
    const list = (th.windows || (() => {
      const L = [];
      // 一間房一到兩扇就好：左牆一扇，後牆夠寬的話一半的房間再開一扇（有窗的地方牆上就不能擺東西）
      L.push(["L", 0.3 + (seed % 5) * 0.1, seed % 3]);
      if ((nx - cw) * V >= 7 && ((seed >> 2) % 2 || th._big)) L.push(["B", 0.25 + ((seed >> 3) % 3) * 0.1, (seed + 1) % 3]);
      return L;
    })()).filter(w => !th._big || w[0] !== th._big.side);
    for (const [side, t, si] of list) {
      const [w, h] = S.sz[Math.min(2, si)], y0 = Math.min(S.y, H - h - 3);
      const len = side === "L" ? nz : nx - cw;
      const a0 = Math.max(2, Math.min(len - w - 3, Math.round(t * len - w / 2)));
      th._wins.push(side === "L" ? { side, x: x0 * V, u0: (z0 + a0) * V, u1: (z0 + a0 + w) * V, y0: y0 * V, y1: (y0 + h) * V } : { side, z: z0 * V, u0: (x0 + a0) * V, u1: (x0 + a0 + w) * V, y0: y0 * V, y1: (y0 + h) * V });
      // 牆上挖洞、裝框、放玻璃
      for (let i = 0; i < w; i++) for (let j = 0; j < h; j++) {
        const m = S.mask(i, j, w, h); if (!m) continue;
        for (let k = 1; k <= 2; k++) {
          const [x, z] = side === "L" ? [x0 - k, z0 + a0 + i] : [x0 + a0 + i, z0 - k], y = y0 + j;
          if (m === 1) G.set(x, y, z, frame, 0);
          else if (k === 1) G.set(x, y, z, 0xFFE6A8, F_WIN); else G.m.delete(K(x, y, z));
        }
      }
      // 窗台
      if (style !== "round" && style !== "wide") for (let i = -1; i <= w; i++) { const [x, z] = side === "L" ? [x0, z0 + a0 + i] : [x0 + a0 + i, z0]; G.set(x, y0 - 1, z, frame, 0); }
      // 窗簾
      if (th.curtain) for (let y = y0 - 1; y < Math.min(H - 1, y0 + h + 2); y++) for (const i of th.closed ? range(-1, w + 1) : [-2, -1, w, w + 1]) {
        const [x, z] = side === "L" ? [x0, z0 + a0 + i] : [x0 + a0 + i, z0];
        G.set(x, y, z, (i + y) % 3 ? th.curtain : mix(th.curtain, 0x000000, 0.15), 0);
      }
      // 窗前 0.6 公尺：自動擺的家具不能高過窗台
      for (let i = -2; i < w + 2; i++) for (let d = 0; d < 6; d++) {
        const [x, z] = side === "L" ? [x0 + d, z0 + a0 + i] : [x0 + a0 + i, z0 + d];
        out.set((x + 512) * 1024 + (z + 512), [y0, y0 + h]);
      }
    }
  }
  const range = (a, b) => { const r = []; for (let i = a; i < b; i++) r.push(i); return r; };

  // 壁紙：stripe 直條、pin 細直條、dots 點點、check 格子、diamond 菱格、brick 磚、panel 木板、wave 波浪、star 星星
  function wallPat(p, u, y, base, c3) {
    switch (p) {
      case "stripe": return (u >> 1) % 3 === 0 ? c3 : base;
      case "pin": return u % 5 === 0 ? c3 : base;
      case "dots": return (u % 4 === 1 && y % 4 === 1) || (u % 4 === 3 && y % 4 === 3) ? c3 : base;
      case "check": return ((u >> 1) + (y >> 1)) % 2 ? c3 : base;
      case "diamond": return (Math.abs((u % 6) - 3) + Math.abs((y % 6) - 3)) === 3 ? c3 : base;
      case "brick": return y % 3 === 0 || (u + ((y / 3 | 0) % 2) * 3) % 6 === 0 ? c3 : base;
      case "panel": return u % 4 === 0 ? c3 : base;
      case "wave": return (y + [0, 1, 1, 0, -1, -1][u % 6] + 12) % 4 === 0 ? c3 : base;
      case "star": return hashI(u, y, 9) < 0.06 ? c3 : base;
      default: return base;
    }
  }
  // 地板：plank 木地板（預設）、tile 方磚、check 黑白格、herring 人字拼、carpet 地毯、stone 石板、concrete 水泥
  function floorPat(p, x, z, fl, seam) {
    switch (p) {
      case "tile": return x % 5 === 4 || z % 5 === 4 ? seam : (((x / 5 | 0) + (z / 5 | 0)) % 2 ? fl[0] : fl[2] || fl[0]);
      case "check": return ((x >> 2) + (z >> 2)) % 2 ? fl[0] : fl[1];
      case "herring": { const b = ((x >> 1) + (z >> 2)) % 2; return ((b ? x : z) % 4 === 3) ? mix(fl[0], seam, 0.35) : (b ? fl[0] : fl[2] || fl[0]); }
      case "carpet": return (x % 8 === 0 || z % 8 === 0) ? fl[1] : fl[0];
      case "stone": return (x % 6 === 5 || (z + (x / 6 | 0) * 3) % 6 === 5) ? seam : pick(fl, (x * 7 + z * 13) >> 3);
      case "concrete": return hashI(x, z, 3) < 0.08 ? fl[1] : fl[0];
      default: return z % 4 === 3 ? mix(fl[0], seam, 0.35) : ((x + (z >> 2) * 7) % 16 === 0 ? mix(fl[0], seam, 0.2) : fl[0]);
    }
  }

  /* ── 組成網格 ── */
  function toMeshes(T, G, opt) {
    const solid0 = [], glow0 = [], win0 = [], sideOf = opt && opt.side, sides = {};
    for (const v of G.m.values()) {
      if (v.c == null) continue;
      const { x, y, z } = v;
      if (G.has(x + 1, y, z) && G.has(x - 1, y, z) && G.has(x, y + 1, z) && G.has(x, y - 1, z) && G.has(x, y, z + 1) && G.has(x, y, z - 1)) continue;
      const sd = sideOf && sideOf(x, y, z), S = sd ? (sides[sd] || (sides[sd] = { solid: [], glow: [], win: [] })) : null;
      const solid = S ? S.solid : solid0, glow = S ? S.glow : glow0, win = S ? S.win : win0;
      let col = new T.Color(v.c);
      if (v.f & F_GLOW) { glow.push([x, y, z, col]); continue; }
      if (v.f & F_WIN) { win.push([x, y, z, col]); continue; }
      let empty = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if ((dx || dy || dz) && !G.has(x + dx, y + dy, z + dz)) empty++;
      let ao = Math.max(0.6, Math.min(1.04, 0.55 + empty * 0.05));
      if (v.f & F_NOAO) { let up = 0; for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) if (G.has(x + dx, y + 1, z + dz)) up++; ao = 1.02 - up * 0.04; }
      col.multiplyScalar(ao * (0.985 + hashI(x, y, z) * 0.03));
      solid.push([x, y, z, col]);
    }
    const geo = new T.BoxGeometry(V, V, V), M = new T.Matrix4(), out = {};
    const mk = (list, mat, shadow) => {
      if (!list.length) return null;
      const im = new T.InstancedMesh(geo, mat, list.length);
      list.forEach(([x, y, z, c], i) => { M.makeTranslation((x + 0.5) * V, (y + 0.5) * V, (z + 0.5) * V); im.setMatrixAt(i, M); im.setColorAt(i, c); });
      im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = shadow; im.receiveShadow = shadow; im.userData.noVox = true; return im;
    };
    out.solid = mk(solid0, new T.MeshLambertMaterial({ color: 0xFFFFFF }), true);
    out.glow = mk(glow0, new T.MeshBasicMaterial({ color: 0xFFFFFF }), false);
    out.winMat = new T.MeshBasicMaterial({ color: 0xFFFFFF });
    out.win = mk(win0, out.winMat, false);
    out.count = solid0.length + glow0.length + win0.length;
    // 每一面牆自己一組網格、自己的材質（才能各自變透明）
    out.walls = {};
    for (const k in sides) {
      const S = sides[k], winMat = new T.MeshBasicMaterial({ color: 0xFFFFFF });
      const ms = [mk(S.solid, new T.MeshLambertMaterial({ color: 0xFFFFFF }), true), mk(S.glow, new T.MeshBasicMaterial({ color: 0xFFFFFF }), false), mk(S.win, winMat, false)].filter(Boolean);
      ms.forEach(m => { m.userData.wall = k; });
      out.walls[k] = { meshes: ms, winMat };
      out.count += S.solid.length + S.glow.length + S.win.length;
    }
    return out;
  }

  /* ── 對外：建一個房間 ──
   * spec：[type, u, v, o]；place(u, v) 換算成公尺；colOf 處理 "owner:名字" 這種顏色 */
  /* 室內家具整體放大 1.15 倍（配合房間裡放大 1.3 倍的居民）；戶外地點、地板類的東西不變 */
  const ROOM_FK = 1.15, FLAT = /^(rug|path|water|platform|rails|clocktower|dock|ritual|stairs)$/;
  // 靠牆收納、掛牆的東西不用跟著放大（居民不會坐、不會用到它的高度，放大只會吃掉牆面，房間就擺不下）
  const WALLK = /^(shelf|sideboard|curio|wallshelf|frames|sconce|mirror|poster|board|clock|map|toolwall|lockers|filing|filingcab|clothes|scrolls|herbs|dryplant|medkit|banners|starwall|labelwall|hangplant|lifebuoy|net|rods|pans|gears|butterflies)$/;
  let curFK = 1;
  const fkOf = type => curFK !== 1 && !FLAT.test(type) && !WALLK.test(type) ? curFK : 1;
  // 放大後擺不下的家具：退回原本的大小再試一次，不要因為放大就少了東西
  function withFK(fn, tag) {
    let ok = fn();
    if (!ok && curFK !== 1) { const s = curFK; curFK = 1; try { ok = fn(); } finally { curFK = s; } }
    if (!ok && N.DROPLOG && tag) N.DROPLOG.push(tag);
  }
  function build(T, W, D, spec, theme, place, colOf, opt2) {
    curFK = theme.outdoor ? 1 : ROOM_FK;
    try { return build0(T, W, D, spec, theme, place, colOf, opt2); } finally { curFK = 1; }
  }
  function build0(T, W, D, spec, theme, place, colOf, opt2) {
    const G = new Grid(), lights = [];
    const wallItems = [];   // 每件家具的方塊：貼牆的東西（掛畫、層架、高櫃…）跟著那面牆一起變透明
    theme._big = theme.bigWin && !theme.outdoor ? planBig(theme, W, D, spec, place, colOf) : null;
    shell(G, W, D, theme);
    // 天花板主燈：小房間一盞、中房間兩盞、大房間四盞
    if (!theme.outdoor && theme.pendant !== false) {
      const H = theme.ceil ? Math.round(theme.ceil / V) : 26, area = W * D;
      const style = ceilStyleOf(theme);
      const pends = theme.pends || (area < 44 ? [[0, -0.2]] : area < 75 ? [[-W / 4, -0.2], [W / 4, -0.2]] : [[-W / 4, -D / 4], [W / 4, -D / 4], [-W / 4, D / 4], [W / 4, D / 4]]);
      for (const [px, pz] of pends) ceilLamp(G, Math.round(px / V), Math.round(pz / V), H, style, theme, lights);
    }
    const CK = (x, z) => (x + 512) * 1024 + (z + 512);
    // 牆壁、窗戶這些房間本體佔的柱子（0～2.5 公尺高）
    const shellCols = new Map();
    for (const v of G.m.values()) {
      if (v.y < 0 || v.y > 25 || (v.f & F_NOAO)) continue;
      const k = CK(v.x, v.z), c = shellCols.get(k);
      if (c) { if (v.y < c[0]) c[0] = v.y; if (v.y > c[1]) c[1] = v.y; } else shellCols.set(k, [v.y, v.y]);
    }
    const furn = new Map();       // 已經擺好的家具佔的柱子：每格一串 [低, 高]
    // 沒指定顏色的家具：木頭跟著房間的護牆板、布料跟著窗簾／飾條，整間同一套
    const pal = roomPalette(theme), colOf0 = colOf;
    colOf = (c, type) => c != null ? colOf0(c) : WOODY.test(type) ? pal.wood : SOFT.test(type) ? pal.cloth : colOf0(c);
    const ctx = { G, W, D, th: theme, shellCols, furn, CK, colOf, winBlock: theme._winBlock || new Map(), winOn: false, decor: [], cache: new Map(), clash: [], rugs: spec.filter(it => it[0] === "rug").length };
    const [px0, pz0] = place(0, 0), [px1, pz1] = place(1, 1);
    const toUV = (x, z) => [Math.round((x - px0) / (px1 - px0) * 1000) / 1000, Math.round((z - pz0) / (pz1 - pz0) * 1000) / 1000];
    const res = spec.map(() => []);
    const placed = [];            // 已擺好的家具：[type, o, x, z]，給成套的小東西參考
    const putItem = (i, type, o, x, z) => {
      if (theme.outdoor && o.k == null && OUTK[type]) o = Object.assign({}, o, { k: OUTK[type] });
      if (!theme.outdoor && theme.style && o.st == null) o = Object.assign({}, o, { st: theme.style });   // 家具跟著房間風格（v3.31）
      if (!theme.outdoor && o.seed == null) o = Object.assign({}, o, { seed: (Math.round(x * 7 + 50) * 13 + Math.round(z * 11 + 50)) & 255 });   // 同一種家具每件長得有點不一樣（v3.32）
      if (fkOf(type) !== 1) o = Object.assign({}, o, { fk: fkOf(type) });   // 座位位置跟著家具放大（town3d spotsOf 用）
      if (!theme.outdoor && WALLHANG.test(type)) [x, z] = flushWall(ctx, type, o, x, z);
      const Gt = new Grid();
      draw(Gt, type, o, x, z, lights, colOf);
      if (theme.outdoor && PROP[type]) prop(Gt, PROP[type]);
      const cols = colsOf(Gt);
      const wo = ctx.winOn; ctx.winOn = false; const ok = footFree(ctx, cols, kindOf(type), 0); ctx.winOn = wo;
      if (!ok && type !== "oillamp") { ctx.clash.push(type); if (N.DEBUGCLASH) console.log("clash", type, x, z, JSON.stringify(o), JSON.stringify(cols.slice(0, 3))); }
      for (const v of Gt.m.values()) G.set(v.x, v.y, v.z, v.c, v.f);
      if (!theme.outdoor) wallItems.push({ type, vox: [...Gt.m.values()].map(v => [v.x, v.y, v.z]) });
      addFurn(ctx, cols);
      if (N.WALLGAP && !theme.outdoor && WALLHANG.test(type) && !/^(lights|lanterns|bunting|stars|chimes|hangplant)$/.test(type)) {
        // 除錯：掛牆的東西離最近的牆幾格（0 = 貼著）
        const ix0 = Math.round(-W / 2 / V), iz0 = Math.round(-D / 2 / V), ix1 = ix0 + Math.round(W / V) - 1, iz1 = iz0 + Math.round(D / V) - 1;
        let gap = 99, y0 = 99, y1 = -1;
        for (const [cx, cz, a, b] of cols) {
          y0 = Math.min(y0, a); y1 = Math.max(y1, b);
          for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) for (let st = 1; st <= 12; st++) {
            const nx = cx + dx * st, nz = cz + dz * st;
            if (ctx.shellCols.has(CK(nx, nz)) || nx < ix0 || nx > ix1 || nz < iz0 || nz > iz1) { gap = Math.min(gap, st - 1); break; }
          }
        }
        N.WALLGAP.push([type, gap, Math.round(x * 100) / 100, Math.round(z * 100) / 100, o.rot || 0, y0, y1]);
      }
      const [u, v] = toUV(x, z);
      res[i].push([type, u, v, o]);
      placed.push([type, o, x, z, i]);
      if (DECOR.test(type)) ctx.decor.push([x, z]);
    };
    const auto = !theme.noNudge;
    // 1. 有指定位置的家具；跟別的東西卡在一起就在附近找空位挪過去，靠近牆的貼齊牆面
    spec.forEach((it, i) => {
      let [type, u, v, o0] = it; const o = o0 || {};
      if (u == null) return;
      const last = () => curFK === 1 || FLAT.test(type);
      withFK(() => {
        let [x, z] = place(u, v);
        if (theme.cut && !theme.outdoor && x > W / 2 - theme.cut[0] - 0.2 && z < -D / 2 + theme.cut[1]) z = -D / 2 + theme.cut[1] + 0.12;
        if (theme._big && bigHit(theme, W, D, type, o, x, z, colOf)) return false;   // 落地窗那面牆上的東西（畫、層架、櫃子…）拿掉
        if (auto && !o.dy && !ONTOP.test(type) && !footFree(ctx, exactFoot(type, o, x, z, colOf), kindOf(type), 0.1)) {
          const p = nudge(ctx, type, o, x, z);
          if (p) { x = p[0]; z = p[1]; }
          else if (!/^(bed|hammock|stairs)$/.test(type) || !last()) return false;   // 附近都沒位置：寧可不放也不要卡在一起
        }
        if (auto && !theme.outdoor) [x, z] = snapWall(ctx, type, o, x, z);
        putItem(i, type, o, x, z);
        return true;
      }, "pos:" + type);
    });
    ctx.winOn = true;   // 之後自動擺的東西不要擋到窗戶
    // 2. 原本家具旁邊配的小東西（床頭櫃、書桌上方的層架、沙發前的茶几…）
    if (auto && !theme.outdoor) for (const p of placed.slice()) companions(ctx, p, putItem, theme);
    // 3. 自動的，擺好馬上配上旁邊的東西
    spec.forEach((it, i) => {
      let [type, u, , o0] = it; const o = o0 || {};
      if (u != null) return;
      withFK(() => {
        const pos = autoPlace(ctx, type, o, i);
        if (!pos) return false;
        o.rot = pos.rot;
        putItem(i, type, o, pos.x, pos.z);
        return true;
      }, (o.gen ? "gen:" : "auto:") + type);
      if (!theme.outdoor && placed.length && placed[placed.length - 1][4] === i) companions(ctx, placed[placed.length - 1], putItem, theme);
    });
    const out = [].concat(...res);
    if (theme.outdoor) groundLife(G, theme);
    const occ = occupancy(G, W, D);
    // 娃娃屋：家具擺好之後才補右牆、前牆（不影響擺放和走路的格子），四面牆分開成網格，擋到鏡頭的那面可以變透明
    const walls0 = theme.outdoor ? null : outerWalls(G, W, D, theme);
    if (walls0) for (const vox of midArt(G, theme, W, D)) wallItems.push({ type: "frames", vox });   // 牆面中段的掛畫：家具、四面牆都好了才掛
    const sideOf = theme.outdoor ? null : withWallItems(walls0, wallItems, W, D, theme);
    const ms = opt2 && opt2.noMesh ? {} : toMeshes(T, G, { side: sideOf });
    return { meshes: ms, grid: G, lights, occ, spec: out, clash: ctx.clash, topAt: (x, z, maxY) => topAt(G, x, z, maxY) };
  }


  // 畫一件家具；dy：整件往上（或往下）移，掛在家具上方的裝飾用
  function draw(Gt, type, o, x, z, lights, colOf) {
    let B = placer(Gt, x, z, o.rot || 0, lights);
    if (o.dy) {
      const B0 = B, dy = o.dy;
      B = (w, h, d, c, bx, y, bz, f, pat) => B0(w, h, d, c, bx, (y || 0) + dy, bz, f, pat);
      B.light = (lx, ly, lz, col, pw) => B0.light(lx, ly + dy, lz, col, pw);
      B.paint = B0.paint;
    }
    const fk = fkOf(type);
    if (fk !== 1 && !o.fk) o = Object.assign({}, o, { k: (o.k || 1) * fk });
    else if (o.fk) o = Object.assign({}, o, { k: (o.k || 1) * o.fk });
    if (o.k && o.k !== 1) {   // 整件放大縮小（戶外的樹、路燈、噴水池照真實大小；室內家具 ×1.15）（戶外的樹、路燈、噴水池照真實大小）
      const B1 = B, k = o.k;
      B = (w, h, d, c, bx, y, bz, f, pat) => B1(w * k, h * k, d * k, c, (bx || 0) * k, (y || 0) * k, (bz || 0) * k, f, pat);
      B.light = (lx, ly, lz, col, pw) => B1.light(lx * k, ly * k, lz * k, col, pw);
      B.paint = (w, d, c, px, pz, pat) => B1.paint(w * k, d * k, c, (px || 0) * k, (pz || 0) * k, pat);
    }
    vfurn(type, o, B, colOf(o.c, type), {});
  }
  // 本來就疊在別的東西上的（軌道上的電車、水上的船和荷葉、地上的鴿子和水窪）：不要因為「跟別的東西重疊」被挪走
  const ONTOP = /^(tram|boat|lily|birds|puddle|manhole)$/;
  /* 戶外沒有牆和天花板：掛在半空的東西要有東西撐著。
   * "string"：燈籠串、燈泡串、小旗子 → 兩端各一根柱子撐到繩子的高度；"wall"：掛牆的時鐘、公布欄、塗鴉板、齒輪 → 底下兩根腳 */
  const PROP = { lanterns: "string", lights: "string", bunting: "string", stars: "string", clock: "wall", board: "wall", graffiti: "wall", gears: "wall", butterflies: "wall", banners: "wall", herbs: "wall", dryplant: "wall", map: "wall", poster: "wall" };
  function prop(Gt, kind) {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const v of Gt.m.values()) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    if (x0 > x1 || y0 <= 0) return;
    const wide = x1 - x0 >= z1 - z0, zc = Math.round((z0 + z1) / 2), xc = Math.round((x0 + x1) / 2);
    const ends = wide ? [[x0 - 1, zc], [x1 + 1, zc]] : [[xc, z0 - 1], [xc, z1 + 1]];
    if (kind === "string") {
      for (const [px, pz] of ends) { for (let y = 0; y <= y1 + 1; y++) Gt.set(px, y, pz, 0x3A3A3E, 0); Gt.set(px, y1 + 2, pz, 0x2A2A2E, 0); }
      // 繩子：從柱頂接到第一個、最後一個燈
      if (wide) { for (let x = x0 - 1; x <= x1 + 1; x++) if (!Gt.has(x, y1 + 1, zc)) Gt.set(x, y1 + 1, zc, 0x2A2A2E, 0); }
      else { for (let z = z0 - 1; z <= z1 + 1; z++) if (!Gt.has(xc, y1 + 1, z)) Gt.set(xc, y1 + 1, z, 0x2A2A2E, 0); }
    } else {
      // 背板＋兩根腳
      const zb = wide ? z0 - 1 : null, xb = wide ? null : x0 - 1;
      for (const [px, pz] of ends) for (let y = 0; y < y0 + 1; y++) Gt.set(wide ? px + (px < xc ? 1 : -1) : (xb), y, wide ? zb : pz + (pz < zc ? 1 : -1), 0x4A3A2E, 0);
      if (wide) { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) if (!Gt.has(x, y, zb)) Gt.set(x, y, zb, 0x5A4632, 0); }
      else { for (let z = z0; z <= z1; z++) for (let y = y0; y <= y1; y++) if (!Gt.has(xb, y, z)) Gt.set(xb, y, z, 0x5A4632, 0); }
    }
  }
  // 戶外的東西照真實大小（人 1.6 公尺）：樹 4～5 公尺、路燈 3.7 公尺、噴水池 3 公尺寬…
  const OUTK = { tree: 2.6, streetlamp: 1.6, fountain: 2, stonelamp: 1.3, well: 1.4, bush: 1.5, flowers: 1.3, newsstand: 1.25, stall: 1.4, rocks: 1.4, plant: 1.4 };
  const rotXZ = (rot, x, z) => { const q = Math.round((((rot || 0) % 360 + 360) % 360) / 90) % 4; return q === 0 ? [x, z] : q === 1 ? [z, -x] : q === 2 ? [-x, -z] : [-z, x]; };
  // 背面朝牆的家具：離牆不到 1 公尺就往後推到貼牆
  const WALLY = /^(bed|bench|desk|magicdesk|computer|shelf|vanity|sideboard|curio|clothes|fireplace|stove|oven|fridge|breadrack|filing|lockers|vending|herbs|scrolls|radios|display|altar|dimbox|piano|servers|record|typewriter|arcade|kettle|claw)$/;
  function snapWall(ctx, type, o, x, z) {
    if (!WALLY.test(type)) return [x, z];
    const q = Math.round((((o.rot || 0) % 360 + 360) % 360) / 90) % 4;
    if (q !== 0 && q !== 1) return [x, z];          // 只有後牆、左牆是真的牆
    const [bx, bz] = rotXZ(o.rot, 0, -1), cols = exactFoot(type, o, x, z, ctx.colOf);
    let k = 0;
    for (let s = 1; s <= 10; s++) { if (footFree(ctx, cols, 0, 0, Math.round(bx) * s, Math.round(bz) * s)) k = s; else break; }
    if (k === 10) return [x, z];                    // 推 1 公尺都沒碰到牆：本來就在房間中間
    // 公尺換格子有四捨五入的誤差：實際蓋出來再確認一次，卡到就少推一格
    for (; k > 0; k--) {
      const nx = Math.round((x + Math.round(bx) * k * V) * 1000) / 1000, nz = Math.round((z + Math.round(bz) * k * V) * 1000) / 1000;
      if (footFree(ctx, exactFoot(type, o, nx, nz, ctx.colOf), kindOf(type), 0)) return [nx, nz];
    }
    return [x, z];
  }
  const WOODY = /^(shelf|sideboard|curio|nightstand|coffeetable|island|desk|wallshelf|table|longtable|filing|bench|counter|magicdesk|typewriter|vanity|breadrack)$/;
  const SOFT = /^(sofa|readchair|beanbag|bed)$/;
  function roomPalette(th) {
    const wain = th.wain || 0x82593A, frame = th.frame || wain;
    // 護牆板太亮（白、淺灰）就用窗框色，再壓暗一點當家具木色
    const lum = c => ((c >> 16 & 255) * 0.3 + (c >> 8 & 255) * 0.59 + (c & 255) * 0.11) / 255;
    let wood = th.furnC || (lum(wain) > 0.55 ? mix(frame, 0x000000, 0.1) : mix(wain, 0x000000, 0.12));
    if (lum(wood) > 0.6) wood = mix(wood, 0x6B4A30, 0.5);
    const cloth = th.cloth || th.curtain || th.trim || mix(th.wall || 0xC8A882, 0x000000, 0.25);
    const rug = [th.rugC || mix(cloth, 0x000000, 0.1), mix(th.cap || th.wall || 0xE8D8B0, 0xFFFFFF, 0.2)];
    return { wood, cloth, rug };
  }
  /* ── 成套擺放：每種家具旁邊該有的東西 ──
   * side 旁邊（先右後左）、above 正上方的牆上、wall 旁邊的牆上、front 正前方、under 底下的地毯
   * 幾種家具的上方、旁邊沒位置就不放 */
  const COMP = {
    bed: [["nightstand", "side"], ["frames", "above"], ["rug", "under", { foot: true }]],
    sofa: [["coffeetable", "front"], ["frames", "above"], ["rug", "under", { front: true }]],
    desk: [["wallshelf", "above"]],
    magicdesk: [["wallshelf", "above"]],
    computer: [["wallshelf", "above"]],
    sideboard: [["frames", "above"]],
    shelf: [["shelf", "side"], ["sconce", "wall"]],
    vanity: [["plant", "side"]],
    clothes: [["mirror", "side"]],
    counter: [["wallshelf", "above"]],
    stove: [["pans", "above"]],
    oven: [["pans", "above"]],
    fireplace: [["frames", "above"]],
    coffeetable: [["readchair", "left", { rot: 90 }], ["readchair", "right", { rot: 270 }], ["rug", "under"]],
    table: [["rug", "under"]],
    longtable: [["rug", "under"]],
    island: [["rug", "under"]]
  };
  const DECOR = /^(frames|wallshelf|sconce|pans|mirror|clock|poster|map|board|hangplant)$/;
  const RUGC = [[0x8A3A2E, 0xD8A75A], [0x3E5A6E, 0xE8D8B0], [0x6A4A2A, 0xC88E5A], [0x5A3A5A, 0xD8B070], [0x4E6A4A, 0xE8D090], [0xA8603A, 0xF0D8A8]];
  function companions(ctx, P, putItem, th) {
    const [type, o, ax, az, idx] = P, list = COMP[type];
    if (!list) return;
    const base = footAt0(ctx, type, Object.assign({}, o, { rot: 0 }), 0, 0), [x0, x1, z0, z1] = base.box;
    if (!base.base.length) return;
    let top = 0; for (const c of base.base) top = Math.max(top, c[3]);
    const rot = o.rot || 0, ceil = (th.ceil || 2.6) - 0.05;
    // 這件家具背後是不是牆（上方、旁邊的牆面才掛得上東西）
    const [bx, bz] = rotXZ(rot, 0, -1), back = [];
    for (const c of exactFoot(type, o, ax, az, ctx.colOf)) back.push(c);
    let wallBack = false;
    for (const [cx, cz] of back) { const nx = cx + Math.round(bx), nz = cz + Math.round(bz); if (ctx.shellCols.has(ctx.CK(nx, nz))) { wallBack = true; break; } }
    const seed = idx * 7 + Math.round(ax * 10) + Math.round(az * 3);
    for (const [ct, slot, extra] of list) {
      const co = Object.assign({ seed: Math.abs(seed + ct.length) % 9 }, extra || {});
      const crot = (extra && extra.rot != null ? extra.rot : 0);
      co.rot = rot + crot;
      if ((slot === "above" || slot === "wall") && !wallBack) continue;
      if (slot === "top") {   // 放在家具上面：挑一個角落，算那裡的桌面高度
        // 中間那塊最常見的高度＝桌面；挑桌面上離中心最遠、再往內縮一格的位置（避開桌上原本的東西）
        const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, hw = (x1 - x0) / 3, hd = (z1 - z0) / 3, cnt = {};
        for (const c of base.base) if (Math.abs(c[0] - mx) <= hw && Math.abs(c[1] - mz) <= hd) cnt[c[3]] = (cnt[c[3]] || 0) + 1;
        const t = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
        if (!(t >= 3 && t <= 14)) continue;
        const surf = new Set(base.base.filter(c => c[3] === t).map(c => c[0] + "," + c[1]));
        let best = null, bd = -1;
        for (const c of base.base) {
          if (c[3] !== t) continue;
          let ok = true; for (let dx = -1; dx <= 1 && ok; dx++) for (let dz = -1; dz <= 1; dz++) if (!surf.has((c[0] + dx) + "," + (c[1] + dz))) { ok = false; break; }
          if (!ok) continue;
          const d = Math.abs(c[0] - mx) + Math.abs(c[1] - mz) * 0.9;
          if (d > bd) { bd = d; best = c; }
        }
        if (!best) continue;
        const cx = best[0], cz = best[1];
        co.dy = Math.round((t + 1) * V * 10) / 10;
        const [wx, wz] = rotXZ(rot, cx * V + V / 2, cz * V + V / 2);
        putItem(idx, ct, co, ax + wx, az + wz);
        continue;
      }
      if (ct === "rug") {
        if (ctx.rugs >= 2) continue;
        const rp = roomPalette(th), rc = ctx.rugs ? [mix(rp.rug[0], 0xFFFFFF, 0.12), rp.rug[1]] : rp.rug;
        let w = (x1 - x0 + 1) * V + 0.8, d = (z1 - z0 + 1) * V + 0.6, lz = (z0 + z1 + 1) / 2 * V;
        if (extra && extra.foot) { d = Math.min(1.2, d); lz = z1 * V - d / 2 + 0.3; w += 0.4; }
        if (extra && extra.front) { d = 1.6; lz = z1 * V + 0.6; w += 0.2; }
        const [wx, wz] = rotXZ(rot, (x0 + x1 + 1) / 2 * V, lz);
        Object.assign(co, { w: Math.round(w * 10) / 10, d: Math.round(d * 10) / 10, c: rc[0], c2: rc[1], rot });
        ctx.rugs = (ctx.rugs || 0) + 1;
        putItem(idx, "rug", co, ax + wx, az + wz);
        continue;
      }
      withFK(() => {
      const cf = footAt0(ctx, ct, Object.assign({}, co, { rot: crot, dy: 0 }), 0, 0);
      if (!cf.base.length) return true;
      const [c0, c1, d0, d1] = cf.box;
      let cmin = 99, cmax = 0; for (const c of cf.base) { cmin = Math.min(cmin, c[2]); cmax = Math.max(cmax, c[3]); }
      const tries = [];
      const midX = Math.round((x0 + x1) / 2 - (c0 + c1) / 2);
      if (slot === "side" || slot === "wall") { const g = slot === "wall" ? 2 : 1; tries.push([x1 + g - c0, z0 - d0], [x0 - g - c1, z0 - d0]); }
      if (slot === "right") tries.push([x1 + 2 - c0, Math.round((z0 + z1) / 2 - (d0 + d1) / 2)]);
      if (slot === "left") tries.push([x0 - 2 - c1, Math.round((z0 + z1) / 2 - (d0 + d1) / 2)]);
      if (slot === "front") tries.push([midX, z1 + 4 - d0]);
      if (slot === "above") {
        tries.push([midX, z0 - d0]);
        // 抬到家具頂端再上面 0.25 公尺（太矮的裝飾往上，太高的往下）
        const want = (top + 1) * V + 0.1 - cmin * V;
        co.dy = Math.round(Math.max(-0.5, want) * 10) / 10;
        if ((cmax + 1) * V + co.dy > ceil) return false;
        if (Math.abs(co.dy) < 0.05) delete co.dy;
      }
      for (const [lx, lz] of tries) {
        const [wx, wz] = rotXZ(rot, lx * V, lz * V), x = ax + wx, z = az + wz;
        // 牆上的裝飾彼此至少隔 1.2 公尺，不要一面牆掛滿
        if (DECOR.test(ct) && ctx.decor.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 1.2)) continue;
        if (footFree(ctx, exactFoot(ct, co, x, z, ctx.colOf), kindOf(ct), 0)) { putItem(idx, ct, co, x, z); return true; }
      }
      return false;
      }, "comp:" + type + ">" + ct);
    }
  }
  /* ── 家具碰撞：用真正蓋出來的方塊算佔地（每一根柱子的高度範圍），不再用估計的尺寸 ── */
  function colsOf(Gt) {
    const m = new Map();
    for (const v of Gt.m.values()) {
      if (v.y < 0 || v.y > 25 || (v.f & F_NOAO)) continue;
      const k = v.x + "," + v.z, c = m.get(k);
      if (c) { if (v.y < c[2]) c[2] = v.y; if (v.y > c[3]) c[3] = v.y; } else m.set(k, [v.x, v.z, v.y, v.y]);
    }
    return [...m.values()];
  }
  /* v3.40 落地窗：挑哪面牆、開多寬。樓梯、床、櫃台、烤爐這些不能拿掉的東西貼著的那一段不開。
   * th.bigWin：true 自動挑（能開最長的那面）、"L" 左牆、"B" 後牆 */
  const BIG_KEEP = /^(stairs|ladder|bed|bunk|counter|oven|stove|kitchen|sink|fireplace|door|elevator|loft)$/;
  function bigWalls(W, D, th) {
    const nx = Math.round(W / V), nz = Math.round(D / V), x0 = -Math.round(W / 2 / V), z0 = -Math.round(D / 2 / V), cw = th.cut ? Math.round(th.cut[0] / V) : 0;
    return { x0, z0, L: nz, B: nx - cw };
  }
  function planBig(th, W, D, spec, place, colOf) {
    const { x0, z0, L, B } = bigWalls(W, D, th), occ = { L: new Uint8Array(L), B: new Uint8Array(B) };
    for (const [type, u, v, o] of spec) {
      if (u == null || !BIG_KEEP.test(type)) continue;
      let cols = [];
      try { const [x, z] = place(u, v); cols = exactFoot(type, o || {}, x, z, colOf); } catch (e) { continue; }
      for (const [cx, cz] of cols) {
        if (cx - x0 < 12) for (let d = -3; d <= 3; d++) { const a = cz - z0 + d; if (a >= 0 && a < L) occ.L[a] = 1; }
        if (cz - z0 < 12) for (let d = -3; d <= 3; d++) { const a = cx - x0 + d; if (a >= 0 && a < B) occ.B[a] = 1; }
      }
    }
    const best = side => { const n = side === "L" ? L : B, oc = occ[side]; let r = null;
      for (let a = 3; a < n - 3;) { if (oc[a]) { a++; continue; } let b = a; while (b < n - 3 && !oc[b]) b++; if (!r || b - a > r.a1 - r.a0) r = { side, a0: a, a1: b }; a = b; }
      return r && r.a1 - r.a0 >= 25 ? r : null; };
    const l = best("L"), b = best("B");
    if (th.bigWin === "L") return l || b;
    if (th.bigWin === "B") return b || l;
    return !l ? b : !b ? l : (b.a1 - b.a0 >= l.a1 - l.a0 ? b : l);
  }
  // 這件東西是不是貼在落地窗前（窗前 0.5 公尺、窗的寬度內，高過 20 公分）
  function bigHit(th, W, D, type, o, x, z, colOf) {
    if (BIG_KEEP.test(type) || type === "rug") return false;
    const { side, a0, a1 } = th._big, { x0, z0 } = bigWalls(W, D, th);
    let cols; try { cols = exactFoot(type, o, x, z, colOf); } catch (e) { return false; }
    return cols.some(([cx, cz, y0, y1]) => y1 > 1 && (side === "L" ? cx - x0 < 5 && cz - z0 >= a0 - 1 && cz - z0 <= a1 : cz - z0 < 5 && cx - x0 >= a0 - 1 && cx - x0 <= a1));
  }
  function exactFoot(type, o, x, z, colOf) {
    const Gt = new Grid();
    draw(Gt, type, Object.assign({}, o), x, z, [], colOf);
    return colsOf(Gt);
  }
  function addFurn(ctx, cols) {
    for (const [x, z, y0, y1] of cols) { const k = ctx.CK(x, z), a = ctx.furn.get(k); if (a) a.push([y0, y1]); else ctx.furn.set(k, [[y0, y1]]); }
  }
  // 在原點蓋一次（每種家具＋選項＋方向只算一次），之後平移著用
  function footAt0(ctx, type, o, rot, pad) {
    const key = type + "|" + JSON.stringify(o) + "|" + rot + "|" + pad;
    let f = ctx.cache.get(key);
    if (f) return f;
    const base = exactFoot(type, Object.assign({}, o, { rot }), 0, 0, ctx.colOf);
    // 往外擴 pad 格：家具之間留走道
    const dil = new Map();
    for (const [x, z, y0, y1] of base) for (let dx = -pad; dx <= pad; dx++) for (let dz = -pad; dz <= pad; dz++) {
      const k = (x + dx) + "," + (z + dz), c = dil.get(k);
      if (c) { if (y0 < c[2]) c[2] = y0; if (y1 > c[3]) c[3] = y1; } else dil.set(k, [x + dx, z + dz, y0, y1]);
    }
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const c of base) { x0 = Math.min(x0, c[0]); x1 = Math.max(x1, c[0]); z0 = Math.min(z0, c[1]); z1 = Math.max(z1, c[1]); }
    f = { base, dil: [...dil.values()], box: [x0, x1, z0, z1] };
    ctx.cache.set(key, f);
    return f;
  }
  const kindOf = type => (SIZE[type] && SIZE[type][2]) || 0;
  // 牆柱只檢查有地板的那幾格；沒地板的格子（嵌在牆裡）只有靠牆家具可以用
  function footFree(ctx, cols, kind, pad, dx, dz, dil) {
    const { G, shellCols, furn, CK } = ctx; dx = dx || 0; dz = dz || 0;
    if (!cols.length) return true;
    let onFloor = 0;
    for (const [x0, z0, y0, y1] of cols) {
      const x = x0 + dx, z = z0 + dz;
      if (ctx.winOn) { const w = ctx.winBlock.get(CK(x, z)); if (w && w[0] <= y1 && w[1] >= y0) return false; }
      if (!G.has(x, -1, z)) { if (!kind) return false; continue; }
      onFloor++;
      const s = shellCols.get(CK(x, z));
      if (s && s[0] <= y1 && s[1] >= y0) return false;
      if (!dil) { const a = furn.get(CK(x, z)); if (a) for (const [a0, a1] of a) if (a0 <= y1 + 1 && a1 >= y0 - 1) return false; }
    }
    if (onFloor < cols.length * 0.35) return false;
    if (dil) for (const [x0, z0, y0, y1] of dil) {
      if (!kind) {   // 放地板中間的東西離牆也要留走道（有椅子的桌子才坐得進去）
        const x = x0 + dx, z = z0 + dz;
        if (!G.has(x, -1, z)) return false;
        const s = shellCols.get(CK(x, z)); if (s && s[0] <= y1 && s[1] >= y0) return false;
      }
      const a = furn.get(CK(x0 + dx, z0 + dz));
      if (a) for (const [a0, a1] of a) if (a0 <= y1 + 1 && a1 >= y0 - 1) return false;
    }
    return true;
  }
  /* 掛牆的東西（海報、相框、公布欄、時鐘…）往背後的牆推到貼齊；站在地上的（落地鏡、立牌）、
   * 吊在天花板的（燈串）、背後 0.8 公尺內沒有牆的不動。右牆是之後才補的，用房間邊界算 */
  const CEILHANG = /^(lights|lanterns|bunting|stars|chimes|hangplant|banners|butterflies)$/;
  function flushWall(ctx, type, o, x, z) {
    if (CEILHANG.test(type)) return [x, z];
    const cols = exactFoot(type, o, x, z, ctx.colOf);
    if (!cols.length || cols.some(c => c[2] <= 2)) return [x, z];
    const [bx, bz] = rotXZ(o.rot, 0, -1), dx = Math.round(bx), dz = Math.round(bz);
    const ix0 = Math.round(-ctx.W / 2 / V), iz0 = Math.round(-ctx.D / 2 / V), ix1 = ix0 + Math.round(ctx.W / V) - 1, iz1 = iz0 + Math.round(ctx.D / V) - 1;
    let gap = 99;
    for (const [cx, cz] of cols) for (let st = 1; st <= 9; st++) {
      const nx = cx + dx * st, nz = cz + dz * st;
      if (ctx.shellCols.has(ctx.CK(nx, nz)) || nx < ix0 || nx > ix1 || nz < iz0 || nz > iz1) { gap = Math.min(gap, st - 1); break; }
    }
    if (gap === 0 || gap > 8) return [x, z];
    for (let k = gap; k > 0; k--) {
      const nx = Math.round((x + dx * k * V) * 1000) / 1000, nz = Math.round((z + dz * k * V) * 1000) / 1000;
      if (footFree(ctx, exactFoot(type, o, nx, nz, ctx.colOf), 2, 0)) return [nx, nz];
    }
    return [x, z];
  }
  // 指定位置被佔了：往外一圈一圈找，最遠 1.4 公尺
  function nudge(ctx, type, o, x, z) {
    const rot = o.rot || 0, kind = kindOf(type), f = footAt0(ctx, type, o, rot, 1);
    const kx = Math.round(x / V), kz = Math.round(z / V);
    for (let r = 1; r <= 14; r++) {
      const ring = [];
      for (let dx = -r; dx <= r; dx++) for (let dz = -r; dz <= r; dz++) if (Math.max(Math.abs(dx), Math.abs(dz)) === r) ring.push([dx, dz]);
      ring.sort((a, b) => (a[0] * a[0] + a[1] * a[1]) - (b[0] * b[0] + b[1] * b[1]));
      for (const [dx, dz] of ring) {
        if (!footFree(ctx, f.base, kind, 0, kx + dx, kz + dz, f.dil)) continue;
        const nx = (kx + dx) * V, nz = (kz + dz) * V;
        if (footFree(ctx, exactFoot(type, o, nx, nz, ctx.colOf), kind, 0)) return [nx, nz];
      }
    }
    return null;
  }
  // 某個位置最高的家具表面（坐下、躺下的高度），maxY 公尺以下
  function topAt(G, x, z, maxY) {
    const ix = Math.floor(x / V), iz = Math.floor(z / V), lim = Math.round((maxY || 0.9) / V);
    let best = -1;
    for (let y = lim; y >= 0; y--) if (G.has(ix, y, iz)) { best = y; break; }   // 只看正下方那一格（椅背不算）
    return best < 0 ? 0 : (best + 1) * V;
  }
  /* 自動擺放：靠牆的東西貼著後牆或左牆，其他的找地板上的空位（離別的家具留 0.3 公尺） */
  const SIZE = { pscreen: [1.7, 0.5, 1], tatami: [1.9, 1.9], holo: [1.1, 0.3, 2], oillamp: [0.3, 0.3], nightstand: [0.5, 0.45, 1], coffeetable: [1.0, 0.6], island: [1.4, 0.8], sideboard: [1.5, 0.6, 1], curio: [0.9, 0.5, 1], frames: [1.0, 0.2, 2], wallshelf: [1.0, 0.3, 2], hangplant: [0.4, 0.3, 2], pots: [0.8, 0.4, 1], sconce: [0.4, 0.2, 2], plant: [0.5, 0.5], shelf: [1.0, 0.5, 1], sofa: [1.6, 0.8], table: [1.6, 1.6], longtable: [2.8, 1.8], desk: [1.1, 1.1, 1], lamp: [0.4, 0.4], clock: [0.5, 0.2, 2],
    poster: [0.7, 0.2, 2], board: [1.3, 0.2, 2], arcade: [0.8, 0.8, 1], kettle: [0.8, 0.6, 1], claw: [0.9, 0.9, 1], tackle: [0.9, 0.6], viewer: [0.6, 0.8], swing: [2.6, 1.0], picnic: [1.8, 1.4], map: [1.2, 0.2, 2], bookpile: [0.5, 0.5], boxes: [0.7, 0.7], crates: [0.9, 0.9], catbed: [0.6, 0.6], record: [0.6, 0.5, 1],
    globe: [0.5, 0.5], fridge: [0.8, 0.7, 1], beanbag: [0.8, 0.8], readchair: [0.8, 0.8], flowers: [0.5, 0.5], candles: [0.4, 0.4], mirror: [0.7, 0.2, 2], clothes: [1.1, 0.6, 1],
    vanity: [1.0, 0.9, 1], filing: [0.6, 0.6, 1], lockers: [1.3, 0.5, 1], vending: [0.9, 0.8, 1], bench: [1.5, 0.6], bench2: [1.4, 0.5], tree: [1.4, 1.4], bush: [0.9, 0.9],
    streetlamp: [0.5, 0.5], trash: [0.5, 0.5], crystal: [0.5, 0.5], skulls: [0.7, 0.4, 1], cauldron: [0.9, 0.9], telescope: [0.7, 0.7], typewriter: [0.8, 1.1, 1], herbs: [0.9, 0.5, 1],
    stove: [1.0, 0.6, 1], oven: [1.2, 0.9, 1], breadrack: [1.0, 0.5, 1], drums: [1.4, 1.2], fireplace: [1.4, 0.6, 1], rug: [0, 0], gamechair: [0.6, 0.6], computer: [1.5, 1.3, 1],
    radios: [1.0, 0.5, 1], parts: [0.8, 0.6], toolwall: [1.3, 0.2, 2], display: [1.2, 0.6, 1], mannequin: [0.6, 0.6], statue: [0.8, 0.8], snacks: [0.8, 0.6], stall: [2.0, 1.4],
    lanterns: [0, 0], lights: [0, 0], stars: [0, 0], bunting: [0, 0], scrolls: [1.0, 0.5, 1], dryplant: [0.5, 0.2, 2], magicdesk: [1.3, 1.2, 1], amp: [0.6, 0.5], cables: [0.8, 0.8],
    welder: [1.0, 0.7], machine: [1.4, 1.0], tank: [0.9, 0.9], medkit: [0.5, 0.2, 2], newsstand: [1.2, 0.8], hydrant: [0.4, 0.4], rocks: [1.0, 0.8], well: [1.2, 1.2], fountain: [2.0, 2.0],
    stonelamp: [0.5, 0.5], podium: [0.8, 0.6], bike: [1.6, 0.5], banners: [0, 0], butterflies: [0, 0], lifebuoy: [0.6, 0.2, 2], net: [1.2, 0.2, 2], rods: [0.8, 0.4, 1], filingcab: [0.6, 0.6, 1] };
  /* 自動擺放：靠牆的東西貼著後牆、左牆、右牆（真的貼齊牆面），其他的找地板上的空位，彼此留走道 */
  function autoPlace(ctx, type, o, n) {
    const { G, W, D, shellCols, CK } = ctx;
    const sz = SIZE[type] || [0.8, 0.8], kind = sz[2] || 0;
    if (sz[0] === 0) return { x: 0, z: 0, rot: 0 };          // 掛在天花板的東西：不佔地
    const seed = n * 17 + type.length * 31;
    const pad = kind === 2 ? 3 : kind ? 3 : /table|desk|classroom/.test(type) ? 6 : 5;
    const hx = Math.floor(-W / 2 / V) - 2, hX = Math.ceil(W / 2 / V) + 2, hz = Math.floor(-D / 2 / V) - 2, hZ = Math.ceil(D / 2 / V) + 2;
    const freeCol = (x, z) => G.has(x, -1, z) && !shellCols.has(CK(x, z));
    const cand = [];
    if (kind) {
      // rot 0 背面朝後牆（-z），rot 90 背面朝左牆（-x），rot 270 背面朝右牆（+x）
      for (const rot of [0, 90]) {   // 右邊和前面是開著給鏡頭看的，沒有牆
        const f = footAt0(ctx, type, o, rot, pad), [bx0, bx1, bz0, bz1] = f.box;
        if (!f.base.length) return { x: 0, z: 0, rot: 0 };
        if (rot === 0) {
          for (let kx = hx - bx0; kx + bx1 <= hX; kx++) {
            // 這段牆最前面的牆面
            let wall = -1e9;
            for (let x = kx + bx0; x <= kx + bx1; x++) { let z = hz; while (z < hZ && !freeCol(x, z)) z++; wall = Math.max(wall, z); }
            if (wall >= hZ - 2) continue;
            cand.push([kx, wall - bz0, rot, f, 0]);
          }
        } else {
          const sgn = rot === 90 ? 1 : -1;
          for (let kz = hz - bz0; kz + bz1 <= hZ - 6; kz++) {
            let wall = sgn > 0 ? -1e9 : 1e9;
            for (let z = kz + bz0; z <= kz + bz1; z++) {
              if (sgn > 0) { let x = hx; while (x < hX && !freeCol(x, z)) x++; wall = Math.max(wall, x); }
              else { let x = hX; while (x > hx && !freeCol(x, z)) x--; wall = Math.min(wall, x); }
            }
            if (Math.abs(wall) > 1e8) continue;
            const kx = sgn > 0 ? wall - bx0 : wall - bx1;
            cand.push([kx, kz, rot, f, 0]);
          }
        }
      }
    } else {
      const f = footAt0(ctx, type, o, 0, pad), [bx0, bx1, bz0, bz1] = f.box;
      if (!f.base.length) return { x: 0, z: 0, rot: 0 };
      // 前面 1 公尺留給鏡頭那一側（不擺東西擋住視線）
      for (let kx = hx - bx0; kx + bx1 <= hX; kx += 2) for (let kz = hz - bz0; kz + bz1 <= hZ - 10; kz += 2) {
        const wd = Math.min(kx + bx0 - (-W / 2 / V), kz + bz0 - (-D / 2 / V), W / 2 / V - (kx + bx1));
        cand.push([kx, kz, 0, f, wd]);
      }
    }
    // 打散順序（同一個房間每次都一樣）；地板上的東西比較靠牆的先試，但不一定貼牆
    const r = c => hashI(c[0] + c[2], c[1], seed);
    cand.sort((a, b) => (a[4] - b[4]) * 0.08 + r(a) - r(b));
    for (const [kx, kz, rot, f] of cand) {
      if (!footFree(ctx, f.base, kind, 0, kx, kz, f.dil)) continue;
      const x = kx * V, z = kz * V, oo = Object.assign({}, o, { rot });
      if (DECOR.test(type) && ctx.decor.some(([dx, dz]) => Math.hypot(dx - x, dz - z) < 1.2)) continue;
      if (footFree(ctx, exactFoot(type, oo, x, z, ctx.colOf), kind, 0)) return { x, z, rot };
    }
    return null;
  }
  // 走路用的格子：每格 0.2 公尺，0.2～1.4 公尺高之間有東西就算擋路（地毯、地板不算）
  // 水面不能走；棧橋、木棧道可以走上去（lift 記站在上面的高度）
  function occupancy(G, W, D) {
    const C = 0.2, nx = Math.ceil(W / C), nz = Math.ceil(D / C), x0 = -W / 2, z0 = -D / 2, data = new Uint8Array(nx * nz), lift = new Float32Array(nx * nz), deck = new Uint8Array(nx * nz);
    const cellOf = v => { const cx = Math.floor((v.x * V + V / 2 - x0) / C), cz = Math.floor((v.z * V + V / 2 - z0) / C); return cx >= 0 && cz >= 0 && cx < nx && cz < nz ? cz * nx + cx : -1; };
    for (const v of G.m.values()) {
      if (!(v.f & F_DECK)) continue;
      const k = cellOf(v); if (k < 0) continue;
      deck[k]++; lift[k] = Math.max(lift[k], (v.y + 1) * V);
    }
    for (const v of G.m.values()) {
      if (v.y < 2 || v.y > 14 || (v.f & (F_NOAO | F_DECK))) continue;
      const k = cellOf(v); if (k >= 0) data[k] = 1;
    }
    for (let cz = 0; cz < nz; cz++) for (let cx = 0; cx < nx; cx++) {
      const k = cz * nx + cx, vx = Math.floor((x0 + (cx + 0.5) * C) / V), vz = Math.floor((z0 + (cz + 0.5) * C) / V), fl = G.get(vx, -1, vz);
      if (deck[k] >= 4) continue;   // 大半格是橋面才算站得上去（只擦到邊的不算）
      lift[k] = 0;
      if (!fl || (fl.f & F_WATER)) data[k] = 1;
    }
    return { C, nx, nz, x0, z0, data, lift };
  }
  N.voxRoom = { build, V, ceilStyleOf, isHanging, _k: { Grid, vfurn, placer, toMeshes, mix, hashI, F_GLOW, F_WIN, F_NOAO, F_WATER, F_DECK } };
})();
