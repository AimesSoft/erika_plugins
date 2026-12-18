// 智能弹幕精选（Erika 原生版）
// 原作者：Retr0（移植自 Nipaplay-plugins/better_danmaku_filter）

var params = {
  adaptiveMode: false,
  adaptiveDensity: 3,
  ratio: 30,
  expectedDanmakuCount: 0,
  filterByRatioWhenBelowExpected: false,
  windowSec: 5,
  minLen: 3,
  repeatThreshold: 60,
  penalty: 30,
  filterDuplicate: true,
  filterSpam: true,
  filterShort: true,
  filterNoise: true,
  allowEmoji: true,
  filterDistraction: true,
  filterAdvanced: true,
};

function readIntSetting(id, defaultValue) {
  if (typeof settings === 'undefined' || !settings || typeof settings.getText !== 'function') {
    return defaultValue;
  }
  var raw = settings.getText(id, '');
  var value = parseInt(raw, 10);
  return isFinite(value) ? value : defaultValue;
}

function readNumberSetting(id, defaultValue) {
  if (typeof settings === 'undefined' || !settings || typeof settings.getText !== 'function') {
    return defaultValue;
  }
  var raw = settings.getText(id, '');
  if (raw === null || raw === undefined || String(raw).trim() === '') return defaultValue;
  var value = Number(raw);
  return isFinite(value) ? value : defaultValue;
}

function readBoolSetting(id, defaultValue) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function') {
    return settings.getSwitch(id, defaultValue);
  }
  return !!defaultValue;
}

function loadParams() {
  params.ratio = Math.max(1, Math.min(100, readIntSetting('ratio', 30)));
  params.adaptiveMode = readBoolSetting('adaptiveMode', false);
  params.adaptiveDensity = Math.max(0.2, Math.min(10, readNumberSetting('adaptiveDensity', 3)));
  params.expectedDanmakuCount = Math.max(0, readNumberSetting('expectedDanmakuCount', 0));
  params.filterByRatioWhenBelowExpected = readBoolSetting('filterByRatioWhenBelowExpected', false);
  params.windowSec = Math.max(1, Math.min(30, readIntSetting('windowSec', 5)));
  params.minLen = Math.max(1, Math.min(10, readIntSetting('minLen', 3)));
  params.repeatThreshold = Math.max(30, Math.min(100, readIntSetting('repeatThreshold', 60)));
  params.penalty = Math.max(0, Math.min(80, readIntSetting('penalty', 30)));
  params.filterDuplicate = readBoolSetting('filterDuplicate', true);
  params.filterSpam = readBoolSetting('filterSpam', true);
  params.filterShort = readBoolSetting('filterShort', true);
  params.filterNoise = readBoolSetting('filterNoise', true);
  params.allowEmoji = readBoolSetting('allowEmoji', true);
  params.filterDistraction = readBoolSetting('filterDistraction', true);
  params.filterAdvanced = readBoolSetting('filterAdvanced', true);
}

