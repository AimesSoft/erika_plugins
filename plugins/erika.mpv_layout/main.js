// mpv 风格布局：将播放器控制栏切换为紧凑的 mpv 风格布局。开关在播放器的播放设置菜单里。
var SHOW = { id: 'show', title: 'mpv 风格布局', enabled: true, placement: 'playerMenu' };

var pluginUIEntries = [SHOW];

function apply() {
  var enabled = settings.getSwitch('show', true);
  SHOW.enabled = enabled;
  // 旧版 Erika 没有这个接口。
  if (!extend.playerLayout) return;
  extend.playerLayout(enabled ? 'mpv' : null);
}

function pluginOnInitialize() {
  apply();
}

function pluginHandleUIAction(id) {
  apply();
  return null;
}

function pluginOnDestroy() {
  if (!extend.playerLayout) return;
  extend.playerLayout(null);
}
