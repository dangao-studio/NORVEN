# 諾文小鎮：交接說明（給接手的 AI）

這是一個手機優先的「小鎮觀察」網頁 App（PWA）。世界觀與 16 位角色是使用者的原創設定（時間融合時代 × 蓋亞聯邦，小鎮「諾文」）。使用者想要的感覺是：**他們在一個地方好好活著**，玩家主要是觀察，偶爾互動。

目前版本：v3.46.0

---

## 一、技術架構

- 純原生 JavaScript，**沒有建置步驟、沒有框架、沒有 npm 套件**。直接用瀏覽器開啟即可。
- 所有檔案掛在全域命名空間 `window.NOVUM`（程式裡簡寫成 `N`）。
- 3D 用 three.js r128，放在 `vendor/three.min.js`，第一次切到 3D 時才載入；裝置不支援 WebGL 時自動退回 2D 街區圖。
- 存檔在 `localStorage`，鍵名 `novum-town`。有兩個存檔槽：`real`（跟現實時間同步）與 `preview`（小鎮時間，可快轉）。
- `sw.js` 是 Service Worker，負責離線快取。**每次改檔都要把裡面的快取名稱版本號加一**（例如 `novum-town-v2.4.1` → `v2.4.2`），並且同步改 `js/app.js` 開頭的 `VERSION`。新增檔案時也要加進 `sw.js` 的檔案清單和 `index.html` 的 `<script>`。

### 本機測試
```
cd novum-town
python3 -m http.server 8765
# 用瀏覽器開 http://localhost:8765
node tools/validate.js .      # 檢查行程、地點、事件能不能觸發、禁用符號
```
手機版面以 390×844 為準，所有按鈕至少 44px 高。

---

## 二、檔案地圖

### 程式（js/）
| 檔案 | 內容 |
|---|---|
| `app.js` | 主程式：時間、存檔、畫面切換、觀察、相遇對話、互動、關係、聚會、節日、需求（餓／累／無聊）、日記、日報、通知、放著看模式、音樂按鈕、設定 |
| `engine.js` | 行程解析（`resolve`）、事件挑選、角色之間的閒聊與鬥嘴 |
| `town3d.js` | 3D 小鎮（建築、街道、日夜、天氣、走路的人、泡泡、貓／貓頭鷹／鴿子／路人、自動導演鏡頭）＋房間平面圖的等角 3D 視圖 `N.room3d`（家具 `furn()`、座位、分樓層） |
| `voxroom.js` | 房間的體素建模：每個房間用 0.1 公尺的小方塊堆出來（`InstancedMesh`），每顆方塊依鄰居多寡算角落陰影。家具外觀在 `vfurn()`；座位位置仍由 `town3d.js` 的 `furn()` 提供。房間配色、`dark`（只靠蠟燭）、`outdoor`（戶外地面）寫在 `data/interiors.js` 的 `theme` |
| `voxtown.js` | 體素小鎮：每個地點依類型（house、shop、tall、school、street、tower、park…）用 0.125 的方塊蓋出建築和院子（`design()`），地標細節在 `landmark()`，街區人行道在 `block()`，空格的小花園／背景小屋在 `filler()`。網格用貪婪合併、不畫朝下的面；窗戶玻璃和燈另外做成夜裡會發光的網格（用 town3d 的 `winMat`、`lampMat`）。town3d 的 `buildLot()` 會把舊幾何換成這裡的網格 |
| （小鎮街景・舊） | 小鎮改回平滑低多邊形的「微縮模型」風格（不再體素化）。`buildStreets()` 負責：每個街區四周的人行道（行道樹、路燈、垃圾桶、消防栓只放在人行道上）、各地點兩側的背景窄樓、門口生活小物（依店／家／學校不同）、地標細節（偵探社放大鏡、Hale’s 冒煙煙囪、甜點店甜甜圈…）、時間融合物（老爺車、紀元裂縫、蒸汽管線與齒輪）、路口斑馬線與紅綠燈、寬馬路邊停的車。馬路中線是居民走路的路線，不要在上面放東西 |
| `picto.js` | 角色的 3D 人形：像標誌那種站著的圓潤人形，身體用角色代表色，頭是頭像圖示（Sprite） |
| `life.js` | 生活層：每半小時（小鎮時間）跑一步，離線回來時補算。包含每日焦點、八卦傳播、物品流轉、蝴蝶效應（`chains` 排程後續）、紀元層異常、地點記憶、無聲互動。資料存在 `slot().life`；對外 `N.life.sync / onAction / placeHTML / gossipHTML / itemsHTML …`。v2.6 加上自主性：自主聚會、互相約人（`plansAt` 會覆蓋行程）、小圈子（群組 id 為 `circle:<id>`）、關係里程碑（`relChanged`，由 app 的 `setRel` 通知）、固定配對自己告白、進展速度 `store.pace` |
| `lofi.js` | 即時合成的 lofi 背景音樂（WebAudio，不用音檔） |
| `wishes.js` | 居民的小心願與心情（`N.mood`）：每天幾個人冒出 💭 找玩家商量小事，玩家的回應變成他當天的心情、日記、好感與回禮；也算每個人此刻的心情（居民清單、觀察、3D 卡片顯示）。存在 `slot().wish` |

### 資料（data/）
| 檔案 | 內容 |
|---|---|
| `characters.js` | 16 位角色：`id`、`full`、`color`（代表色）、`role`、`traits`、`relations`；最後有 `NOVUM.avatars`（頭像檔名對照） |
| `schedules.js` | 每個人一週的行程，格式寫在檔案開頭的註解 |
| `locations.js` | 區域與地點 |
| `interiors.js` | 每個地點的室內家具（位置是房間寬深的 0～1 比例）；可以分樓層 `{ floors: [{ name, match, items }] }` |
| `floorplans.js` | 2D 平面圖 |
| `events-*.js` | 相遇事件（共約 470 則）。`lines` 是 `[說話的人, 台詞]`，`"＊"` 代表旁白 |
| `voices.js`、`voices-b.js` | 每個角色的說話方式、口頭禪、怎麼稱呼別人（`NOVUM.nick`）、兩兩鬥嘴（`NOVUM.banter`） |
| `phone.js`、`phone-voices.js` | 偷看手機的群組與私訊 |
| `relations.js` | 起始好感、年齡組、關係階段 |
| `festivals.js` | 節日、聚會、出遊 |
| `diary.js` | 睡前一行日記的句型 |
| `wishes.js` | 每個人的小心願（找玩家說的話、2～3 個回應、回應後的心情／日記／好感／回禮），格式寫在檔案開頭 |

### 其他
- `icons/avatars/av01～av16.webp`：16 張頭像（使用者自己畫的）。
- `tools/validate.js`：資料檢查。
- `README.txt`：給使用者看的玩法說明（改功能時順便更新）。

---

- 房間背景隨時間變化：`roomLight()` 依夜晚程度把背景從白天的暖米色漸變到夜裡的深黑。

- 方塊小人：`js/blocky.js` 讀 `data/skins.js` 列出的麥塊 64×64 skin（`icons/skins/skNN.png`，編號跟頭像 avNN 相同，`slim` 表示細手臂），介面跟 `N.picto` 一樣。沒有 skin 的角色自動用圖示人形。新增 skin 時：放檔案、在 skins.js 加一行、把檔案加進 sw.js 的 FILES。

## 三、內容規則（很重要，請一定遵守）

1. 介面與所有文字一律**繁體中文**。
2. **絕對不要使用破折號**（U+2014 長破折號、U+2013 短破折號都不要），`validate.js` 會檢查。
3. 每個角色說話要**有鮮明的個人語氣**，不要大家講話都一樣。修改或新增台詞前，先看 `voices.js`／`voices-b.js` 裡那個角色的設定。
4. 角色有**自己的意志和生活**，不會無條件喜歡玩家或某個人；不要寫成中二台詞、口號式金句或誇張的告白。
5. 年齡規則：
   - 高中生**玫君 × 何禹瀧**是「拌嘴搭檔」，只能有清淡、純純的互動。
   - 國中生**黑子、櫻子、星星**完全沒有戀愛線。
6. 固定配對（`data/relations.js` 的 `NOVUM.cpPairs`）：史威特×沏萊爾、佐代×禮、玫君×何禹瀧、白×海爾，互相告白一定成功。使用者希望大家關係「只往好的方向走」，不要做關係變壞、冷戰。
7. 幾個固定設定：
   - 史威特：政治世家的長女，樂觀但保有優雅，和沏萊爾是青梅竹馬。
   - 玫君：冷淡、不太耐煩。
   - 何禹瀧：毒舌又輕浮，老是跟玫君拌嘴。
8. 畫面上**不要放給開發者看的註解或「暫定」字樣**。
9. 建築與房間是體素（方塊）風格。人物之後會改成使用者自己畫的 Minecraft 標準皮膚（64×64 PNG）做的方塊小人；在那之前維持「標誌人形＋代表色＋頭像圖示」。使用者明確不要換裝系統。

---

## 四、程式慣例

- 用 `$("#id")` 取元素；`esc()` 處理要放進 HTML 的文字。
- 點擊事件集中在 `app.js` 底部的 `document.addEventListener("click", …)`，用 `data-*` 屬性分派。
- 抽屜面板：`openSheet()`／`closeSheet()`，內容寫進 `#sheetBody`。
- 存檔：改 `store` 之後呼叫 `save()`；目前存檔槽是 `slot()`。
- 時間：`clockNow()` 取得小鎮時間；`currentWhere(clock)` 得到每個人此刻在哪、在做什麼。
- 3D 對外介面：`N.town3d = { mount, update, say, focus, flyLoc, setDirector, … }`、`N.room3d = { mount, update, stop }`。
- 房間家具：`town3d.js` 裡的 `furn(type, o, g)`，每種家具會回傳座位點 `{ x, z, pose: "sit"|"lie"|"stand", tag, y, face }`。`face` 是坐的人面向的角度（家具自己的座標），椅子用 `chair(g, x, z, 面向x, 面向z, 顏色)`。

---

## 五、可以接著做的功能（使用者還沒決定，先跟他確認要做哪個）

（v2.5 已經加入：離線補算、蝴蝶效應、八卦、物品流轉、紀元層異常、地點記憶、無聲互動與每日焦點）
1. **留言給他們**：在某人房間留紙條，他會在下一次對話或當天日記裡回應。（最推薦）
2. **季節與天氣的生活感**：下雪會積雪、冬天多圍巾、節日房間裡出現裝飾。
3. **房間會慢慢變**：依日常留下痕跡（玫君房間多鼓譜、禮的書越堆越高）。
4. **一週回顧卡**：每週日整理誰最常在一起、發生了什麼，可以存成圖片。
5. **照相模式**：在 3D 小鎮或房間按一下存下畫面，附上時間地點，放進相簿。
6. **偵探社的案子**：史威特偵探社偶爾接委託，幾天內不同角色去不同地點查線索，最後在黑板前結案。

### 已知的小問題
- 史威特偵探社 1 樓的沙發背對鏡頭，坐在上面只看得到頭像（可以在 `interiors.js` 把它轉向）。

---

## 六、交付前請檢查

1. `node tools/validate.js .` 沒有警告。
2. 瀏覽器主控台沒有錯誤；3D 小鎮、房間平面圖、2D 街區圖都能正常顯示。
3. `sw.js` 版本號與 `app.js` 的 `VERSION` 都更新了。
4. 新檔案有加進 `index.html` 與 `sw.js`。
5. 交回完整的資料夾（或 zip），讓使用者可以直接拖進 Netlify Drop 部署。

## v3.6.0 操控居民
- 觀察頁「🎮 操控」或 3D 小鎮人物卡「🎮 操控」進入全螢幕房間（app.js ctlStart / ctlEnter / ctlEnd，#ctl）。
- 點地板走過去、點家具（附近有座位）出圓環選單、點別人出互動圓環（N.actions＋戀愛線），對話在下方對話框一句一句看。
- WASD／方向鍵、手機左下搖桿直接走（town3d ctlStep，用房間 occupancy 擋家具）。
- 「出門」選地點：用 s.assign[id]（ctl:true）讓小鎮知道他在哪；結束操控就刪掉指派回到行程；睡覺時間到自動結束。
- town3d：N.room3d.control(id, hooks)、ctlGo、ctlUseSpot、ctlMove、ctlApproach；鏡頭跟著操控的人並放大。

## v3.7.0 高畫質城市（電腦版）
- js/voxcity.js：10 公分一格的城市建築。每層樓一種風格（E 歐式、C 中式、J 日式、Y 賽博龐克），上層換風格時往後縮一格、加支架或鐵皮雨遮（加蓋感）。每棟蓋在共用的稀疏格子裡，合併同色面成網格（牆內側面不畫、瓦片一排一色）。
- 區域主風格：POOL（central0 歐、central1 日歐、academy 歐中、oldtown 中日、outer 賽博混搭）；指定地點外觀在 SPEC；styleOf(l) 給外觀，室內也照它配色。
- town3d：BLOCK 改成 3×3 棋盤（學院北、舊城西靠河、外城東、住宅南，中央街區有鐘塔廣場），roads 多一條 z=52.5，不再有火車。
- 畫質：localStorage「novum-quality」auto/high/low（設定裡「3D 畫質」）。auto＝滑鼠操作＋螢幕寬 ≥1000 用高畫質；一般畫質維持 voxtown.js。
- 高畫質後製 makePost：HalfFloat 渲染目標 → 亮部柔和收住（防過曝）＋移軸景深；小鎮的霧跟著鏡頭距離蓋住城市外圍。
- 室內：styleTheme(id, 樓層) 照外觀風格換牆、護牆板、窗框、窗戶造型、主燈（歐式燭台／碗型、中式紅燈籠、日式紙燈籠／吸頂、賽博工業風／燈泡串）。
- 放燈原則（roomLight）：光量＝面積×0.05×(1−0.35×牆亮度)，主燈七成、小燈三成；主燈 0.3+0.7×夜、小燈 0.55+0.45×夜；燈色偏橘；陰暗房間不開主燈。
- 試做頁：proto.html（街景＋甜點店室內燈光）、proto.html?scene=mix（風格交錯疊加）。

