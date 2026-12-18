// 窗口任意拖动：窗口模式下按住播放画面任意位置即可拖动窗口。开关在播放器的播放设置菜单里。
var SHOW = { id: 'show', title: '窗口任意拖动', enabled: true, placement: 'playerMenu' };

var pluginUIEntries = [SHOW];

function apply() {
  var enabled = settings.getSwitch('show', true);
  SHOW.enabled = enabled;
  // 旧版 Erika 没有这个接口。
  if (!extend.windowDrag) return;
  extend.windowDrag(enabled);
}

function pluginOnInitialize() {
  apply();
}

function pluginHandleUIAction(id) {
  apply();
  return null;
}

function pluginOnDestroy() {
  if (!extend.windowDrag) return;
  extend.windowDrag(false);
}
