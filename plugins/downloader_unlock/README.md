# 下载器解锁

在受限平台上强制解锁 Erika 内置下载器功能。安装并启用后，直接在 **设置 › 下载** 中通过原生开关一键控制。

> 致谢：原作者 **Retr0**，移植自 [AimesSoft/Nipaplay-plugins](https://github.com/AimesSoft/Nipaplay-plugins/tree/main/plugins/downloader_unlock)。


![在「设置 › 下载」原生页面中提供的「强制解锁下载器」开关](media/preview.png)

## 设置（设置 › 下载）

| 设置项 | 默认值 | 说明 |
|------|--------|------|
| 强制解锁下载器 | 关闭 | 开启后放开受限平台上的内置下载器入口；关闭或停用插件时自动恢复默认状态。 |

## 权限说明

- **系统覆写**（`system.override`）：控制下载器功能的强制解锁状态。
- **本地存储**（`storage`）：保留兼容存储权限声明。

## 更新日志

### v2.0.0

- 重写为纯 Erika 原生插件，由动作按钮升级为 **设置 › 下载** 原生开关，即时同步生效。
