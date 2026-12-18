// 弹幕限制器（Erika 原生版）
// 原作者：Heylyx841（移植自 Nipaplay-plugins/heylyx841.danmaku_limiter）

"use strict";

var limitEnabled = true;
var mergeEnabled = false;
var bigCompat = false;
var maxPerSec = 5;
var mergeWindow = 30;
var mergeThreshold = 0.45;
var crossMode = true;

var SUB_DIGITS = ['₀', '₁', '₂', '₃', '₄', '₅', '₆', '₇', '₈', '₉'];

// 合并数标注：默认小字 ₍ɴ₎，兼容模式用大字 (N)
function toGroupLabel(n) {
  if (n <= 1) return '';
  if (bigCompat) return '(' + n + ')';
  var s = '';
  var num = n;
  while (num > 0) {
    s = SUB_DIGITS[num % 10] + s;
    num = Math.floor(num / 10);
  }
  return '₍' + s + '₎';
}

function makeUI() {
  return [
    {
      id: 'limitToggle',
      placement: 'settings.danmaku',
      title: '密度限制',
      enabled: limitEnabled,
    },
    {
      id: 'limit',
      placement: 'settings.danmaku',
      title: '每秒上限',
      textSetting: { hintText: '默认 5', default: '5' },
    },
    {
      id: 'merge',
      placement: 'settings.danmaku',
      title: '合并相似弹幕',
      enabled: mergeEnabled,
    },
    {
      id: 'crossMode',
      placement: 'settings.danmaku',
      title: '跨类型合并',
      enabled: crossMode,
    },
    {
      id: 'bigCompat',
      placement: 'settings.danmaku',
      title: '小字兼容（改用 (N) 标注）',
      enabled: bigCompat,
    },
    {
      id: 'mergeWindow',
      placement: 'settings.danmaku',
      title: '合并窗口（秒）',
      textSetting: { hintText: '默认 30', default: '30' },
    },
    {
      id: 'mergeThreshold',
      placement: 'settings.danmaku',
      title: '相似度阈值',
      textSetting: { hintText: '0.0-1.0，默认 0.45', default: '0.45' },
    },
  ];
}

var pluginUIEntries = makeUI();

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
  return fallback;
}

function refreshConfig() {
  limitEnabled = readSwitch('limitToggle', true);
  mergeEnabled = readSwitch('merge', false);
  bigCompat = readSwitch('bigCompat', false);
  crossMode = readSwitch('crossMode', true);

  var n = readText('limit', '5');
  var parsed = parseInt(n, 10);
  maxPerSec = !isNaN(parsed) && parsed > 0 ? parsed : 5;

  var mw = readText('mergeWindow', '30');
  var pw = parseFloat(mw);
  mergeWindow = !isNaN(pw) && pw > 0 ? pw : 30;

  var mt = readText('mergeThreshold', '0.45');
  var pt = parseFloat(mt);
  mergeThreshold = !isNaN(pt) && pt >= 0.0 && pt <= 1.0 ? pt : 0.45;
}

function pluginOnInitialize() {
  refreshConfig();
  pluginUIEntries = makeUI();
}

function pluginOnDestroy() {
  if (typeof dev !== 'undefined' && dev && typeof dev.log === 'function') {
    dev.log('弹幕限制器已停用');
  }
}

function typeToMode(type) {
  if (type === 'top') return 1;
  if (type === 'bottom') return 2;
  return 0;
}

// 高速带状编辑距离（超界立即剪枝，避免 O(L²) 浪费）
function bandedEditDist(a, b, maxDist) {
  var la = a.length;
  var lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (a === b) return 0;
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
      var v = cost < del ? cost : del;
      if (ins < v) v = ins;
      curr[j2] = v;
      if (v < rowMin) rowMin = v;
    }
    if (hi < lb) curr[hi + 1] = inf;
    if (rowMin > maxDist) return inf;
    var tmp = prev;
    prev = curr;
    curr = tmp;
  }
  return prev[lb];
}

