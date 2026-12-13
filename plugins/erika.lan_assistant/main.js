// 局域网助手互联（erika.lan_assistant）
// 基于 Bern 原生跨设备 Agent 协议（bern::agent::peer），在同局域网多台 Erika 之间
// 提供手动配对、Bearer 密钥认证、入站授权控制与远端助手委派能力。

var DEFAULT_PORT = 19840;
var DEFAULT_AUTH_MODE = 'token_only';
var DEFAULT_PEER_PERMISSIONS = 'full';
var DISCOVER_TIMEOUT_MS = 1500;

var pluginUIEntries = [
  {
    id: 'serverEnabled',
    title: '允许局域网其他 Erika 助手操作本机',
    description: '开启后在本机启动局域网助手服务（PeerServer），供已配对的同局域网 Erika 助手安全连接。',
    enabled: false,
  },
  {
    id: 'discoverable',
    title: '开启局域网设备发现',
    description: '通过局域网 UDP 广播（PeerBeacon）让附近 Erika 扫描到本机地址与名称，不影响手动地址连接。',
    enabled: true,
  },
  {
    id: 'deviceName',
    title: '本机设备名称',
    description: '展示给局域网其他设备的名称（如 Mac / bern-pc）；留空则使用系统主机名。',
    textSetting: { hintText: '例如 Mac 或 bern-pc', default: '' },
  },
  {
    id: 'port',
    title: '本机监听端口',
    description: '本机局域网助手 HTTP 服务监听端口，默认 19840（0 到 65535）。',
    textSetting: { hintText: '19840', default: '19840' },
  },
  {
    id: 'authMode',
    title: '入站授权模式',
    description: 'token_only（凭密钥直通）/ token_and_approval（密钥 + 本机弹窗确认）/ read_only（仅允许只读查询）。',
    textSetting: { hintText: 'token_only', default: 'token_only' },
  },
  {
    id: 'customToken',
    title: '手动设置本机访问密钥',
    description: '留空则保留现有密钥或自动生成 64 位随机密钥；如需固定密钥可在此填写后点击「应用本机服务配置」。',
    textSetting: { hintText: '留空自动生成', default: '' },
  },
  {
    id: 'applyServerConfig',
    title: '应用本机服务配置',
    description: '保存上述本机服务参数并立即热更新局域网助手服务。',
  },
  {
    id: 'showLocalConnection',
    title: '查看本机连接地址与访问密钥',
    description: '显示本机全部局域网 http://<IP>:<端口> 地址与当前访问密钥，方便复制到另一台电脑配对。',
  },
  {
    id: 'regenerateToken',
    title: '重新生成本机访问密钥',
    description: '立即轮换新的 64 位随机访问密钥并热更新服务，旧密钥将立刻失效。',
  },
  {
    id: 'discoverPeers',
    title: '扫描局域网内的 Erika 设备',
    description: '发送局域网 UDP 探测（1.5 秒），列出附近已开启发现的 Erika 设备名称与连接地址。',
  },
  {
    id: 'peerName',
    title: '远端设备名称',
    description: '给目标电脑起一个易记的名称（如 bern-pc），之后可在助手对话里直接用这个名字指派任务。',
    textSetting: { hintText: '例如 bern-pc', default: '' },
  },
  {
    id: 'peerUrl',
    title: '远端服务地址',
    description: '填写对方「查看本机连接地址与访问密钥」中展示的地址，例如 http://192.168.1.20:19840。',
    textSetting: { hintText: 'http://192.168.1.20:19840', default: '' },
  },
  {
    id: 'peerToken',
    title: '远端访问密钥',
    description: '填写对方 Erika 的访问密钥；更新已存在设备时留空可沿用原密钥。',
    textSetting: { hintText: '从对方设备复制访问密钥', default: '' },
  },
  {
    id: 'peerPermissions',
    title: '远端权限',
    description: 'full（助手委派 + 命令，默认）/ ask（仅助手委派）/ cli（仅远程命令）。',
    textSetting: { hintText: 'full', default: 'full' },
  },
  {
    id: 'upsertAndProbePeer',
    title: '添加/更新远端设备并测试连接',
    description: '保存上方远端设备信息并立即探测连通性与密钥认证。',
  },
  {
    id: 'listPeers',
    title: '查看已配对远端设备',
    description: '列出当前已保存的所有远端 Erika 节点名称、地址与能力开关（不展示明文密钥）。',
  },
  {
    id: 'removePeer',
    title: '移除上述名称的远端设备',
    description: '按上方「远端设备名称」移除对应已配对设备并清除其本地密钥。',
  },
];