function buildUIEntries() {
  return [
    {
      id: 'adaptiveMode',
      placement: 'settings.danmaku',
      title: '自适应模式',
      enabled: params.adaptiveMode,
    },
    {
      id: 'adaptiveDensity',
      placement: 'settings.danmaku',
      title: '自适应舒适密度（条/秒）',
      textSetting: { hintText: '0.2-10，默认 3', default: '3' },
    },
    {
      id: 'expectedDanmakuCount',
      placement: 'settings.danmaku',
      title: '期望弹幕数（千条）',
      textSetting: { hintText: '0 表示按比例', default: '0' },
    },
    {
      id: 'ratio',
      placement: 'settings.danmaku',
      title: '最终保留比例（%）',
      textSetting: { hintText: '1-100，默认 30', default: '30' },
    },
    {
      id: 'filterByRatioWhenBelowExpected',
      placement: 'settings.danmaku',
      title: '未达期望时按比例过滤',
      enabled: params.filterByRatioWhenBelowExpected,
    },
    {
      id: 'windowSec',
      placement: 'settings.danmaku',
      title: '去重时间窗口（秒）',
      textSetting: { hintText: '1-30，默认 5', default: '5' },
    },
    {
      id: 'minLen',
      placement: 'settings.danmaku',
      title: '最短弹幕长度',
      textSetting: { hintText: '1-10，默认 3', default: '3' },
    },
    {
      id: 'repeatThreshold',
      placement: 'settings.danmaku',
      title: '重复字符阈值（%）',
      textSetting: { hintText: '30-100，默认 60', default: '60' },
    },
    {
      id: 'penalty',
      placement: 'settings.danmaku',
      title: '全英数惩罚值',
      textSetting: { hintText: '0-80，默认 30', default: '30' },
    },
    {
      id: 'filterDuplicate',
      placement: 'settings.danmaku',
      title: '过滤相似弹幕',
      enabled: params.filterDuplicate,
    },
    {
      id: 'filterSpam',
      placement: 'settings.danmaku',
      title: '过滤刷屏弹幕',
      enabled: params.filterSpam,
    },
    {
      id: 'filterShort',
      placement: 'settings.danmaku',
      title: '过滤过短弹幕',
      enabled: params.filterShort,
    },
    {
      id: 'filterNoise',
      placement: 'settings.danmaku',
      title: '过滤无意义短串',
      enabled: params.filterNoise,
    },
    {
      id: 'allowEmoji',
      placement: 'settings.danmaku',
      title: '温和对待纯 Emoji',
      enabled: params.allowEmoji,
    },
    {
      id: 'filterDistraction',
      placement: 'settings.danmaku',
      title: '过滤离题与攻击内容',
      enabled: params.filterDistraction,
    },
    {
      id: 'filterAdvanced',
      placement: 'settings.danmaku',
      title: '稀疏时段保护',
      enabled: params.filterAdvanced,
    },
    {
      id: 'lastFilterStats',
      placement: 'settings.danmaku',
      title: '查看最近筛选结果',
    },
  ];
}

var pluginUIEntries = buildUIEntries();

function charCount(s) {
  var n = 0;
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
      var next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) i++;
    }
    n++;
  }
  return n;
}

function charDiversity(s) {
  var len = s.length;
  if (!len) return 0;
  var set = Object.create(null);
  var unique = 0;
  var total = 0;
  for (var i = 0; i < len; i++) {
    var c = s.charCodeAt(i);
    var ch = s[i];
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
      var next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        ch = s.slice(i, i + 2);
        i++;
      }
    }
    if (!set[ch]) {
      set[ch] = 1;
      unique++;
    }
    total++;
  }
  return total ? unique / total : 0;
}