## v3.7.3 圓形城鎮＋假山＋光影
- GRID 只保留 hypot(colX,rowZ) ≤ RC(84) 的街區，城鎮是圓的；地面也是圓
- 鏡頭目標限制在 RC·0.82 內，HQ 最遠 105；Q/E 旋轉、R/F 俯仰、右鍵/Shift/Alt 拖曳旋轉
- voxCity.mountains：RC+34 到 RC+120 的環形假山（草→岩→雪），自訂 fog 只吃 62%，遠處看得到稜線；城外一圈樹
- HQ：太陽與陰影跟著鏡頭走（每 12 格），日照 ×1.18、環境光 ×0.78；夜晚 14 盞彩色點光源照亮附近路燈的牆面
- HQ 霧：near = dist·0.7+22，far = near+125

## v3.7.1 城市擴散
- GRID（town3d）：11×9 格的棋盤，橢圓形範圍內都有街區。正中間一整格是鐘塔廣場（voxCity.clockTower＋石板廣場＋樹、長椅、花圃）；廣場旁的十字大道寬 7，其他巷道 4.5。
- 九個有地點的街區分散在 LOC 指定的格子；其他格子：靠近中心的是細緻的裝飾街區（voxCity.filler），外圍是 40 公分一格的簡化街區（voxCity.farBlock），再外面是霧。
- sideX／roads 改用 GRID.sideOf、GRID.zr；鐘塔廣場的位置和旁邊的路特別處理（isPlaza）。
- 大道的中線、斑馬線、紅綠燈、停的車、鎮民散步路線都照 GRID 算。

## v3.8.0 裝飾街區、夜市、地下湖
- voxcity.js `block(T, { key, seed, lite })`：裝飾街區（HQ 的 near／far 格子都用它；一般畫質仍是 voxTown 小屋＋farBlock）。四排房子（南北各 22.4 公尺、東西夾在中間），全部正面朝外，中間 6.4×17.6 公尺中庭（`courtyard`）。房子是樣板 `template(pool, 寬, 款式, lite)`：同一套 `building()` 蓋好後存成陣列，`merger()` 旋轉後合併成每個街區三個網格（法線、顏色用 8 位元）。寬度從 `WIDTHS`（4.8～9.6 公尺）切。
- `LITE`：遠處用，牆面花紋變平、瓦片不分排、不加凸出的小東西、不投影子。
- `sideBack()`（每層都跑）：側窗（深度每 2.4 公尺一扇）、背面窗、後門；非 LITE 再加排水管、冷氣、晾衣竿（中日）、陽台（歐）、鐵梯與管線（賽博）。`roof()` 在山牆加小窗，閣樓內部標成 inside，屋瓦內側不畫；meshBox 不畫貼地的底面。
- 夜市：`town3d nightStreet(l)` 算出旁邊大道的位置；`voxCity.marketStreet(T, { len, width, seed })` 兩排攤子＋燈籠串，轉 90 度擺到大道上。lots["諾文夜市"] 的 x、z 是街上中點（居民站在街上），原本的格子用 voxCity.lot（HQ）／voxTown street（一般）蓋一排小吃店，SPEC 有「諾文夜市」。
- 地下湖：`voxCity.lakeGate(T)`（兩種畫質都用）。v3.26.1 起搬到城邊（`GRID.lakeCell`），居民走進隧道後隱藏，見版本紀錄 v3.26.1。房間尺寸在 interiors-extra.js（18×14），湖面和碼頭（`dock` 支援 `l` 長度）在 interiors.js。
- 效能參考（HQ 全城）：約 450 萬三角形、幾何資料約 260 MB（原本約 310 萬、250 MB）。
- town3d_debug() 多回傳 cam，方便截圖測試。

## v3.9.0 戶外平台＝小鎮模型、在小鎮上操控
- 戶外地點（interiors 有 outdoor 且不是 dark）＝「平台」。town3d `platModel(id)` 用 voxRoom.build（`{ noMesh: true }`，回傳 grid）蓋出跟房間一樣的擺設，再用 `voxCity.fromVoxels` 分 6.4 公尺一塊轉成合併網格；`placePlat(id, x, z, rot)` 擺進小鎮（高 0.16、縮 1/1.6），座位 `spots`、擋路 `occ`、`tw()`／`local()` 座標轉換都掛在 lots[id].plat。
- 尺寸在 interiors-extra.js：一般 11.2×11.2；鐘塔廣場 22.4×33.6（`noGen` 不自動補植物，大鐘塔是 voxroom `clocktower` 的 `big`）；夜市 13×7（沿大道轉 −90°）。地下湖仍是房間（18×14），小鎮上是 lakeGate。
- buildPlaza 改放廣場平台；buildStreets 的廣場樹、長椅只在沒有平台資料時才放。update() 讓平台上的人照 `sit` 座位坐。
- 小鎮操控（town3d 最後一段，對外 `N.town3d.ctl`）：`walkGrid()` 0.35 單位一格（城外、裝飾街區、建築格子、平台家具擋路），`wPath` A*（二元堆積）＋拉直；`tControl(id, hooks, { loc, at })`、`ctlGo`、`ctlMove`、`ctlUseSpot`、`ctlApproach`、`doorPos`、`isOutdoor`。`tFrame` 處理搖桿移動、走進平台換地點（hooks.onLoc）、走到門口／湖口（hooks.onDoor）。操控中地名牌隱藏，鏡頭拉近、俯角 0.42。
- app.js：`CT()` 依 `ctl.mode`（"town"／"room"）選用 town3d.ctl 或 room3d；`ctlEnter(loc, opt)` 戶外或 `opt.street` 走 `ctlTown()`（把小鎮 canvas 掛到操控畫面）；出門面板多「走到街上」（data-ctl="street"）；ctlTick 在小鎮模式時更新 town3d。
- marketStreet（v3.8 的沿街攤子）已不用，留著備用。
- v3.9.1：戶外地點在 interiors-extra.js 都設 `noGen: true, add: []`（不自動補東西），擺設全寫在 interiors.js（表演廣場、草藥市集在 interiors-extra.js）。voxroom `draw()` 支援 `o.k` 整件縮放；戶外沒寫 k 時用 `OUTK` 預設（樹 2.6、路燈 1.6、噴水池 2、石燈 1.3、井 1.4、灌木 1.5、花 1.3、書報攤 1.25、攤子 1.4、石頭 1.4、盆栽 1.4）。furn() 的 stall 站位跟著 k。

## v3.10.0 小配件、招牌、夜景
- voxcity.js `extras()`（building() 蓋完樓層和屋頂後呼叫，LITE 不跑）：正面每層在窗與窗之間隨機放冷氣／通風口／電錶箱／小點燈；賽博樓層的霓虹圖示；直式燈箱（中日賽博 55%、歐式 22%）；歐式鐵架吊牌；屋頂天線＋航空燈（`F_BLINK`，第四組材質 `blink`，`voxCity.tick(t)` 讓它閃）、水塔、碟形天線、屋頂看板。圖示在 `ICONS`（7×7）。
- `Box.tint`：building() 期間開，F_WIN 的格子依 1.6 公尺見方＋樓層的雜湊換成暖／冷／粉／不亮。
- town3d `buildOverheads()`（HQ）：路口兩側、門前小路的電線（LineSegments）＋燈籠／燈泡（InstancedMesh，`OVH.lanMat` 隨夜晚調亮）＋小旗子；窄路的空橋 `voxCity.skywalk`。兩端只掛在有房子的地方（平台、空地不掛）。
- makePost 加光暈（亮部抽出→半解析度兩輪模糊→加回），`bloom` 由 town3d 依夜晚設定；房間 bloom=0。名牌、泡泡 sprite 放 layer 1，在後製之後另外畫（背景要暫時設 null，否則 three 會清畫面）；點擊的 Raycaster 要 `layers.enableAll()`。
- 高畫質全城約 480 萬三角形、幾何約 290 MB。
- v3.10.1：bloom＝夜晚×0.42、門檻 0.88，白天 0；地上光圈 buildLampPools 2.4 單位內只放一個、HQ 透明度 0.5；夜晚點光源 0.9。extras() 加鷹架（r(16) < 0.08）與跑馬燈（`F_TICK` 第五組材質 `tick`，shader 依世界座標切點陣、`uTime` 由 voxCity.tick 推進）。材質群組編碼改成 grp×2^24（0～4）＋occ×2^27。
- v3.10.2：storey() 的 Y 風格：窗改成 6×7 一扇扇（交給 Box.tint 上色）；每層 `board()` 掛 1～2 塊招牌、店面上方一塊、直立燈箱用 `signCol()`（SIGNC 12 組底色＋字色）。拿掉每層頂的粉／青燈條；SIDEWIN.Y 改成小窗；farBlock 的粉紅燈條拿掉。
- v3.10.3：Y 風格招牌（storey）改成「招牌欄＋散落＋刀旗」，board() 多 `dz`（凸出深度，有支架）。voxroom `PROP`／`prop()`：戶外掛半空的東西自動加柱子（string）或背板＋腳（wall）。platModel 算 `stand`（沒被占的格子，間隔 0.75 公尺），update() 沒座位的人站那裡。夜市：interiors-extra `noFloor`（小鎮上濾掉 y<0 的地板）、尺寸 13×8.6；nightStreet() 依兩側實際邊界（地點街區人行道 1.2、裝飾街區 0.3）算中心和寬。

## v3.11.0 魔導科技、彩色夜景
- makePost 多 `grade`（夜晚調色：飽和×1.45、對比、冷暖分離、暗角），town3d 依 nightFactor 設；HQ 夜晚 hemi 改深藍紫、sky 0x140E2A；nightLights 22 盞、2.6～4.4 高、顏色飽和化（低飽和的換成洋紅／青／橘／紫），強度 1.25；地上光圈 HQ 0.22。
- voxcity 新材質群組：`holo`（F_HOLO，加法混色半透明＋掃描線）、`flow`（F_FLOW，沿世界座標的光脈衝）；群組編碼 0～6。extras()：魔力管線（r(40)<0.4）、全息牆前圖示（含 Y 樓層 r(30)<0.45）、屋頂全息（平頂 r(35)<0.25）。Y 樓層 storey：heroF 那層一塊主招牌，其他招牌改小。
- voxtown.block `info.crystal`：i%4===0 的路燈換托架並回傳 crystals；town3d `buildCrystals()`／`crystalFrame()`（InstancedMesh 八面體，CRYC 依區域上色）。buildOverheads 每 5 條電線 1 條魔力線（OVH.manaMat）。
- 天空：`buildSky()`（HQ）九座 `voxCity.island()`、`SKYO.relic` 巨劍（剪影＋EdgesGeometry 發光邊＋兩個符文環），`skyFrame()` 每幀；星星 1400 顆有顏色、半數在銀河帶。camera far 1200；HQ 俯仰上限 1.5，>1.25 時視線往上抬（placeCamera）。
- HQ 全城約 490 萬三角形。
- v3.11.1：grade 飽和 1+0.2×grade、點光源飽和×0.8。template() 依 hk 分矮／中（<0.3，4～5 層）／大樓（<0.08 且寬≥64，7～10 層）；extras() n≥6 加轉角直立大招牌；屋頂看板支架往下接到實體；屋頂全息加框、牆前全息加支撐臂。

## v3.12.0
- voxcity courtyard()：草地＋十字路＋中央噴水池＋四角（樹／櫻花／花圃／灌木長椅），網格墊高 0.12 公尺（不然被 town3d 的街區地坪蓋住）。extras()：爬藤 r(60)<0.3、窗台盆栽 r(63)<0.45、屋頂花園（平頂 r(67)<0.4）。
- town3d `buildMagic()`（HQ，在 buildSky 後）：法陣（canvas 畫的符文圈，加法混色平面）、全息螢幕（canvas 面板），`magicFrame()` 由 skyFrame 呼叫；星座 LineSegments＋Points 在天球半徑 590，依夜晚淡入。town3d_debug() 多回傳 GRID。
- v3.12.1：buildMagic 只留廣場法陣。extras() 爬藤：r(60)<0.88，每棟 2～5 片（face 正 40%／側 35%／背 25%，三成由簷往下垂），主莖蜿蜒＋左右葉片，葉色以 4 格區塊取兩色（減少網格）。HQ 全城約 590 萬三角形、載入較久。
- v3.12.2：爬藤 r(60)<0.7、1～2 片、寬 10～26 格、密度 0.68 起、高度 0.6～2.4 層。
- v3.12.3：爬藤 q0／q1 固定左右側牆，q2（四成）正面或背面；側牆高度 Ht×0.45～0.9；出現率 92%（雜湊改用 sd>>3 與寬、層數）。
- v3.12.4：nightLights 改成 lampClusters()（同色相 8 分、6.5 單位內合併，顏色依位置固定）＋ nightLightsFrame()（每 0.4 秒依距離／群大小挑、間隔 5 單位，淡入淡出 2.5/s）；HQ 霧固定 80～215。