function findEntry(entryId) {
  for (var i = 0; i < pluginUIEntries.length; i++) {
    if (pluginUIEntries[i].id === entryId) return pluginUIEntries[i];
  }
  return null;
}

function syncSwitchEntriesFromSettings() {
  var serverEntry = findEntry('serverEnabled');
  if (serverEntry) serverEntry.enabled = settings.getSwitch('serverEnabled', false);
  var discoverEntry = findEntry('discoverable');
  if (discoverEntry) discoverEntry.enabled = settings.getSwitch('discoverable', true);
}

function errorMessage(error) {
  if (!error) return '未知错误';
  if (typeof error === 'string') return error;
  if (error.message) return String(error.message);
  return String(error);
}

function showDialogResult(title, content) {
  ui.showDialog(title, content);
  return { type: 'text', title: title, content: content };
}

async function callPeerCli(command, params) {
  if (typeof bern === 'undefined' || !bern || typeof bern.cli !== 'function') {
    throw new Error('当前 Erika 宿主未提供 bern.cli 能力，请升级至 0.1.5 及以上版本。');
  }
  var raw = await bern.cli(command, params || {});
  if (typeof raw === 'string') {
    var trimmed = raw.trim();
    if (!trimmed) return {};
    try {
      return JSON.parse(trimmed);
    } catch (e) {
      return { raw: trimmed };
    }
  }
  return raw == null ? {} : raw;
}

function parsePort(raw) {
  var text = String(raw == null ? '' : raw).trim();
  if (!text) return DEFAULT_PORT;
  if (!/^\d+$/.test(text)) {
    throw new Error('监听端口必须是 0 到 65535 之间的整数，当前值：' + text);
  }
  var num = parseInt(text, 10);
  if (isNaN(num) || num < 0 || num > 65535) {
    throw new Error('监听端口必须在 0 到 65535 之间，当前值：' + text);
  }
  return num;
}

function normalizeAuthMode(raw) {
  var value = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!value || value === 'token_only' || value === 'tokenonly') return 'token_only';
  if (value === 'token_and_approval' || value === 'tokenandapproval' || value === 'approval') {
    return 'token_and_approval';
  }
  if (value === 'read_only' || value === 'readonly') return 'read_only';
  throw new Error(
    '不支持的入站授权模式「' + value + '」，请填写 token_only、token_and_approval 或 read_only。'
  );
}

function authModeLabel(mode) {
  if (mode === 'token_and_approval') return 'token_and_approval（密钥 + 本机审批）';
  if (mode === 'read_only') return 'read_only（仅只读查询）';
  return 'token_only（凭密钥直通）';
}

function parsePeerPermissions(raw) {
  var value = String(raw == null ? '' : raw).trim().toLowerCase();
  if (!value || value === 'full' || value === 'all') {
    return { mode: 'full', allow_delegate: true, allow_cli: true };
  }
  if (value === 'ask' || value === 'delegate') {
    return { mode: 'ask', allow_delegate: true, allow_cli: false };
  }
  if (value === 'cli' || value === 'command') {
    return { mode: 'cli', allow_delegate: false, allow_cli: true };
  }
  throw new Error('不支持的远端权限「' + value + '」，请填写 full、ask 或 cli。');
}

