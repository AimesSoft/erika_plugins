# JavaScript 弹幕引擎（Titan）

在 Erika 中驱动**原版外部 Bilibili Titan 弹幕引擎**，并直接映射至 Erika 原生 GPU 管线加速绘制。插件本体不包含任何翻译或拷贝的 Titan 排版代码，仅在首次启用排版时通过 `script.external` 拉取并校验原始 `titan-bundle.js`（SHA-256），在无 WebView 的轻量 DOM 桥接层中运行真实 Titan 布局引擎，再由 `liberika` GPU 原生绘制弹幕，在 Windows、macOS、Linux、iOS、Android 全平台均可流畅运行。

> 致谢：原作者 **Retr0**，基于 [AimesSoft/Nipaplay-plugins](https://github.com/AimesSoft/Nipaplay-plugins/tree/main/plugins/titan_danmaku_renderer) 适配为 Erika 原生插件与无头 GPU 渲染桥接。

![在真实番剧中启用原版 Titan 弹幕引擎并由 Erika 原生 GPU 管线流畅渲染高密度弹幕](media/demo.gif)

## 核心功能

- **原版 Titan 外部按需加载与 SHA-256 校验**：运行时按需下载原版 `titan-bundle.js` 并严格校验 SHA-256 摘要，校验通过后缓存于插件目录的 `requires/`，后续直接本地验签复用，杜绝篡改与版权混编问题。
- **无 WebView + 原生 GPU 加速绘制**：不拉起系统 WebView 进程，在 Erika 进程内 QuickJS-NG 上下文中通过轻量 DOM/时钟桥接获取 Titan 真实轨道排版轨迹，交由 `liberika` 原生 GPU 管线渲染。
- **完整模式与原生参数透传**：支持滚动、逆向、顶部固定与底部固定弹幕，完整保留 Titan 的 `trackGap` 碰撞高度间距补丁、速度倍率、持续时间、同屏密度、上限与防挡字幕等参数。
- **尊重宿主弹幕设置**：自动结合 Erika 弹幕设置中的显示区域、字号、不透明度及顶部/底部/滚动屏蔽选项。

## 使用方式

1. 安装并启用插件。
2. 前往 **设置 › 弹幕**，在弹幕渲染引擎中选择 **Titan（JavaScript 弹幕引擎）**。
3. 首次进入播放排版时，Erika 会自动拉取并校验外部 `titan-bundle.js` 并缓存到本地，之后即开即用。

## 设置（设置 › 弹幕）

| 设置项 | 默认值 | 说明 |
|------|--------|------|
| 速度倍率 | `1.0` | 整体弹幕运动速度倍率（`0.25` – `4.0`）。 |
| 基准持续时间（秒） | `4.5` | Titan 引擎基准弹幕持续时间（`1.5` – `20.0`）。 |
| 轨道间距比例 | `0.15` | 碰撞高度额外间距比例（`0.0` – `1.0`），不改变文字字号。 |
| 同屏密度系数 | `1.0` | Titan 同屏密度系数（`0.1` – `3.0`）。 |
| 最大同屏弹幕数 | `300` | 同时显示在画面上的弹幕上限（`10` – `2000`）。 |
| 字号倍率 | `1.0` | 相对宿主字号的缩放倍率（`0.4` – `2.5`）。 |
| 不透明度 | `0.9` | 引擎不透明度（`0.1` – `1.0`），与宿主不透明度相乘生效。 |
| 顶部留白（像素） | `8` | 虚拟画布顶部起始偏移（`0` – `200`）。 |
| 防挡字幕 | 关闭 | 开启后由 Titan 引擎预留底部字幕区域。 |
| 单条最大字数 | `50` | 超出后截断显示的字符上限（`5` – `200`）。 |

## 权限说明

- **弹幕引擎**（`danmaku.renderer`）：向 Erika 注册自定义弹幕排版引擎。
- **外部脚本**（`script.external`）：按 `pack.json` 中 `requires` 声明的 HTTPS 地址与 64 位 SHA-256 摘要，按需下载并加载外部原版 `titan-bundle.js`。

## 更新日志

### v2.0.0

- 改为通过 `script.external` 运行时按需下载并 SHA-256 校验原始 `titan-bundle.js`，通过无头 DOM 桥接将真实 Titan 排版结果直接交由 Erika 原生 GPU 管线绘制，零 WebView 依赖。
- 所有参数无缝融入 **设置 › 弹幕**，支持全平台实时调整并重排。

## 实机预览

![「设置 › 弹幕」顶部原生弹幕引擎选择器已切换为 Titan（JavaScript 弹幕引擎）](media/preview.png)

![「设置 › 弹幕」下方原生承载的 Titan 引擎全部 10 项轨道与显示参数](media/params.png)