## v3.13.0 手機城市（quality "mobile"）
- town3d `MQ()`；`HQ()` 對 high 和 mobile 都是 true（走 voxCity 那條路），MQ 再減量：GRID 只蓋 r≤0.5 的裝飾格、裝飾街區全用 lite（但有中庭 `yard`）、地點兩旁陪襯樓 lite（lot info.lite）、山 `mountains(…, coarse)` 4.8 公尺一格、點光源 6 盞（距離 14）、makePost amount 0（跳過景深迴圈）且 bloom 0、pixelRatio ≤1.25、陰影貼圖 1024、浮島 4 座、霧 55～150、鏡頭最遠 75。auto：滑鼠＋大螢幕→high，其他→mobile。
- 手機城市約 220 萬三角形、幾何約 160 MB（電腦高畫質約 590 萬、350 MB）。
- v3.13.1：app.js `isPhone()`（非滑鼠或螢幕 <1000）：use3d() false、canTown() false、隱藏 3D/街區切換和畫質設定。town3d quality() auto 的非電腦→"low"（房間不用 HQ 後製）。

## v3.14.0 第一人稱
- town3d `FP`（on/yaw/pitch），`setFP()`（near 0.04、markCull、從門出來時面向巷口）、placeCamera FP 分支（眼高 0.94 單位）、bindInput FP 分支（pointer lock / 拖曳）、tFrame 移動方向用 FP.yaw、自己的 walker 隱藏、post amount 0、霧 28～118、`cullFrame()`（FP 時隱藏距離 >112 的 root 子物件）。`fpInteract()`／`tCtl.aim()`：準心射線對人；地面點附近的門（doorAt 1.4）／座位。tCtl.fp/isFP/interact/aim。tControl 的 opt.at 改成 doorOf+0.35 往外找能走的格子。
- app.js：ctl.kd 的 V（切換，ctl.fp 記住）、E（互動）；`ctlFPUI()` 準心＋提示（每 0.2 秒 aim）；`ctlFade()` 改成載入畫面（.ctl-load），then 後 650ms 淡出；ctlTown 掛好後若 ctl.fp 就恢復第一人稱。
- v3.14.1：town3d `WALK`=1.0 單位/秒，搬家路線 speed=clamp(total/40, WALK, 1.8×WALK)；TSPEED 1.1、TRUN 2.2（Shift，全域 shiftDown）；folk 0.8～1.25；房間 1.3；blocky update 依 o.speed 調步頻、步幅。
- v3.14.2：routeTo 改用 wPath 網格 A*（起點/終點走 doorOf±0.35，失敗退回 routeToOld）；render 時 ctl.mode==="town" 不呼叫 renderTown3d（單例 canvas 會被搬走）；ctlTick 戶外地點不 ctlFade；ctlTown 已有 canvas 直接更新 HUD；tCtl.setBusy 選單/對話開啟時 exitPointerLock、擋 fpInteract；FP 名牌 k=0.13+min(0.2,d×0.022)、泡泡 clamp(d×0.035,0.11,0.3)。
- v3.15.0：voxcity storey() 一樓結尾呼叫 frontage()（台階/腳踏墊/盆栽/A 字牌/販賣機/菜攤/腳踏車，樣板快取共用）；block(info.alley "w"|"e") 該排在 c=72～104 格留 3.2m 空，alleyGate() 蓋門樓＋石板＋燈串；town3d alleyOf(c)（HQ 非手機的 near 街區，1/5 沒有）傳給 voxCity.block 與 voxTown.block（人行道巷口前不放東西），walkGrid 在 rect 之後 open() 中庭與巷子；voxTown.block 加 furn() 街道家具與路口石柱；buildEntrances()/entranceFrame()：門楣 CanvasTexture 木牌、壁燈、lampSpots 光圈，FP.aimDoor 由 tCtl.aim 設定。
- v3.15.1：voxtown mesh() 原本完全不畫朝下的面，改成只略過 y≤2 貼地的底面。
- v3.16.0：GRID 改 NC=6/NR=5，rb(x,z) 不規則輪廓（RB(θ) 疊波），kind 新增 open/harbor；coastAt(z)＝每排最西格往外 8 → 滑動最小值 → 高斯平滑 → 局部外凸；basin 挖掉 j=-1 最西格；coast 折線、seaAt、onRoad。buildCoast()：Batch（多方塊合成單一網格、noVox）蓋海/陸多邊形、路網（格子±3.6）、路緣、岸壁、步道、欄杆/繫船柱、路燈、港池、棧橋、防波堤燈塔、isle+archBridge（COAST.bridge/isle → groundAt 讓走路有高度）、浪花；coastFrame() 動畫；buildOutskirts() 田/樹/農舍。voxTown.park（park/plaza/garden）、voxTown.harbor（倉庫/貨櫃）。walkGrid 範圍改由格子算，海不能走、步道/橋/島能走。mountains() 第 5 參數 isSea 回傳 1＝海、0～1＝靠海變矮。clampTarget 改用 rb。
- v3.17.0：GRID 改成島：所有格子（含港池格）往外 8＋bump 的歐氏距離做 0.5 格陸地遮罩，挖港池、填內陸水窪，倒角距離場 coastDist，沿陸地格外框描封閉折線＋Chaikin×3 → GRID.coast（陸地在右手邊）。seaAt/coastDist 取代 coastAt。buildCoast：海＝大方塊挖洞、島＝岸線多邊形；spot(score, dir) 沿岸線找棧橋/防波堤/離島位置；railBridge()（COAST.railPiers 擋走路格、COAST.train 在 coastFrame 動畫）。buildOutskirts 不再呼叫。open/harbor 格子不放地坪 slab。
- v3.17.1：buildCoast 的欄杆/繫船柱/壓頂移到 railings()，在所有 features 擺好之後跑；用岸線頂點的斜接平移（off(i,d)）蓋相連的段。
- v3.17.2：buildLife 不再產生 life.folk；buildTraffic() 用 xr×zr 路口建路網（邊上每 1/10 取樣要 onRoad 且 coastDist≥3，排除 nightStreet 那段直向街），carsFrame() 移動（注意：原本就有 trafficFrame(tt) 是紅綠燈，別撞名）。大道車道偏移 1.4、窄街 0.55。停車 rnd 門檻 0.45→0.85。
- v3.18.0：GRID.AW=9.5/NW=6.5/SIDEW=2.05/ROADE=AW/2+0.1，onRoad/路網方塊/路緣/島遮罩都用 ROADE；GRID.walkway()。voxTown.block S=14、物件位置以 S 推算。walkGrid 另建 WG.ped（車道擋起來、只留 xr×zr 路口）＋WG.cost；wPath→wPath2(ped) 失敗退回全格；A* 改 Float64＋closed set（舊版 Float32＋重複出堆在 47 萬格上會跑滿 guard 失敗）。far 格子也蓋 voxTown 人行道。
- v3.19.0：town3d 房間區新增 RFP（透視鏡頭、roomFPWalls() 右牆/前牆含門/天花板、roomFPCam、roomFPAim、roomFPInteract）；placeRoomCam/roomFrame 依 RFP.on 換鏡頭；ctlStep 用 RFP.yaw；N.room3d 新增 fp/isFP/aim/interact/setBusy/_dbg。app：V/E 改用 CT()（town 或 room），ctl-top 加 👁 按鈕（data-ctl="fp"），updateRoom 掛上 control 後套 setBusy、ctl.fp 時開 room FP；ctlFPUI 在房間也顯示準心（ctl.mode 一開始是 undefined＝房間）。
- v3.19.1：SKY/SUNC/HEMIC 重寫，新增 GNDC（hemi 地面色）與 morningK/eveK；applySky 依 mk/ek 調 sun/hemi 強度；makePost 新增白天調色 uniform dSat/dCon/dHi/dSh（每幀在 townPost 依時間設定，房間的 post 維持 0）。
- v3.19.2：voxroom windows() 記錄 th._wins（公尺）；town3d windowSun(min,nf,allow)：RM.sun 放左後方窗外、投影子（radius 3、HQ 2048）、RM.lid 隱形擋光天花板（colorWrite:false、只投影）、RM.shafts 光柱（窗角沿光線投到地板的四面體、Additive）。roomLight 在有陽光時壓低 hemi 和主燈。
- v3.19.3：WALK=1.1、route 速度 WALK×(0.94～1.06)。app state3d 多給 ahead（12 分鐘內誰要換地方、幾分鐘後）和 rate（時間流速）；currentWhere(clock, peek) 的 peek 不清除到期指派。town3d update 依距離×1.3＋4 ÷ WALK 換算成遊戲分鐘，不夠就把那個人歸到下一個地點先走。
- v3.19.4：roomFPWalls 的門板標 RFP.door；roomFPAim 回傳 {kind:"exit"}；ctlStep 在 FP 往門走（z>D/2-0.5，或 1.5 內被擋住）呼叫 hooks.onExit；app CTL_HOOKS.onExit：canTown() 時 ctlFade→ctlEnter(loc,{street,at:doorPos})，否則 ctlOut()。
- v3.20.0：新檔 data/shops.js（N.money、items、shops、borrowBooks、giftPref、okLines/winLines/loseLines、moreActs{group together|small|game, go, need, gain}、loveMore{need, dating, adult}、dateSpots、loveSpecial{anniv, fest}），index.html 與 sw.js 都要列。app.js 新區塊「錢包、背包、商店、更多互動」：wal(id)（slot.wallet[id]={money,bag,pay,work}，pay 依 dayKeyOf 每天補 daily）、ctlShop/ctlBag/shopClick（ctl-panel 內 data-shopbuy/shopeat/shopact/bageat/baggive/giveto/datespot，ctlClick 先攔）、giveGift（prefTier love>dislike>like>neutral）、startGen(title,lines,cast,loc,delta,afterAct)（ctlTalkNext 結束時用 enc.afterAct 設 act）、doMore（moreActs/loveMore/anniv/festdate，doInteract 開頭轉過來）、moreWhy（null＝不顯示、字串＝原因）、dateWhy、annivInfo（r.since 遊戲日、r.anniv 已過的里程碑 "w"/"m{n}"，confess 成功時設 since）、festDateOf（r.fest＝dayKey+節日 id）、doDateSpot、moveSelf（操控中就 ctlFade 換房間）。ctlPersonRing → ringMenu(a,b,group,x,y) 分類子選單；ctlRing n>8 半徑 112。computeDelta 多一個 base 參數。ctl-top 新增 .ctl-shopbtn（shopAt(ctl.loc) 才顯示，手機只顯示圖示）與 🎒。除錯用 N._shopDbg。
- v3.20.1：town3d MM 小地圖：mmBase() 第一次開 FP 時畫底圖（2px/單位；陸地底色→每格 ROADE 外擴當街→街區依 kind 上色→seaAt 逐像素蓋海（coastDist 深淺）→isle、bridge），mmShow 把 .fp-minimap 掛在 host、unmount 時拿掉，mmFrame(dt) 在 frame 的 tFrame 後呼叫，每 0.1 秒依 FP.yaw 旋轉（rot=-π/2-atan2(fz,fx)），view 48／放大 110。房間第一人稱沒有小地圖。
- v3.20.2：閃爍修正：voxtown mesh()／voxcity emit() 朝上的面四邊外擴 0.02 格、側面若上方沒方塊則上緣下壓 0.02 格（蓋 T 字接縫、避免側面在地板接縫跟鄰格地板 z-fighting）；voxify 片段著色器用 fwidth(q) 依每像素格數淡出格線與每格明暗（m.extensions.derivatives）；makePost 的 rt 在 WebGL2 用 WebGLMultisampleRenderTarget samples 4；shadowCenter() 粗對齊 6 單位後投到光源座標對齊影子貼圖像素，FP 時中心在眼前 26 單位；near/far 格地坪、街區地坪頂 0.1→0.06，鐘塔廣場貼圖平面 0.1→0.06；FP camera.near 0.1。
- v3.21.0：lofi.js 加 SONGS（mel 兩段「位置:音名:長度」字串 → melP[段][32 格]，melOct、bars；前奏 4 小節、bar≥4 才有旋律、最後 4 小節無旋律、total-2 開始淡出、bar≥total 呼叫 next）、新音色 marimba/flute/bell/harp/strings、鼓 bossa/chug/shuffle、bed rain。播放模式 mode list|place：place 時 app 的 setTheme 才生效；list 用 order（shuffle 洗牌、第一次先放 SONGS）。API：tracks/playTrack/next/current/progress/mode/setMode/shuffle/restore/onChange。app.js：radioHTML() 放在 townTopHTML、updateRadio/updateRadioProgress（每秒）、openMusicSheet/renderMusicSheet（sheetState.type "music"）、musicClick；store.ui.musicMode/track/shuffle。
- v3.22.0：js/sfx.js → N.sfx.play(name)（tap/open/close/pop/ring/coin/cash/eat/ticket/gift/heart/gain/door/notify/win/lose/toggle）、setOn、setVolume；自己的 AudioContext。app.js：document click 對所有 button 播 tap；openSheet/closeSheet、nextLine/ctlTalkNext、finishEncounter（amt>0：戀愛類 heart、其他 gain）、ctlRing、ctlFade（door）、shopClick、giveGift 各自播；store.ui.sfx/sfxVol，設定頁 #sfxBtn、#sfxVol。index.html、sw.js 有加 js/sfx.js。
- v3.22.1：大道路口（AX×AZ）斑馬線條數 nS=floor((AH-0.45)/0.5)，跨全路寬；刪掉那四個路口的紅綠燈（traffic 陣列現在是空的，trafficFrame 不影響）；刪 rift(plaza.x-2.6, plaza.z-2.6)。debug 匯出多了 scene。
- v3.22.2：buildCoast 路面改用座標壓縮：各街區外擴 ROADE 的長方形 → xs/zs 切格 → cov 標記 → 每列合併輸出不重疊的 quad；路緣只在 cov 邊界，同線相連段合併後再 B.box。GRID.onRoad 沒改（同一個聯集）。
- v3.25.0：3D 小鎮拍照模式（新檔 `js/photo.js`，3D 那邊是 `N.town3d.photo`）。右上 📷 進入：介面全收（`body.photo-on`），底部面板分「時間／天氣／濾鏡／鏡頭」。時間與天氣只改 3D 畫面（`update()` 先經過 `photoState()` 換掉 min／weather，存檔、行程不動，離開就恢復）。濾鏡是另外一道後製（`photoTarget()` 把整個畫面先畫進 `PH.rt`，`photoPass()` 再套：原色、底片、黑白、懷舊、粉彩、電影，加上可調對焦位置的移軸微縮；開移軸時關掉原本高畫質那層移軸）。`makePost().render()` 多一個輸出目標參數。鏡頭：俯視到平視（polar 0.25～1.5）、焦距（fov 14～70），拍照模式可拉近到 2.5。「定格」讓居民、車、貓、雨、雲停住（frame 裡走路那段改用 `dtW`／`ttW`）。名牌、人數牌、提示、泡泡在拍照模式預設只在畫圖那一刻藏起來（`photoHide()`，畫完放回）。快門：`photo.capture(cb)` 在同一幀畫完後把畫布交出去（畫布沒開 preserveDrawingBuffer，只能同一幀讀），存成 PNG，預覽後可下載；手機有分享選單時多一個「存到相簿」。拍照模式下點畫面不會跳居民卡片。快捷鍵：空白鍵拍照、H 收起面板、Esc 離開。
- v3.24.0：手機也能看 3D 小鎮。app `want3d()`：手機看 `store.ui.town3dPhone`（預設 false＝街區圖），電腦看 `store.ui.town3d`；手機也顯示「3D 小鎮／街區圖」切換和 3D 畫質設定；`canTown()` 跟著 want3d（手機開了 3D 才能走到戶外操控）。town3d quality() auto 在手機仍是 "low"（簡化小鎮，約 73 萬三角形）；可在設定選「輕量城市」（mobile）。觸控鏡頭：clampTarget 在觸控且非操控時最近 16（原本 5，一捏就貼到路燈）；雙指一起上下滑調 polar（像地圖 App），左右滑平移。手機 HUD：`.t3d-phone` 的 ⛶ 全螢幕（body.t3d-full，換頁或切街區圖時拿掉）和 ⋯（`.t3d-tools.open` 才顯示其他按鈕）；`#t3dFollowChip`「鏡頭跟著○○ ✕」每 0.5 秒看 `N.town3d.isFollowing()`，✕ 呼叫新 API `N.town3d.unfollow()`。注意：手機 3D 小鎮框是 touch-action:none，在框上滑不會捲動頁面。
- v3.23.1：介面可讀性修正。操控畫面：樓層分頁、底部提示、搖桿改成自帶深色底（房間背景是米白色時原本白字看不見），提示會換行不再超出螢幕。觀察面板：不能操控時「操控」按鈕改成一般樣式並在下方說明原因（休息中／正在說話）；「關係」移到「偷看手機」旁邊補齊格子。設定：常用的（音樂、顏色、畫質、居民、好感）排前面；天氣、單雙週、模擬節日收進「🧪 模擬」摺疊區（`setOpen` 記住開合）；「清除小鎮時間的進度」移到「進度與備份」底部；iPhone 主畫面說明改成摺疊；開關類按鈕加 `.tog` 和右側開／關膠囊（`swHTML`）。節日橫幅改成上下兩行，節日名稱不再從中間斷開。
- v3.23.0：blocky.js update 改成分層（走路→待機→act 活動→talking 手勢→emote 一次性動作），最後 lerp 到目標角度；新 API ch.emote(name)（wave/nod/cheer/shrug/give/high/pat/hug/laugh/think/bow/surprise/clap）。town3d：roomTalkPos（以操控者或第一個說話者為中心圍圈、同一段對話快取 RM.talk）、roomWander（p.free 隨機走）、roomEmote；roomFrame 站立 yaw 用 destYaw 否則維持、update 傳 act=p.actTag；小鎮 townTalkPos／TALK 快取、ENC_TALK、SIT_RE 決定戶外坐不坐、stand 位置每 40 秒換；N.town3d.emote、N.room3d.emote。app：state3d 加 talking；lineEmote（EMO_SAY 台詞、EMO_NARR 旁白）在 nextLine 和 ctlTalk 第一句觸發；doMore/giveGift 有專屬動作；拿掉 ctlApproach 呼叫（改成對方走過來）。
- v3.26.0：居民的小心願與心情（新檔 `data/wishes.js`、`js/wishes.js`，index.html 與 sw.js 都有列）。`N.mood.pending(ck, where)`：依 dayKeyOf 每天抽 3～5 人，各在 9:00～18:30 之間某個半點冒出一個心願（避開他前兩次聽過的），到 22:00 或睡著就不顯示；回應記在 `slot().wish.done[day][人]`，歷史在 `hist`，回禮在 `thanks`。`moodOf` 的順序：剛回應過（6 小時內）→ 有心事 💭 → autoNeeds 的餓／累 → 交往對象在同一處 💗 → 每 3 小時一次的隨機心情。介面：居民頁上方「💭 有人想找你說話」、居民卡與觀察標題的心情小膠囊、觀察面板與 3D 居民卡的 💭 按鈕、3D 小鎮頭上的 💭（walker.wq，跟著 `state3d().wishes`）、通知（kind "wish"，點了直接開心事）、日誌「💭 心事」、日記優先用回應的 diary、設定「居民會冒出 💭 來找你說心事」（store.wishes）。`pushNews` 的 `quiet` 不跳橫幅。validate.js 會檢查 wishes.js（說話的人、心情、rel 對象、破折號）。順手修：自己跑去找朋友時，觀察面板不再顯示「還會待 16667 分」。
- v3.26.1：地下湖搬到城邊。`GRID.lakeCell`：舊城河岸街區（LOC.oldtown1）同一欄最南邊、島最外圈那一格，kind 改成 "lake"（不蓋公園，只補四周人行道，手機也蓋）。`lotPos` 對地下湖回傳那一格（`lakeMoved(l)`），原本街區的 slot 1 改由一般補屋填上；資料檔的 region／page／slot 不變（街區圖照舊）。小鎮上：`lakeGate` 放大 `LAKE.K`＝1.5 倍（拱門約 3.6 公尺），後面整格是新的 `voxCity.lakeHill(T, o)`（20 公分一格的岩丘，洞口和隧道那塊空出來），洞口朝南對著海邊步道。居民：`spotFor` 的位置改在隧道深處，`entryOf(id)` 讓 routeTo 先走到洞口再往裡走、離開時從洞口出來；到位後跟室內一樣隱藏（walker 的 indoors 判斷），洞口上方改用 👤 人數牌，地下湖不排站著聊天的位置。走路格子：整座山擋起來，操控時隧道打開；點山的任何地方都會走到洞口進去。
- v3.26.2：吊床的躺姿方向修正。吊床模型是左右長（x 方向，枕頭在 +x），但 `furn()` 的吊床座位沒有 `face`，躺的人沿用床的方向（沿 z 躺），所以會橫躺在吊床上。現在吊床座位加 `face: -Math.PI / 2`（頭朝枕頭），位置往枕頭挪 0.15 公尺。吊床也放大到能整個人躺平（voxroom `vfurn` 的 hammock：柱子在 ±1.1、布面 1.8 × 0.8、中間低兩頭翹、繩子掛到柱子上）。床本來就是沿 z 長，不受影響；房間的 `rot` 照舊疊加在 yaw 上，所以不管吊床怎麼轉都會對齊。
- v3.27.0：房間 360° 轉＋透明牆＋說話特寫。voxroom `build()` 在家具擺好、算完 occupancy 之後呼叫 `outerWalls()` 補右牆和前牆（前牆中間門寬 1 公尺、高 2.1 公尺，有門框、門板、門把），所以不影響擺放和走路的格子；`toMeshes(T, G, { side })` 依 `sideOf(x, y, z)` 把四面牆（踢腳板 y≥2 以上）各自做成一組網格（`meshes.walls[L|B|R|F] = { meshes, winMat }`，各自的材質）。L 形房間（`cut`）的內轉角牆算 R、切角的後牆算 B。town3d：`RM.walls`（side、法線 n、op），`wallFade(dt)` 每幀依鏡頭方向把擋住鏡頭的牆淡到 0.08（第一人稱全部實心），淡掉的牆不投影、不寫深度、點擊（ctlTap）略過。`roomFPWalls()` 在有方塊牆時不再另外蓋右牆、前牆，門板改成看不見、只拿來判斷準心對到門。鏡頭：`RM.az`（不再限制在 ±0.55，可以一直轉）、`RM.el`（俯角，滑鼠或 touch-action:none 的畫面上下拖，0.22～1.25）、`RM.zu`（玩家縮放，`setRoomZoom()`）；實際鏡頭 `RM.azC`／`RM.elC` 平滑追過去。說話特寫：`stageInfo()` 拿 `lastState.talking` 裡在這層的人，兩人以上從側面偏 0.32 看、一個人從他面前偏 0.45，縮放依距離算（1.35～3），俯角壓到 0.44、目標偏向說話的人 22%；`RM.stManual`：特寫中玩家自己轉過就不搶。`stageBars()` 在 host 裡加 `.room-lb` 上下黑邊（下方顯示〈標題〉）。新 API：`N.room3d.cue(說話的人, 標題)`（app 的 updateRoom push 和 lineEmote 會呼叫）、`view()`（測試用：az、el、zoom、stage、每面牆透明度）、`rotate(da, el)`。`floorUI()` 加 `.room-rot` ⟲ ⟳（每次 90°），第一人稱時隱藏（host 的 `.room-fp`）。app：觀察中有人說話時平面圖卡片加 `.on-stage`（sticky 黏在上方、房間 260px）。
- v3.27.0（續）：貼牆的家具跟著牆一起變透明。voxroom `build()` 記下每件家具的方塊（`wallItems`），`withWallItems()` 包住 `outerWalls()` 的 sideOf：掛牆裝飾（`WALLHANG`）離牆 0.4 公尺內、其他東西離牆 0.2 公尺內且高過 1.1 公尺（書櫃、衣櫃）就算那面牆；長邊沿 x 的只貼後／前牆、沿 z 的只貼左／右牆（L 形房間內轉角附近才不會判錯）。淡掉的牆透明度改成 0.03。
- v3.27.1：穿模排查。（1）小鎮地面高度圖 `GM`（town3d `buildGroundMap()`，蓋完小鎮、`blockify` 之後跑一次）：用 `MeshDepthMaterial`（RGBA 打包）從 0.7 高往下拍正交深度照，每格 0.1 單位，算出腳踩的高度（`GM.floor`，擺設底下用旁邊地面補），`groundAt()` 在橋、島之外改查這張圖，人行道（體素 0.23）、院子、平台、廣場都踩在表面上，不再陷進去；居民站著時 `w.gy` 平滑追高度（上下路緣不跳）。拍照時藏起 sprite、點、線、半透明材質、居民、`buildLife()` 加的會動的東西（`GM.dyn0`～`GM.dyn1`）和火車；InstancedMesh 暫時關掉 frustumCulled（外框只算第一個實例，分塊拍會被誤剪）。另外直接掃一遍三角形（`GM.ob`）：凡是有一段落在腳踝到頭（0.42～1.0）的三角形，投影到地上記成擋路，補上「比相機高、頂上沒封口」的路燈桿、樹幹、高垃圾桶（太大片的、超過 8 單位的三角形不算）。`walkGrid()` 最後依 `gmBlocked()`（`GM.raw` 超過 0.42 或 `GM.ob`，含身體半徑 0.12）把 `WG.data` 和 `WG.ped` 都擋起來，擋完就把 `GM.raw`、`GM.ob` 丟掉（只留 `GM.floor`）；不擋的地方：地下湖隧道、每家門口到門前小路、街區裡的門前小路那一條（太窄，擋了會整條堵死）。手機簡化、輕量城市、高畫質三種畫質都驗過：32 個地點兩兩之間 992 條路線都找得到；建圖時間在雲端軟體繪圖約 0.8～1.6 秒。測試用 `N.town3d_debug()` 多了 `GM`、`buildGroundMap`、`entryOf`。（2）人跟人不重疊：小鎮 `townSeparate()`（間距 0.42 單位）、房間 `roomSeparate()`（0.5 公尺），兩人太近就各讓一半，坐著、躺著的人不動只推另一個，推過去的位置要能走；房間裡站著的人連目的地一起挪（`p.sepOff`，換目的地時清掉），才不會走回原位又疊在一起。（3）地下湖展示空間：voxroom 新旗標 `F_WATER`（`B.paint(..., f)` 第 7 個參數，`water` 用）和 `F_DECK`（`dock` 的橋面、木樁用）。`occupancy()` 水面那格不能走、橋面不算擋路，回傳的 `occ.lift` 是站在橋面上的高度（0.3），town3d `roomFloorY()` 讓走路的人踩在橋面上（`p.gy` 平滑）。其他有 `water` 的房間（港邊）也一樣不能走進水裡。