function permissionsLabel(allowDelegate, allowCli) {
  if (allowDelegate && allowCli) return '助手委派 + 远程命令（full）';
  if (allowDelegate) return '仅助手委派（ask）';
  if (allowCli) return '仅远程命令（cli）';
  return '无执行权限';
}

function readLocalServerParams() {
  return {
    enabled: settings.getSwitch('serverEnabled', false),
    port: parsePort(settings.getText('port', String(DEFAULT_PORT))),
    device_name: settings.getText('deviceName', '').trim(),
    auth_token: settings.getText('customToken', '').trim(),
    auth_mode: normalizeAuthMode(settings.getText('authMode', DEFAULT_AUTH_MODE)),
    discoverable: settings.getSwitch('discoverable', true),
  };
}

function saveServerProfileSnapshot(status) {
  if (!status || typeof status !== 'object') return;
  storage.set('server_profile', {
    server_enabled: !!status.server_enabled,
    port: status.port,
    bound_port: status.bound_port,
    device_name: status.device_name || '',
    auth_mode: status.auth_mode || DEFAULT_AUTH_MODE,
    discoverable: !!status.discoverable,
    updated_at: Date.now(),
  });
}

function formatServerStatusLines(status) {
  var lines = [];
  var runningText = status.server_running ? '运行中' : status.server_enabled ? '已启用（未启动）' : '已关闭';
  lines.push('服务状态：' + runningText);
  if (status.device_name) lines.push('设备名称：' + status.device_name);
  if (status.peer_id) lines.push('节点标识：' + status.peer_id);
  lines.push('监听端口：' + (status.server_running ? status.bound_port : status.port));
  lines.push('授权模式：' + authModeLabel(status.auth_mode));
  lines.push(
    '局域网发现：' +
      (status.beacon_running
        ? '广播中'
        : status.discoverable
          ? '已勾选（服务开启后自动广播）'
          : '已关闭')
  );
  if (status.error) {
    lines.push('附加提示：' + status.error);
  }
  return lines;
}

async function applyServerConfig(silentOnSuccess) {
  var params = readLocalServerParams();
  var status = await callPeerCli('erika.peer_configure_server', params);
  saveServerProfileSnapshot(status);
  if (!silentOnSuccess) {
    var lines = formatServerStatusLines(status);
    var urls = Array.isArray(status.lan_urls) ? status.lan_urls : [];
    if (urls.length) {
      lines.push('');
      lines.push('局域网连接地址：');
      for (var i = 0; i < urls.length; i++) {
        lines.push('  • ' + urls[i]);
      }
    } else if (!status.server_enabled) {
      lines.push('');
      lines.push('提示：如需让其他电脑连接本机，请打开上方「允许局域网其他 Erika 助手操作本机」开关。');
    }
    return showDialogResult('本机服务配置已应用', lines.join('\n'));
  }
  return status;
}

async function handleToggleServerSwitch(entryId) {
  syncSwitchEntriesFromSettings();
  try {
    var status = await applyServerConfig(true);
    if (entryId === 'serverEnabled') {
      if (status.server_running) {
        ui.showSnackBar('局域网助手服务已启动（端口 ' + status.bound_port + '）');
      } else {
        ui.showSnackBar('局域网助手服务已关闭');
      }
    } else if (entryId === 'discoverable') {
      var discoverOn = settings.getSwitch('discoverable', true);
      if (discoverOn && status.server_running) {
        ui.showSnackBar(status.beacon_running ? '局域网设备发现已开启' : '发现广播未启动：' + (status.error || '请检查网络'));
      } else if (discoverOn) {
        ui.showSnackBar('已开启发现选项，启动被控服务后将自动广播');
      } else {
        ui.showSnackBar('局域网设备发现已关闭');
      }
    }
    return null;
  } catch (error) {
    return showDialogResult('更新本机服务失败', errorMessage(error));
  }
}