function isPureEmoji(s) {
  var noEmoji = s
    .replace(/[0-9#*]\uFE0F?\u20E3/g, '')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27FF}\u{2B00}-\u{2BFF}\uFE0F\u200D]/gu, '')
    .trim();
  return noEmoji.length === 0 && /[\u{1F000}-\u{1FFFF}\u{2600}-\u{27FF}\u{2B00}-\u{2BFF}\u20E3]/u.test(s);
}

function isPureAlphaNum(s) {
  return /^[a-zA-Z0-9\s]+$/.test(s.trim());
}

function isPureDigits(s) {
  return /^[0-9\s]+$/.test(s.trim());
}

function hasCJK(s) {
  return /[\u4e00-\u9fff\u3400-\u4dbf]/.test(s);
}

var MEANINGFUL_ALPHANUM = {
  '666': 1, '6666': 1, '66666': 1,
  '999': 1, '996': 1,
  '888': 1, '777': 1, '555': 1,
  '233': 1, '2333': 1, '23333': 1,
  'hhh': 1, 'hhhh': 1, 'hhhhh': 1, 'haha': 1, 'hahaha': 1,
  'lol': 1, 'lolol': 1, 'lmao': 1,
  'gg': 1, 'nb': 1,
  'qaq': 1, 'qwq': 1, 'qwp': 1, 'tvt': 1,
  'awsl': 1, 'xswl': 1, 'yyds': 1, 'kksk': 1, 'kkp': 1,
  'ojbk': 1, 'wdnmd': 1, 'omg': 1,
  'thx': 1, 'ok': 1, 'wow': 1, 'love': 1, 'nice': 1, 'good': 1,
  'op': 1, 'ed': 1, 'bgm': 1, 'ost': 1, 'mio': 1, 'yui': 1, 'cl': 1, 'syd': 1,
};

var QUALITY_KEYWORDS = ['细节', '伏笔', '隐喻', '致敬', '彩蛋'];

function isMeaningfulAlphaNum(s) {
  var lower = s.toLowerCase();
  return (
    Object.prototype.hasOwnProperty.call(MEANINGFUL_ALPHANUM, lower) ||
    /^(?:233+|666+|555+|888+|999+|h{3,}|(?:ha){2,}|y[o]+)$/.test(lower)
  );
}

function isKaomoji(s) {
  return (
    s.length <= 32 &&
    !/[\u4e00-\u9fff\u3400-\u4dbfa-z0-9]/i.test(s) &&
    ((/[（(].*[)）]/.test(s) && /[╹╯╰﹏ωзಠ・･^▽Д｜☆]/.test(s)) ||
      /[⊙☆●ಠ].*[∀ωД▽﹏_].*[⊙☆●ಠ]/.test(s))
  );
}

function isReaction(s) {
  var core = s.replace(/[?？!！~～。.…]+$/g, '');
  return (
    isMeaningfulAlphaNum(core) ||
    isKaomoji(s) ||
    /^[?？!！]{1,6}$/.test(s) ||
    /^(?:[哈呵嘿嘻啊哦噢哇诶唉嗯]+|泪目|泪崩|好萌|好甜|好帅|可爱|卧槽)$/.test(core)
  );
}

var DATE_SEP = '[.。·、,，_\\-\\/／]';
var DATE_SPAM_RE = new RegExp(
  '\\d{1,2}\\s*' + DATE_SEP + '\\s*\\d{1,2}\\s*' + DATE_SEP + '\\s*(?:19|20)\\d{2}' +
  '|\\b\\d{2,5}\\s*' + DATE_SEP + '{1,2}\\s*\\d{1,2}\\s*' + DATE_SEP + '{1,2}\\s*\\d{1,2}\\b' +
  '|\\b(?:19|20)\\d{2}\\s*' + DATE_SEP + '\\s*\\d{1,2}\\b' +
  '|\\b\\d{4}\\s*' + DATE_SEP + '\\s*\\d{3,4}\\b' +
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
  '|^\\s*(?:0?[1-9]|1[0-2])\\s*' + DATE_SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])\\s*$' +
  '|(?:存活|补完|完结|撒花|纪念|留念|留恋|签到|打卡|考古|留名|路过|周目|补习|参上|确认)[^A-Za-z0-9]{0,6}(?:0?[1-9]|1[0-2])\\s*' + DATE_SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])' +
  '|(?:0?[1-9]|1[0-2])\\s*' + DATE_SEP + '\\s*(?:0?[1-9]|[12]\\d|3[01])[^A-Za-z0-9]{0,6}(?:存活|补完|完结|撒花|纪念|留念|留恋|签到|打卡|考古|留名|路过|周目|补习|参上|确认)'
);

var CHECKIN_PLACEHOLDER_RE =
  /^(?=[\s\S]*?(?:补完|完结|撒花|存活|留念|留恋|纪念|留名|考古|路过|参上|签到|打卡|周目|存货|卍解|守望|确认|完毕))[补完完结撒花存活留念留恋纪念留名考古路过参上签到打卡周目存货卍解守望确认完毕彻底一二三四五六七八九十百千万两第次遍刷个+＋~～!！。.…、,，\s\d·:：\-]*$/;

