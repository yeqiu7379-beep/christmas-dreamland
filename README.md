# ✦ Christmas Dreamland · 圣诞梦境

**🔗 在线体验（GitHub Pages）：<https://yeqiu7379-beep.github.io/christmas-dreamland/>**

一个可自由探索的 **互动式 3D 圣诞夜小镇**，使用 Three.js（本地打包，可离线运行）、原生 ES Modules、HTML5 / CSS3 与 Web Audio API 从零构建。没有外部图片与音频素材：所有贴图由 Canvas 程序化绘制，全部音乐与音效由 Web Audio 实时合成。

> 午夜蓝的雪夜、柔和的月光、温暖的金色窗灯、飘雪与极光——走进灯火，装点巨松，寻找藏起来的六份礼物，再推门去壁炉小屋烤烤火。

---

## 直接打开 / 发给别人

| 方式 | 用什么 | 说明 |
| --- | --- | --- |
| 单文件离线版 | `dist/Christmas-Dreamland.html` | **双击即可打开，不用服务器、不用联网**。一个 831 KB 的 HTML 文件，发给别人对方双击也能玩（电脑 / 手机浏览器均可）。首次打开需联网加载一次衬线字体，离线时会退回系统字体，不影响游玩。 |
| 静态网站版 | `dist/site/` 整个文件夹 | 用于托管上线（GitHub Pages / Cloudflare Pages / Netlify / Vercel / 校园服务器等），作用与源码目录相同，只是不包含构建工具。 |
| 本地源码运行 | 下文的 `start.bat` / `node server.mjs` | 开发与调试用。 |

---

## 快速开始（源码运行）

> 源码目录里的 `index.html` 使用 ES Module，需要通过 HTTP 访问，**不能直接双击**；想直接双击请用 `dist/Christmas-Dreamland.html`。

**方式一：Windows 一键启动**

双击 `start.bat`（优先使用 Node，自动打开浏览器；没有 Node 时回退到 Python）。

**方式二：命令行**

```powershell
# 在项目目录下
node server.mjs            # 默认 http://localhost:5173/ ，自动打开浏览器
node server.mjs 8080       # 指定端口
node server.mjs --no-open  # 不自动打开浏览器

# 或者任何静态服务器，例如
python -m http.server 5173
```

推荐使用最新版桌面浏览器：Chrome / Edge / Firefox / Safari（需要 WebGL2）。建议佩戴耳机或使用音箱。

---

## 操作说明

| 操作 | 效果 |
| --- | --- |
| 鼠标左键拖拽 | 旋转视角（环绕探索） |
| 滚轮 | 拉近 / 推远镜头（4.5 – 31 m） |
| `W` `A` `S` `D` / 方向键 | 相对镜头方向在小镇中漫步（有边界与建筑碰撞） |
| `Shift` | 疾行 |
| 鼠标左键单击场景物体 | 触发互动（树上挂装饰、开礼物、与建筑互动、进小屋、点圣诞袜与炉火） |
| 底部 6 个图标 | 打开 圣诞树 / 卡片 / 风雪 / 礼物 / 音乐 / 设置 面板 |
| `Esc` | 关闭弹窗 → 离开壁炉小屋 → 关闭面板 |

### 手机 / 平板（触屏）

检测到触屏设备后会自动进入触屏模式，并默认切到「流畅」画质：

| 操作 | 效果 |
| --- | --- |
| 左下角虚拟摇杆 | 在镇子里行走（推得越远走得越快）；木屋内同样可用 |
| 单指拖动屏幕 | 旋转视角 |
| 双指捏合 / 张开 | 拉近 / 推远镜头 |
| 轻点场景物体 | 触发互动（挂装饰、开礼物、进小屋、点圣诞袜与炉火……） |
| 底部 6 个图标 | 打开 圣诞树 / 卡片 / 风雪 / 礼物 / 音乐 / 设置 面板（面板以底部抽屉形式出现） |
| 木屋顶部「离开小屋」 | 离开壁炉小屋 |