async function handleShowLocalConnection() {
  var status = await callPeerCli('erika.peer_status', {});
  var revealed = await callPeerCli('erika.peer_reveal_token', {});
  var token = revealed && revealed.token ? String(revealed.token) : '';
  var urls = Array.isArray(status.lan_urls) ? status.lan_urls : [];

  var lines = formatServerStatusLines(status);
  lines.push('');
  lines.push('局域网连接地址：');
  if (urls.length) {
    for (var i = 0; i < urls.length; i++) {
      lines.push('  • ' + urls[i]);
    }
  } else if (status.server_running) {
    lines.push('  • 未检测到可用局域网 IPv4 地址，请确认本机已接入局域网（端口 ' + status.bound_port + '）');
  } else {
    lines.push('  • 当前未开启被控服务。打开「允许局域网其他 Erika 助手操作本机」后将显示可连接地址。');
  }

  lines.push('');
  lines.push('本机访问密钥（Bearer Token）：');
  lines.push(token || '（尚未生成）');
  lines.push('');
  lines.push('使用方式：在另一台电脑的 Erika 中填入上方任一地址与访问密钥，点击「添加/更新远端设备并测试连接」即可。请勿将密钥发到公开截图或群聊。');

  return showDialogResult('本机连接地址与访问密钥', lines.join('\n'));
}

async function handleRegenerateToken() {
  var result = await callPeerCli('erika.peer_regenerate_token', {});
  var newToken = result && result.token ? String(result.token) : '';
  // 清空手动密钥输入框，避免下次插件启动时旧的自定义密钥覆盖新生成的密钥。
  if (settings.getText('customToken', '').trim()) {
    settings.setText('customToken', '');
  }
  var lines = [
    '已重新生成本机访问密钥，并已实时热更新当前服务（旧密钥立即失效）。',
    '',
    '新访问密钥：',
    newToken || '（生成异常）',
    '',
    '请同步更新其他已配对设备上的「远端访问密钥」。',
  ];
  return showDialogResult('已生成新访问密钥', lines.join('\n'));
}

async function handleDiscoverPeers() {
  var result = await callPeerCli('erika.peer_discover', { timeout_ms: DISCOVER_TIMEOUT_MS });
  var peers = Array.isArray(result.peers) ? result.peers : [];
  if (!peers.length) {
    var emptyLines = [
      '本次局域网扫描未发现其他 Erika 设备。',
      '',
      '排查建议：',
      '1. 确认目标电脑已安装并启用「局域网助手互联」插件；',
      '2. 确认目标电脑已打开「允许局域网其他 Erika 助手操作本机」和「开启局域网设备发现」；',
      '3. 确认两台设备处于同一局域网，且防火墙未拦截 UDP 32129 广播；',
      '4. 即使未扫描到，也可直接向对方查看地址后手动填写「远端服务地址」完成配对。',
    ];
    return showDialogResult('局域网设备扫描结果', emptyLines.join('\n'));
  }

  var lines = ['共发现 ' + peers.length + ' 台局域网 Erika 设备：', ''];
  for (var i = 0; i < peers.length; i++) {
    var p = peers[i];
    var caps = Array.isArray(p.capabilities) && p.capabilities.length ? p.capabilities.join(', ') : '标准助手能力';
    lines.push((i + 1) + '. ' + (p.device_name || p.peer_id || '未命名设备'));
    lines.push('   地址：' + (p.base_url || ('http://' + p.host + ':' + p.port)));
    if (p.peer_id) lines.push('   标识：' + p.peer_id);
    lines.push('   能力：' + caps);
    lines.push('');
  }
  lines.push('请将目标设备的地址与访问密钥填入下方远端设备配置并测试连接。');
  return showDialogResult('局域网设备扫描结果', lines.join('\n'));
}

function findMatchingPeer(peers, nameOrId) {
  var needle = String(nameOrId || '').trim();
  if (!needle || !Array.isArray(peers)) return null;
  for (var i = 0; i < peers.length; i++) {
    if (peers[i] && peers[i].id === needle) return peers[i];
  }
  var lower = needle.toLowerCase();
  for (var j = 0; j < peers.length; j++) {
    if (peers[j] && String(peers[j].name || '').toLowerCase() === lower) return peers[j];
  }
  return null;
}