// 预计算文本 2-gram 词频与模长平方，支持倒排索引 O(1) 候选过滤
function buildGrams(norm) {
  var len = norm.length;
  var map = Object.create(null);
  var keys = [];
  if (len <= 1) {
    if (len === 1) {
      map[norm] = 1;
      keys.push(norm);
    }
    return { map: map, keys: keys, norm2: len };
  }
  for (var i = 0; i < len - 1; i++) {
    var g = norm.slice(i, i + 2);
    if (map[g]) {
      map[g] += 1;
    } else {
      map[g] = 1;
      keys.push(g);
    }
  }
  var norm2 = 0;
  for (var k = 0; k < keys.length; k++) {
    var v = map[keys[k]];
    norm2 += v * v;
  }
  return { map: map, keys: keys, norm2: norm2 };
}

// 倒排索引加速的相似度分组器：保持与原生 checkSimilarity 完全一致的编辑距离 + 余弦阈值语义，
// 但在数千条弹幕与 30 秒滑动窗下保持线性复杂度，避免触及 JS 沙箱单次指令上限。
function indexedCheckSimilarity(items, config) {
  var maxDist = config.max_dist == null ? 5 : Number(config.max_dist);
  var maxCosine = config.max_cosine == null ? 45 : Number(config.max_cosine);
  var crossMode = config.cross_mode !== false;
  var timeWindow = config.time_window == null ? 30 : Number(config.time_window);
  var least = Math.max(1, maxDist * 2);

  var normItems = new Array(items.length);
  for (var i = 0; i < items.length; i++) {
    var rawText = String(items[i].text || '').trim().toLowerCase();
    var grams = buildGrams(rawText);
    normItems[i] = {
      text: rawText,
      len: rawText.length,
      mode: items[i].mode || 0,
      time: items[i].time_seconds || 0,
      grams: grams.map,
      keys: grams.keys,
      norm2: grams.norm2,
    };
  }

  var exactMap = Object.create(null);
  var gramIndex = Object.create(null);
  var groupOf = Object.create(null);
  var groups = [];
  var seenStamp = new Int32Array ? new Int32Array(items.length) : [];
  var stamp = 0;

  for (var idx = 0; idx < normItems.length; idx++) {
    var cur = normItems[idx];
    var matchedRep = -1;

    // 1. O(1) 精确命中
    var exactKey = crossMode ? cur.text : cur.mode + '\x00' + cur.text;
    var prevExact = exactMap[exactKey];
    if (prevExact !== undefined && (timeWindow <= 0 || cur.time - normItems[prevExact].time <= timeWindow)) {
      matchedRep = prevExact;
    }

    // 2. 2-gram 倒排索引候选精确验证（编辑距离 + 余弦相似度）
    if (matchedRep < 0 && cur.keys.length > 0) {
      stamp++;
      var checked = 0;
      for (var k = 0; k < cur.keys.length && matchedRep < 0 && checked < 64; k++) {
        var bucket = gramIndex[cur.keys[k]];
        if (!bucket) continue;
        for (var b = bucket.length - 1; b >= 0 && checked < 64; b--) {
          var candIdx = bucket[b];
          var cand = normItems[candIdx];
          if (timeWindow > 0 && cur.time - cand.time > timeWindow) {
            // 后续更早的条目也已过期，直接截断
            bucket.splice(0, b + 1);
            break;
          }
          if (seenStamp[candIdx] === stamp) continue;
          seenStamp[candIdx] = stamp;
          if (!crossMode && cur.mode !== cand.mode) continue;
          checked++;

          var sum = cur.len + cand.len;
          var distAllowed = sum < least ? Math.floor((maxDist * sum) / least) : maxDist;
          if (distAllowed > 0 && Math.abs(cur.len - cand.len) <= distAllowed) {
            var d = bandedEditDist(cur.text, cand.text, distAllowed);
            if (sum < least ? d < (maxDist * sum) / least : d <= maxDist) {
              matchedRep = candIdx;
              break;
            }
          }
          if (maxCosine <= 100 && cur.norm2 > 0 && cand.norm2 > 0) {
            var dot = 0;
            var smallKeys = cur.keys.length <= cand.keys.length ? cur.keys : cand.keys;
            var otherMap = cur.keys.length <= cand.keys.length ? cand.grams : cur.grams;
            var selfMap = cur.keys.length <= cand.keys.length ? cur.grams : cand.grams;
            for (var gk = 0; gk < smallKeys.length; gk++) {
              var gname = smallKeys[gk];
              var ov = otherMap[gname];
              if (ov) dot += selfMap[gname] * ov;
            }
            if (Math.floor((100 * dot * dot) / (cur.norm2 * cand.norm2)) >= maxCosine) {
              matchedRep = candIdx;
              break;
            }
          }
        }
      }
    }

    if (matchedRep < 0) {
      exactMap[exactKey] = idx;
      for (var ak = 0; ak < cur.keys.length; ak++) {
        var gkey = cur.keys[ak];
        var list = gramIndex[gkey];
        if (!list) {
          gramIndex[gkey] = [idx];
        } else {
          if (list.length >= 48) list.shift();
          list.push(idx);
        }
      }
      continue;
    }

    var gid = groupOf[matchedRep];
    if (gid === undefined) {
      gid = groups.length;
      groups.push([matchedRep]);
      groupOf[matchedRep] = gid;
    }
    groups[gid].push(idx);
    groupOf[idx] = gid;
  }

  return { groups: groups };
}