---

## 游戏玩法

### 🎄 圣诞树装饰系统
* 广场中央 17 m 的圣诞巨松初始处于“沉睡”状态，点击面板中的 **点亮圣诞树** 或直接点击巨松旁的按钮，灯火会自树根一路蔓延到树顶星辰。
* **直接点击圣诞树**即可挂上一枚彩球（共 30 个槽位，实例化渲染，带弹出动画与火花）。
* 6 套彩灯配色：暖金 / 冰蓝 / 红宝石 / 祖母绿 / 玫瑰金 / 极光。
* 5 种灯光模式：常亮 / 闪烁 / 流光（追逐波浪）/ 彩虹（色相流动）/ 呼吸。

### ✎ 圣诞树心愿卡片（多人共享）
* 打开底部 **卡片** 面板写一张小卡片（正文最多 40 字，可留署名、留空则显示「匿名旅人」），点「挂到圣诞树上」。
* 卡片会画在一张泛黄的纸卡上，挂在巨松各层枝檐下的细绳上轻轻摇晃；**所有打开同一个链接的人看到的是同一棵树上的同一批卡片**，别人新写的卡片每 25 秒自动出现（并弹出提示），也可以点「↻ 刷新」立即拉取。
* 直接点击树上任意一张卡片，会弹出这张卡片的完整内容、署名与日期；面板的列表里也能看到全部卡片（自己写的带金色标记）。
* 卡片通过免注册的公共文本存储（textdb.online）共享，不需要登录；刷新页面或隔天再来，卡片仍在（数据保存在你的浏览器 + 公共存储里，最多保留最近 150 张、树上最多同时挂 24 张）。
* 网络不好时也能写：卡片会先存在本机并显示「待同步 N」，联网后点刷新或等它自动重试就会同步给大家。

### ❄ 动态天气
* GPU 粒子雪花（单次 Draw Call，最多 9000 片），支持密度、风向（360° 罗盘）、风力实时调节。
* 3 个预设：小雪 / 中雪 / 暴雪。暴雪会联动：能见度（体积雾密度）、曝光、风声/呼啸音效、地面雪雾。
* 顶部天气徽章实时显示“天气 · 风向”。

### 🏘 场景探索
* 中央圣诞广场（星徽石板 + 环形灯串）、4 条积雪小路、9 栋都铎式木筋墙欧式木屋、**圣诞老人工作室**、**圣诞礼品店**、**壁炉小屋**、结冰的湖与木栈道 / 小船、12 盏路灯、8 组下垂灯串、雪堆、木栅栏、近景松树、260 棵远景松林与 12 座雪山。
* 点击任意建筑会弹出专属卡片：木屋有四个小故事，工作室可“摇响雪橇铃”触发铃声 + 烟花特效，礼品店会为尚未找到的礼物点亮 **14 秒金色光柱**。

### 🎁 神秘礼物
* 镇上藏着 **6 份礼盒**（树脚、冰湖栈道、木屋门廊、雪堆旁……带柔和光晕与轻微呼吸浮动）。
* 点击后播放“摇晃 → 盒盖弹飞 → 火花绽放”的开箱动画，并呈现 6 份不同的祝福卡片。
* 找齐全部 6 份将触发 **极光 + 烟花** 庆祝。

### 🔥 壁炉小屋
* 点击小镇西南角的原木小屋，淡入淡出进入 **可走动的室内**。
* 96 粒子着色器火焰 + 火光精灵；点击壁炉可 **添柴 / 熄灭炉火**（联动火光强度、室内亮度与炉火噼啪音效）。
* 4 只圣诞袜，点击各有不同的 **小惊喜**，弹出小礼盒与火花。
* 木屋内有小圣诞树（彩灯闪烁）、书架、扶手椅、地毯、雪夜窗与壁炉上方的油画。

