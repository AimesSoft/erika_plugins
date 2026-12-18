# Steam 状态同步

将 Erika 当前观看的番剧与分集信息实时同步到 Steam 状态（例如「CLANNAD AFTER STORY - 第22话 小小的手心」）。插件配置项直接集成在 **设置 › 局域网与远程** 中，紧挨着 Erika 的远程访问端口设置，配合 `NipaPlay-Steam-Bridge` 自动启停并注入环境变量。

> 致谢：原作者 **Retr0**，移植自 [AimesSoft/Nipaplay-plugins](https://github.com/AimesSoft/Nipaplay-plugins/tree/main/plugins/steam_status_sync)，桥接程序发布于 [makabaka11/NipaPlay-Steam-Bridge](https://github.com/makabaka11/NipaPlay-Steam-Bridge/releases/latest)。


![在「设置 › 局域网与远程」中原生承载的 Steam 状态同步配置分组](media/preview.png)

## 准备工作

1. 前往 [NipaPlay-Steam-Bridge Releases](https://github.com/makabaka11/NipaPlay-Steam-Bridge/releases/latest) 下载对应平台的可执行文件：
   - macOS Apple Silicon：`nipaplay-steam-bridge-macos-arm64`
   - Linux x64：`nipaplay-steam-bridge-linux-x64`
   - Windows x64：`nipaplay-steam-bridge-windows-x64.exe`
   - macOS / Linux 下载后请执行 `chmod +x` 赋予可执行权限（macOS 如遇安全提示可执行 `xattr -d com.apple.quarantine`）。
2. 在 Erika 的 **设置 › 局域网与远程** 中开启远程访问服务，确认端口（默认 `1180`）。

## 使用方式

1. 安装并启用插件，前往 **设置 › 局域网与远程** 找到「Steam 状态同步」分组。
2. 填写 **Bridge 可执行文件路径**、**Steam 账号** 与 **Steam 密码**（密码与验证码输入框自动遮蔽，仅保存在本机）。
3. 开启 **启用 Steam 状态同步**，修改配置后点击 **应用配置并重启 Bridge** 使改动生效。
4. 首次登录可在 Bridge 窗口中完成 Steam Guard 验证；凭证保存至 `.steam-bridge-data/refresh-token.txt` 后，后续启动免重复验证。

## 设置与环境变量映射（设置 › 局域网与远程）

| 设置项 | 对应环境变量 | 默认值 / 说明 |
|------|--------------|---------------|
| 启用 Steam 状态同步 | - | 总开关，开启后随 Erika 自动启停 Bridge。 |
| 远程控制端口 | `NIPAPLAY_API_PORT` | 默认 `1180`，需与 Erika 远程访问端口一致。 |
| Bridge 可执行文件路径 | - | 留空时不自动启动，可手动在终端运行 Bridge。 |
| Steam 账号 | `STEAMUSERNAME` | 首次登录必需。 |
| Steam 密码 | `STEAMPASSWORD` | 密码框遮蔽输入，原样传递不裁剪空格。 |
| Steam Guard 验证码 | `STEAMGUARD` | 密码框遮蔽输入，留空在 Bridge 窗口交互验证。 |
| 远程控制地址 | `NIPAPLAY_API_HOST` | 留空默认 `127.0.0.1`。 |
| 轮询间隔（毫秒） | `POLL_INTERVAL_MS` | 留空默认 `3000`。 |
| 未播放时的状态文字 | `NOT_PLAYING_TEXT` | 留空使用 Bridge 默认文字。 |
| Bridge 数据目录 | `BRIDGE_DATA_DIR` | 留空使用程序旁 `.steam-bridge-data/`。 |
| 启用 Steam 调试日志 | `STEAM_DEBUG=1` | 开启后在 Bridge 窗口输出调试日志，重启生效。 |
| 应用配置并重启 Bridge | - | 停止并按当前最新配置重启 Bridge 进程。 |

## 权限说明

- **本地存储**（`storage`）：保留本机配置存储权限声明。
- **播放控制**（`player.control`）：关联播放状态与远程访问能力。
- **系统覆写**（`system.override`）：通过环境变量启动与停止本机 Bridge 子进程。
- **界面提示**（`ui.dialog`）：点击「应用配置并重启 Bridge」时展示执行状态反馈。

## 更新日志

### v2.2.0

- 重写为纯 Erika 原生插件，全部设置项无缝融入 **设置 › 局域网与远程**。
- 密码与 Steam Guard 验证码字段升级为原生 `secret: true` 遮蔽输入框。
- 适配 Erika 原生开关持久化语义，修复开关二次翻转问题，编辑配置不再反复弹窗打扰。
