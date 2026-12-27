# 模型烘焙工具

遊戲執行時不會載入這個資料夾。角色、妖怪、頭目與神器合技的模型都在這裡離線雕塑，輸出成 `model/*.json`。

需要 Node 20 以上，以及 `three@0.185.1`、`three-mesh-bvh`、`meshoptimizer` 三個套件。

```
node tools/bake.mjs model hero:akane            # 祓刃師：akane soma shion hakua oboro shigure
node tools/bake.mjs model foe:kooni foe:oni     # 妖怪；tenguB、kitsuneB 是頭目用的高精度版本
node tools/bake.mjs model boss:oniking          # 頭目：oniking jorogumo gasha
node tools/bake.mjs model fx:dragon fx:ship     # 神器合技物件，造型在 relics.js
```

- `kit.js` 雕塑、甲片、布片、繩索、減面、接觸陰影
- `body.js` `head.js` `weapons.js` `heroes.js` 祓刃師
- `foes.js` `extras.js` 妖怪與頭目，造型本體在 `js/yokai.js`、`js/bossgeo.js`
- 祓刃師的顏色以色票槽位儲存，換裝只要改 `js/looks.js` 的 `SKINS`，不必重新烘焙
