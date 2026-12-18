// 下载器解锁（Erika 原生版）
// 原作者：Retr0（移植自 Nipaplay-plugins/downloader_unlock）

var pluginUIEntries = [
  {
    id: 'enabled',
    placement: 'settings.downloads',
    title: '强制解锁下载器',
    enabled: false,
  },
];

function apply() {
  var enabled =
    typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function'
      ? settings.getSwitch('enabled', false)
      : false;
  pluginUIEntries[0].enabled = enabled;
  if (typeof system !== 'undefined' && system && typeof system.setDownloaderEnabled === 'function') {
    system.setDownloaderEnabled(enabled);
  }
}

function pluginOnInitialize() {
  apply();
}

function pluginOnDestroy() {
  if (typeof system !== 'undefined' && system && typeof system.setDownloaderEnabled === 'function') {
    system.setDownloaderEnabled(false);
  }
}

function pluginHandleUIAction(actionId) {
  if (actionId === 'enabled') {
    apply();
  }
  return null;
}