### 🎵 音乐系统
* 3 首曲目：**Silent Night · 平安夜**、**Jingle Bells · 铃儿响叮当**、**Dreamland Waltz · 梦境圆舞曲（原创）**，全部为实时合成的八音盒 / 铃音 / 弦乐铺底 / 低音 / 雪橇铃。
* 播放/暂停、上一首/下一首、曲目切换、音乐音量、音效音量、背景音乐 / 音效 / 环境氛围独立开关。
* 所有交互音效（UI、挂饰、点亮、开礼、圣诞袜、雪橇铃、添柴等）均由 Web Audio 合成。

---

## 画质与性能

设置面板提供三档画质（首次启动会根据 GPU 自动判档，之后记住你的选择）：

| 档位 | DPR | Bloom 分辨率 / 强度 | 阴影 | 路灯点光源 | 飘雪比例 | 适用 |
| --- | --- | --- | --- | --- | --- | --- |
| 流畅 low | 1.0 | 0.50 / 0.30 | 关闭 | 0 盏 | 34% | 集成显卡 / 老设备 |
| 均衡 medium | 1.35 | 0.65 / 0.40 | 1024 PCF | 2 盏 | 62% | 主流轻薄本 |
| 电影 high | 2.0 | 1.00 / 0.50 | 2048 PCF | 4 盏 | 100% | 独立显卡 |

优化手段：
* 静态建筑 / 装饰通过 `MeshBuilder` 按材质合并几何体；彩灯、挂饰、远景松林、雪堆、灯串彩灯均使用 `InstancedMesh`。
* 雪花为单一 GPU `Points` 着色器（在着色器内回绕，CPU 零逐粒更新）。
* 后期链：RenderPass → UnrealBloomPass（半分辨率）→ OutputPass（ACES 色调映射）→ 调色 Pass（暗角、冷暗部/暖高光分离色调、胶片颗粒）。
* 设置中可单独开关 Bloom 与月光阴影。

---

## 项目结构

```
christmas-dreamland/
├── index.html                 入口页面（importmap + 全套 UI DOM）
├── start.bat                  Windows 一键启动
├── server.mjs                 零依赖静态服务器（默认 5173）
├── css/
│   └── style.css              玻璃拟态 + 金色衬线 UI 样式
├── vendor/three/              Three.js r187 本地打包（build + 所需 addons）
└── src/
    ├── main.js                入口：启动进度、主循环、事件编排
    ├── core/
    │   ├── SceneManager.js    WebGL 渲染器、相机、后期链、画质预设、GPU 判档
    │   ├── Textures.js        Canvas 程序化纹理（木纹、灰泥、雪、石、冰、招牌字…）
    │   └── Utils.js           数学与噪声工具
    ├── world/
    │   ├── World.js           世界装配、室内外切换、碰撞体注册
    │   ├── Layout.js          小镇布局数据（角度、道路、建筑、礼物坐标）
    │   ├── Ground.js          地形、广场、雪路、冰湖与栈道
    │   ├── SkyDome.js         程序化夜空（星空、月亮、极光帘幕）
    │   ├── Materials.js       共享 PBR 材质表
    │   ├── MeshBuilder.js     按材质合并几何的构建器
    │   ├── BuildingFactory.js 木屋 / 工作室 / 礼品店 / 小屋的建模函数
    │   ├── TreeSystem.js      巨型圣诞树、彩灯、挂饰、点亮波
    │   └── Decorations.js     路灯、灯串、雪堆、栅栏、松林、雪山、炊烟
    ├── systems/
    │   ├── LightManager.js    环境光、半球光、月光阴影、路灯、树光、炉火
    │   ├── WeatherSystem.js   雪花着色器、风、雾耦合、雪雾、天气预设
    │   ├── Particles.js       通用火花粒子池（开礼、烟花、挂饰、添柴）
    │   ├── AudioSystem.js     Web Audio 合成：3 首曲子 + 环境 + 全部音效
    │   └── InteractionSystem.js 环绕相机、WASD 漫游、碰撞、射线拾取
    ├── entities/
    │   ├── GiftSystem.js      6 份隐藏礼盒与开箱动画、祝福文案
    │   ├── WishCardSystem.js  圣诞树心愿卡片：纸卡绘制、挂树、TextDB 共享与离线兜底
    │   └── FireplaceCabin.js  小木屋室内：壁炉火焰、圣诞袜、互动
    └── ui/
        └── UIController.js    DOM UI 控制（面板、弹窗、提示、淡入淡出）
```

