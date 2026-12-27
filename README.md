# 朧斬 百鬼夜行

日本動畫風格的 3D 動作生存遊戲，在瀏覽器裡直接玩。移動閃避成群的妖怪，武器自動攻擊，升級選技能、覺醒武器、施放奧義，撐到黎明並擊敗頭目。

六位祓刃師、六個關卡、七位頭目、二十四件神器、十八種神器合技。

**[立即遊玩](https://sen-capoo.github.io/oborogiri/)**

![朧斬 百鬼夜行](thumb.jpg)

## 在本機執行

純靜態網站，沒有建置步驟。程式使用 ES modules，直接點開 `index.html` 會被瀏覽器擋下，要透過本機伺服器開啟：

```
npm start                     # 需要 Node.js
python -m http.server 8080    # 或用 Python，再開 http://localhost:8080
```

執行時會從外部載入兩樣東西，所以需要網路：

- three.js 0.185.1（jsDelivr，版本寫在 `index.html` 的 importmap）
- 四款 Google Fonts 字型

## 部署

本專案以 GitHub Pages 發布，來源是 `main` 分支的根目錄，推送到 `main` 後會自動更新。根目錄的 `.nojekyll` 讓檔案原樣發布，請保留。

要換到別處時，把整個資料夾放到任何靜態網站空間即可，路徑全部是相對路徑，放在子目錄也能運作。`tools/`、`package.json`、`package-lock.json` 只在開發時使用，可以不上傳。

## 操作

| 動作 | 鍵盤滑鼠 | 觸控 | 手把 |
| --- | --- | --- | --- |
| 移動 | WASD、方向鍵 | 任意處拖曳 | 左搖桿、方向鍵 |
| 閃避 | 空白鍵、左 Shift、滑鼠右鍵 | 「閃」 | A、RB |
| 奧義 | E、Q、Enter | 「奧義」 | X、Y、RT |
| 倍速 | 1～4 | 右上角按鈕 | LB |
| 畫面濃度 | V | 右上角按鈕 | Back |
| 暫停 | Esc、P | 右上角按鈕 | Start |

手把按鍵以 Xbox 配置標示。

## 要改什麼，去哪裡改

| 想調整的內容 | 檔案 |
| --- | --- |
| 角色、武器、被動、妖怪、波次、關卡、難度、成就 | `js/data.js` |
| 神諭、神器、合技條件、鍛刀、覺醒、御守、御印、大願 | `js/arsenal.js` |
| 武器行為／奧義／神器合技的實作 | `js/weapons.js`、`js/ults.js`、`js/combo.js` |
| 戰鬥核心、生怪、傷害、頭目流程 | `js/game.js` |
| 頭目招式 | `js/bosses.js`、`js/boss2.js` |
| 狂瀾、百鬼亂舞、各關異象、稀世寶珠 | `js/power.js`、`js/orb.js` |
| 角色配色與衣裝 | `js/looks.js` |
| 關卡場景與物件 | `js/world.js`、`js/props.js` |
| 特效與畫面濃度 | `js/vfx.js`（濃度分級在 `CLUT`） |
| 渲染、後製、著色器 | `js/render.js`、`js/shaders.js` |
| 介面 | `js/ui.js`、`js/ui2.js`、`js/gallery.js`、`css/game.css` |
| 音樂與音效播放 | `js/audio.js` |
| 存檔 | `js/save.js` |
| 載入流程與主迴圈 | `js/main.js` |

## 模型

`model/*.json` 是預先烘焙好的角色、妖怪、頭目與合技模型，遊戲直接讀取。要重新雕塑時：

```
npm install
npm run bake -- hero:akane
```

完整的名稱清單與各檔用途見 [tools/README.md](tools/README.md)。只換配色不需要重新烘焙，改 `js/looks.js` 就好。

## 音樂

`audio/music.json` 定義每首曲子：

| 欄位 | 意思 |
| --- | --- |
| `files` | 音檔。放兩個檔案時會同步播放，第二軌的音量由戰況控制 |
| `pre` | 開始播放的位置（秒） |
| `len` | 一輪循環的長度（秒） |
| `ls` | 循環起點距離 `pre` 多遠（秒），省略時為 0 |
| `vox` | 設為 1 代表第二軌是歌聲，依「設定 → 歌聲」決定何時播放 |

三首有歌聲的主題曲以 Suno 製作，拆成伴奏（`_a`）與歌聲（`_b`）兩軌：

| 關卡 | 曲名 | 檔案 |
| --- | --- | --- |
| 幽竹迷徑 | 風まどい | `stage3_a.mp3`、`stage3_b.mp3` |
| 千本夜櫻 | 九つの宴 | `stage4_a.mp3`、`stage4_b.mp3` |
| 羅生業火 | 業火の門 | `stage5_a.mp3`、`stage5_b.mp3` |

## 存檔

- 進度寫在瀏覽器的 localStorage，鍵名是 `oborogiri.save.v1`（進度）與 `oborogiri.run.v1`（進行中的一場）。
- 在 claude.ai 上執行時，會另外同步到該平台的個人雲端存檔。放在其他網址時沒有這項功能，只存在本機瀏覽器。
- 換網址或換裝置時，用「設定 → 存檔碼」複製，再到新的地方讀取。