function runSimilarity(items, config) {
  // 小批次（如 1 秒桶内 <= 24 条）优先调用宿主原生引擎；大批次走倒排索引高速分组防止沙箱超步。
  if (
    items.length <= 24 &&
    typeof danmaku !== 'undefined' &&
    danmaku.similarityAvailable &&
    danmaku.similarityAvailable()
  ) {
    return danmaku.checkSimilarity(items, config);
  }
  return indexedCheckSimilarity(items, config);
}

// 阶段 1：使用相似度引擎做模糊去重（仅保留代表，达到上限后提前停止）
function nativeDedup(bucket, limit) {
  if (bucket.length <= limit) return bucket.slice();

  var items = [];
  for (var j = 0; j < bucket.length; j++) {
    items.push({
      text: bucket[j].content || '',
      mode: typeToMode(bucket[j].type),
      time_seconds: bucket[j].time,
    });
  }

  var config = {
    max_dist: 5,
    max_cosine: Math.round(mergeThreshold * 100),
    use_pinyin: true,
    cross_mode: crossMode,
    time_window: 1,
  };

  var result = runSimilarity(items, config);
  if (!result || !result.groups || result.groups.length === 0) return bucket.slice();

  var groups = result.groups.filter(function (g) {
    return g && g.length >= 2;
  });
  groups.sort(function (a, b) {
    return b.length - a.length;
  });

  var consumed = Object.create(null);
  var removed = 0;
  var needRemove = bucket.length - limit;

  for (var g = 0; g < groups.length; g++) {
    var group = groups[g];
    if (removed >= needRemove) break;
    for (var k = 1; k < group.length; k++) {
      consumed[group[k]] = true;
      removed++;
    }
  }

  var deduped = [];
  for (var idx = 0; idx < bucket.length; idx++) {
    if (!consumed[idx]) deduped.push(bucket[idx]);
  }
  return deduped;
}

// 相似合并：使用相似度引擎批量查重并标注合并次数
function nativeMerge(list) {
  var items = [];
  var itemToOrig = [];
  for (var i = 0; i < list.length; i++) {
    var d = list[i];
    if (!d || typeof d.time !== 'number' || isNaN(d.time)) continue;
    itemToOrig.push(i);
    items.push({
      text: d.content || '',
      mode: typeToMode(d.type),
      time_seconds: d.time,
    });
  }

  if (items.length === 0) return list;

  var config = {
    max_dist: 5,
    max_cosine: Math.round(mergeThreshold * 100),
    use_pinyin: true,
    cross_mode: crossMode,
    time_window: mergeWindow,
  };

  var result = runSimilarity(items, config);
  if (!result || !result.groups || result.groups.length === 0) return list;

  var consumed = Object.create(null);
  var repOrigIdx = Object.create(null);
  var merged = [];

  for (var g = 0; g < result.groups.length; g++) {
    var group = result.groups[g];
    if (!group || group.length < 2) continue;

    var repOrig = itemToOrig[group[0]];
    var rep = list[repOrig];
    repOrigIdx[repOrig] = true;

    for (var k = 1; k < group.length; k++) {
      consumed[itemToOrig[group[k]]] = true;
    }

    merged.push({
      time: rep.time,
      content: toGroupLabel(group.length) + rep.content,
      type: rep.type || 'scroll',
      color: rep.color || 'rgb(255,255,255)',
    });
  }

  for (var idx = 0; idx < list.length; idx++) {
    if (consumed[idx] || repOrigIdx[idx]) continue;
    var item = list[idx];
    if (!item || typeof item.time !== 'number' || isNaN(item.time)) {
      if (!limitEnabled) merged.push(item);
      continue;
    }
    merged.push(item);
  }

  merged.sort(function (a, b) {
    return (a.time || 0) - (b.time || 0);
  });
  return merged;
}