async function handleUpsertAndProbePeer() {
  var peerName = settings.getText('peerName', '').trim();
  var peerUrl = settings.getText('peerUrl', '').trim().replace(/\/+$/, '');
  var peerToken = settings.getText('peerToken', '').trim();
  var permText = settings.getText('peerPermissions', DEFAULT_PEER_PERMISSIONS);

  if (!peerName) {
    return showDialogResult('参数不完整', '请先填写「远端设备名称」（例如 bern-pc）。');
  }
  if (!/^https?:\/\/.+/i.test(peerUrl)) {
    return showDialogResult('远端地址格式不正确', '「远端服务地址」必须以 http:// 或 https:// 开头，例如 http://192.168.1.20:19840。');
  }

  var perms = parsePeerPermissions(permText);
  var status = await callPeerCli('erika.peer_status', {});
  var existing = findMatchingPeer(status.peers, peerName);

  if (!existing && !peerToken) {
    return showDialogResult('缺少访问密钥', '首次添加远端设备「' + peerName + '」时必须填写对方的「远端访问密钥」。');
  }

  var upsertResp = await callPeerCli('erika.peer_upsert', {
    id: existing ? String(existing.id) : '',
    name: peerName,
    base_url: peerUrl,
    token: peerToken,
    enabled: true,
    allow_delegate: perms.allow_delegate,
    allow_cli: perms.allow_cli,
  });

  var savedPeer = upsertResp && upsertResp.peer ? upsertResp.peer : null;
  var peerId = savedPeer && savedPeer.id ? String(savedPeer.id) : existing ? String(existing.id) : peerName;

  var probe = await callPeerCli('erika.peer_probe', { id: peerId });
  storage.set('last_probed_peer', {
    id: peerId,
    name: peerName,
    base_url: peerUrl,
    ok: !!(probe && probe.ok),
    checked_at: Date.now(),
  });

  if (probe && probe.ok) {
    var info = probe.info || {};
    var caps = Array.isArray(info.capabilities) && info.capabilities.length
      ? info.capabilities.join('、')
      : '助手对话委派与命令执行';
    var okLines = [
      '远端设备「' + peerName + '」已保存且连通性测试通过！',
      '',
      '对方设备名：' + (info.device_name || peerName),
      '远端地址：' + peerUrl,
      '节点 ID：' + peerId,
      '本端授权：' + permissionsLabel(perms.allow_delegate, perms.allow_cli),
      '对方入站策略：' + authModeLabel(info.auth_mode),
      '支持能力：' + caps,
      '',
      '现在你可以直接在 Erika 助手对话框对 AI 说：',
      '「帮我找一下这部番的资源，然后让 ' + peerName + ' 下载到 PC 上」',
    ];
    return showDialogResult('远端设备配对成功', okLines.join('\n'));
  }

  var errObj = (probe && probe.error) || {};
  var errCode = errObj.code ? '[' + errObj.code + '] ' : '';
  var errMsg = errObj.message || '无法连接或密钥验证失败';
  var failLines = [
    '远端设备「' + peerName + '」已保存，但连接测试未通过。',
    '',
    '错误详情：' + errCode + errMsg,
    '远端地址：' + peerUrl,
    '',
    '排查建议：',
    '1. 确认对方已启用「局域网助手互联」并打开「允许局域网其他 Erika 助手操作本机」；',
    '2. 核对远端 IP、端口（默认 19840）与系统防火墙放行状态；',
    '3. 若报错为认证失败（401 / unauthorized），请重新从对方复制最新访问密钥。',
  ];
  return showDialogResult('远端设备连接测试失败', failLines.join('\n'));
}