function distractionPenalty(s) {
  if (
    DATE_SPAM_RE.test(s) ||
    CHECKIN_PLACEHOLDER_RE.test(s) ||
    /^(?:(?:第)?[一二三四五六七八九十百\dNn]+(?:周目|刷)(?:开始|走起|打卡)?|签到|打卡|报到|报道|留名|第一|我来了)[\s~～!！。+＋\d]*$/.test(s)
  ) {
    return { penalty: 28, reason: '签到/离题' };
  }
  if (
    /(?:加|加入|进)(?:QQ|qq|Q|q|微信|粉丝|福利|交流)?群[：:号\s]*\d{5,}|(?:https?:\/\/|www\.)\S+.*(?:购买|优惠|领券|福利)/i.test(s)
  ) {
    return { penalty: 45, reason: '广告' };
  }
  if (
    /^(?:你们?|您|楼上(?:的)?|前面(?:的)?|弹幕(?:里的)?)[，,！! ]*(?:就是|都是|是个?|这群|个|一群|真是|这些)?[，,！! ]*(?:傻[逼比bB]|脑残|智障|废物)|^(?:傻[逼比bB]|脑残|智障)[，,！! ]*(?:闭嘴|滚)/.test(s)
  ) {
    return { penalty: 40, reason: '人身攻击' };
  }
  return { penalty: 0, reason: '' };
}

function isSingleCharRepeat(s) {
  if (s.length < 3) return false;
  var c = s[0];
  for (var i = 1; i < s.length; i++) {
    if (s[i] !== c) return false;
  }
  return true;
}

function isLowInfoNoise(s) {
  var t = s.trim();
  if (!t) return true;
  if (isPureEmoji(t) || isReaction(t)) return false;
  if (!/[\u4e00-\u9fff\u3400-\u4dbf\u3041-\u30ff\uac00-\ud7a3a-zA-Z0-9]/.test(t)) return true;

  var lower = t.toLowerCase();
  if (isMeaningfulAlphaNum(lower)) return false;
  if (isSingleCharRepeat(t) && /[a-zA-Z0-9]/.test(t[0])) return true;
  if (isPureAlphaNum(t) && t.length <= 4) return true;

  return false;
}

function maxCharRatio(s) {
  var len = s.length;
  if (!len) return 0;
  var freq = Object.create(null);
  var max = 0;
  var total = 0;
  for (var i = 0; i < len; i++) {
    var c = s.charCodeAt(i);
    var ch = s[i];
    if (c >= 0xd800 && c <= 0xdbff && i + 1 < len) {
      var next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        ch = s.slice(i, i + 2);
        i++;
      }
    }
    var nextCount = (freq[ch] || 0) + 1;
    freq[ch] = nextCount;
    if (nextCount > max) max = nextCount;
    total++;
  }
  return total ? max / total : 0;
}

function shouldUseRatio(totalCount, p) {
  if (p.adaptiveMode) return false;
  if (p.expectedDanmakuCount <= 0) return true;
  var expectedCount = Math.max(1, Math.round(p.expectedDanmakuCount * 1000));
  return p.filterByRatioWhenBelowExpected && totalCount < expectedCount;
}

function getTargetKeepCount(totalCount, p, useRatio) {
  if (useRatio === undefined) useRatio = shouldUseRatio(totalCount, p);
  if (!totalCount) return 0;
  if (p.adaptiveMode) return totalCount;
  var target = useRatio
    ? Math.round((totalCount * p.ratio) / 100)
    : Math.round(p.expectedDanmakuCount * 1000);
  return Math.min(totalCount, Math.max(1, target));
}

// 带状早停编辑距离相似度：仅在编辑距离 <= maxDist 时精确计算，彻底消除 O(L²) 无效开销
function similarity(a, b, minSim) {
  var la = a.length;
  var lb = b.length;
  if (!la || !lb) return 0;
  if (a === b) return 1;
  var maxLen = la > lb ? la : lb;
  var threshold = minSim != null ? minSim : 0.5;
  var maxDist = Math.floor((1 - threshold) * maxLen);
  if (maxDist <= 0) return 0;
  if (Math.abs(la - lb) > maxDist) return 0;

  var prev = new Array(lb + 1);
  var curr = new Array(lb + 1);
  var inf = maxDist + 1;
  for (var j = 0; j <= lb; j++) prev[j] = j <= maxDist ? j : inf;

  for (var i = 1; i <= la; i++) {
    var lo = i - maxDist;
    if (lo < 1) lo = 1;
    var hi = i + maxDist;
    if (hi > lb) hi = lb;
    curr[0] = i <= maxDist ? i : inf;
    if (lo > 1) curr[lo - 1] = inf;
    var rowMin = curr[0];
    var ca = a.charCodeAt(i - 1);
    for (var j2 = lo; j2 <= hi; j2++) {
      var cost = ca === b.charCodeAt(j2 - 1) ? prev[j2 - 1] : prev[j2 - 1] + 1;
      var del = prev[j2] + 1;
      var ins = curr[j2 - 1] + 1;
      var val = cost < del ? cost : del;
      if (ins < val) val = ins;
      curr[j2] = val;
      if (val < rowMin) rowMin = val;
    }
    if (hi < lb) curr[hi + 1] = inf;
    if (rowMin > maxDist) return 0;
    var swap = prev;
    prev = curr;
    curr = swap;
  }
  return prev[lb] <= maxDist ? 1 - prev[lb] / maxLen : 0;
}