## v3.28.0 可以互動的東西、自己做點什麼
- 新資料 `data/doings.js`（`N.doings`）：`uses`（每種「可以做的事」的圖示、選單文字、act、做多久、小動作 anim、`only` 只有誰會做）、`useOf`（家具種類 → 預設用途）、`likes`（每人喜歡的事＋選了之後說的話，選單上標 ⭐）、`ok`（隨口答應的話）、`no`（不會去做的事）。`tools/validate.js` 會檢查。
- 新程式 `js/doings.js`（`N.selfDo`）：點居民 →「✨ 自己做點什麼」（3D 人物卡、觀察頁都有）。列出他所在地點的家具能做的事（讀 `N.interiors`，有房間編輯器改過就用改過的；別人的床不睡），另外推薦同區別的公共場所他喜歡、這裡沒有的事（最多兩個）。選了就寫 `s.assign[id] = { loc, untilAbs, act, use, self: true, floor }`；engine `whereabouts` 把 `use`、`floor` 帶到 `where[id]`。
- town3d：`furn()` 替每個座位標 `use`、`anim`（站在前面用的東西照 `FRONT_USE` 自動加一個站位，`tag: "use"`，一般人不會被分到）。房間 `seatPeople()`、小鎮平台都先讓有 `use` 的人占那個位置；`floorOf()` 尊重 `w.floor`；`use === "nap"` 躺下時顯示 💤。沒事站著的人（小鎮平台、房間裡閒晃的人）偶爾自己走去用旁邊的東西（`useOK()` 照 only／no）。操控模式的圓環選單也改用 doings 的說法（買罐飲料、盪鞦韆……）。
- 新家具（voxroom `vfurn`）：`swing` 鞦韆、`picnic` 野餐墊、`viewer` 投幣望遠鏡、`claw` 夾娃娃機、`arcade` 街機、`kettle` 茶水櫃、`tackle` 釣具箱；房間編輯器也能放。原本只是擺設的噴泉（坐池邊）、販賣機、書報攤（客人位）、公布欄、井、攤位（客人位）、地下湖碼頭（坐著釣魚）、書櫃、唱盤、魚缸、望遠鏡、梳妝台、鏡子、壁爐、魔藥鍋、貓頭鷹棲木、貓窩、冰箱、零食、衣架、地球儀、異次元箱都能用了。
- 擺放：公園加鞦韆、野餐墊；河岸步道加投幣望遠鏡、野餐墊；轉角騎樓加夾娃娃機；立體街廊加街機；癇癪家、工科宿舍加街機；ミニクイ家、沙布堤亞宿舍、梅魯塔塔屋、偵探社 1 樓加茶水櫃；瑞特家加釣具箱。
- blocky 新小動作：swing、drink、look、peer、scope、play、fish、listen、pet、browse、warm。