async function handleListPeers() {
  var status = await callPeerCli('erika.peer_status', {});
  var peers = Array.isArray(status.peers) ? status.peers : [];
  if (!peers.length) {
    return showDialogResult(
      '已配对远端设备',
      '当前还没有已配对的远端设备。\n\n你可以点击「扫描局域网内的 Erika 设备」查找附近电脑，或直接填写远端名称、地址与访问密钥后点击「添加/更新远端设备并测试连接」。'
    );
  }

  var lines = ['当前已配对 ' + peers.length + ' 台远端设备（密钥已安全托管，不在此处明文显示）：', ''];
  for (var i = 0; i < peers.length; i++) {
    var p = peers[i];
    lines.push((i + 1) + '. ' + p.name + (p.enabled ? ' [已启用]' : ' [已停用]'));
    lines.push('   节点 ID：' + p.id);
    lines.push('   地址：' + p.base_url);
    lines.push('   权限：' + permissionsLabel(!!p.allow_delegate, !!p.allow_cli));
    lines.push('');
  }
  lines.push('在助手对话框中直接提及设备名称即可委派任务。');
  return showDialogResult('已配对远端设备', lines.join('\n'));
}

async function handleRemovePeer() {
  var peerName = settings.getText('peerName', '').trim();
  if (!peerName) {
    return showDialogResult('缺少设备名称', '请先在上方「远端设备名称」中填写要移除的设备名称或节点 ID。');
  }

  var status = await callPeerCli('erika.peer_status', {});
  var target = findMatchingPeer(status.peers, peerName);
  if (!target) {
    return showDialogResult(
      '未找到匹配设备',
      '已配对列表中不存在名称或 ID 为「' + peerName + '」的远端设备。\n可先点击「查看已配对远端设备」核对准确名称。'
    );
  }

  var removed = await callPeerCli('erika.peer_remove', { id: String(target.id) });
  if (removed && removed.removed) {
    return showDialogResult(
      '已移除远端设备',
      '已成功移除远端设备「' + target.name + '」（' + target.base_url + '），并已清除本地保存的对应访问密钥。'
    );
  }
  return showDialogResult('移除未生效', '未能移除远端设备「' + target.name + '」，请重试或刷新列表查看。');
}

async function syncStartup() {
  try {
    await callPeerCli('erika.peer_set_enabled', { enabled: true });
    var params = readLocalServerParams();
    var status = await callPeerCli('erika.peer_configure_server', params);
    saveServerProfileSnapshot(status);
  } catch (error) {
    dev.logError('[局域网助手互联] 启动同步失败：' + errorMessage(error));
  }
}

function pluginOnInitialize() {
  syncSwitchEntriesFromSettings();
  return syncStartup();
}

function pluginOnDestroy() {
  try {
    if (typeof bern !== 'undefined' && bern && typeof bern.cli === 'function') {
      return bern.cli('erika.peer_set_enabled', { enabled: false }).catch(function (error) {
        dev.logError('[局域网助手互联] 停用同步失败：' + errorMessage(error));
      });
    }
  } catch (error) {
    dev.logError('[局域网助手互联] 停用异常：' + errorMessage(error));
  }
  return null;
}

async function pluginHandleUIAction(id) {
  try {
    if (id === 'serverEnabled' || id === 'discoverable') {
      return await handleToggleServerSwitch(id);
    }
    if (id === 'applyServerConfig') {
      return await applyServerConfig(false);
    }
    if (id === 'showLocalConnection') {
      return await handleShowLocalConnection();
    }
    if (id === 'regenerateToken') {
      return await handleRegenerateToken();
    }
    if (id === 'discoverPeers') {
      return await handleDiscoverPeers();
    }
    if (id === 'upsertAndProbePeer') {
      return await handleUpsertAndProbePeer();
    }
    if (id === 'listPeers') {
      return await handleListPeers();
    }
    if (id === 'removePeer') {
      return await handleRemovePeer();
    }
    return null;
  } catch (error) {
    return showDialogResult('操作失败', errorMessage(error));
  }
}