function scoreItem(item, p) {
  var text = String(item.content || '').trim();
  var score = 50;
  var reasons = [];
  var len = charCount(text);
  var reaction = isReaction(text);
  if (len <= 2) score += reaction || (len === 2 && hasCJK(text)) ? 5 : -10;
  else if (len <= 5) score += 5;
  else if (len <= 15) score += 15;
  else if (len <= 30) score += 10;
  else score += 5;

  var compact = reaction ? text.replace(/(.)\1{3,}/g, '$1$1$1') : text;
  score += Math.round(charDiversity(compact) * 20);
  var repRatio = maxCharRatio(text);
  if (!reaction && len >= 3 && repRatio > p.repeatThreshold / 100) {
    score -= Math.round((repRatio - p.repeatThreshold / 100) * 60);
    reasons.push('重复字');
  }
  if (reaction) score = Math.max(80, score);
  if (len > 40) {
    score -= Math.min(35, Math.round((len - 40) / 2));
    reasons.push('过长遮挡');
  }
  var pureEmoji = isPureEmoji(text);
  if (pureEmoji) {
    score -= p.allowEmoji ? 10 : 40;
    reasons.push('纯Emoji');
  }
  var cjk = hasCJK(text);
  if (cjk) score += 8;
  if (isPureAlphaNum(text)) {
    if (isMeaningfulAlphaNum(text)) {
      score -= Math.round(p.penalty * 0.15);
      reasons.push('网络用语/缩写');
    } else if (isPureDigits(text)) {
      score -= p.penalty + 15;
      reasons.push('纯数字');
    } else {
      score -= p.penalty;
      reasons.push('全英数');
    }
  }
  var punctRatio = (text.match(/[，。！？、,.!?;:~…]/g) || []).length / Math.max(1, text.length);
  if (!reaction && punctRatio > 0.4) {
    score -= 10;
    reasons.push('标点多');
  }
  for (var k = 0; k < QUALITY_KEYWORDS.length; k++) {
    if (text.indexOf(QUALITY_KEYWORDS[k]) !== -1) {
      score += 5;
      reasons.push('内容线索');
      break;
    }
  }
  if (p.filterDistraction) {
    var distraction = distractionPenalty(text);
    score -= distraction.penalty;
    if (distraction.reason) reasons.push(distraction.reason);
  }
  return {
    score: Math.max(0, Math.min(100, score)),
    reasons: reasons,
    len: len,
    reaction: reaction,
    pureEmoji: pureEmoji,
    cjk: cjk,
  };
}