## v3.28.1 手機切高畫質不再一直壞掉
- 原因：手機選「✨ 高畫質」會蓋完整城市（模型約 450 MB，是輕量城市的 2.5 倍，JS 記憶體約 760 MB），加上 4096 的影子圖，手機記憶體不夠時瀏覽器直接把分頁關掉重開；設定存在 localStorage，一開又是高畫質，就一直壞下去。
- town3d：開始蓋 3D 前在 localStorage「novum-3d-boot」記 `{ q, t }`，蓋好後再畫 8 秒才擦掉。手機打開時如果還看得到這筆（3 分鐘內、同一種畫質），表示上次載入時當掉，自動降一級（high → mobile → low），寫進「novum-quality」。
- town3d：手機上 WebGL 被系統收回（`webglcontextlost`）時也降一級並重新載入。
- 降級後在「novum-quality-note」留一句話，`N.town3d.qualityNote()` 取出，app.js 在 3D 小鎮載好時用 toast 顯示 6 秒（`toast(msg, ms)` 多了停留時間參數）。
- 手機選高畫質時：影子圖最多 2048、畫面解析度上限 1.5 倍（電腦不變）。
- 設定「3D 畫質」說明加一句：手機選高畫質很吃記憶體，載不動會自動退回輕量城市。

## v3.28.2 鐘塔廣場的比例
- 廣場的長椅加長到 2 公尺（坐得下三個人，中間多一組椅腳），噴水池的池子放寬 1.5 倍（池邊高度、中間的柱子不變），鐘塔放大 1.25 倍。公園維持原本的小尺寸。
- voxroom `bench2` 多了 `len`（長度，預設 1.3）；`fountain` 多了 `wk`（池子放寬幾倍）。town3d `furn()` 的長椅座位跟著長度排（每 0.62 公尺一個位子），噴水池邊的座位跟著池子往外。
- data/interiors.js 鐘塔廣場：鐘塔 `k: 1.25`，四張長椅和噴水池旁兩張長椅 `len: 2`，噴水池旁的長椅往外挪（0.36／0.64 → 0.31／0.69）。

## v3.28.3 房間裡人、家具、房間的比例
- 房間畫面的居民放大 1.3 倍（town3d `roomPerson` 的 `chibiFor(c.id, 1.3, g)`），室內家具放大 1.15 倍，房間大小不變。戶外地點、公園、平台都不動。
- voxroom：`ROOM_FK = 1.15` 只套在室內（`theme.outdoor` 的不放大）。地板類（地毯、樓梯、儀式圈…，`FLAT`）和靠牆收納、掛牆的東西（書櫃、矮櫃、展示櫃、層板、相框、壁燈、鏡子、海報…，`WALLK`）不放大：居民不會坐、不會用到它們的高度，放大只會吃掉牆面。
- 放大的家具在 `o.fk` 記倍數，town3d `spotsOf` 的座位位置跟著往外；座位高度照舊用 `topAt` 量。
- 放大後擺不下的家具會退回原本大小再試一次（voxroom `withFK`），不會因為放大就直接不見。
- 房間資料的 `add` 可以寫 `["kettle", { at: [u, v] }]` 指定位置。這次給了位置的：神崎家書櫃、梅魯塔的塔屋小廚房、沙布堤亞宿舍海報和小廚房、艾比所工科宿舍和癇癪的住處的大型電玩、ミニクイ的住處小廚房、史威特偵探社 2 樓鏡子、Hale’s Oven 1 樓兩人桌。
- 每間房自動補的櫃子（interiors-extra `GEN`／`BIG`）帶 `gen: 1`。房間擺滿了就少補幾個，這是原本的設計；這次大房間平均少補 0～3 個。
- 除錯：設 `NOVUM.DROPLOG = []` 再開房間，擺不下的家具會記在裡面（`pos:`／`auto:`／`gen:`／`comp:` 開頭）。

## v3.28.4 掛飾貼牆、房間挑高
- 掛牆的東西（`WALLHANG`：海報、相框、公布欄、時鐘、地圖、工具板…）擺好前先往背後的牆推到貼齊（voxroom `flushWall`）。站在地上的（落地鏡、立牌）、吊在天花板的（`CEILHANG`：燈串、風鈴、旗子…）和背後 0.8 公尺內沒有牆的不動；右牆用房間邊界算。
- 工作台 `bench` 加進 `WALLY`，會貼後牆；`toolwall` 往上掛（1.3～2.2 公尺），不會跟台面上的東西撞在一起。
- 房間挑高：town3d `buildRoom` 把 `th.ceil` 改成 `max(3.2, 原本 + 0.6)`（一般 2.6 → 3.2，原本 3.0、3.2、3.4 的再加 0.6）。吊燈跟著天花板升高，不會比放大 1.3 倍的居民的頭低。
- 沙布堤亞宿舍海報改到 `[0.34, 0]`。梅魯塔的塔屋的卷軸櫃、星星家床上方的相框這次擺不下（之前其實是跟掛飾疊在一起）。
- 除錯：設 `NOVUM.WALLGAP = []` 再開房間，會記下每件掛飾離牆幾格。

## v3.28.5 吊燈的房間再挑高
- 主燈是吊燈類（碗型、燭台、紙燈籠、燈泡串、工業風，吸頂燈以外）的房間：town3d `buildRoom` 在原本的挑高（`max(3.2, 原本 + 0.6)`）之後再加 1.2 公尺、至少 4.4 公尺（`CEIL_HANG`）。吸頂燈的房間、沒開主燈的房間（`th.dark`）、戶外維持原樣。
- 燈往下垂一點：`th.lampDrop = 天花板 − 4.0`（一般房間約 0.4 公尺），voxroom `ceilLamp` 把燈身往下移，最上面那排（吊桿、電線）往上接到天花板；天花板點光源也跟著往下。
- voxroom 新匯出 `N.voxRoom.ceilStyleOf(th)`（跟擺燈時同一套選樣式的規則）和 `isHanging(style)`。
- 房間鏡頭：`fitRoomCam` 依挑高多留畫面（每高 1 公尺多 1.1），`placeRoomCam` 的注視高度往上抬（說話特寫時不抬），後牆頂才不會被切掉。
- 燈變高之後，自動擺放不用再避開垂得低的燈，有些房間的家具位置會跟之前不一樣（例如佐代的公寓）。

## v3.28.6 碗型吊燈換成燭台吊燈
- 碗型吊燈晚上燈罩太暗、遠看只剩桿子，房間裡不再用：town3d `styleTheme` 歐式樓層一律 `ceilStyle: "chandelier"`（原本一半碗型一半燭台）；`buildRoom` 若 `ceilStyleOf(th)` 還是 dome（沒指定、亂數抽到）也換成 chandelier。voxroom 的 dome 程式碼還在（proto.html 用得到）。
- 影響：史威特偵探社兩層、沙布堤亞大學、梅魯塔的塔屋、城東學區。

## v3.28.7 挑高房間的牆面：線板、上半面牆、掛畫
- 天花板 3.6 公尺以上的室內（`upperOn(th)`，town3d `buildRoom` 預設 `th.upper = "D"`）：
  - voxroom `upperDeco(G, th, W, D, sides)`：2.9 公尺（`UPPER_Y` = 29 格）一道腰線、腰線到冠頂之間換色帶、天花板下一圈兩層的冠頂線板。shell 做左／後牆（"LB"），outerWalls 做右／前牆（"RF"）。
  - `upperMix()`：上半面牆每面最多一件（60 格以上的長牆分兩半各一件），約一成的牆留白。種類整間不重複（`th._deco.used`），清單依房間用途 `th.roomKind`（town3d `roomKindOf`：home／school／hall／work／shop）和風格 `th.style`（E／C／J／Y）決定：時鐘、高窗、短層板、掛毯、吊盆栽、掛軸、扇子、霓虹招牌、螢幕。
  - `midArt()`：家具、四面牆都好了才掛（build0 在 outerWalls 之後），回傳的方塊當成 "frames" 交給 withWallItems，跟著牆變透明。每面牆一幅、長牆第二輪再一幅；整間上限 小房間 3／其他 5，館藏 +1，學校和工坊 −2，而且不超過配色、內容、畫框、尺寸任一種的數量（全部不重複）。從牆中間往兩邊找位置，高度在前面家具最高點上方 4 格（至少 1.4 公尺）。
  - `decoState(th)`：整間房用 seed 洗牌的配色（`ART_PAL`，依 `ART_BY_STYLE` 選：中日式用水墨／淡彩／金箔、賽博用霓虹）、畫的內容（land、portrait、still、sea、moon、bamboo、circles、blocks；中日式不畫人像、賽博不畫靜物）、畫框、尺寸。`drawArt()` 畫一幅畫。
- outerWalls 的 `sideOf`：`UPPER_Y - 4` 以上、離牆 4 格內的方塊算最近的那面牆（線板、層板、吊盆栽跟著牆變透明）。
- 舊的 A／B／C 版（只有線板／線板＋高窗／線板＋整排層板）程式還在 `upperDeco` 裡，`th.upper` 設成那幾個字母就會用。
- 配色跟壁紙搭（同版本內調整）：`decoState` 先挑主色色相跟壁紙相近或對比的配色（`ART_BY_STYLE` 裡留前幾名），再用 `harmonize()` 把每個顏色的色相往壁紙（或對比色）靠 35%、彩度依壁紙收、混 18% 牆色、深色混一點飾條色。畫框改用房間自己的飾條、護牆板、壁紙深色、窗框色（歐式多金框、賽博多金屬框），彼此差太少的去掉。霓虹招牌、螢幕的顏色用 `neonFor()` 選色相最接近壁紙或對比色的那個。層板上的書、掛毯也用調過的配色。

## v3.29.0 室外地點全部重新布置
- 新檔 `data/outdoor.js`（接在 interiors-extra.js 後面，index.html、sw.js 都有加）：16 個戶外地點（鐘塔廣場、公園、河岸步道、地下湖、夜市、舊物市場、機械市集、轉角騎樓、石造街區、塗鴉街、立體街廊、生活區、轉運站、舊站、表演廣場、草藥市集）整份換掉 `items`。原則：四邊有邊界（樹籬、花台、欄杆、騎樓），中間留走路的空地，每個地點有自己的主題物件。手機的單獨畫面和電腦版 3D 小鎮（platModel）用同一份。
- voxroom 新的戶外家具（真實公尺，不套 OUTK）：planter 花台、hedge 樹籬、fence 欄杆、parasol 陽傘桌、cart 小吃推車、blanket 舊物地攤、barrel（fire: 火桶）、cone、pallet、scrap 廢鐵堆、neon 立式霓虹、crystals 水晶群、stalag 石筍、shrooms 發光蘑菇、boat、reeds、lily、bollard、mailbox、phonebooth、shelter 候車亭、ticket、luggage、arch、kiosk、lamp2 雙頭路燈、lantpost 燈籠柱、signpost、flowerbed 花圃、pond 池塘、bridge 小拱橋（F_DECK 可以走）、pavilion 涼亭、tram 電車、clockpost、puddle、manhole、stage 舞台（F_DECK）、colonnade 騎樓、birds 鴿子。lanterns 多了 n（幾顆）、y（高度）、c（顏色）。布置編輯器的清單和名稱也加了。
- `dy`：放在平台、舞台上面的東西（轉運站候車亭、表演廣場的音箱鼓組、立體街廊露台上的花台陽傘）。有 dy 的、還有 `ONTOP`（tram、boat、lily、birds、puddle、manhole）不做重疊檢查，不會被挪走或丟掉——之前戶外的東西跟別的重疊會被 nudge，找不到位置就整件不放。
- 地面（`GROUND`）重做：`vnoise()` 平滑雜訊做大塊深淺；石板錯縫一塊一色、偶爾青苔；方磚有深色點綴；草地斑塊＋極少的小野花；柏油補丁和裂縫；洞穴濕亮點。外圍兩格路緣石（`CURB`，草地是一圈小石頭），石板／方磚／柏油的最外圈凸起一格（10 公分，F_NOAO 不擋路）；`th.noFloor`（小鎮上的夜市）不凸，`th.noCurb` 可以關掉。
- `groundLife()`（家具擺好之後）：沒被蓋到的草地長草叢、小花；石板、柏油幾片落葉；洞穴小石頭和小螢光。都在 20 公分以下。shell 用 `th._gnd` 記原本的地面顏色，被步道、水面、地毯蓋掉的就不長。
- 地下湖：暗的戶外 hemi 0.5（原本 0.14）、點光距離 6，水晶燈 1.4、蘑菇 0.7，暗但看得清楚。

