# Three.js Scene Lab · 多场景交互实验

**基于 Bruno Simon 原项目的个人学习与多场景交互实验。**

这个项目以 Bruno Simon 的 My Room in 3D 为基础，用来练习 Three.js 场景搭建、程序化建模、交互设计、浏览器音效和资源管理。原始房间与基础工程来自上游项目；本版本在此基础上扩展了房间交互、氛围系统和六个独立场景，并整理了加载、资源释放与构建流程。部分迭代在 AI 编程工具辅助下完成。

![七个场景的运行截图总览：房间、观星台、唱片店、邮局、温室、电车站与钟表铺](docs/images/scenes-overview.webp)

*当前版本的本地浏览器运行实拍。*

当前用于个人学习与私有源码备份。源码仓库：[loutaiyue/threejs-scene-lab](https://github.com/loutaiyue/threejs-scene-lab)。

## 来源与鸣谢

- 原作者：[Bruno Simon](https://bruno-simon.com/)
- 原始项目：[brunosimon/my-room-in-3d](https://github.com/brunosimon/my-room-in-3d)
- 原项目演示：[My Room in 3D](https://my-room-in-3d.vercel.app/)（这是上游演示，不是本版本的网站）

原始房间的模型、贴图及项目基础保留其来源信息；页面底部也保留了原作者与原仓库链接。本版本的新增场景与工程调整记录在 Git 提交历史中。

## 场景一览

当前共有七个可访问场景，沿用现有界面编号。下表路径以本地开发站点为起点。

| 场景 | 路径 | 可以探索的内容 |
| --- | --- | --- |
| 001 · 房间里的小事 | `/` | 电脑屏幕、咖啡、转椅；昼夜与灯光主题；雨雪、环境音和萤火虫奖励 |
| 002 · 山脊观星台 | `/?scene=observatory` | 望远镜姿态、虚构星图与引路灯 |
| 003 · 雨巷唱片店 | `/?scene=records` | 黑胶唱机与合成音效、霓虹招牌、街角雨景 |
| 004 · 潮汐邮局 | `/?scene=tide` | 寄信动画、航标灯、潮汐与浮动小船 |
| 005 · 雪夜温室 | `/?scene=greenhouse` | 浇水动画、暖灯、可开合天窗与飘雪 |
| 006 · 枫谷电车站 | `/?scene=maple` | 电车环线行驶、站台灯、可翻转线路牌 |
| 008 · 雨夜钟表铺 | `/?scene=clockwork` | 落地钟摆与齿轮、怀表上弦、独立工作灯 |

六个新增场景主要通过代码生成几何、材质与图案，无需额外下载场景模型。默认房间继续使用原项目的模型与媒体，并采用固定的 2048 × 2048 烘焙贴图。

<details>
<summary>查看交互近景：枫谷电车站与雨夜钟表铺</summary>

**枫谷电车站 · 电车交互**

点击电车进入近景，通过右侧详情按钮让电车关门并绕站行驶。

![枫谷电车站的电车近景，右侧显示详情介绍与“关门，出发”按钮](docs/images/maple-detail.webp)

**雨夜钟表铺 · 怀表修理台**

靠近修表台，查看打开的怀表、黄铜齿轮、工具与工作灯，并通过详情按钮为怀表上弦。

![雨夜钟表铺的修表台近景，展示怀表、工具与“为怀表上弦”按钮](docs/images/clockwork-detail.webp)

</details>

## 本地运行

使用 **Node.js 24**。当前受测版本为 Node.js **24.22.2**、npm **11.19.0**；`.nvmrc` 记录了对应的 Node 版本，CI 也读取此文件。

在项目根目录执行：

```bash
# 按锁文件安装依赖
npm ci

# 启动开发服务器
npm run dev
```

默认地址为 `http://localhost:8080/`。如果端口被占用，开发配置会选择其他端口，以终端输出为准。开发服务器会尝试自动打开浏览器。

### 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm ci` | 按 `package-lock.json` 安装依赖 |
| `npm run dev` | 启动本地开发服务器 |
| `npm test` | 运行场景、交互、加载与资源管理回归测试 |
| `npm run build` | 生成生产站点到 `dist/` |
| `npm run size` | 查看构建体积、分类和脚本 gzip 估算 |
| `npm run size -- --check` | 检查 12 MB 生产包预算及必要资源 |
| `npm run build:debug` | 生成包含 source map 的诊断构建 |

`build:debug` 会产生更大的构建产物。检查正式体积或部署前，重新执行普通的 `npm run build`。

## 交互方式

- 桌面端拖动环顾、滚轮缩放；右键／中键拖动，或按住 Shift／Ctrl 拖动进行平移。
- 触屏使用单指环顾、双指平移或缩放；也可直接点选物件。
- 点击场景热点或底部导航进入近景，使用详情按钮操作；按 **Esc** 或点击 **全景** 返回。
- 默认房间通过标题下方的入口前往其他场景；新增场景通过右上角菜单切换。
- 在首次打开页面的 URL 中加上 `#debug`，加载 Tweakpane、性能面板与调试用 OrbitControls；只在已打开页面上修改 hash 不会重新初始化。

场景切换会刷新页面。探索进度、寄信次数、电车行程和怀表上弦次数只在本次访问中保留；房间的时间、灯光主题、独立灯开关、天气和音量会尝试保存到 localStorage。浏览器禁用存储时，当前访问仍可操作。

声音需要用户点击后才会启动。唱片店音乐和房间环境音由浏览器本地合成；后台标签页会暂停相关音效，只有此前仍处于播放意愿的声音才会恢复。房间两块视频屏幕也会在后台暂停，主动暂停的屏幕不会因切回页面而恢复。

交互适配键盘焦点、竖屏布局与系统的减少动态效果偏好；不同场景按各自机制暂停后台动画。潮汐邮局的“寄信”只是本地动画，不会发送消息或提交数据。

## 工程结构

```text
src/
  script.js                    入口与场景启动
  index.html                   默认房间页面与原作者鸣谢
  Experience/
    Experience.js              共享相机、渲染与启动流程
    scenes.js                  场景注册与按需加载
    roomScene.js               默认房间入口
    Shared/                    场景切换、热点交互与资源释放工具
    Observatory/               山脊观星台
    RecordStore/               雨巷唱片店
    TidePost/                  潮汐邮局
    WinterGarden/              雪夜温室
    MapleStation/              枫谷电车站
    ClockworkShop/              雨夜钟表铺
static/                        房间模型、图片、视频与解码器源文件
docs/images/                   README 使用的场景总览与交互近景截图
bundler/                       Webpack 配置与体积比较基线
scripts/report-size.cjs        生产体积与资源完整性检查
tests/                         Node.js 回归测试
.github/workflows/ci.yml        安装、测试、构建与体积检查
```

技术基础为 Three.js r130、GSAP 与 Webpack 5。场景选择通过 URL 查询参数完成；未知或缺省场景会打开默认房间。新增场景按需加载，不会先下载默认房间的模型、视频和模型加载器。

## 构建体积与资源策略

生产构建保留七个场景和当前画质：

- 保留默认房间固定的 2K 烘焙贴图、原视频和模型。
- 仅在生产产物中排除旧 4K 贴图、未使用的 Basis 文件、Draco 编码器及备用解码器；这些源文件仍保留在 `static/`。
- 保留压缩模型需要的 JavaScript Draco 解码器，最多使用两个 worker，最后一组资源结算后释放 worker 与生成的 URL。
- 普通访问不加载调试工具；渲染保留原有抗锯齿、像素比和颜色设置，并移除了未使用的后处理对象。
- 生产环境默认不生成 source map，运行时、Three.js 核心与场景代码分块输出。

以最近一次优化构建为例，生产目录约 **11.13 MB**，相对 `bundler/size-baseline.json` 中记录的 **24.24 MB** 减少约 **54.1%**。源码仓库仍包含原始资源，大小与生产包不同；实际结果以当前 `npm run size` 为准。

体积报告会统计全部入口脚本。gzip 数字是逐文件估算，实际传输压缩取决于服务器配置；生产目录大小不等于每次访问的下载量，也不代表同等比例的帧率提升。

## 仓库与自动检查

GitHub Actions 在 push、pull request 或手动触发时执行：

```text
npm ci → npm test → npm run build → npm run size -- --check
```

工作流只进行验证，只有仓库内容读取权限，不发布网站。

源码备份保留 `src/`、`static/`、测试、配置和锁文件。`node_modules/`、`dist/`、`.cache/` 与 `.env*` 被忽略；不含真实凭据的 `.env.example` 可以提交。当前项目无需环境变量即可运行。

`package.json` 的 `private: true` 用于防止误发布到 npm；GitHub 仓库可见性仍需在 GitHub 上选择 **Private**。旧的自动切分支与推送脚本已移除，构建命令只负责生成文件。

## 后续部署说明

目前按私有源码备份整理。未来部署静态网站时，需要上传完整 `dist/`，包含全部异步 JavaScript、CSS、模型和媒体。

默认房间仍使用 `/assets/` 根路径；如果部署到 GitHub Pages 的仓库子目录，需先适配资源路径。页面中的社交分享地址目前沿用原演示域名，确定自己的站点地址后再更新。

## 权利与许可说明

当前 `package.json` 保留 `UNLICENSED`，本版本没有为上游代码、模型、贴图、视频及第三方库重新授予统一开源许可。公开、再分发或商用前，应分别确认相关代码与素材的许可。

保留原始来源、页面鸣谢和第三方说明；Draco 与 Basis 的说明分别位于 `static/draco/README.md`、`static/basis/README.md`，依赖包也保留各自的许可信息。
