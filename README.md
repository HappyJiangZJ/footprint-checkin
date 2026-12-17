# 足迹打卡 📍

一个运行在 iPhone 上的探店打卡 PWA（网页应用）：把你去过的**景点 🏞️、美食 🍜、酒馆 🍺**标记在地图上，打分、写评论、传照片，还能维护一份"想去清单"。

数据全部保存在手机本地，无需注册、无服务器、不上传任何信息。

---

## 功能一览

| 功能 | 说明 |
|---|---|
| 🗺️ 地图 | 高德地图，支持定位、搜索任意地点 |
| 🔍 地点搜索 | 像地图 App 一样搜店名，点击结果直接打卡 |
| 📌 打卡 | 星级评分（1-5 星）+ 文字评论 + 照片（拍照/相册，自动压缩） |
| 🏷️ 分类管理 | 景点 / 美食 / 酒馆三类，地图标记、列表筛选全部分类管理 |
| ⭐ 想去清单 | 标记想去的地点并写备注，打卡后自动移出清单 |
| 🔁 多次打卡 | 同一地点可多次打卡，自动合并记录并算平均分 |
| 📴 离线可用 | 记录和照片本地存储，离线可看（地图/搜索需联网） |
| 💾 备份 | 一键导出/导入 JSON 备份（含照片），换机不丢数据 |

## 目录结构

```
├── index.html              页面骨架（四个标签页）
├── manifest.webmanifest    PWA 清单（添加到主屏幕用）
├── sw.js                   Service Worker（离线缓存）
├── css/style.css           全部样式（含深色模式）
├── js/
│   ├── main.js             入口：标签路由、全局刷新
│   ├── config.js           ★ 全局配置：分类定义、版本号
│   ├── util.js             工具：坐标转换、照片压缩、弹层、Toast
│   ├── storage.js          ★ 数据层：IndexedDB 增删改查 + 备份
│   ├── map.js              ★ 地图层：高德加载/搜索/定位/标记
│   └── views/              各页面逻辑
│       ├── map.js          地图页（搜索、选点）
│       ├── form.js         打卡表单 / 想去表单 / 编辑
│       ├── list.js         记录列表
│       ├── detail.js       地点详情 + 打卡历史
│       ├── wishlist.js     想去清单
│       └── settings.js     设置页
├── icons/                  应用图标
└── tools/gen-icons.mjs     图标生成脚本（node tools/gen-icons.mjs）
```

标 ★ 的三个文件是后续迭代的主要扩展点。

## 快速开始（本地预览）

需要先申请高德 Key（见下文），然后：

```bash
# 方式一（推荐）：项目自带开发服务器
# 已修正 Windows 下 .js 被当作 text/plain 导致页面点击无反应的问题，且禁用缓存
python tools/dev-server.py          # 默认 8000 端口，换端口：python tools/dev-server.py 3000

# 方式二：Node
npx serve .
```

浏览器打开 `http://localhost:8000`，在「设置」页填入高德 Key 即可。

> 电脑浏览器也能用（推荐 Chrome/Edge 的开发者工具切换到 iPhone 视图测试）。
> 手机要访问电脑的话需要同一 Wi-Fi + 用电脑 IP 访问，但 **iPhone 的定位功能只在 HTTPS 或 localhost 下可用**，所以真机定位请部署后再测。

## 申请高德 Key（免费，约 3 分钟）

