# 项目开发说明

完整的项目结构、运行方法和修改约定见 [agent.md](agent.md)。

- 使用原生 HTML、CSS、JavaScript 和 Canvas，保持离线运行。
- 将游戏规则放在 `engine.js`，场景绘制放在 `art.js`，界面交互放在 `game.js`。
- 修改玩法后运行 `node --test`。修改场景后运行 `node tools/render-scene.js` 更新预览。
- 保留中文界面、键盘与触屏操作，并检查关卡目标和宝物可达性。