## v3.30.0 重做粗糙的物件
- voxroom 重畫（程式裡標 v3.30）：bench2 公園長椅（木條座面＋靠背、鑄鐵腳和扶手；`style: "stone"` 石頭長凳，石造街區用）、fountain 噴水池（圓形石池＋寬坐沿、兩層水盤、一條條往下流的水；尺寸照舊：直徑 3.2×wk、池邊 0.6 公尺，town3d 的座位不用改）、clocktower 大鐘塔（三層台階、粗石基座和拱門、隅石塔身與細長拱窗、圓鐘面有刻度和指針、角上小尖塔、鐘樓拱窗裡有鐘、銅綠尖頂＋老虎窗＋風向雞）、tree（kind：broad／conifer／birch／cherry／maple，沒指定照 seed 混闊葉、針葉、白樺；闊葉是幾個球疊成、只留外殼、一叢一叢亮暗）、bush、bike（看得出輪子、三角車架、座墊、把手，偶數 seed 有前籃）、graffiti（3 公尺水泥牆、泡泡字 PERO／NOVA／YO!／ZAP／LOVE 依 seed、外框、滴漆、星星；從地面立起來所以不再加 PROP 腳架）、hydrant、trash、gears（柱子撐的木板上三顆有齒齒輪）、newsstand（雜誌架、報紙、條紋雨遮、小凳子）、welder（氣瓶、錶、電纜、面罩、火花）、machine（鉚釘鐵櫃、飛輪、壓力錶、管子、警示條）。
- 戶外會被 OUTK 放大的（tree 2.6、fountain 2、bush 1.5、newsstand 1.25）在 case 裡除以 `o.k`，用真實公尺畫，細節不會被放大成粗塊。
- data/outdoor.js：塗鴉牆各給 seed（字和配色不同），石造街區的長凳用石頭款。

## v3.31.0 室內家具跟著房間風格
- `putItem` 把房間風格 `theme.style`（town3d styleTheme：E／C／J／Y）塞進每件家具的 `o.st`；`vfurn` 一開始設 `CUR_ST`，`FURN_ST[type][st]`（沒有就用 `any`、再沒有用 `E`）有定義的就整件換畫法。
- 有風格版本的：bed（E 床頭板有面板、被子垂邊、兩個枕頭、床尾毯；C 架子床：四柱、楣板、朱漆銅件、格子欄板、錦緞被；J 寬一圈的低木台＋厚床墊＋紙門床頭板；Y 金屬床架＋底下霓虹、斜切床頭板一道光）、sofa（E 座墊靠墊分塊、圓扶手；C 羅漢床：三面格子圍板、座褥；J 淺木框矮沙發；Y 模組沙發＋霓虹底）、nightstand、coffeetable（C 炕桌＋茶具；J 圓矮桌＋兩個坐墊；Y 發光邊玻璃桌）、sideboard（C 翹頭條案＋青花瓶香爐；J 階梯櫃；Y 金屬櫃＋燈條）、lamp（C 宮燈；J 行燈；Y 發光管）。
- 共用結構換風格、桌上東西照舊：`tableBody`（C 八仙桌、J 淺木、Y 玻璃面＋單柱）、`deskBody`（C 翹頭書案＋筆筒硯台；Y 金屬桌＋兩個發光螢幕＋發光鍵盤，回傳 true 表示自己帶桌上的東西；J 桌上換紙燈）、`shelfBody`（E 頂線板＋踢腳；C 博古架不規則格子；J 淺木開放架；Y 金屬架＋發光層板）、`chairV`（E 橫條靠背；C 官帽椅：出頭搭腦、靠背板、扶手、腳踏棖；J 三根細條；Y 金屬管＋上緣一道光）。
- 尺寸、座面 0.45、床面 0.45 都跟原本一樣（town3d spotsOf 本來就用 topAt 量實際高度）。
- 風格房間自動多一件（town3d buildRoom，沒自己布置過的房間才加、自動找位置）：C `pscreen` 四扇屏風、J `tatami` 榻榻米角落（兩張蓆、矮桌、茶具、坐墊）、Y `holo` 懸浮螢幕。SIZE、布置編輯器名稱都加了。
- 舊的 bed／sofa／nightstand／coffeetable／sideboard／lamp case 拿掉了（都改由 FURN_ST 畫）。

## v3.31.1 房間擺放整理
- 全部 33 間（含兩間的二樓）跑過一次，看 `RM.clash`（擺放時跟別的東西重疊的家具）和截圖。
- 日式床原本做成 1.2×2.0，比原本的床大一圈，神崎家、玫君的租屋、ミニクイ的住處的床都跟旁邊的東西重疊 → 改回 1.1×1.8；賽博床頭板也收回 -0.9。現在全部房間 clash 都是空的。
- bench2 在室內（有 `o.st`）不再畫成公園鑄鐵長椅：歐式木長凳有靠背、中式紅木條凳、日式淺木凳、賽博金屬凳＋一道光（古神話展館、舊街那幾張）。
- 艾比所工科宿舍的街機從床旁邊（後牆正中）移到右後角；Hale's Oven 二樓的沙發指定在左前方，不再貼著床尾。

## v3.32.0 生活感的小細節
- `bedLife()`（四種風格的床都會叫）：枕頭前面一個小抱枕（三分之一的床兩個，顏色跟被子對比一點；皺褶試過，使用者不要）、被子一角掀開露出床單、歪一點疊上去的枕頭、三分之二的床床尾有一雙拖鞋（z 1.05，床外面、高 0.1 不擋路）。床中間不放東西，躺的高度照舊。
- `sofaLife()`（歐式、日式、賽博沙發）：一條毯子搭在一邊扶手上、垂到外側；歐式多一個歪靠的抱枕。座位上不放東西。中式羅漢床兩側有圍板，不加。
- `deskLife()`：攤開的書（兩頁＋書背）、一支筆、兩本闔起疊著的書、有把手的馬克杯；中式書案、賽博螢幕桌只加馬克杯。
- `shelfRow()`：書高低、深淺不齊，偶爾一疊平放的書、一本斜靠在旁邊那本上、留一點空隙。
- `putItem`：室內家具沒給 seed 的，用位置算一個（同一種家具每件的拖鞋顏色、毯子顏色、皺褶位置都不一樣）。

## v3.33.0 新介面：立體模型展示台
- 使用者選的方向：遊戲畫面佔滿整個視窗，介面像方塊面板浮在上面。字只用兩種：中文「精品點陣體 9×9」（`fonts/boutique9x9.woff2`）、數字與英文「Kenney Future Square」（`fonts/kenney-future-square.woff2`）。授權見 `fonts/README.md`。
- 全部樣式疊在 `css/pixel.css`（在 style.css 後面載入），style.css 本身只改了字級：所有 `font-size: Npx` 換成 `var(--fs-s)`（≤14.5px）、`var(--fs-m)`（15～24px）、`var(--fs-l)`（≥26px）。**精品點陣體只有 10／20／30px 是清晰的**，所以 fs-s/m/l = 10/20/30；高解析螢幕（≥2dppx，手機、Retina）fs-s 改 15px。以後加樣式也只用這三個變數，不要寫死其他字級。
- 配色固定夜藍（`--night #1C2233`、`--night-2 #283048`、燈籠琥珀 `--lantern #F2B544` 是唯一重點色、銅綠 `--copper`、石板米 `--stone`），白天／夜晚都一樣，所以設定裡的「介面顏色」拿掉了（`applyTheme` 還在，只是不影響外觀）。
- 方塊角：`clip-path: var(--cut)`（面板，兩階 4px 鋸齒）和 `var(--cut-s)`（按鈕、標籤，一階 3px）。被裁掉的元件看不到外面的 outline／box-shadow，所以邊框改用 inset 陰影，鍵盤焦點是 `:focus-visible` 內框。圓角全部歸零，只有快門、圓環選單、小地圖、搖桿保留圓形。粗體一律不用（`font-synthesis: none`），點陣字假粗體會糊。
- 像素圖示：index.html 開頭的 `<svg>` sprite（16 格 `<symbol id="i-…">`），用 `<svg class="pxi"><use href="#i-town"/></svg>`；app.js 有 `PX(id, cls)`（cls：`s` 16px、`m` 24px，預設 32px）。頂部、dock、3D 工具列、電台都換了；內容裡的 emoji（地點圖示、活動）照舊。
- 滿版小鎮：`body.stage`（`stageOn()`：在小鎮頁、開著 3D、不在操控中）。`.t3d` 變 `position: fixed; inset: 0`，頂部列透明、每個按鈕自己一塊面板，dock 浮在下中。
  - 手機：上面一條「今天」（一行）＋發起聚會，下面一排流速（左）和「切到街區圖」（右；切換鈕只顯示不是目前的那一個），右下鏡頭工具，下面區域按鈕＋dock。電台在滿版時收起（用頂部音樂鍵）。
  - 電腦（≥1000px）：左邊居民欄 `#stageCast`（`castHTML`：頭像、名字、在哪、在做什麼、狀態圖示；點了 `showCard3d` 並讓鏡頭跟過去；每分鐘 `updateCast` 更新）、左下今天＋電台、上中時間＋流速（流速改放在頂部 `#topSpeed`，`renderTopSpeed`）、右上名片或地點面板（`.sheet` 在滿版時是浮動面板，背景不變暗）、右下鏡頭工具橫排。