1. 电脑打开 [lbs.amap.com](https://lbs.amap.com)，注册账号（需实名认证）
2. 进入控制台 → 应用管理 → 我的应用 → **创建新应用**（名称随意，如"足迹打卡"）
3. 在应用下点**添加 Key**：
   - 服务平台选 **「Web端(JS API)」**
   - 生成后复制 **Key**；若页面同时显示**安全密钥（jscode）**，一并复制
4. 打开本应用 → 设置页 → 粘贴保存

> 个人使用免费额度非常充足（日地图展示 30 万次）。Key 保存在你手机本地，不会随代码泄露。

## 部署到 GitHub Pages（免费 HTTPS）

1. 在 GitHub 创建一个仓库：**必须选 Public**（免费账户的私有仓库无法使用 Pages），不要勾选初始化 README
2. 推送代码：
   ```bash
   git remote add origin https://github.com/<你的用户名>/<仓库名>.git
   git push -u origin main
   ```
   首次推送会弹出浏览器窗口登录 GitHub 授权
3. 仓库 **Settings → Pages → Build and deployment → Source** 选 **Deploy from a branch**，分支选 `main` / `(root)` → Save
4. 等 1-2 分钟，页面顶部出现绿色 "Your site is live"，访问 `https://<用户名>.github.io/<仓库名>/`

部署后注意：

- **数据不互通**：localhost 和 github.io 是两个独立存储。想迁移测试期数据，先在本机「设置 → 导出备份」，再到线上「导入备份」；高德 Key 也需要在手机上重新填一次
- **可选加固**：在高德控制台给 Key 的安全设置里加域名白名单（`<用户名>.github.io` 和 `localhost`），防止 Key 被别人的网站盗用
- 以后更新代码：本地改完 `git add . && git commit -m "说明" && git push`，Pages 自动重新部署

## 装进 iPhone

1. 用 **Safari** 打开上面的网址（微信内置浏览器不行，需用 Safari）
2. 点底部**分享**按钮 → 上滑 → **添加到主屏幕**
3. 从主屏幕图标进入，即是全屏 App 体验

权限说明：首次使用定位/拍照时 iOS 会弹窗询问，允许即可；也可以在系统设置里随时开关。

## 数据与隐私

- 所有数据（含照片）只存在设备的浏览器本地存储（IndexedDB）里
- 清理 Safari 网站数据、删除 PWA 都会清掉数据——**换机或重装前记得先在设置页导出备份**
- 备份 JSON 含照片（Base64），文件较大属正常

## 如何迭代扩展

**加新分类**（如"咖啡☕"、"展览🎨"）：只需改 [js/config.js](js/config.js) 的 `CATEGORIES` 数组加一行，地图标记、筛选器、表单自动适配。

**数据库升级**：改 `DB_VERSION` + 在 [js/storage.js](js/storage.js) 的 `onupgradeneeded` 里加迁移分支，老用户数据自动保留。

**改了前端文件后**：把 [sw.js](sw.js) 里 `CACHE` 版本号 +1，用户端才会拉到新版本。

**重新生成图标**：改 `tools/gen-icons.mjs` 里的图形参数后运行 `node tools/gen-icons.mjs`。

### 路线图（占位，按需实现）

- [ ] 统计页：打卡热力、月度总结、分类占比
- [ ] 分享卡片：把一次打卡生成图片保存/分享
- [ ] 照片九宫格视图按时间轴浏览
- [ ] 云端同步（可用 GitHub Gist / WebDAV 做免费同步通道）
- [ ] 标签系统（在分类之外支持自定义标签）
- [ ] 搜索自己的记录（按名称/评论模糊搜索）

## 常见问题

**页面能打开，但点什么都没反应？** 多半是 `.js` 文件被服务器以 `text/plain` 类型返回（Windows 上 `python -m http.server` 的注册表问题），浏览器会静默拒绝执行模块脚本。请改用 `python tools/dev-server.py` 启动。页面出错时顶部会出现红色错误条，方便定位。

**填了 Key 但地图不显示？** 高德在 Key 校验失败时不报错、只留空白。按顺序检查：① Key 和安全密钥 **jscode 是否成对填写**（2021年12月后申请的 Key 必须填 jscode，两者在控制台并排显示）；② Key 类型是否为「**Web端(JS API)**」；③ 网络能否访问 `webapi.amap.com`。页面加载超过 12 秒会自动弹出排查清单。

**iPhone 上无法定位？** 确认是 HTTPS 地址（GitHub Pages 天然满足）；系统设置 → 隐私与安全性 → 定位服务 → Safari（或对应 PWA）允许。

**搜索没有结果？** 高德搜索在国内数据最全；国外地点建议用地图中心选点（＋按钮）手动添加。
