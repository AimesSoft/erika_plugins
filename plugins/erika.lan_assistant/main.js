// 局域网助手互联（erika.lan_assistant）
// 基于 Bern 原生跨设备 Agent 协议（bern::agent::peer）。
// 安装后在 Erika「设置 › 局域网与远程」原生生效，默认同局域网自动发现并免密直连；
// 本脚本仅负责跨设备互联能力的启停生命周期，不覆盖用户的本机服务配置。

function errorMessage(error) {
  if (!error) return '未知错误';
  if (typeof error === 'string') return error;
  if (error.message) return String(error.message);
  return String(error);
}

async function setPeerBridgeEnabled(enabled, phase) {
  if (typeof bern === 'undefined' || !bern || typeof bern.cli !== 'function') {
    dev.logError(
      '[局域网助手互联] ' +
        phase +
        '失败：当前 Erika 宿主未提供 bern.cli 能力，请升级至 0.2.0 及以上版本。'
    );
    return null;
  }
  try {
    return await bern.cli('erika.peer_set_enabled', { enabled: enabled });
  } catch (error) {
    dev.logError('[局域网助手互联] ' + phase + '失败：' + errorMessage(error));
    return null;
  }
}

function pluginOnInitialize() {
  return setPeerBridgeEnabled(true, '启用同步');
}

function pluginOnDestroy() {
  return setPeerBridgeEnabled(false, '停用同步');
}