- 字型是 subset 過的（只含 data/、js/、index.html 用到的字，約 2600 字，80KB）。加了新文字如果出現沒收的字，會改用系統字顯示；要重新產生：用 fontTools `subset`，text 取 data/*.js、js/*.js、index.html 全部字元加 ASCII 和全形標點，`flavor='woff2'`。原始字型在使用者給的「字型.zip」。
- 3D 小鎮裡的字也換了（town3d `FONT` 前面加 "BB"）：對話泡泡改成方塊框（米白底、角色色 4px 粗框、兩階鋸齒、階梯小尾巴、字 30px、行高 40、分行會平均分不留單字尾巴）；名牌、地名牌、區域牌是夜藍底、人數牌是琥珀底，`pxSize()` 把字級對齊 10 的倍數，`pxPath()` 畫鋸齒框，`pxTex()` 放大用最近點。門上的店名木牌也換字。`mount` 會先等點陣字載好（最多 3 秒）才蓋小鎮。表情符號貼圖照舊用系統的彩色 emoji 字。

## v3.34.0 街道、行道樹、屋頂的細節
- **馬路**（town3d `buildRoadLife()`，接在 `buildTraffic()` 後面，用車流的路網 `roadNet` 一段一段走）：補過的柏油塊（深淺兩種＋接縫）、歪歪接起來的裂縫、每段一個人孔蓋、兩側貼路緣的水溝蓋、車道上的油漬、舊城路邊的落葉；大道兩側白色邊線＋停車格短線，停車格裡停車（轎車、廂型車、機車）。一般路柏油半寬 1.2、大道 2.7（`laneOff` 判斷），路口前後 3.2 不放。全部平貼在路面（0.021～0.03），一塊網格。廣場那圈大道沒有人行道，不停車。原本 buildStreets 裡大道邊隨機停車那段拿掉了。
- **人行道**（voxtown `block()`）：方磚一塊一塊深淺不一；行道樹改 `streetTree()`：每區自己的樹種（中央圓樹＋櫻花＋白楊、學院加白樺、舊城楓樹＋松、外城圓樹＋白楊＋松），樹高、樹冠大小不一，樹穴三種（鐵格柵、小花、草地＋矮護欄），櫻花和楓樹底下有落花落葉。街道家具多四種：路牌、靠在旁邊的腳踏車、方形花缽、寄物箱。
- **屋頂**（voxcity `roof()`＋新的 `roofLife()`，LITE 不做）：屋瓦每排錯縫、歐式偶爾一片深淺不同、屋簷最外一排較深；屋脊壓條；歐式牆寬 ≥40 格有一兩個老虎窗；後坡天窗；電視天線；屋脊上站兩三隻鴿子；煙囪頂壓條和小煙管。
- **歐式樓層**（`storey` E）：小陽台（鐵欄杆、偶爾一盆花，有的樓層整排）、偶爾整扇百葉窗關著、轉角隅石。
- **遠處街區** `farBlock`：窗簾拉上的暗窗、樓層腰線、一樓店面色、平頂女兒牆＋水塔／天線。
- **屋頂看板背面**：原本背面是一整塊深灰（從後面看像空白黑板），現在背面也有畫面（左右相反）。
- 高畫質全城三角形約 734 萬 → 820 萬（+12%），載入時間差不多。town3d 多了除錯用的 `_pick(px, py)`（畫面某點打到什麼）、`_info()`（幾何數、三角形數）。

## v3.34.1 室內的居民縮小
- town3d `roomPerson`：`chibiFor(c.id, 1.3)` → `1.05`（約 1.7 公尺高）。原本放大 1.3 倍在房間裡太大、坐在椅子上會擠出桌子。坐下（blocky `setPose` 的 rig −0.56）、躺下（`hz = -0.5 / k`）、名牌和 💤 的高度都跟著 k 算，不用另外改。小鎮上的居民（0.431）沒動。

## v3.34.2 路面細節穿模修正
- 港池旁邊那條路只鋪了一半（另一半是草地），v3.34.0 的 `buildRoadLife` 照路網中線左右對稱放，結果白線、人孔蓋、補丁、停的車都跑到草地上。
- 現在每一塊都先檢查 `asph(x, z)`：要在路面長方形 `ROADRECTS`（buildCoast 鋪路面時記下）裡、不在街區＋人行道裡、不在戶外地點平台 `PLATS`（`placePlat` 記下，`build` 開頭清空）上、不是海。貼地的小塊四個角都要在柏油上才畫；停車要車身前中後六個點都在柏油上；大道白色邊線切成一段一段各自檢查。
- 檢查方法：全城路網每 1.5 單位、橫向每 0.65 取點，`asph` 判定是柏油的 8079 個點往下打，打到的全部是柏油色（0 個例外）。
- 除錯用：`_edges()`、`_probe(x, z)`（從上往下打到什麼）、`_asph(x, z)`、`_fly(x, z, d)`、`_plats()`、`_basin()`。

## v3.34.3 攤販縮小、草地和人行道的細節
- **港池魚市攤**（buildCoast `stall()`）：整個縮成 0.72 倍（`K`），攤台上碎冰＋兩排魚、篷子前緣垂邊；旁邊加 A 字黑板立牌、兩層木箱、保冷箱、水桶，中間那攤掛一盞燈。原本的位置計算沒有管 ry，現在也是（三攤都 ry=0）。
- **島上的草地**（buildCoast 裡新的一段，海岸 12 單位內、不在街區＋路、不在海、不在港池水面）：0.8 間距取點，三塊疊成不規則的深淺草塊、一叢叢的草、小花、石頭、小灌木、蒲公英。濱海步道（岸線往內 4.9）不放；港池旁邊沒有步道，草一路長到岸壁（`nearBasin`）。
- **車流**：`okEdge` 多檢查兩個車道（中線左右 1 單位）都要是路。港池北邊那段路只鋪了一半，原本車會開到草地上，現在那段沒有車（也就沒有路面細節）。
- **公園地面**（voxroom `groundLife` grass）：草叢密一點、一片片淺色苜蓿、小花多一點（加橘色）、小石頭、偶爾一朵紅蘑菇。諾文公園多三叢花、兩堆石頭、兩叢灌木（data/outdoor.js）。
- **人行道**（voxtown）：街道家具 12 → 16 種（A 字黑板立牌、一對盆栽、疊起來的木箱、兩個回收桶），磚面偶爾一點口香糖漬。
- 除錯多一個 `_onroad(x, z)`。

## v3.34.4 地面紋理加強（照鐘塔廣場地磚的強度）
- **人行道**（voxtown `block()`）：8 格方磚改成錯縫的長方磚（順著人行道方向 3×2 格），每塊四種色調（±10%），磚縫深 24%，偶爾一塊換過的褐色磚；舊城是灰褐石板＋一點青苔。
- **島上草地**（buildCoast）：不用貼圖（試過 canvas 貼圖，斜看時 mipmap 會糊成一片），改成跟地磚一樣的一格一格顏色：0.25 單位一格，大塊深淺（16 格）＋乾黃斑（8 格）＋每格跳動＋偶爾乾草色，同一列同色併成一塊，鋪在 0.003 高。先用 1×1 大格判斷整格是不是草，邊上的才逐格看。底下的陸地顏色改深一點（0x62883F）讓邊緣接得上。草塊色貼片拿掉（交給格紋）。
- **公園地面**（voxroom `GROUND.grass`）：三種底色差距拉大、每格深淺跳動 ±12～13%、偶爾一格乾草色。
- 高畫質三角形約 824 萬 → 861 萬。

## v3.34.5 房子的牆面紋理
- voxcity `WALL`（LITE 不做）：
  - 歐式灰泥：2×2 一小塊深淺 ±7～8%、8 格大塊的水漬（偏灰 12%）和補過的新灰泥、靠地面 9 格越往下越髒、偶爾一塊灰泥掉了露出紅磚。
  - 中式磚：每塊磚三種色調（±10～12%），偶爾一塊偏紅或燻黑。
  - 日式：下半截直木板一片（2 格）一個色、板縫深、偶爾木節；上半截灰泥也有深淺。
  - 賽博：水泥板一塊一個色、接縫下雨痕、鏽。
- 高畫質三角形約 861 萬 → 953 萬。

## v3.34.6 中式門口補門板、夜市攤位重做
- voxcity `storey` 中式一樓：門口原本只是 `G.del` 挖空，後面是 `G.inside`（不畫內側面）的空間，所以看得穿。現在挖空後往裡一格（zf-1）放一對紅木門：中間門縫、兩側門框、門環、上面一條透光格窗。
- voxroom `stall`（夜市、舊物市場、市集的攤位）照港邊魚市攤重做，真實公尺（除以 o.k）：木板攤台＋兩排貨、木柱、五條條紋遮陽篷＋前緣垂邊、A 字黑板立牌、兩層木箱、保冷箱或水桶（seed 單雙）、柱上掛燈。
- 除錯多一個 `_loc(id)`（某地點的模型在哪、多少頂點）。swiftshader 很慢，`_fly` 要等 20 秒鏡頭才到。

## v3.34.7 紋理沒貼到的地方補上
- 原因有四個：
  1. `WALL` 在 LITE（手機的「輕量城市」全部、電腦高畫質的遠處街區）直接回傳單色。現在 LITE 也有紋理，但只做大塊的（灰泥 4 格斑塊、磚 8×3、木板 4 格、水泥板 9×10），同色面才合併得起來。
  2. 山牆（屋頂兩端的三角形牆）是 `roof()` 自己畫的單色，沒用 `WALL`。現在用 `gableWall`（歐式、中式照牆面紋理，日式灰泥有深淺）。
  3. 屋瓦在 LITE 沒有排與排的深淺。現在 LITE 也有（每 3 排深一條、屋簷最外一排）。
  4. 賽博平頂是一整片深灰：改成 6×6 一塊的防水層（深淺、接縫、幾塊青苔色水漬），女兒牆頂一條淺色壓條。
- 島上草地的格紋原本只做海岸 13 單位內，現在整個島的空地都做。
- 三角形：手機約 331 萬 → 359 萬；高畫質約 954 萬 → 1035 萬。

## v3.34.8 濱海步道補上、電腦版遠處街區紋理
- **濱海步道其實一直不見**：buildCoast 畫步道的 `Bg.quad` 頂點順序反了，面朝下，從上面看是透明的，所以海邊那一圈露出底下的單色陸地。
  - `Batch.quad` 現在會檢查順序，反了就自己翻過來（以後不會再有面朝下的平面）。
  - 步道地面改成跟草地同一套一格一格鋪（0.25 單位）：岸線往內 0.55～4.4 是錯縫方磚（3×2 格一塊、四種色調、深磚縫、偶爾青苔或換過的磚），4.4～4.75 是邊石，再往內是草地格紋。港池邊沒有步道，草直接到岸壁。原本的步道四邊形拿掉。
  - 草地和路之間原本留 0.15 的空隙露出單色陸地，改成貼齊。
- **電腦高畫質的遠處街區**：原本跟手機一樣用省略版（大塊紋理）。現在 `voxCity.block(..., { lite: true, tex: true })`：還是省略版（不加陽台、老虎窗、鴿子那些），但歐式灰泥、賽博水泥板、山牆、屋瓦接縫用完整紋理（`TEXL` 旗標，樣板 key 多一個 t）。中式磚、日式木板還是大塊的，因為全用完整的話三角形會從 1040 萬變 1410 萬。整個遠處都完整（含陽台等）會到 1730 萬，沒有做。
- 三角形：高畫質約 1040 萬 → 1190 萬；手機不變。
- 除錯：`_cd(x, z)` 離岸距離、`_far()` 遠處街區中心。

## v3.35.0 NPC（一般鎮民）
- town3d 新的 NPC 區塊（`buildNPCs`、`npcFrame`、`npcSkin`），在 build 最後（blockify 之後）建立。不是居民：沒有名牌、點不到（mesh 的 userData.char 拿掉）、不進劇情。
- **外觀**：`npcSkin(seed, role)` 用 canvas 畫 64×64 麥塊 skin（膚色、髮型長短、髮色、老人白髮鬍子、上衣、褲子、鞋、攤販圍裙、漁夫草帽／鴨舌帽、街頭藝人毛帽），塞進 `N.skins["npc:n"] = { canvas }`；blocky `tex()` 支援 `sk.canvas`。大小 0.431×(0.9～1.0)。
- **定點**：港邊魚攤（buildCoast `stall()` 推進 `NPCFIX`，6～18 點）；平台上的 stall／kiosk／cart（夜市 17～24 點，其他 7～19 點）、newsstand（站旁邊）、stage（第一個，街頭藝人打鼓動作）、dock（第一個，坐著釣魚 5～17 點）。站位用 `P.items[i].stand(候選)`：在攤子後面或兩側找平台 occ 沒占住的格子，面向攤子。`placePlat` 現在會算 `P.items`（每個擺設在小鎮上的位置、面向）。
- **走路**：高畫質 6 個、手機 3 個，7～21 點出現。在一般街區人行道上隨機點（`npcSidewalk`），用 `wPath` 找路走過去（速度 0.75 倍），停 2～7 秒再去附近街區。
- 偶爾冒一句台詞泡泡（`NPC_LINE` 照角色分），鏡頭近的時候才說。動作：夜市 cook、攤販 look、魚攤 work、藝人 drum。
- 效能：離鏡頭 80（手機 55）以外不畫；手機一般攤子隔一個才有人。除錯 `_npcs()`。

## v3.35.1 地面貼圖統一＋高架鐵路重做
- 草地：voxroom `GROUND.grass` 改 4 格塊狀島嶼色；voxtown 新增 `grassAt`/`paveAt`，公園／花園／廣場空地與鐘塔廣場同一套石磚與草地。
- 人行道：交錯 2×1 石板、五種色調、偶有換色石／青苔，接近鐘塔廣場。
- `railBridge()` 重寫：鋼箱梁＋銅色飾條、連續道碴與枕木、雙桿護欄；橋墩每 9 單位、避開路口（`onRoad && !walkway`），最少間距 6；石基＋磚身＋石帽梁，海上加破水尖；電車線桿每 14。
- 車站：月台 11 長、棋盤磚＋黃線、雨棚、長椅、站牌；樓梯改沿軌道往東下到人行道（含扶手、支柱，加入 railPiers 阻擋）。
- 列車：3 節 5.0 長、奶油車身綠帶金線、車門、轉向架、貫通道、集電弓、發光車窗與頭尾燈。

## v3.36.0 全鎮細節統一（以建築的 10 公分格為準）
- `grainify(m)`（town3d）：一面一色的材質加 0.0625 單位一格的明暗（每格＋四格一塊），只改著色器、遠處自動淡掉。套用在 `coastMat`（馬路、海岸、高架橋、外圍）、島的底面、voxtown 的 `colorMat`（經 `N.voxTown.matHook`）。
- voxtown `blob()`：電腦版（`N.voxTown.fine = HQ() && !MQ()`）改 1 格一塊，樹冠、灌木跟建築一樣細；手機維持 2 格。
- town3d `tree()`／`KIT.tree`：樹冠改成 0.125 一格的小方塊幾何（只畫外露面、每格葉色），依大小／顏色共用（`crownGeo`）。
- 濱海步道、步道邊石、草地改 0.125 一格；步道用跟人行道同一種錯縫小石板與色調，草地仍兩格一色。
- 港邊格子：地面改 50 公分水泥板＋板縫、油漬、黃色作業線；倉庫牆面分紅磚／浪板／洗石子，有勒腳、壁柱、簷口、凹窗、側窗、落水管。
- 三角形：電腦 +3%、手機 +5%。

## v3.37.0 共用物件庫（全鎮同一套樹、長椅、路燈……）
- town3d `libTemplate(type, o, c)`：用 voxroom 的 `vfurn`（鐘塔廣場那套，10 公分一格）建一次模型，只留外露面＋角落陰影，依（型別＋參數＋顏色）快取；`libMerge(list, g)` 把一批 `[type, o, c, x, y, z, rot]`（小鎮單位、rot 為 90 的倍數）合併成 g 底下的一塊實心網格＋一塊發光網格（`lampMat`）。自訂型別 `crystalpost`（水晶路燈的燈柱）。
- voxtown：`N.voxTown.lib` 開著時（電腦高畫質），`tree/pine/bush/lampPost/bench/crates/bikes/mailbox/pot/hedge/flowerbed`、行道樹、街道家具、路口短柱、消防栓不再堆 0.125 的格子，改記到 `PL`，各函式回傳 `props`（含地面高度 `gy`）；遠處街區（`far: true`）不用。town3d 每個加 voxtown 網格的地方都接 `vtProps(r, g)`。
- town3d `tree()`、濱海步道的路燈／長椅／花箱：收進 `ROOTP`，`flushRootProps()` 按 32 單位分塊合併（在 blockify 前）。
- voxcity 中庭：`N.voxCity.propHook` 開著時，樹、灌木、長椅也用物件庫。
- 手機（MQ）和簡化小鎮維持原本的做法。三角形：電腦約 12.3M → 16.7M。

## v3.37.1 樹簡化＋手機也用物件庫
- voxroom `vfurn("tree")`：樹冠改 20 公分一塊的實心方塊（不做鏤空外殼），樹幹一整根；平台（鐘塔廣場、諾文公園……）和全鎮共用，所以一起變。
- 物件庫在手機城市（MQ）也開（`N.voxTown.lib`、`N.voxCity.propHook` 改成 `HQ()`），手機和電腦看到同一套物件。
- 三角形：電腦 16.7M → 14.8M；手機 3.8M → 4.9M。

## v3.38.0 路人變多
- `buildNPCs`：走路的 NPC 電腦 6 → 44、手機城市 22、簡化小鎮 10；街區依離鐘塔的距離排序，越靠市中心分到越多人（`pow(…, 1.7)`）。
- 可以走的格子 `walkCell`：街區、地點、廣場，加上公園／廣場／菜園空地（港邊除外）。
- 每個人自己的出門時間（6～10 點出門、18～22 點回家；約 15% 晚上 18 點到凌晨 1 點才出來）、步速（`spd` 0.8～1.25）、起步等待。

## v3.39.0 斑馬線＋路人照人行道走到各地點
- `xwalks()`：每個路口、每一條有路的方向算出一條斑馬線（跟大道的一樣，在人行道那條線上過馬路），回傳 `[x0, x1, z0, z1, 方向, 車道半寬, 中心 x, 中心 z]`；buildStreets 把大道四個路口以外的都畫出來（合併成一塊網格）。
- 走路格子 `WG.ped`：車道全部擋起來，只開斑馬線那幾條（原本是整個路口都能斜穿）。居民的 `routeTo` 也是走這張，所以一起照斑馬線過馬路。
- 路人（NPC）：六成去附近的地點門口／平台（`entryOf`），停 4～12 秒再走；其他在附近人行道散步。只用人行道版本找路（`wPath2(…, true, 40000)`，有上限，找不到就很快換一個目標）。
- 除錯：`town3d_debug()` 多了 `wPath2`、`NPC`；`_npcs()` 多了 `pl`（路徑點數）、`wait`、`dest`。

## v3.40.0 落地窗
- 房間主題加 `bigWin: true`（自動挑牆）／`"L"`／`"B"`：voxroom `planBig()` 先找出樓梯、床、櫃台、烤爐這些不能拿掉的東西（`BIG_KEEP`）貼著的牆段，挑能開最長的那面（至少 2.5 公尺），記在 `theme._big = { side, a0, a1 }`。
- `windows()`：那面牆從地板開到天花板下 3 格，直框約每 0.8 公尺一道、上面一道橫框，原本那面牆的一般窗不開（另一面照舊）；窗前 0.6 公尺自動擺的東西一律不放。`upperDeco` 那面牆不做。
- 指定位置的家具：`bigHit()` 貼在落地窗前（0.5 公尺內、高過 20 公分）的拿掉（地毯和 `BIG_KEEP` 除外）。
- 目前開的：Hale’s Oven 1 樓餐館、諾文甜點店、沙布堤亞大學、艾比所高中、諾文聯邦圖書館、諾文聯邦資料館、諾文古神話展館。

## v3.40.1 落地窗七種樣式
- voxroom `BIGWIN`（參考 Pinterest 咖啡店、圖書館落地窗：玻璃大片、約 1 公尺一片，橫框最多一兩道）：`shop` 店面櫥窗（木腰板＋一道氣窗）、`french` 法式落地門（白框、踢腳板、大圓拱頂不分格、兩頭白紗簾）、`steel` 工業鋼框（黑框，每片對分、上下三段）、`curtain` 現代帷幕（深灰框整片玻璃＋氣窗）、`arch` 拱形長窗（牆墩往房裡凸，只在起拱處一道橫框）、`lattice` 木框（原木粗框、腰部一道橫木）、`slide` 推拉門（銀框、把手、軌道）。每種 `cell()` 回傳 0 牆／1 框／2 玻璃／3 實心板／4 把手，`inner()` 往房裡加一格。
- 房間主題 `bigStyle` 指定；目前：Hale’s Oven shop、甜點店 french、大學 arch、高中 slide、圖書館 arch、資料館 curtain、古神話展館 lattice。
- 排法 `th.bigLayout`（沒指定照 seed）：`full` 一整排、`pairs` 兩片一組（組間留 40 公分牆）、`trio` 中間高兩邊矮、`step` 一高一矮、`mid` 兩頭高中間矮；後三種是同一扇窗連在一起，矮的那片窗台 60 公分（往房裡凸一格）、上面留 40 公分牆，交界處的框補齊；窗前擋家具的高度跟著每片的窗台。

## v3.41.0 看角色不穿模：透視圈＋跟拍
- town3d `xrayMat()`／`xrayAll()`（蓋好時套用到場景裡所有網格材質；ShaderMaterial、Points、Sprite、Line 不套）：所有材質共用同一組 uniform `XR`（`uXC` 圓心像素、`uXR` 半徑像素、`uXD` 鏡頭到焦點的距離－1.4、`uXY` 焦點腳下＋0.35、`uXOn`）。片段比焦點近、比腳下高、在圓裡的就丟掉，圓的外圈用 2×2 網點淡出；離鏡頭 2.2～3.4 單位的東西也用網點淡掉（鏡頭鑽進房子、樹裡）。
- `xrayFrame()`（每格、render 前）：跟拍（`cam.follow`）或操控時焦點是那個人的頭；沒跟拍但拉近（`cam.dist < 46`）時焦點是畫面中心。半徑＝世界 3.2 單位投影到螢幕。第一人稱不開。除錯：`town3d_debug().XR.off`（關）、`XR.all`（全挖，用來確認材質都有套到）。
- 點居民（app `showCard3d`）直接 `focus(id, true)`：鏡頭飛過去、拉近到 11、壓低到 polar 1.02 跟拍（`cam.fly.p0/p1`）。
- `buildHMap()`／`hmAt()`：每 2 單位的最高點（目前沒用，留給之後的鏡頭碰撞）。

## v3.42.0 進門：飛到門口 → 暗場 → 全螢幕房間
- app `enterLocation(id)`（小鎮點地點、`data-loc` 按鈕都走這裡）：3D 小鎮在跑、而且是室內地點（town3d `isIndoor`：不是戶外平台、room3d 有這間）時，`N.town3d.flyDoor(id)`（轉到正面、飛到門口、拉近到 7.5、壓低到 1.12，0.9 秒）→ `fadeTo(true)`（`#fadeBlk` 黑幕 0.32 秒）→ `#roomFull` 全螢幕房間（`renderRoomFull`：正上方「回到街上」＋地點名，底下是在場的人）→ 暗場淡出；小鎮暫停（`pause(true)`）。戶外地點、沒有 3D、操控中照舊開地點卡片。
- 回到街上（按鈕、Esc、或點底下的人去觀察）：`leaveRoomFull()` 暗場 → 停掉房間、小鎮繼續 → `pullBack(id)` 從門口往後拉到 18 → 淡出。
- `updateRoom()`：`#roomFull .room3d` 優先；在場的人變了就重畫底下那排（`renderRoomFullPeople`）。
- town3d `focus(id)`：那個人在室內（看不到）就 `flyDoor` 到那棟的門口，不再跟著屋頂上看不到的人。`cam.fly` 多了 `a0/a1`（轉方向）。
- 房間本身還是原本的斜角鏡頭（之後可以再改）。

## v3.43.0 畫面濾鏡（設定裡切換）
- town3d `LOOK`（localStorage「novum-look」）：0 無、1 模型感、2 柔光夢幻、3 底片。`N.town3d.setLook(n)`／`getLook()`；app 設定「畫面濾鏡」四個按鈕（`data-look`）。
- 套在 `makePost` 最後一步（uniform `look`、`tm` 顆粒用），小鎮（`townPost`）和房間（`RM.post`）都走 `applyLook(post, 原移軸, 原光暈, 關移軸)`：
  - 模型感：飽和 ×1.38、對比 ×1.12、移軸加倍（至少 0.9，手機也開）。
  - 柔光夢幻：光暈至少 0.55、門檻降到 0.55；飽和、對比降低、黑位抬高，暗部帶粉紫、邊緣一圈白霧。
  - 底片：暖色往紅橘、冷色和暗部往藍綠（亮度不變），亮部再偏橘；黑位微抬、顆粒、暗角。
- 移軸模糊改成「模糊量 < 0.05 就不取樣」：畫面中間那帶不花效能。
- 高畫質、輕量城市套在原本的後製上。

## v3.43.1 簡化小鎮、一般畫質房間也有濾鏡
- 手機預設是簡化小鎮（`quality()` auto → low），原本沒有後製，所以濾鏡只在拍照模式（它自己的 `photoPass`）看得到。
- town3d：不是 HQ 但選了濾鏡 → `lookPost = makePost(renderer, 0)`，只做濾鏡（不開光暈、夜晚調色），名牌那層（layer 1）畫在上面。沒選濾鏡照舊直接畫，不多花效能。
- 房間：`HQ() || LOOK` 才走 `RM.post`（一般畫質移軸 0）。

## v3.44.0 觀察全螢幕＋頭頂對話
- app `renderObserveFull()`：觀察的人所在地點有 3D 房間（`useRoom`）時，觀察畫面變成 `.obs-full`（fixed、z 55，抽屜 z 60 會蓋在上面）。房間佔滿；左上 ✕（停止觀察）＋名牌（點了開「更多」）；底下一排圖示：指派、互動、手機、關係、操控、更多。「更多」`.of-more`：全名、身分、帶著的東西、自己做點什麼、為什麼不能操控、個性關係、今天的動態。沒有 3D 房間時照舊是原本的直式版面。
- 事件：邀請卡、看完的卡片浮在底部；對話中不再列對話表。`ofLine()`：台詞用 `N.room3d.say(id, text)` 冒在說話的人頭上，旁白放 `#ofSub` 字幕；依字數 2.6～8 秒自動 `nextLine()`（開著抽屜、切走時先等）。點房間（沒拖曳，`pointerup` 移動 < 8px）或「點畫面跳下一句」按鈕跳下一句；對話中點到人不會換觀察對象。說話時的鏡頭推近沿用原本的 `stageInfo`，黑邊（`.room-lb`）在全螢幕不顯示，標題放在名牌下面。
- town3d `roomSay(id, text, kind, life)`／`roomUnsay(id?)`（`N.room3d.say/unsay`）：HTML 泡泡 `.rbub`，每格把頭頂（名牌位置）投影到畫面；邊框是角色色（`--who`）；換房間清掉，房間框重畫時搬到新框。
- 房間框變大小時自動 `fitRoomCam()`；直立畫面（寬高比 < 0.8）房間放大一點（左右角可以切掉）。
- `N.app_debug()`：測試用（slot、render、save、currentWhere、clockNow）。

## v3.45.0 電腦版：字放大、觀察畫面放大、居民兩欄
- pixel.css：寬度 ≥ 1000px 時 `--fs-s` 改 20px（1 倍、2 倍螢幕都是整數倍，像素字不糊）。
- style.css「v3.45 電腦版」：觀察全螢幕的名牌、✕、底部圖示列（最寬 760px、圖示 28px、字 `--fs-m`）、字幕、頭頂泡泡（最寬 380px、`--fs-m`）、樓層／旋轉按鈕都放大；居民頁卡片兩欄（≥ 1500px 三欄、內容最寬 1440px）；日誌的人名篩選換行。
- town3d `roomWatch(id, zoom, key)`（`N.room3d.watch`）：觀察全螢幕時鏡頭跟著觀察的人，換人或換地點先推近（電腦 1.7、平板 1.4、手機 1.15），之後玩家自己縮放就照玩家的；離開觀察 `watch(null)`。
- 修：小鎮的透視圈（v3.41 `XR`）跟房間共用材質，從小鎮進房間後，房間裡的人會被挖掉一塊。房間畫的時候先把 `XR.uXOn` 關掉。

## v3.46.0 小鎮鏡頭絲滑化（修 v3.41 跟拍的怪感）
- 問題：點居民時先 `flyTo` 飛到「點下去那一刻」的位置，0.82 秒後才 `setTimeout` 開始跟拍；人在走的話飛到時已經不在那裡，跟拍再用 `dt*3` 追，看起來會頓一下、落後一截再追上。滾輪縮放、Q／E 旋轉也是直接跳。透視圈一開一關也是瞬間整片房子不見。
- town3d `CS`：程式和操作都只改 `cam`（想去的位置），`placeCamera()` 用 `CS`（畫面上的鏡頭）。`camSmooth(dt)` 每格用臨界阻尼彈簧（`sdamp`＝Unity SmoothDamp）讓 `CS` 的 tx、tz、dist、polar、az 跟上 `cam`；起步、停下都是緩的。跟上時間 `CS.st`：平常 0.12 秒、跟拍 0.28、手指拖著 0.05（`CS.drag`，黏手）；`focus` 和開始操控時先拉長到 0.55／0.45 當過場，再慢慢回來。第一人稱時直接對齊。
- `focus(id, close)`：不再飛＋計時器，直接 `cam.follow = id`、設好 dist 11／polar 1.02，過場交給彈簧（約 1.2 秒）。跟拍時 `cam.target` 就是那個人的位置（不再 `dt*3` 追）。開始操控 `tControl` 同樣。
- `flyTo`：飛行時間看距離（0.7～1.6 秒）。
- 透視圈 `xrayFrame`：用 `CS` 判斷距離和中心；半徑乘上 `XR.k`（0→1 慢慢張開、收起）；圓心高度平滑（走路上下晃不抖）。
