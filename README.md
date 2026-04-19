# 北方推倒胡（无赖子）

浏览器单机版麻将小游戏，规则为北方推倒胡基础玩法（无赖子、不计番）。

**联合开发**：Cursor & RockSong  
**联系**：Email 见页面底部（或仓库 About 说明）

## 如何运行

1. 克隆或下载本仓库到本地。
2. 用浏览器直接打开根目录下的 `index.html`（双击或用「文件 → 打开」）。
3. 无需安装 Node、无需构建。

> 若使用 `file://` 打开时个别浏览器对本地资源有限制，可用任意静态服务器在项目根目录启动，例如：  
> `python3 -m http.server 8080`  
> 然后访问 `http://localhost:8080`。

## 目录说明

| 文件/目录 | 说明 |
|-----------|------|
| `index.html` | 页面入口 |
| `styles.css` | 样式 |
| `script.js` | 逻辑与交互 |
| `majiangtupian/` | 牌面 PNG 资源（按 `Man1.png` 等命名） |

## 牌面与资源

牌图路径在 `script.js` 中由 `TILE_FACE_DIR` 指向 `majiangtupian/`。  
若你 fork 后替换为自己的牌面，请保持文件名与代码一致，或自行修改映射逻辑。

## 开源协议

本项目代码以 [MIT License](LICENSE) 发布。  
若你分发的牌面素材非本人创作，请自行确认素材版权与再分发许可。

## 贡献

欢迎 Issue / Pull Request。
