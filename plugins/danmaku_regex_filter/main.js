// 弹幕正则过滤规则预设（Erika 原生版）
// 原作者：Retr0（移植自 Nipaplay-plugins/danmaku_regex_filter）
// 格式：规则名称/正则表达式/
// 日期分隔符使用 \x2f 而非裸 /，避免与 名称/正则/ 外层分隔符冲突。

var SEP = '[.。·、,，_\\-\\x2f／]';
var GROUP_GAP = '[\\s\\u200b-\\u200d\\ufeff:：,，.。·、_\\-!！~～（()）【\\[\\]】号號码碼是为為喵呀啊哟唷哦]{0,8}';
var GROUP_NUMBER = '[0-9０-９](?:[\\s\\u200b-\\u200d\\ufeff·._\\-]*[0-9０-９]){4,11}(?![0-9０-９])';

var rules = [
  {
    id: 'repeat',
    name: '刷屏重复',
    pattern: '[3啦嚯哦啊哈呵嘿嘻红惚火恍吼桀hw]{7,}|(\\S)\\1{6,}|(\\S{2,3}?)\\2{3,}|.{40,}/',
    enabled: true,
  },
  {
    id: 'rewatch',
    name: '刷观看次数',
    pattern: '首刷|^我?(已经)?是?看?第?[\\d一二三四五六七八九十百千]+[个次遍]?(遍|次|周目|刷|观?看)(路过|完成|来)?[呀啊了耶的力哩咯]?[我人]?(路过)?(.*(觉得|感觉|想说|表示)*|[.。！!?~～]+)?$/',
    enabled: true,
  },
  {
    id: 'date',
    name: '日期考古',
    pattern:
      '(?:' +
      '\\d{1,2}\\s*' + SEP + '\\s*\\d{1,2}\\s*' + SEP + '\\s*(?:19|20)\\d{2}' +
      '|\\b\\d{2,5}\\s*' + SEP + '{1,2}\\s*\\d{1,2}\\s*' + SEP + '{1,2}\\s*\\d{1,2}\\b' +
      '|\\b(?:19|20)\\d{2}\\s*' + SEP + '\\s*\\d{1,2}\\b' +
      '|\\b\\d{4}\\s*' + SEP + '\\s*\\d{3,4}\\b' +
      '|\\b\\d{4}\\s*[yY]\\s*\\d{1,2}\\s*[mM]\\s*\\d{1,2}\\s*[dD]?\\b' +
      '|\\b\\d{2,5}\\s*年\\s*\\d{1,2}\\s*月(?:\\s*\\d{1,2}\\s*[日号]?)?' +
      '|\\d{1,2}\\s*月\\s*\\d{1,2}\\s*[日号]' +
      '|\\b(?:19|20)\\d{2}\\s*年' +
      '|\\b\\d{4}\\s*除夕' +
      '|\\b(?:19|20)\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\b' +
      '|\\b\\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\b' +
      '|\\b(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\\d|3[01])\\b' +
      '|\\b(?:19|20)\\d{2}\\b' +
      '|\\b\\d{2}\\s+\\d{1,2}\\s+\\d{1,2}\\b' +
      '|^\\s*(?:0?[1-9]|1[0-2])\\s*' + SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])\\s*$' +
      '|(?:存活|补完|完结|撒花|纪念|留念|留恋|签到|打卡|考古|留名|路过|周目|补习|参上|确认)[^A-Za-z0-9]{0,6}(?:0?[1-9]|1[0-2])\\s*' + SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])' +
      '|(?:0?[1-9]|1[0-2])\\s*' + SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])[^A-Za-z0-9]{0,6}(?:存活|补完|完结|撒花|纪念|留念|留恋|签到|打卡|考古|留名|路过|周目|补习|参上|确认)' +
      ')/',
    enabled: true,
  },
  {
    id: 'checkin',
    name: '打卡占位',
    pattern: '^(?=[\\s\\S]*?(?:补完|完结|撒花|存活|留念|留恋|纪念|留名|考古|路过|参上|签到|打卡|周目|存货|卍解|守望|确认|完毕))[补完完结撒花存活留念留恋纪念留名考古路过参上签到打卡周目存货卍解守望确认完毕彻底一二三四五六七八九十百千万两第次遍刷个+＋~～!！。.…、,，\\s\\d·:：\\-]*$/',
    enabled: true,
  },
  {
    id: 'anyone',
    name: '有人在看吗',
    pattern: '^(现在)?(是否)?(有?没)?[没有]人在?看?[不吗啊嘛么没]?[.。！!?？~～]*$/',
    enabled: true,
  },
  {
    id: 'group',
    name: '加群宣传',
    pattern:
      '(加群|交流群|[qQＱｑ]{1,2}群|水群|粉丝群|官方群|讨论群|弹幕群|福利群|扣群|群号|入群|进群|拉群|求群)' +
      '|(?:群|羣|[qQＱｑ]{1,2}|扣扣)' + GROUP_GAP + GROUP_NUMBER +
      '|' + GROUP_NUMBER + GROUP_GAP + '[群羣]' +
      '|(?:交流|同好|吹水|聊天)(?:[群羣]|聚集地|聚集所|基地)?' + GROUP_GAP + GROUP_NUMBER +
      '|加.{0,3}[qQＱｑ]{1,2}/',
    enabled: true,
  },
  {
    id: 'keyword',
    name: '纯关键词',
    pattern: '^(上岸|秒[吃赤]|前排|好?早|烫|来[了啦]|热乎?的?|刚[刚来才]|接|到此一游|路过|插眼|打卡|留名|签个到|签[到个]?|签到|已签到?|标记|考古|测试|test|(关闭|开启|打开|启动|自动)?(字幕|翻译))+$|^[\\d]{1,3}$/',
    enabled: true,
  },
];

function buildBlockWords() {
  var result = [];
  for (var i = 0; i < rules.length; i++) {
    if (rules[i].enabled) {
      result.push(rules[i].name + '/' + rules[i].pattern);
    }
  }
  return result;
}

function buildUIEntries() {
  var result = [];
  for (var i = 0; i < rules.length; i++) {
    result.push({
      id: rules[i].id,
      placement: 'settings.danmaku',
      title: rules[i].name,
      enabled: rules[i].enabled,
    });
  }
  return result;
}

var pluginBlockWords = buildBlockWords();
var pluginUIEntries = buildUIEntries();

function syncFromSettings() {
  for (var i = 0; i < rules.length; i++) {
    rules[i].enabled =
      typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function'
        ? settings.getSwitch(rules[i].id, true)
        : rules[i].enabled;
  }
  pluginBlockWords = buildBlockWords();
  pluginUIEntries = buildUIEntries();
}

function pluginOnInitialize() {
  syncFromSettings();
}

function pluginHandleUIAction(actionId) {
  syncFromSettings();
  return null;
}