### 重新打包（单文件 / 静态站点）

修改 `src/`、`css/` 或 `index.html` 后，在 `tools/` 目录执行（首次需要 `npm install`，已装过可跳过）：

```powershell
cd tools
node build-single.mjs
```

会同时刷新：

* `dist/Christmas-Dreamland.html` — 单文件离线版（esbuild 打包全部 JS、内联 CSS、去掉 importmap）
* `dist/site/` — 静态站点版（`index.html` + `css/` + `src/` + `vendor/` + `preview/og-cover.jpg`）

或者把 `dist/site/` 整个文件夹拖到 Netlify Drop / Cloudflare Pages 等静态托管即可（`index.html` 里的 `og:image` / `og:url` 目前指向 GitHub Pages 地址，换域名时记得同步改一下）。

### 更新线上网站（GitHub Pages）

改完 `src/`、`css/`、`index.html` 后，在 `tools/` 下依次执行：

```powershell
node build-single.mjs
$env:GITHUB_TOKEN = "ghp_你的令牌"   # GitHub → Settings → Developer settings → Personal access tokens (classic)，勾选 repo
node deploy-github.mjs              # 上传 dist/site 到 yeqiu7379-beep/christmas-dreamland 并等待上线
```

`deploy-github.mjs` 直接调用 GitHub REST API（不需要安装 git），会自动建仓库（如果没有）、提交全部文件、开启 Pages 并轮询到线上可访问为止。
仓库地址：<https://github.com/yeqiu7379-beep/christmas-dreamland>

### 调试

浏览器控制台中 `window.__dreamland` 暴露了应用实例（如 `__dreamland.applyQuality('medium')`、`__dreamland.weather.setPreset('blizzard')`、`__dreamland.enterCabin()`），便于调试。

---

## 常见问题

* **页面打开后黑屏 / 一直停在加载？** 源码版请确认是通过 `http://localhost:...` 访问（或直接用 `dist/Christmas-Dreamland.html`），并使用支持 WebGL2 的浏览器；若有报错，首页会显示可读的提示条。
* **发给别人后对方打不开？** 请确认发的是 `dist/Christmas-Dreamland.html` 这一个文件，并且对方用的是 Chrome / Edge / Safari / Firefox 等现代浏览器（微信内置浏览器建议点右上角“在浏览器打开”）。
* **想分享到社交平台时的封面图**：`preview/og-cover.jpg`（1200×630），站点版 `index.html` 已写好 `og:image` 元标签；托管上线后若要微信 / QQ 抓取封面，把其中的相对路径改成你的正式域名绝对地址即可。
* **没有声音？** 浏览器要求用户手势后才能播放音频——点击“推门而入”即会启动音频；请检查系统音量以及音乐面板的开关与音量滑块。
* **觉得卡顿？** 在“设置”中切换到「流畅」，或关闭 Bloom / 月光阴影。
* **心愿卡片存在哪里？会一直保留吗？** 卡片保存在公共文本存储 textdb.online 的一个共享 key 上（`src/entities/WishCardSystem.js` 顶部的 `STORE_KEY`），免注册、无需服务器；该服务会在大约 30 天无人访问后自动清理这份数据，且每台设备每天最多写 20 张（两次提交间隔 5 秒）。如果以后要长期保存，可以把 `STORE_KEY` 换成自己的存储服务地址（文件顶部的 `_readRemote` / `_writeRemote` 两个方法就是全部读写逻辑）。