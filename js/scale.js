/* 諾文小鎮：比例預覽（試做中）
 * localStorage "novum-scale" = A／B／C 切換小鎮的比例，沒設就是原本的樣子。
 *   person：小鎮上居民放大幾倍　aw／nw：大道、一般街寬（單位）　tree：行道樹放大幾倍
 *   outTree／outLamp：廣場、公園的樹和路燈（房間平台）放大幾倍　lamp：人行道路燈高度（格，0.2 公尺）
 *   lakeK：地下湖洞口放大幾倍　door：歐式大門頂（格，0.1 公尺；其他風格少 3 格） */
(function () {
  "use strict";
  const N = window.NOVUM = window.NOVUM || {};
  const P = {
    "": { person: 1, aw: 9.5, nw: 6.5, tree: 1, outTree: 2.6, outLamp: 1.6, lamp: 22, lakeK: 1.5, door: 25 },
    A: { person: 1, aw: 9.5, nw: 6.5, tree: 1.5, outTree: 4.2, outLamp: 1.75, lamp: 18, lakeK: 1.0, door: 25 },
    B: { person: 1.3, aw: 6.5, nw: 5.0, tree: 1.3, outTree: 3.6, outLamp: 1.9, lamp: 20, lakeK: 1.2, door: 28 },
    C: { person: 1.2, aw: 7.0, nw: 6.0, tree: 1.4, outTree: 4.0, outLamp: 1.85, lamp: 19, lakeK: 1.1, door: 28 },
    // T：只調距離，物件大小不動。大道 10 公尺、一般街 8 公尺；室內房間長寬 ×0.8（家具照比例往內收）
    T: { person: 1, aw: 6.25, nw: 5.0, tree: 1, outTree: 2.6, outLamp: 1.6, lamp: 22, lakeK: 1.5, door: 25, room: 0.8 }
  };
  let k = ""; try { k = (localStorage.getItem("novum-scale") || "").toUpperCase(); } catch (e) { }
  N.SC = Object.assign({ key: P[k] ? k : "" }, P[k] || P[""]);
  // 家具整體大小：localStorage "novum-furn"（例如 1.2），地板類（地毯、小路、水面、平台、鐘塔）不跟著變
  let f = 1; try { f = parseFloat(localStorage.getItem("novum-furn")) || 1; } catch (e) { }
  N.SC.furn = Math.max(0.6, Math.min(1.6, f));
  // 廣場、公園（戶外地點）裡的長椅長度（公尺）、噴水池、鐘塔放大幾倍：localStorage "novum-plaza" = "b=2,f=1.5,t=1.3"
  N.SC.plaza = { b: 0, f: 1, t: 1 };
  try { (localStorage.getItem("novum-plaza") || "").split(",").forEach(kv => { const [a, v] = kv.split("="); if (a in N.SC.plaza && parseFloat(v)) N.SC.plaza[a] = parseFloat(v); }); } catch (e) { }
  N.SC.noFurnK = /^(rug|path|water|platform|rails|clocktower|dock|ritual|stairs)$/;
})();