function pluginOnEvent(e) {
  if (!e || e.name !== 'danmakuLoaded') return;
  refreshConfig();

  var raw = e.data && e.data.danmaku;
  var list = Array.isArray(raw) ? raw : raw && Array.isArray(raw.comments) ? raw.comments : null;
  if (!list || list.length === 0) return;

  if (!limitEnabled && !mergeEnabled) return;

  var src = mergeEnabled
    ? list.slice().sort(function (a, b) {
        return (a.time || 0) - (b.time || 0);
      })
    : list;

  var merged;
  if (mergeEnabled) {
    try {
      merged = nativeMerge(src);
    } catch (ex) {
      if (typeof dev !== 'undefined' && dev && typeof dev.log === 'function') {
        dev.log('原生合并异常，回退不合并: ' + ex);
      }
      merged = src;
    }
  } else {
    merged = src;
  }

  var working;
  if (limitEnabled) {
    var timed = [];
    var untimed = [];
    for (var i = 0; i < merged.length; i++) {
      var d = merged[i];
      if (d && typeof d.time === 'number' && !isNaN(d.time)) {
        timed.push(d);
      } else if (d) {
        untimed.push(d);
      }
    }

    if (timed.length === 0) {
      working = merged;
    } else {
      timed.sort(function (a, b) {
        return a.time - b.time;
      });

      var buckets = Object.create(null);
      for (var t = 0; t < timed.length; t++) {
        var key = Math.floor(timed[t].time);
        if (!buckets[key]) buckets[key] = [];
        buckets[key].push(timed[t]);
      }

      var out = [];
      var sortedKeys = Object.keys(buckets).sort(function (a, b) {
        return +a - +b;
      });
      for (var k = 0; k < sortedKeys.length; k++) {
        var bucket = buckets[sortedKeys[k]];
        var deduped;
        if (mergeEnabled) {
          deduped = bucket;
        } else {
          try {
            deduped = nativeDedup(bucket, maxPerSec);
          } catch (ex2) {
            if (typeof dev !== 'undefined' && dev && typeof dev.log === 'function') {
              dev.log('模糊去重异常，回退不去重: ' + ex2);
            }
            deduped = bucket;
          }
        }

        if (deduped.length <= maxPerSec) {
          for (var j = 0; j < deduped.length; j++) out.push(deduped[j]);
        } else {
          for (var s = 0; s < maxPerSec; s++) {
            var pick = Math.floor((s * deduped.length) / maxPerSec);
            out.push(deduped[pick]);
          }
        }
      }

      for (var u = 0; u < untimed.length; u++) out.push(untimed[u]);
      working = out;
    }
  } else {
    working = merged;
  }

  if (working.length !== list.length) {
    danmaku.replace({ count: working.length, comments: working });
    if (typeof dev !== 'undefined' && dev && typeof dev.log === 'function') {
      dev.log('弹幕限制器：收到 ' + list.length + ' 条 → 输出 ' + working.length + ' 条');
    }
  }
}

function pluginHandleUIAction(id) {
  refreshConfig();
  if (typeof settings !== 'undefined' && settings && typeof settings.setText === 'function') {
    if (id === 'limit') settings.setText('limit', String(maxPerSec));
    if (id === 'mergeWindow') settings.setText('mergeWindow', String(mergeWindow));
    if (id === 'mergeThreshold') settings.setText('mergeThreshold', String(mergeThreshold));
  }
  pluginUIEntries = makeUI();
  return null;
}
