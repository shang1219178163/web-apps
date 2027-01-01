# 小应用集

网站只发布 `public/` 目录。首页使用相对链接，可在仓库子路径下运行。

| 应用 | 在线访问 |
| --- | --- |
| 首页 | <https://shang1219178163.github.io/web-apps/> |
| 1024 · 合而为一 | <https://shang1219178163.github.io/web-apps/game1024/> |
| 随机点名器 | <https://shang1219178163.github.io/web-apps/name_picker/> |
| 扫雷 | <https://shang1219178163.github.io/web-apps/minesweeper/> |
| 风格画廊 | <https://shang1219178163.github.io/web-apps/style-templates/> |

风格画廊收录 84 个演示页面，配套的构建说明、清单和原始数据保存在 `sources/style-templates/`，不随站点发布。

## 本地预览

在仓库根目录运行 `python3 -m http.server 8080 --bind 127.0.0.1 --directory public`，打开 <http://127.0.0.1:8080/>。

## 开发与发布

日常开发使用 `dev`，验证通过后将 `dev` 合并到 `main`，推送 `main` 触发部署。发布后切回 `dev`。手动部署也仅允许从 `main` 运行。

## 首次部署

1. 在 GitHub 创建空仓库 `web-apps`，将本地仓库关联到该远程仓库。
2. 在仓库的 Settings → Pages → Build and deployment 中将 Source 设为 GitHub Actions。
3. 提交并推送到 `main` 后，查看 Actions 中的「发布应用合集」。如果首次推送后才启用 Pages，可手动重新运行工作流。

后续每次推送到 `main` 都会发布整个站点。新增应用时，将静态文件放到 `public/应用目录/`，使用相对路径引用资源，并在 `public/index.html` 增加入口，并同步更新上方的在线链接。