function median(values) {
  if (!values.length) return 0;
  var sorted = values.slice().sort(function (a, b) {
    return a - b;
  });
  var middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function scoreDistribution(records) {
  var scores = records.map(function (r) {
    return r._baseScore;
  });
  var center = median(scores);
  var spread = Math.max(
    8,
    1.4826 *
      median(
        scores.map(function (s) {
          return Math.abs(s - center);
        })
      )
  );
  return { center: center, spread: spread };
}

function poissonOverflow(lambda, capacity) {
  if (lambda <= 0) return 0;
  if (lambda > 120) return 1;
  var term = Math.exp(-lambda);
  var cumulative = term;
  for (var k = 1; k <= capacity; k++) {
    term *= lambda / k;
    cumulative += term;
  }
  return Math.max(0, Math.min(1, 1 - cumulative));
}

function explicitQualityReasons(item, p) {
  return item._dropReasons.concat(
    item._scoreReasons.filter(function (reason) {
      return (
        reason === '签到/离题' ||
        reason === '广告' ||
        reason === '人身攻击' ||
        reason === '过长遮挡' ||
        reason === '重复字' ||
        reason === '标点多' ||
        reason === '纯数字' ||
        (reason === '全英数' && p.penalty > 0) ||
        (reason === '纯Emoji' && !p.allowEmoji)
      );
    })
  );
}

function scorePercentile(sortedScores, score) {
  var left = 0;
  var right = sortedScores.length;
  while (left < right) {
    var middle = Math.floor((left + right) / 2);
    if (sortedScores[middle] <= score) left = middle + 1;
    else right = middle;
  }
  return sortedScores.length ? left / sortedScores.length : 1;
}

function protectOrdinaryDanmaku(records, p, stats) {
  var ordinary = records.filter(function (item) {
    return explicitQualityReasons(item, p).length === 0;
  });
  var scores = ordinary
    .map(function (item) {
      return item._score;
    })
    .sort(function (a, b) {
      return a - b;
    });
  var volumeWeight = records.length / (records.length + 1000);
  stats.protected = 0;
  stats.volumeWeight = volumeWeight;
  stats.genericTailRange = [0, 0];
  var minTail = Infinity;
  var maxTail = 0;
  for (var i = 0; i < ordinary.length; i++) {
    var item = ordinary[i];
    item._scorePercentile = scorePercentile(scores, item._score);
    item._genericTailLimit = 0.2 * volumeWeight * item._pressure;
    minTail = Math.min(minTail, item._genericTailLimit);
    maxTail = Math.max(maxTail, item._genericTailLimit);
    if (!item._kept && item._scorePercentile > item._genericTailLimit) {
      item._kept = true;
      item._protectionReason = '稀疏/小样本低分保护';
      stats.protected++;
    }
  }
  if (ordinary.length) stats.genericTailRange = [minTail, maxTail];
}

function addPenalty(item, reason, penalty) {
  item._dropReasons.push(reason);
  item._score = Math.max(0, item._score - penalty);
}

function compareQuality(a, b) {
  return b._score - a._score || a._tie - b._tie || a._index - b._index;
}

function outputItem(r) {
  return r._original;
}

function analyzeDanmaku(items, p) {
  var target = getTargetKeepCount(items.length, p);
  var stats = {
    mode: p.adaptiveMode ? '自适应' : shouldUseRatio(items.length, p) ? '比例' : '期望数',
    original: items.length,
    target: p.adaptiveMode ? null : target,
    kept: 0,
    invalid: 0,
    reasons: {},
    refilled: 0,
    skipped: false,
  };
  if (!p.adaptiveMode && target >= items.length) {
    stats.kept = items.length;
    stats.skipped = true;
    return { comments: items.slice(), stats: stats, records: [] };
  }

  var records = [];
  for (var i = 0; i < items.length; i++) {
    var item = items[i];
    var text = String(item.content || '').trim();
    if (
      !text ||
      !isFinite(item.time) ||
      Number(item.time) < 0 ||
      item.time === null ||
      item.time === ''
    ) {
      stats.invalid++;
      continue;
    }
    var scored = scoreItem(item, p);
    var record = {
      _original: item,
      time: Number(item.time),
      type: item.type,
      _text: text,
      _normalized: text.toLowerCase().replace(/[\s，。！？、,.!?;:~～…]+/g, '') || text,
      _index: i,
      _tie: ((i + 1) * 2654435761) % 4294967296,
      _baseScore: scored.score,
      _score: scored.score,
      _scoreReasons: scored.reasons,
      _dropReasons: [],
      _kept: false,
    };
    if (
      p.filterShort &&
      scored.len < p.minLen &&
      !scored.reaction &&
      !(p.allowEmoji && scored.pureEmoji)
    ) {
      addPenalty(record, '太短', scored.len === 2 && scored.cjk ? 12 : 18);
    }
    if (p.filterNoise && isLowInfoNoise(text)) addPenalty(record, '无意义短串', 45);
    records.push(record);
  }
  records.sort(function (a, b) {
    return a.time - b.time || a._index - b._index;
  });
  var distribution = scoreDistribution(records);

  var exact = Object.create(null);
  var anchors = Object.create(null);
  var representatives = [];
  var recentStart = 0;
  for (var idx = 0; idx < records.length; idx++) {
    var cur = records[idx];
    var cutoff = cur.time - p.windowSec;
    var queue = exact[cur._normalized];
    if (!queue) queue = exact[cur._normalized] = { times: [], start: 0 };
    while (queue.start < queue.times.length && queue.times[queue.start] < cutoff) queue.start++;
    var exactCount = queue.times.length - queue.start;
    var anchor = anchors[cur._normalized];
    var newWindow = !anchor || anchor.time < cutoff;
    if (newWindow) anchors[cur._normalized] = cur;
    var spamLimit = cur.type === 'scroll' ? 3 : 2;
    if (p.filterSpam && exactCount >= spamLimit && !newWindow) addPenalty(cur, '刷屏', 45);
    var duplicate = false;
    if (p.filterDuplicate && !newWindow) {
      duplicate = true;
    } else if (p.filterDuplicate) {
      while (recentStart < representatives.length && representatives[recentStart].time < cutoff) {
        recentStart++;
      }
      var curNorm = cur._normalized;
      var curLen = curNorm.length;
      var threshold = cur.type === 'scroll' ? 0.93 : 0.82;
      var maxDistCur = Math.floor((1 - threshold) * curLen);
      // 仅当允许至少 1 次编辑（否则只有完全相等才可能达标，exact map 已 O(1) 处理）时才扫描窗口
      if (curLen >= 4 && curLen <= 120 && maxDistCur >= 1) {
        var start = Math.max(recentStart, representatives.length - 120);
        for (var j = representatives.length - 1; j >= start; j--) {
          var previous = representatives[j];
          var prevNorm = previous._normalized;
          var prevLen = prevNorm.length;
          if (prevLen < 4 || prevLen > 120) continue;
          var maxL = curLen > prevLen ? curLen : prevLen;
          var allowed = Math.floor((1 - threshold) * maxL);
          if (allowed <= 0 || Math.abs(curLen - prevLen) > allowed) continue;
          if (similarity(prevNorm, curNorm, threshold) > threshold) {
            duplicate = true;
            break;
          }
        }
      }
    }
    if (duplicate) addPenalty(cur, '近似重复', 35);
    else representatives.push(cur);
    queue.times.push(cur.time);
  }

  var left = 0;
  var right = 0;
  var minThreshold = Infinity;
  var maxThreshold = -Infinity;
  for (var m = 0; m < records.length; m++) {
    var rec = records[m];
    while (left < records.length && records[left].time < rec.time - 15) left++;
    while (right < records.length && records[right].time <= rec.time + 15) right++;
    rec._density = (right - left) / 30;
    if (p.filterAdvanced && right - left < 3) rec._score = Math.min(100, rec._score + 8);
    if (p.adaptiveMode) {
      var pressure = poissonOverflow(
        rec._density * 6,
        Math.max(1, Math.round((p.adaptiveDensity || 3) * 6))
      );
      rec._pressure = pressure;
      rec._threshold = Math.max(
        25,
        Math.min(75, distribution.center - distribution.spread * (3 - 1.5 * pressure))
      );
      minThreshold = Math.min(minThreshold, rec._threshold);
      maxThreshold = Math.max(maxThreshold, rec._threshold);
      rec._kept = rec._score >= rec._threshold;
    }
  }
  if (!p.adaptiveMode) {
    var ranked = records.slice().sort(compareQuality);
    for (var n = 0; n < Math.min(target, ranked.length); n++) ranked[n]._kept = true;
  } else {
    protectOrdinaryDanmaku(records, p, stats);
    stats.distribution = distribution;
    stats.thresholdRange = records.length ? [minThreshold, maxThreshold] : [0, 0];
  }
  for (var q = 0; q < records.length; q++) {
    var entry = records[q];
    var reasons = explicitQualityReasons(entry, p);
    if (entry._kept) {
      if (reasons.length) stats.refilled++;
      continue;
    }
    if (!reasons.length) reasons.push('低分');
    for (var r = 0; r < reasons.length; r++) {
      stats.reasons[reasons[r]] = (stats.reasons[reasons[r]] || 0) + 1;
    }
  }
  var comments = records
    .filter(function (r) {
      return r._kept;
    })
    .map(outputItem);
  stats.kept = comments.length;
  return { comments: comments, stats: stats, records: records };
}

function filterDanmaku(items, p) {
  return analyzeDanmaku(items, p).comments;
}

var lastFilterStats = null;

function describeStats(stats) {
  if (!stats) return '尚未加载弹幕';
  var rate = stats.original ? ((stats.kept * 100) / stats.original).toFixed(2) : '0.00';
  var lines = [stats.mode + '模式：' + stats.original + ' → ' + stats.kept + ' 条（' + rate + '%）'];
  if (stats.target !== null) {
    lines.push('目标：' + stats.target + ' 条；降权内容保留：' + stats.refilled + ' 条');
  }
  if (stats.invalid) lines.push('空白或无效时间：' + stats.invalid + ' 条（无法回填）');
  if (stats.distribution) {
    lines.push(
      '评分中位数：' +
        stats.distribution.center.toFixed(1) +
        '；稳健离散度：' +
        stats.distribution.spread.toFixed(1)
    );
    lines.push(
      '局部门槛：' +
        stats.thresholdRange[0].toFixed(1) +
        '～' +
        stats.thresholdRange[1].toFixed(1)
    );
    lines.push('稀疏/小样本低分保护：' + stats.protected + ' 条');
    lines.push(
      '普通内容低分尾部比例：' +
        (stats.genericTailRange[0] * 100).toFixed(2) +
        '%～' +
        (stats.genericTailRange[1] * 100).toFixed(2) +
        '%'
    );
  }
  var keys = Object.keys(stats.reasons);
  if (keys.length) {
    lines.push(
      '淘汰原因（可重叠）：' +
        keys
          .map(function (k) {
            return k + ' ' + stats.reasons[k];
          })
          .join('、')
    );
  }
  if (stats.skipped) lines.push('原始数量不超过目标，已跳过精选');
  return lines.join('\n');
}

function pluginOnInitialize() {
  loadParams();
  pluginUIEntries = buildUIEntries();
}

function pluginOnEvent(event) {
  if (!event || event.name !== 'danmakuLoaded') return;
  var danmakuData = event.data && event.data.danmaku;
  var commentsArray;
  if (danmakuData && danmakuData.comments && Array.isArray(danmakuData.comments)) {
    commentsArray = danmakuData.comments;
  } else if (Array.isArray(danmakuData)) {
    commentsArray = danmakuData;
  } else {
    return;
  }

  loadParams();
  var analysis = analyzeDanmaku(commentsArray, params);
  lastFilterStats = analysis.stats;
  if (analysis.stats.skipped) {
    if (typeof ui !== 'undefined' && ui && typeof ui.showSnackBar === 'function') {
      ui.showSnackBar('弹幕精选跳过：' + commentsArray.length + ' 条不超过目标保留数 ' + analysis.stats.target);
    }
    return;
  }
  danmaku.replace({ count: analysis.comments.length, comments: analysis.comments });
  var rate = commentsArray.length
    ? ((analysis.comments.length * 100) / commentsArray.length).toFixed(1)
    : '0.0';
  if (typeof ui !== 'undefined' && ui && typeof ui.showSnackBar === 'function') {
    ui.showSnackBar(
      '弹幕精选（' +
        analysis.stats.mode +
        '）：' +
        commentsArray.length +
        ' → ' +
        analysis.comments.length +
        '（' +
        rate +
        '%）'
    );
  }
}

function pluginHandleUIAction(actionId) {
  if (actionId === 'lastFilterStats') {
    return {
      type: 'text',
      title: '最近筛选结果',
      content: describeStats(lastFilterStats),
    };
  }
  // Erika 原生设置页已在触发回调前写入最新开关与文本值，此处只需重新读取同步。
  loadParams();
  pluginUIEntries = buildUIEntries();
  return null;
}
