/* 諾文小鎮：室外地點的布置（v3.29，接在 data/interiors-extra.js 後面，整份換掉原本的擺設）
 * 每一項：[種類, u, v, 選項]　u 左→右、v 後→前（0～1）；dy：放在平台上面（公尺）
 * 原則：四邊有邊界（樹籬、花台、欄杆、騎樓），中間留走路的空地，每個地點有自己的主題物件 */
(function () {
  const N = window.NOVUM; if (!N || !N.interiors) return;
  const WOOD = 0x6B5A4A;
  const L = {
    "諾文鐘塔廣場": [
      ["clocktower", 0.5, 0.42, { big: true, k: 1.25 }],
      ["flowerbed", 0.36, 0.32, { w: 2.6, d: 1.6, seed: 1 }], ["flowerbed", 0.64, 0.32, { w: 2.6, d: 1.6, seed: 2 }],
      ["flowerbed", 0.36, 0.53, { w: 2.6, d: 1.6, seed: 3 }], ["flowerbed", 0.64, 0.53, { w: 2.6, d: 1.6, seed: 4 }],
      ["bench2", 0.5, 0.6, { c: WOOD, len: 2 }], ["bench2", 0.5, 0.24, { c: WOOD, rot: 180, len: 2 }],
      ["bench2", 0.26, 0.42, { c: WOOD, rot: 90, len: 2 }], ["bench2", 0.74, 0.42, { c: WOOD, rot: -90, len: 2 }],
      ["lamp2", 0.3, 0.27, {}], ["lamp2", 0.7, 0.27, {}], ["lamp2", 0.3, 0.57, {}], ["lamp2", 0.7, 0.57, {}],
      ["tree", 0.06, 0.05, { seed: 1 }], ["tree", 0.94, 0.05, { seed: 2 }], ["tree", 0.06, 0.3, { seed: 3 }], ["tree", 0.94, 0.3, { seed: 4 }],
      ["tree", 0.06, 0.55, { seed: 5 }], ["tree", 0.94, 0.55, { seed: 6 }], ["tree", 0.06, 0.8, { seed: 7 }], ["tree", 0.94, 0.8, { seed: 8 }],
      ["planter", 0.05, 0.18, { rot: 90, len: 2.4, c: 0xA8A090, seed: 1 }], ["planter", 0.95, 0.18, { rot: 90, len: 2.4, c: 0xA8A090, seed: 2 }],
      ["planter", 0.05, 0.43, { rot: 90, len: 2.4, c: 0xA8A090, seed: 3 }], ["planter", 0.95, 0.43, { rot: 90, len: 2.4, c: 0xA8A090, seed: 4 }],
      ["planter", 0.05, 0.68, { rot: 90, len: 2.4, c: 0xA8A090, seed: 5 }], ["planter", 0.95, 0.68, { rot: 90, len: 2.4, c: 0xA8A090, seed: 6 }],
      ["hedge", 0.27, 0.015, { len: 6 }], ["hedge", 0.73, 0.015, { len: 6 }],
      ["fountain", 0.5, 0.8, { wk: 1.5 }],
      ["bench2", 0.31, 0.8, { c: WOOD, rot: 90, len: 2 }], ["bench2", 0.69, 0.8, { c: WOOD, rot: -90, len: 2 }],
      ["parasol", 0.17, 0.66, { c: 0xC0503A }], ["parasol", 0.27, 0.7, { c: 0x3E6A8A }], ["parasol", 0.17, 0.74, { c: 0xE0A040 }],
      ["kiosk", 0.82, 0.68, { c: 0x4E7A5A, goods: [0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8] }],
      ["clockpost", 0.5, 0.11, {}], ["phonebooth", 0.88, 0.13, {}], ["mailbox", 0.13, 0.13, {}],
      ["birds", 0.42, 0.9, { n: 5, seed: 2 }], ["birds", 0.62, 0.69, { n: 3, seed: 7 }],
      ["newsstand", 0.82, 0.94, {}], ["hydrant", 0.18, 0.94, {}], ["signpost", 0.3, 0.95, {}],
      ["bollard", 0.43, 0.985, {}], ["bollard", 0.48, 0.985, {}], ["bollard", 0.53, 0.985, {}], ["bollard", 0.58, 0.985, {}]
    ],
    "諾文公園": [
      ["path", 0.5, 0.5, { w: 1.4, d: 10.6 }], ["path", 0.5, 0.42, { w: 10.6, d: 1.4 }],
      ["fountain", 0.5, 0.42, {}],
      ["pavilion", 0.2, 0.18, { c: 0x3A5A4A }],
      ["pond", 0.77, 0.77, { w: 3.4, d: 2.4, seed: 2 }], ["reeds", 0.93, 0.66, { seed: 3 }], ["reeds", 0.62, 0.92, { seed: 5 }],
      ["tree", 0.9, 0.08, { seed: 2 }], ["tree", 0.92, 0.28, { seed: 4 }], ["tree", 0.08, 0.66, { seed: 3 }], ["tree", 0.38, 0.9, { seed: 6 }],
      ["flowerbed", 0.7, 0.2, { w: 2.6, d: 1.2, seed: 1 }], ["flowerbed", 0.27, 0.62, { w: 2.2, d: 1.2, seed: 5 }],
      ["bench2", 0.3, 0.3, { c: WOOD }], ["bench2", 0.72, 0.56, { c: WOOD, rot: 180 }],
      ["lamp2", 0.4, 0.58, {}], ["lamp2", 0.6, 0.27, {}],
      ["swing", 0.17, 0.86, {}], ["picnic", 0.33, 0.74, {}],
      ["hedge", 0.02, 0.84, { rot: 90, len: 3 }], ["hedge", 0.22, 0.99, { len: 3.4 }], ["hedge", 0.98, 0.5, { rot: 90, len: 2.6 }],
      ["bush", 0.04, 0.4, {}], ["bush", 0.96, 0.95, {}],
      ["birds", 0.57, 0.62, { n: 4, seed: 4 }], ["trash", 0.58, 0.31, {}],
      ["flowers", 0.06, 0.2, {}], ["flowers", 0.62, 0.66, {}], ["flowers", 0.94, 0.4, {}],
      ["rocks", 0.6, 0.86, {}], ["rocks", 0.88, 0.6, {}], ["bush", 0.45, 0.06, {}], ["bush", 0.1, 0.94, {}]
    ],
    "諾文河岸步道": [
      ["water", 0.5, 0.1, { w: 11.2, d: 2.6 }],
      ["lily", 0.25, 0.08, { w: 3, d: 1.2, seed: 1 }], ["boat", 0.78, 0.1, { rot: 90, c: 0x8A5A3A }],
      ["dock", 0.5, 0.15, { l: 2.6 }], ["rods", 0.55, 0.25, {}],
      ["fence", 0.21, 0.27, { len: 4.2 }], ["fence", 0.8, 0.27, { len: 3.8 }],
      ["reeds", 0.03, 0.24, { seed: 2 }], ["reeds", 0.97, 0.24, { seed: 7 }],
      ["path", 0.5, 0.42, { w: 10.6, d: 1.4, c: 0xC8B898 }],
      ["bench2", 0.3, 0.32, { c: WOOD, rot: 180 }], ["bench2", 0.7, 0.32, { c: WOOD, rot: 180 }],
      ["lamp2", 0.12, 0.33, {}], ["lamp2", 0.88, 0.33, {}], ["streetlamp", 0.5, 0.56, {}],
      ["viewer", 0.6, 0.32, { rot: 180 }],
      ["tree", 0.1, 0.74, { seed: 4 }], ["tree", 0.9, 0.8, { seed: 5 }],
      ["flowerbed", 0.52, 0.72, { w: 3, d: 1.2, seed: 3 }], ["picnic", 0.27, 0.62, {}],
      ["bush", 0.72, 0.62, {}], ["birds", 0.7, 0.9, { n: 3, seed: 5 }], ["signpost", 0.96, 0.52, {}], ["trash", 0.4, 0.56, {}],
      ["hedge", 0.5, 0.99, { len: 4 }]
    ],
    "諾文地下湖": [
      ["water", 0.5, 0.3, { w: 16.4, d: 7.6 }],
      ["dock", 0.46, 0.5, { l: 3.6 }], ["boat", 0.55, 0.43, { c: 0x6A4A30 }],
      ["crystals", 0.04, 0.68, { c: 0x9ADCFF }], ["crystals", 0.96, 0.72, { c: 0xC08CFF }], ["crystals", 0.22, 0.93, { c: 0x8AF0C8 }],
      ["crystals", 0.84, 0.93, { c: 0x9ADCFF }], ["crystals", 0.6, 0.96, { c: 0xC08CFF }],
      ["stalag", 0.1, 0.95, {}], ["stalag", 0.36, 0.97, {}], ["stalag", 0.98, 0.86, {}], ["stalag", 0.28, 0.66, {}], ["stalag", 0.72, 0.64, {}],
      ["shrooms", 0.42, 0.9, { seed: 2 }], ["shrooms", 0.76, 0.82, { seed: 5, c: 0xA8C8FF }], ["shrooms", 0.12, 0.78, { seed: 7 }],
      ["rocks", 0.03, 0.62, {}], ["rocks", 0.96, 0.62, {}], ["rocks", 0.5, 0.97, {}],
      ["rods", 0.58, 0.66, {}], ["net", 0.18, 0.86, {}],
      ["stonelamp", 0.32, 0.72, {}], ["stonelamp", 0.8, 0.72, {}], ["candles", 0.66, 0.84, { n: 3, power: 0.6 }],
      ["bench2", 0.46, 0.8, { c: 0x5A4632 }]
    ],
    "諾文夜市": [
      ["stall", 0.1, 0.06, { c: 0xD8402A, seed: 0 }], ["stall", 0.36, 0.06, { c: 0x2A9A9A, seed: 1 }],
      ["stall", 0.64, 0.06, { c: 0xF4A040, seed: 2 }], ["stall", 0.9, 0.06, { c: 0xE07A96, seed: 3 }],
      ["stall", 0.1, 0.99, { c: 0x3E6A9A, seed: 4, rot: 180 }], ["stall", 0.36, 0.99, { c: 0x5A9A4A, seed: 5, rot: 180 }],
      ["stall", 0.64, 0.99, { c: 0xD8402A, seed: 6, rot: 180 }], ["stall", 0.9, 0.99, { c: 0xF4A040, seed: 7, rot: 180 }],
      ["lanterns", 0.5, 0.33, { n: 22, y: 2.9, c: 0xFF7A4A }], ["lanterns", 0.5, 0.7, { n: 22, y: 2.9, c: 0xFFB04A }],
      ["cart", 0.04, 0.52, { rot: 90, c: 0x3E7A9A, steam: true, seed: 1 }], ["cart", 0.96, 0.48, { rot: -90, c: 0xC0603F, seed: 2 }],
      ["table", 0.3, 0.5, { c: 0xC8B088, seats: 2, ramen: true }],
      ["table", 0.5, 0.52, { c: 0xC8B088, seats: 2, bowls: true }],
      ["table", 0.7, 0.5, { c: 0xC8B088, seats: 2, bowls: true }],
      ["trash", 0.2, 0.26, {}], ["trash", 0.8, 0.76, {}]
    ],
    "諾文舊物市場": [
      ["stall", 0.2, 0.1, { c: 0x8A6A4A, seed: 3 }], ["stall", 0.5, 0.1, { c: 0x6A4A6A, seed: 1 }], ["stall", 0.8, 0.1, { c: 0x4A6A5A, seed: 5 }],
      ["clock", 0.5, 0.0, {}],
      ["lanterns", 0.5, 0.27, { n: 20, y: 2.8, c: 0xFFB04A }],
      ["blanket", 0.24, 0.42, { c: 0x8A3A34, seed: 1 }], ["blanket", 0.53, 0.46, { c: 0x3A5A7A, seed: 2 }], ["blanket", 0.8, 0.42, { c: 0x5A6A3A, seed: 3 }],
      ["crates", 0.05, 0.3, {}], ["barrel", 0.05, 0.45, {}], ["boxes", 0.06, 0.56, {}],
      ["record", 0.94, 0.3, { rot: -90 }], ["readchair", 0.93, 0.5, { rot: -90, c: 0x8A5A3A }], ["lamp", 0.95, 0.6, {}],
      ["parasol", 0.74, 0.7, { c: 0x8A6A4A }], ["bench2", 0.4, 0.68, { c: WOOD }],
      ["tree", 0.1, 0.8, { seed: 7 }], ["tree", 0.9, 0.86, { seed: 8 }],
      ["stonelamp", 0.28, 0.9, {}], ["stonelamp", 0.72, 0.92, {}], ["kiosk", 0.52, 0.9, { c: 0x6A4A6A, goods: [0xC8A050, 0x8A5A3A, 0xE8D8B0, 0x5A7A9A] }],
      ["birds", 0.3, 0.62, { n: 3, seed: 3 }], ["signpost", 0.04, 0.95, {}]
    ],
    "諾文機械市集": [
      ["stall", 0.2, 0.12, { c: 0x5A6A7A, seed: 2 }], ["machine", 0.5, 0.14, {}], ["stall", 0.8, 0.12, { c: 0xB8903A, seed: 0 }],
      ["gears", 0.5, 0.0, {}],
      ["lanterns", 0.5, 0.33, { n: 18, y: 2.8, c: 0xFFD07A }],
      ["scrap", 0.08, 0.36, { seed: 2 }], ["scrap", 0.92, 0.62, { seed: 5 }],
      ["pallet", 0.1, 0.55, {}], ["pallet", 0.12, 0.7, { load: false }],
      ["barrel", 0.22, 0.42, { c: 0x3A5A7A }], ["barrel", 0.27, 0.46, { c: 0xA8643A }], ["barrel", 0.5, 0.62, { fire: true, c: 0x4A4E56 }],
      ["welder", 0.36, 0.5, {}], ["tank", 0.64, 0.5, {}], ["parts", 0.95, 0.38, { rot: -90 }],
      ["neon", 0.03, 0.18, { rot: 90, c: 0x5AE8FF }], ["neon", 0.97, 0.16, { rot: -90, c: 0xFFD24A }],
      ["cart", 0.72, 0.84, { c: 0x5A6A7A, steam: true, seed: 3 }], ["table", 0.48, 0.84, { c: 0xC8B088, seats: 2, bowls: true }],
      ["cone", 0.28, 0.95, {}], ["cone", 0.33, 0.96, {}],
      ["streetlamp", 0.08, 0.88, {}], ["streetlamp", 0.92, 0.92, {}],
      ["manhole", 0.62, 0.72, {}], ["puddle", 0.3, 0.76, { w: 1.2, d: 0.7 }]
    ],
    "諾文轉角騎樓": [
      ["colonnade", 0.5, 0.06, { len: 10.6, d: 1.6, c: 0xD8C8A8, wall: 0xC8A88A, signs: [0x8A3A34, 0x2E6A5A, 0x3A4A7A, 0xB8803A] }],
      ["newsstand", 0.2, 0.22, {}], ["vending", 0.42, 0.21, {}], ["vending", 0.5, 0.21, {}], ["claw", 0.59, 0.22, {}], ["trash", 0.67, 0.22, {}],
      ["bike", 0.78, 0.23, {}], ["bike", 0.86, 0.23, {}], ["bike", 0.94, 0.23, {}],
      ["bench2", 0.42, 0.52, { c: WOOD }], ["bench2", 0.68, 0.52, { c: WOOD }],
      ["planter", 0.25, 0.52, { len: 1.4, seed: 2 }], ["planter", 0.86, 0.52, { len: 1.6, seed: 5 }],
      ["phonebooth", 0.05, 0.62, {}], ["mailbox", 0.06, 0.4, {}],
      ["puddle", 0.55, 0.72, {}], ["puddle", 0.3, 0.84, { w: 0.8, d: 0.5 }], ["manhole", 0.76, 0.76, {}],
      ["streetlamp", 0.95, 0.85, {}], ["streetlamp", 0.08, 0.85, {}],
      ["birds", 0.6, 0.64, { n: 3, seed: 6 }],
      ["bollard", 0.3, 0.98, {}], ["bollard", 0.5, 0.98, {}], ["bollard", 0.7, 0.98, {}]
    ],
    "諾文石造街區": [
      ["well", 0.5, 0.4, {}],
      ["planter", 0.5, 0.23, { len: 1.8, c: 0xA8A090, seed: 1 }], ["planter", 0.5, 0.58, { len: 1.8, c: 0xA8A090, seed: 4 }],
      ["bench2", 0.24, 0.42, { c: 0x8C8478, rot: 90, style: "stone" }], ["bench2", 0.76, 0.42, { c: 0x8C8478, rot: -90, style: "stone" }],
      ["stonelamp", 0.32, 0.18, {}], ["stonelamp", 0.68, 0.18, {}], ["stonelamp", 0.32, 0.66, {}], ["stonelamp", 0.68, 0.66, {}],
      ["tree", 0.08, 0.1, { seed: 3 }], ["tree", 0.92, 0.1, { seed: 6 }],
      ["planter", 0.3, 0.02, { len: 2.4, c: 0xA8A090, seed: 6 }], ["planter", 0.7, 0.02, { len: 2.4, c: 0xA8A090, seed: 7 }],
      ["hedge", 0.02, 0.4, { rot: 90, len: 3 }], ["hedge", 0.98, 0.4, { rot: 90, len: 3 }],
      ["crates", 0.9, 0.78, {}], ["barrel", 0.82, 0.86, {}], ["barrel", 0.86, 0.9, { c: 0x5A6A7A }],
      ["cart", 0.2, 0.82, { c: 0x8A6A4A, seed: 4 }], ["plant", 0.1, 0.62, { seed: 4 }],
      ["birds", 0.42, 0.72, { n: 4, seed: 1 }], ["signpost", 0.06, 0.95, {}]
    ],
    "佩洛・塗鴉街": [
      ["graffiti", 0.3, 0.0, { seed: 0 }], ["graffiti", 0.68, 0.0, { seed: 1 }], ["graffiti", 0.0, 0.48, { rot: 90, seed: 3 }],
      ["crates", 0.08, 0.2, {}], ["boxes", 0.16, 0.3, {}],
      ["spray", 0.32, 0.14, {}], ["amp", 0.7, 0.16, {}],
      ["beanbag", 0.42, 0.46, { c: 0x8EEA3A }], ["beanbag", 0.58, 0.46, { c: 0xFF4AC8 }],
      ["barrel", 0.5, 0.62, { fire: true, c: 0x4A4E56 }],
      ["neon", 0.97, 0.32, { rot: -90, c: 0xFF5AA8 }], ["neon", 0.9, 0.05, { c: 0x8AFF6A }],
      ["pallet", 0.86, 0.62, {}], ["cone", 0.2, 0.62, {}], ["cone", 0.25, 0.65, {}],
      ["trash", 0.95, 0.18, {}], ["bike", 0.12, 0.8, {}],
      ["lights", 0.5, 0.3, {}], ["amp", 0.78, 0.4, { rot: -90 }], ["crates", 0.92, 0.48, {}], ["boxes", 0.84, 0.74, {}],
      ["streetlamp", 0.95, 0.85, {}], ["puddle", 0.62, 0.82, {}], ["manhole", 0.36, 0.86, {}]
    ],
    "諾文立體街廊": [
      ["platform", 0.5, 0.11, { w: 10.6, d: 2.4 }], ["stairs", 0.06, 0.3, {}],
      ["fence", 0.55, 0.22, { len: 8.6 }],
      ["planter", 0.28, 0.06, { len: 2.2, dy: 0.4, seed: 3 }], ["planter", 0.78, 0.06, { len: 2.2, dy: 0.4, seed: 6 }],
      ["parasol", 0.52, 0.1, { dy: 0.4, c: 0x3E7A9A }],
      ["bunting", 0.5, 0.25, {}],
      ["vending", 0.95, 0.4, { rot: -90 }], ["vending", 0.95, 0.52, { rot: -90 }], ["arcade", 0.95, 0.64, { rot: -90 }],
      ["bench2", 0.38, 0.55, { c: 0x6F8090 }], ["bench2", 0.62, 0.55, { c: 0x6F8090 }],
      ["kiosk", 0.12, 0.6, { rot: 90, c: 0x3A5A7A }], ["planter", 0.5, 0.76, { len: 2.4, seed: 2 }],
      ["lamp2", 0.2, 0.86, {}], ["lamp2", 0.8, 0.86, {}],
      ["birds", 0.32, 0.7, { n: 3, seed: 8 }], ["trash", 0.7, 0.72, {}]
    ],
    "諾文生活區": [
      ["board", 0.5, 0.0, {}],
      ["bike", 0.12, 0.08, {}], ["bike", 0.2, 0.08, {}], ["bike", 0.28, 0.08, {}],
      ["newsstand", 0.76, 0.1, {}],
      ["vending", 0.95, 0.32, { rot: -90 }], ["vending", 0.95, 0.46, { rot: -90 }],
      ["mailbox", 0.05, 0.3, {}], ["planter", 0.36, 0.28, { len: 1.6, seed: 3 }], ["planter", 0.64, 0.28, { len: 1.6, seed: 8 }],
      ["bench2", 0.35, 0.45, { c: WOOD }], ["bench2", 0.62, 0.45, { c: WOOD }],
      ["tree", 0.1, 0.62, { seed: 5 }], ["flowerbed", 0.5, 0.64, { w: 2.4, d: 1.2, seed: 6 }],
      ["parasol", 0.28, 0.85, { c: 0x3E7A9A }], ["parasol", 0.52, 0.88, { c: 0xF4A040 }],
      ["kiosk", 0.78, 0.84, { c: 0x5A8A58, goods: [0xF07A9A, 0xF4D35E, 0xFFFFFF, 0xC88EE8] }],
      ["trash", 0.86, 0.62, {}], ["hydrant", 0.94, 0.7, {}], ["streetlamp", 0.95, 0.94, {}],
      ["birds", 0.45, 0.56, { n: 4, seed: 9 }]
    ],
    "諾文轉運站": [
      ["rails", 0.5, 0.0, { w: 11.2 }], ["tram", 0.42, 0.0, { len: 6, c: 0xC8A050 }],
      ["platform", 0.5, 0.2, { w: 10.6, d: 1.4 }],
      ["shelter", 0.3, 0.21, { len: 3.2, dy: 0.4, c: 0x3A5A7A }], ["ticket", 0.72, 0.21, { dy: 0.4 }], ["clockpost", 0.6, 0.21, { dy: 0.4 }], ["luggage", 0.12, 0.2, { dy: 0.4 }],
      ["bench2", 0.28, 0.42, { c: 0x4A6E8A }], ["bench2", 0.55, 0.42, { c: 0x4A6E8A }],
      ["vending", 0.88, 0.42, {}], ["trash", 0.72, 0.44, {}],
      ["board", 0.05, 0.55, { rot: 90 }],
      ["planter", 0.4, 0.76, { len: 2.4, seed: 2 }], ["signpost", 0.62, 0.7, {}],
      ["kiosk", 0.85, 0.76, { c: 0x4A6E8A, goods: [0xF4F0E4, 0xF4D35E, 0x9ADCFF, 0xF4F0E4] }],
      ["bike", 0.14, 0.74, {}], ["bike", 0.14, 0.8, {}],
      ["streetlamp", 0.1, 0.92, {}], ["streetlamp", 0.9, 0.92, {}],
      ["bollard", 0.35, 0.985, {}], ["bollard", 0.5, 0.985, {}], ["bollard", 0.65, 0.985, {}]
    ],
    "諾文舊站": [
      ["rails", 0.5, 0.0, { w: 11.2 }], ["tram", 0.38, 0.0, { len: 5, c: 0x6A5A48 }],
      ["platform", 0.5, 0.2, { w: 10.6, d: 1.4 }],
      ["clock", 0.8, 0.0, {}],
      ["stonelamp", 0.15, 0.21, { dy: 0.4 }], ["stonelamp", 0.9, 0.21, { dy: 0.4 }], ["luggage", 0.3, 0.2, { dy: 0.4, c: 0x5A4632 }],
      ["bench2", 0.42, 0.42, { c: 0x5A4632 }], ["bench2", 0.68, 0.42, { c: 0x5A4632 }],
      ["crates", 0.12, 0.78, {}], ["boxes", 0.22, 0.82, {}], ["barrel", 0.86, 0.68, { c: 0x6A5A48 }], ["barrel", 0.9, 0.74, {}],
      ["bush", 0.04, 0.5, {}], ["bush", 0.96, 0.56, {}], ["flowers", 0.6, 0.8, {}], ["flowers", 0.22, 0.6, {}],
      ["reeds", 0.5, 0.95, { seed: 4 }], ["tree", 0.92, 0.9, { seed: 11 }],
      ["sign", 0.75, 0.85, { c: 0x5A4632 }], ["lantpost", 0.35, 0.9, { c: 0xC8803A }]
    ],
    "佩洛・表演廣場": [
      ["stage", 0.5, 0.13, { w: 7.0, d: 2.4 }], ["amp", 0.25, 0.1, { dy: 0.4 }], ["amp", 0.75, 0.1, { dy: 0.4 }], ["drums", 0.5, 0.08, { dy: 0.4 }], ["lights", 0.5, 0.0, {}],
      ["neon", 0.08, 0.1, { c: 0xFF5AA8 }], ["neon", 0.92, 0.1, { c: 0x5AE8FF }],
      ["bench2", 0.32, 0.5, {}], ["bench2", 0.5, 0.5, {}], ["bench2", 0.68, 0.5, {}],
      ["bench2", 0.32, 0.66, {}], ["bench2", 0.5, 0.66, {}], ["bench2", 0.68, 0.66, {}],
      ["graffiti", 0.0, 0.45, { rot: 90, seed: 2 }], ["vending", 0.95, 0.45, { rot: -90 }],
      ["cart", 0.86, 0.84, { c: 0xE07AB0, seed: 5 }], ["trash", 0.95, 0.62, {}], ["cone", 0.2, 0.86, {}],
      ["streetlamp", 0.06, 0.88, {}], ["streetlamp", 0.94, 0.95, {}], ["manhole", 0.45, 0.86, {}]
    ],
    "維塔・草藥市集": [
      ["stall", 0.25, 0.12, { c: 0x5E8A58 }], ["stall", 0.75, 0.12, { c: 0xC0603F }], ["herbs", 0.5, 0.02, {}],
      ["dryplant", 0.06, 0.04, {}], ["dryplant", 0.94, 0.04, {}],
      ["lanterns", 0.5, 0.33, { n: 16, y: 2.8, c: 0xFFB04A }],
      ["path", 0.5, 0.66, { w: 1.4, d: 6.4, c: 0xC8B898 }],
      ["flowerbed", 0.3, 0.48, { w: 2.2, d: 1.2, seed: 2, fl: [0x9A7AC8, 0x6A9A58, 0xC8A8E8, 0x8AB860] }],
      ["flowerbed", 0.7, 0.48, { w: 2.2, d: 1.2, seed: 5, fl: [0xF4D35E, 0x6A9A58, 0xF0A04A, 0x8AB860] }],
      ["well", 0.12, 0.62, {}], ["bench2", 0.72, 0.64, { c: WOOD }],
      ["tree", 0.9, 0.7, { seed: 9 }],
      ["planter", 0.32, 0.82, { len: 1.6, seed: 3, fl: [0x9A7AC8, 0xC8A8E8] }], ["planter", 0.68, 0.84, { len: 1.6, seed: 6, fl: [0xF4D35E, 0xFFFFFF] }],
      ["barrel", 0.06, 0.84, { c: 0x8A6A4A }], ["barrel", 0.1, 0.9, { c: 0x6A5A48 }],
      ["kiosk", 0.88, 0.9, { c: 0x5E8A58, goods: [0x6A9A58, 0x9A7AC8, 0xC8A050, 0x8AB860] }],
      ["hedge", 0.02, 0.32, { rot: 90, len: 2.6 }], ["hedge", 0.98, 0.4, { rot: 90, len: 2.6 }],
      ["birds", 0.42, 0.62, { n: 3, seed: 2 }], ["signpost", 0.5, 0.97, {}]
    ]
  };
  for (const id in L) {
    const e = N.interiors[id]; if (!e) continue;
    const F = (e.floors || [e])[0];
    F.items = L[id];
  }
})();
