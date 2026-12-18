// Steam 状态同步（Erika 原生版）
// 原作者：Retr0（移植自 Nipaplay-plugins/steam_status_sync）
// 利用 Erika 内置远程访问 API（默认端口 1180）配合 NipaPlay-Steam-Bridge 将观看状态同步到 Steam。

var REMOTE_CONTROL_PORT_DEFAULT = 1180;

var pluginUIEntries = [
  {
    id: 'enable',
    placement: 'settings.remote',
    title: '启用 Steam 状态同步',
    enabled: false,
  },
  {
    id: 'remoteControlPort',
    placement: 'settings.remote',
    title: '远程控制端口',
    textSetting: {
      hintText: '1180',
      default: '1180',
    },
  },
  {
    id: 'bridgePath',
    placement: 'settings.remote',
    title: 'Bridge 可执行文件路径',
    textSetting: {
      hintText: '/path/to/nipaplay-steam-bridge',
      default: '',
    },
  },
  {
    id: 'steamUsername',
    placement: 'settings.remote',
    title: 'Steam 账号',
    textSetting: {
      hintText: 'STEAMUSERNAME',
      default: '',
    },
  },
  {
    id: 'steamPassword',
    placement: 'settings.remote',
    title: 'Steam 密码',
    textSetting: {
      hintText: 'STEAMPASSWORD',
      default: '',
      secret: true,
    },
  },
  {
    id: 'steamGuard',
    placement: 'settings.remote',
    title: 'Steam Guard 验证码',
    textSetting: {
      hintText: '留空在 Bridge 窗口验证',
      default: '',
      secret: true,
    },
  },
  {
    id: 'apiHost',
    placement: 'settings.remote',
    title: '远程控制地址',
    textSetting: {
      hintText: '127.0.0.1',
      default: '',
    },
  },
  {
    id: 'pollInterval',
    placement: 'settings.remote',
    title: '轮询间隔（毫秒）',
    textSetting: {
      hintText: '3000',
      default: '',
    },
  },
  {
    id: 'notPlayingText',
    placement: 'settings.remote',
    title: '未播放时的状态文字',
    textSetting: {
      hintText: '留空使用 Bridge 默认',
      default: '',
    },
  },
  {
    id: 'dataDirectory',
    placement: 'settings.remote',
    title: 'Bridge 数据目录',
    textSetting: {
      hintText: '留空使用程序旁 .steam-bridge-data/',
      default: '',
    },
  },
  {
    id: 'steamDebug',
    placement: 'settings.remote',
    title: '启用 Steam 调试日志',
    enabled: false,
  },
  {
    id: 'restartBridge',
    placement: 'settings.remote',
    title: '应用配置并重启 Bridge',
  },
];

var _enabled = false;

function readSwitch(key, fallback) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function') {
    return settings.getSwitch(key, fallback);
  }
  return !!fallback;
}

function readText(key, fallback) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getText === 'function') {
    return settings.getText(key, fallback);
  }
  return fallback == null ? '' : String(fallback);
}

function logInfo(message) {
  if (typeof dev !== 'undefined' && dev && typeof dev.log === 'function') {
    dev.log(message);
  }
}

function logErr(message) {
  if (typeof dev !== 'undefined' && dev && typeof dev.logError === 'function') {
    dev.logError(message);
  }
}

function syncUIState() {
  _enabled = readSwitch('enable', false);
  pluginUIEntries[0].enabled = _enabled;
  pluginUIEntries[10].enabled = readSwitch('steamDebug', false);
}

function _getRemoteControlPort() {
  var portStr = readText('remoteControlPort', String(REMOTE_CONTROL_PORT_DEFAULT));
  var port = parseInt(portStr, 10);
  return isNaN(port) || port <= 0 || port > 65535 ? REMOTE_CONTROL_PORT_DEFAULT : port;
}

function _buildBridgeEnv() {
  var port = _getRemoteControlPort();
  var env = { NIPAPLAY_API_PORT: String(port) };
  var fields = {
    STEAMUSERNAME: 'steamUsername',
    STEAMPASSWORD: 'steamPassword',
    STEAMGUARD: 'steamGuard',
    NIPAPLAY_API_HOST: 'apiHost',
    POLL_INTERVAL_MS: 'pollInterval',
    NOT_PLAYING_TEXT: 'notPlayingText',
    BRIDGE_DATA_DIR: 'dataDirectory',
  };
  for (var key in fields) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    var value = readText(fields[key], '');
    // 原样保留密码与用户输入文本；留空字段交由 Bridge 默认值或 .env 决定
    if (value !== '') env[key] = value;
  }
  if (readSwitch('steamDebug', false)) {
    env.STEAM_DEBUG = '1';
  }
  return env;
}

function _startBridgeIfNeeded() {
  var path = readText('bridgePath', '').trim();
  if (!path) {
    logInfo('Steam 状态同步：未配置 Bridge 路径，跳过自动启动');
    return false;
  }

  if (typeof process === 'undefined' || !process) {
    logErr('Steam 状态同步：当前宿主未提供进程管理接口');
    return false;
  }

  if (process.isRunning()) {
    logInfo('Steam 状态同步：Bridge 已在运行');
    return true;
  }

  var env = _buildBridgeEnv();
  logInfo('Steam 状态同步：正在启动 Bridge，路径: ' + path + '，端口: ' + env.NIPAPLAY_API_PORT);
  var result = process.start(path, [], env, { window: 'minimized' });
  if (result) {
    logInfo('Steam 状态同步：Bridge 启动命令已发送');
  } else {
    logErr('Steam 状态同步：Bridge 启动失败（process.start 返回 false）');
  }
  return !!result;
}

function _stopBridgeIfNeeded() {
  if (typeof process !== 'undefined' && process && process.isRunning()) {
    process.stop();
    logInfo('Steam 状态同步：Bridge 已停止');
  }
}

function pluginOnInitialize() {
  logInfo('Steam 状态同步插件初始化');
  syncUIState();
  if (_enabled) {
    _startBridgeIfNeeded();
  }
}

function pluginOnDestroy() {
  _stopBridgeIfNeeded();
  _enabled = false;
}

function pluginOnSuspend() {
  // 应用切到后台时保持 Bridge 运行
}

function pluginOnResume() {
  syncUIState();
  if (_enabled && typeof process !== 'undefined' && process && !process.isRunning()) {
    _startBridgeIfNeeded();
  }
}

function pluginOnEvent(event) {
  // Bridge 程序通过远程访问 API 轮询状态，无需处理播放事件
}

function pluginHandleUIAction(actionId) {
  if (actionId === 'enable') {
    syncUIState();
    if (_enabled) {
      _startBridgeIfNeeded();
    } else {
      _stopBridgeIfNeeded();
    }
    return null;
  }

  if (actionId === 'steamDebug') {
    syncUIState();
    return null;
  }

  if (actionId === 'restartBridge') {
    syncUIState();
    _stopBridgeIfNeeded();
    if (!_enabled) {
      return {
        type: 'text',
        title: 'Steam 状态同步',
        content: '请先开启「启用 Steam 状态同步」。',
      };
    }
    var path = readText('bridgePath', '').trim();
    if (!path) {
      return {
        type: 'text',
        title: 'Steam 状态同步',
        content: '尚未填写 Bridge 可执行文件路径。',
      };
    }
    _startBridgeIfNeeded();
    return {
      type: 'text',
      title: 'Steam 状态同步',
      content: '已提交重启请求（端口 ' + _getRemoteControlPort() + '）。如需查看日志或完成 Steam Guard 验证，请还原 Bridge 窗口。',
    };
  }

  return null;
}
