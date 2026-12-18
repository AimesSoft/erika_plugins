// 蜜柑计划 & 动漫花园资源搜索插件
// 为下载器「添加任务」弹窗提供双站聚合搜索，并向 Erika 内置 AI 助手暴露番剧检索与下载工具。

var DEFAULT_MIKAN_BASE = 'https://mikanani.me';
var FALLBACK_MIKAN_BASE = 'https://mikanime.tv';
var DEFAULT_DMHY_API = 'https://api.animes.garden';
var FALLBACK_DMHY_RSS = 'https://share.dmhy.org/topics/rss/rss.xml';
var MAX_SEARCH_ITEMS = 40;
var DEFAULT_TOOL_LIMIT = 10;
var MAX_TOOL_LIMIT = 25;

var SOURCE_LABELS = {
  mikan: '蜜柑计划',
  dmhy: '动漫花园',
};

var pluginUIEntries = [
  {
    id: 'mikan_base',
    placement: 'settings.downloads',
    title: '蜜柑计划域名',
    description: '主站不可达时自动尝试 mikanime.tv',
    textSetting: { hintText: DEFAULT_MIKAN_BASE, default: DEFAULT_MIKAN_BASE },
  },
  {
    id: 'dmhy_api',
    placement: 'settings.downloads',
    title: '动漫花园 API 地址',
    description: '不可达时自动回退原站 RSS',
    textSetting: { hintText: DEFAULT_DMHY_API, default: DEFAULT_DMHY_API },
  },
  {
    id: 'preferred_fansub',
    placement: 'settings.downloads',
    title: '优先字幕组关键词',
    description: '逗号或空格分隔，命中结果优先排序',
    textSetting: { hintText: '例如：LoliHouse, ANi', default: '' },
  },
  {
    id: 'test_connection',
    placement: 'settings.downloads',
    title: '测试蜜柑与动漫花园连通性',
    description: '检测两站连通状态与响应耗时',
  },
];

function pluginOnInitialize() {
  extend.resourceSearch({
    title: '搜索资源',
    sources: [
      { id: 'mikan', name: '蜜柑计划' },
      { id: 'dmhy', name: '动漫花园' },
    ],
  });

  extend.agentTools([
    {
      name: 'search_anime_resources',
      description:
        '在蜜柑计划与动漫花园搜索番剧磁力资源，返回标题、字幕组、大小、时间与磁力链接。选定片源后可调用 download_anime_magnet 或 downloads.add 添加到本机下载队列，或配合局域网互联用 ask_remote_agent 发往其他设备下载。',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: '番剧名称或关键词（可含集数、分辨率或字幕组）' },
          source: { type: 'string', enum: ['all', 'mikan', 'dmhy'], description: '搜索源：all（默认双站聚合）、mikan 或 dmhy' },
          fansub: { type: 'string', description: '可选，按字幕组或标题关键词筛选，如 LoliHouse、ANi' },
          limit: { type: 'integer', description: '返回条数上限，默认 10，最大 25' },
        },
        required: ['query'],
      },
    },
    {
      name: 'download_anime_magnet',
      description: '校验磁力链接并直接添加到 Erika 本机下载队列（调用 downloads.add）。',
      parameters: {
        type: 'object',
        properties: {
          magnet: { type: 'string', description: '以 magnet:? 开头的有效磁力链接' },
        },
        required: ['magnet'],
      },
    },
  ]);
}

function errorMessage(error) {
  if (!error) return '未知错误';
  if (typeof error === 'string') return error;
  if (error.message) return String(error.message);
  return String(error);
}

function normalizeBaseUrl(raw, fallback) {
  var value = String(raw == null ? '' : raw).trim();
  if (!value) value = fallback;
  if (!/^https?:\/\//i.test(value)) {
    value = 'https://' + value.replace(/^\/+/, '');
  }
  return value.replace(/\/+$/, '');
}

function getConfig() {
  var mikanBase = normalizeBaseUrl(
    settings.getText('mikan_base', DEFAULT_MIKAN_BASE),
    DEFAULT_MIKAN_BASE
  );
  var dmhyApi = normalizeBaseUrl(
    settings.getText('dmhy_api', DEFAULT_DMHY_API),
    DEFAULT_DMHY_API
  );
  var preferredRaw = String(settings.getText('preferred_fansub', '') || '').trim();
  var preferredFansubs = preferredRaw
    ? preferredRaw
        .split(/[,，、;；\s]+/)
        .map(function (s) {
          return s.trim().toLowerCase();
        })
        .filter(Boolean)
    : [];
  return {
    mikanBase: mikanBase,
    dmhyApi: dmhyApi,
    preferredFansubs: preferredFansubs,
  };
}

function decodeHtmlEntities(input) {
  var text = String(input == null ? '' : input);
  if (text.indexOf('&') < 0) return text;
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/g, function (match, entity) {
    var lower = entity.toLowerCase();
    if (lower === 'amp') return '&';
    if (lower === 'lt') return '<';
    if (lower === 'gt') return '>';
    if (lower === 'quot') return '"';
    if (lower === 'apos') return "'";
    if (lower === 'nbsp') return ' ';
    var code =
      lower.indexOf('#x') === 0
        ? parseInt(lower.slice(2), 16)
        : lower.indexOf('#') === 0
          ? parseInt(lower.slice(1), 10)
          : NaN;
    if (!isNaN(code) && code > 0 && code <= 0x10ffff) {
      try {
        return String.fromCodePoint(code);
      } catch (e) {
        return match;
      }
    }
    return match;
  });
}

function stripCdata(input) {
  var text = String(input == null ? '' : input).trim();
  if (text.indexOf('<![CDATA[') >= 0) {
    text = text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  }
  return text.trim();
}

function cleanXmlText(input) {
  return decodeHtmlEntities(stripCdata(input)).replace(/\s+/g, ' ').trim();
}

function extractTag(xml, tagName) {
  var re = new RegExp('<' + tagName + '(?:\\s[^>]*)?>([\\s\\S]*?)<\\/' + tagName + '>', 'i');
  var match = re.exec(xml);
  return match ? match[1] : '';
}

function extractOpenTag(xml, tagName) {
  var re = new RegExp('<' + tagName + '(\\s[^>]*)?\\/?>', 'i');
  var match = re.exec(xml);
  return match ? match[0] : '';
}

function extractAttr(tagHtml, attrName) {
  if (!tagHtml) return '';
  var re = new RegExp('\\b' + attrName + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i');
  var match = re.exec(tagHtml);
  if (!match) return '';
  return decodeHtmlEntities(match[1] != null ? match[1] : match[2] || '').trim();
}

var BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32ToHex(base32) {
  var clean = String(base32 || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  if (clean.length !== 32) return '';
  var bits = 0;
  var value = 0;
  var out = '';
  for (var i = 0; i < clean.length; i++) {
    var idx = BASE32_ALPHABET.indexOf(clean.charAt(i));
    if (idx < 0) return '';
    value = (value << 5) | idx;
    bits += 5;
    while (bits >= 4) {
      bits -= 4;
      out += ((value >> bits) & 0xf).toString(16);
    }
  }
  return out.length === 40 ? out : '';
}

function extractInfoHash(input) {
  var text = String(input || '').trim();
  if (!text) return '';
  var hexBtih = /urn:btih:([0-9a-fA-F]{40})\b/i.exec(text);
  if (hexBtih) return hexBtih[1].toLowerCase();
  var b32Btih = /urn:btih:([A-Za-z2-7]{32})\b/i.exec(text);
  if (b32Btih) {
    var converted = base32ToHex(b32Btih[1]);
    if (converted) return converted;
  }
  var pathHash = /(?:^|[^0-9a-fA-F])([0-9a-fA-F]{40})(?:\.torrent|\b|$)/.exec(text);
  if (pathHash) return pathHash[1].toLowerCase();
  return '';
}

function buildMagnetFromHash(hash, title, extraTrackers) {
  var normalizedHash = String(hash || '').toLowerCase();
  if (!/^[0-9a-f]{40}$/.test(normalizedHash)) return '';
  var magnet = 'magnet:?xt=urn:btih:' + normalizedHash;
  if (title) {
    magnet += '&dn=' + encodeURIComponent(title);
  }
  if (extraTrackers) {
    magnet += extraTrackers;
  }
  return magnet;
}

function normalizeTrackerQuery(rawTracker) {
  var tracker = String(rawTracker || '').trim();
  if (!tracker) return '';
  var parts = tracker.split('&').filter(function (part) {
    return /^tr=.+/i.test(part);
  });
  return parts.length ? '&' + parts.join('&') : '';
}

function combineMagnetWithTracker(baseMagnet, title, rawTracker) {
  var magnet = String(baseMagnet || '').trim();
  if (!magnet) return '';
  var hash = extractInfoHash(magnet);
  var hasDn = /[?&]dn=[^&]+/i.test(magnet);
  var hasTr = /[?&]tr=[^&]+/i.test(magnet);
  var trackerPart = hasTr ? '' : normalizeTrackerQuery(rawTracker);

  if (hash && magnet.indexOf('&') < 0) {
    return buildMagnetFromHash(hash, title, trackerPart);
  }
  if (!hasDn && title) {
    magnet += (magnet.indexOf('?') >= 0 ? '&' : '?') + 'dn=' + encodeURIComponent(title);
  }
  if (trackerPart) {
    magnet += trackerPart;
  }
  return magnet;
}

function isGenericBracketTag(tag) {
  var t = String(tag || '').trim();
  if (!t || t.length > 36) return true;
  if (/^(?:\d{1,2}月新番|新番|动画|動畫|合集|全集|季度全集|raw|raws|bdrip|webrip|web-dl|hevc|avc|x264|x265|10bit|8bit|1080p|720p|2160p|4k|mp4|mkv|flac|aac|简日|繁日|简繁|简体|繁体|中字|双语|雙語|内嵌|外挂|v\d+)$/i.test(t)) {
    return true;
  }
  if (/^[★☆\d\s\-._]+$/.test(t)) return true;
  return false;
}

function extractFansub(title, fallback) {
  var text = String(title || '').trim();
  var re = /[【\[]([^】\]]{1,40})[】\]]/g;
  var match;
  var checked = 0;
  while ((match = re.exec(text)) !== null && checked < 3) {
    checked++;
    var candidate = match[1].trim();
    if (!isGenericBracketTag(candidate)) {
      return candidate;
    }
  }
  var fb = String(fallback || '').trim();
  return fb && fb.length <= 40 ? fb : '';
}

function formatBytes(bytes) {
  var n = Number(bytes);
  if (!isFinite(n) || n <= 1024) return '';
  var gb = 1024 * 1024 * 1024;
  var mb = 1024 * 1024;
  if (n >= gb) {
    var gVal = n / gb;
    return (gVal >= 10 ? gVal.toFixed(1) : gVal.toFixed(2)) + ' GB';
  }
  if (n >= mb) {
    var mVal = n / mb;
    return (mVal >= 100 ? mVal.toFixed(0) : mVal.toFixed(1)) + ' MB';
  }
  return Math.round(n / 1024) + ' KB';
}

function extractSizeFromText(text) {
  var raw = String(text || '');
  var match = /[\[\(（【\s](\d+(?:\.\d+)?)\s*(TB|GB|GiB|MB|MiB|KB|KiB)[\]\)）】\s]?/i.exec(raw);
  if (!match) return '';
  var num = match[1];
  var unit = match[2].toUpperCase().replace('IB', 'B');
  return num + ' ' + unit;
}

function pad2(n) {
  return n < 10 ? '0' + n : String(n);
}

function parseTimestamp(rawDate, assumeCstIfNaive) {
  var text = String(rawDate || '').trim();
  if (!text) return 0;
  var candidate = text;
  if (
    assumeCstIfNaive &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(candidate)
  ) {
    candidate = candidate + '+08:00';
  }
  var ms = Date.parse(candidate);
  if (!isNaN(ms)) return ms;
  var fallback = Date.parse(text.replace(' ', 'T'));
  return isNaN(fallback) ? 0 : fallback;
}

function formatDateDisplay(timestampMs, rawDate) {
  if (timestampMs > 0) {
    var d = new Date(timestampMs);
    if (!isNaN(d.getTime())) {
      return (
        d.getFullYear() +
        '-' +
        pad2(d.getMonth() + 1) +
        '-' +
        pad2(d.getDate()) +
        ' ' +
        pad2(d.getHours()) +
        ':' +
        pad2(d.getMinutes())
      );
    }
  }
  var iso = /^(\d{4}-\d{2}-\d{2})/.exec(String(rawDate || '').trim());
  return iso ? iso[1] : '';
}

function parseMikanRss(xmlText) {
  var xml = String(xmlText || '');
  if (xml.indexOf('<rss') < 0 && xml.indexOf('<channel') < 0) {
    throw new Error('蜜柑计划返回的不是有效 RSS 数据');
  }
  var items = [];
  var itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  var match;
  while ((match = itemRe.exec(xml)) !== null) {
    var block = match[1];
    var title = cleanXmlText(extractTag(block, 'title'));
    if (!title) continue;

    var enclosureTag = extractOpenTag(block, 'enclosure');
    var enclosureUrl = extractAttr(enclosureTag, 'url');
    var enclosureLen = extractAttr(enclosureTag, 'length');
    var link = cleanXmlText(extractTag(block, 'link'));
    var description = cleanXmlText(extractTag(block, 'description'));
    var contentLength = cleanXmlText(extractTag(block, 'contentLength'));
    var pubDate = cleanXmlText(extractTag(block, 'pubDate'));

    var hash = extractInfoHash(enclosureUrl) || extractInfoHash(link);
    var magnet = hash ? buildMagnetFromHash(hash, title, '') : '';
    if (!magnet && /^magnet:\?/i.test(enclosureUrl)) {
      magnet = enclosureUrl;
      hash = extractInfoHash(magnet);
    }
    if (!magnet) continue;

    var bytes = Number(contentLength || enclosureLen || 0);
    var size = formatBytes(bytes) || extractSizeFromText(description) || extractSizeFromText(title);
    var timestamp = parseTimestamp(pubDate, true);
    var date = formatDateDisplay(timestamp, pubDate);
    var fansub = extractFansub(title, '');

    items.push({
      id: 'mikan:' + (hash || items.length),
      title: title,
      magnet: magnet,
      size: size,
      date: date,
      fansub: fansub,
      source: SOURCE_LABELS.mikan,
      _sourceId: 'mikan',
      _hash: hash,
      _bytes: isFinite(bytes) && bytes > 1024 ? bytes : 0,
      _timestamp: timestamp,
    });
  }
  return items;
}

async function searchMikan(query, cfg) {
  var bases = [cfg.mikanBase];
  if (cfg.mikanBase.toLowerCase() !== FALLBACK_MIKAN_BASE) {
    bases.push(FALLBACK_MIKAN_BASE);
  }
  var errors = [];
  for (var i = 0; i < bases.length; i++) {
    var base = bases[i];
    var url = base + '/RSS/Search?searchstr=' + encodeURIComponent(query);
    try {
      var res = await net.fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        },
      });
      if (!res || !res.ok) {
        throw new Error('HTTP ' + (res ? res.status : '无响应'));
      }
      var body = typeof res.text === 'function' ? res.text() : String(res.body || '');
      var items = parseMikanRss(body);
      return { items: items, endpoint: base };
    } catch (error) {
      errors.push(base + ' (' + errorMessage(error) + ')');
    }
  }
  throw new Error('蜜柑计划不可用：' + errors.join('；'));
}

function parseAnimeGardenJson(rawText) {
  var data;
  try {
    data = JSON.parse(String(rawText || ''));
  } catch (error) {
    throw new Error('AnimeGarden 返回的不是合法 JSON');
  }
  var list = Array.isArray(data)
    ? data
    : data && Array.isArray(data.resources)
      ? data.resources
      : null;
  if (!list) {
    throw new Error('AnimeGarden 响应缺少 resources 字段');
  }
  var items = [];
  for (var i = 0; i < list.length; i++) {
    var row = list[i];
    if (!row || typeof row !== 'object') continue;
    var title = String(row.title || '').replace(/\s+/g, ' ').trim();
    var rawMagnet = String(row.magnet || '').trim();
    if (!title || !rawMagnet) continue;

    var magnet = combineMagnetWithTracker(rawMagnet, title, row.tracker);
    var hash = extractInfoHash(magnet);
    var bytes = Number(row.size || 0);
    var size = formatBytes(bytes) || extractSizeFromText(title);
    var rawDate = row.createdAt || row.fetchedAt || '';
    var timestamp = parseTimestamp(rawDate, false);
    var date = formatDateDisplay(timestamp, rawDate);
    var apiFansub = row.fansub && row.fansub.name ? String(row.fansub.name).trim() : '';
    var publisherName = row.publisher && row.publisher.name ? String(row.publisher.name).trim() : '';
    var fansub = apiFansub || extractFansub(title, publisherName);

    items.push({
      id: 'dmhy:' + (hash || row.id || i),
      title: title,
      magnet: magnet,
      size: size,
      date: date,
      fansub: fansub,
      source: SOURCE_LABELS.dmhy,
      _sourceId: 'dmhy',
      _hash: hash,
      _bytes: isFinite(bytes) && bytes > 1024 ? bytes : 0,
      _timestamp: timestamp,
    });
  }
  return items;
}

function parseDmhyRss(xmlText) {
  var xml = String(xmlText || '');
  if (xml.indexOf('<rss') < 0 && xml.indexOf('<channel') < 0) {
    throw new Error('动漫花园原站返回的不是有效 RSS 数据');
  }
  var items = [];
  var itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  var match;
  while ((match = itemRe.exec(xml)) !== null) {
    var block = match[1];
    var title = cleanXmlText(extractTag(block, 'title'));
    if (!title) continue;

    var enclosureTag = extractOpenTag(block, 'enclosure');
    var enclosureUrl = extractAttr(enclosureTag, 'url');
    var enclosureLen = extractAttr(enclosureTag, 'length');
    if (!/^magnet:\?/i.test(enclosureUrl)) continue;

    var hash = extractInfoHash(enclosureUrl);
    var magnet = enclosureUrl;
    var pubDate = cleanXmlText(extractTag(block, 'pubDate'));
    var author = cleanXmlText(extractTag(block, 'author'));
    var bytes = Number(enclosureLen || 0);
    var size = formatBytes(bytes) || extractSizeFromText(title);
    var timestamp = parseTimestamp(pubDate, false);
    var date = formatDateDisplay(timestamp, pubDate);
    var fansub = extractFansub(title, author);

    items.push({
      id: 'dmhy:' + (hash || items.length),
      title: title,
      magnet: magnet,
      size: size,
      date: date,
      fansub: fansub,
      source: SOURCE_LABELS.dmhy,
      _sourceId: 'dmhy',
      _hash: hash,
      _bytes: isFinite(bytes) && bytes > 1024 ? bytes : 0,
      _timestamp: timestamp,
    });
  }
  return items;
}

async function searchDmhy(query, page, cfg) {
  var safePage = Number(page) > 0 ? Math.floor(Number(page)) : 1;
  var apiUrl =
    cfg.dmhyApi +
    '/resources?search=' +
    encodeURIComponent(query) +
    '&page=' +
    safePage +
    '&pageSize=25&tracker=true';
  var errors = [];
  try {
    var res = await net.fetch(apiUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json, text/plain;q=0.9, */*;q=0.8',
      },
    });
    if (!res || !res.ok) {
      throw new Error('HTTP ' + (res ? res.status : '无响应'));
    }
    var body = typeof res.text === 'function' ? res.text() : String(res.body || '');
    var items = parseAnimeGardenJson(body);
    return { items: items, endpoint: cfg.dmhyApi };
  } catch (error) {
    errors.push(cfg.dmhyApi + ' (' + errorMessage(error) + ')');
  }

  var rssUrl = FALLBACK_DMHY_RSS + '?keyword=' + encodeURIComponent(query);
  try {
    var rssRes = await net.fetch(rssUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
      },
    });
    if (!rssRes || !rssRes.ok) {
      throw new Error('HTTP ' + (rssRes ? rssRes.status : '无响应'));
    }
    var rssBody = typeof rssRes.text === 'function' ? rssRes.text() : String(rssRes.body || '');
    var rssItems = parseDmhyRss(rssBody);
    return { items: rssItems, endpoint: 'https://share.dmhy.org (RSS)' };
  } catch (error) {
    errors.push('share.dmhy.org RSS (' + errorMessage(error) + ')');
  }

  throw new Error('动漫花园不可用：' + errors.join('；'));
}

function itemRichnessScore(item) {
  var score = 0;
  if (item._bytes > 0) score += 4;
  else if (item.size) score += 2;
  if (item.fansub) score += 2;
  if (/[?&]tr=/i.test(item.magnet)) score += 1;
  if (item._timestamp > 0) score += 1;
  return score;
}

function mergeDuplicateItem(existing, incoming) {
  var winner = itemRichnessScore(incoming) > itemRichnessScore(existing) ? incoming : existing;
  var other = winner === incoming ? existing : incoming;
  var merged = {
    id: winner.id,
    title: winner.title || other.title,
    magnet: winner.magnet,
    size: winner.size || other.size,
    date: winner.date || other.date,
    fansub: winner.fansub || other.fansub,
    source: winner.source,
    _sourceId: winner._sourceId,
    _hash: winner._hash || other._hash,
    _bytes: Math.max(winner._bytes || 0, other._bytes || 0),
    _timestamp: Math.max(winner._timestamp || 0, other._timestamp || 0),
  };
  if (merged.magnet.indexOf('&tr=') < 0 && other.magnet.indexOf('&tr=') >= 0) {
    var extraTr = normalizeTrackerQuery(other.magnet.slice(other.magnet.indexOf('?') + 1));
    if (extraTr) merged.magnet += extraTr;
  }
  return merged;
}

function dedupeItems(rawItems) {
  var byKey = {};
  var order = [];
  for (var i = 0; i < rawItems.length; i++) {
    var item = rawItems[i];
    if (!item || !item.title || !item.magnet) continue;
    var key = item._hash || item.magnet.toLowerCase();
    if (!byKey[key]) {
      byKey[key] = item;
      order.push(key);
    } else {
      byKey[key] = mergeDuplicateItem(byKey[key], item);
    }
  }
  return order.map(function (key) {
    return byKey[key];
  });
}

function matchesPreferredFansub(item, keywords) {
  if (!keywords || !keywords.length) return false;
  var haystack = ((item.fansub || '') + ' ' + (item.title || '')).toLowerCase();
  for (var i = 0; i < keywords.length; i++) {
    if (haystack.indexOf(keywords[i]) >= 0) return true;
  }
  return false;
}

function sortItems(items, preferredFansubs) {
  return items.slice().sort(function (a, b) {
    if (preferredFansubs && preferredFansubs.length) {
      var pa = matchesPreferredFansub(a, preferredFansubs) ? 1 : 0;
      var pb = matchesPreferredFansub(b, preferredFansubs) ? 1 : 0;
      if (pa !== pb) return pb - pa;
    }
    if (b._timestamp !== a._timestamp) return b._timestamp - a._timestamp;
    return b._bytes - a._bytes;
  });
}

function stripInternalFields(item) {
  return {
    id: item.id,
    title: item.title,
    magnet: item.magnet,
    size: item.size || '',
    date: item.date || '',
    fansub: item.fansub || '',
    source: item.source || '',
  };
}

async function searchAggregated(options) {
  var query = String((options && options.query) || '').trim();
  var source = String((options && options.source) || '').trim().toLowerCase();
  var page = Number((options && options.page) || 1);
  var fansubFilter = String((options && options.fansub) || '').trim().toLowerCase();

  if (!query) {
    return { items: [], warnings: [], error: null };
  }

  var cfg = getConfig();
  var tasks = [];
  if (source === 'mikan') {
    tasks.push({ id: 'mikan', promise: searchMikan(query, cfg) });
  } else if (source === 'dmhy') {
    tasks.push({ id: 'dmhy', promise: searchDmhy(query, page, cfg) });
  } else {
    tasks.push({ id: 'mikan', promise: searchMikan(query, cfg) });
    tasks.push({ id: 'dmhy', promise: searchDmhy(query, page, cfg) });
  }

  var settled = await Promise.all(
    tasks.map(function (task) {
      return task.promise.then(
        function (res) {
          return { id: task.id, ok: true, items: res.items, endpoint: res.endpoint };
        },
        function (err) {
          return { id: task.id, ok: false, error: errorMessage(err) };
        }
      );
    })
  );

  var combined = [];
  var warnings = [];
  var succeeded = 0;
  for (var i = 0; i < settled.length; i++) {
    var entry = settled[i];
    if (entry.ok) {
      succeeded++;
      combined = combined.concat(entry.items || []);
    } else {
      warnings.push(entry.error);
    }
  }

  if (succeeded === 0) {
    return {
      items: [],
      warnings: warnings,
      error: warnings.join('；') || '蜜柑计划与动漫花园均无法访问，请检查网络或插件域名设置',
    };
  }

  var deduped = dedupeItems(combined);
  if (fansubFilter) {
    deduped = deduped.filter(function (item) {
      var target = ((item.fansub || '') + ' ' + (item.title || '')).toLowerCase();
      return target.indexOf(fansubFilter) >= 0;
    });
  }

  var sorted = sortItems(deduped, cfg.preferredFansubs);
  return {
    items: sorted,
    warnings: warnings,
    error: null,
  };
}

async function pluginSearchResources(input) {
  var req = input && typeof input === 'object' ? input : { query: String(input || '') };
  var result = await searchAggregated({
    query: req.query,
    source: req.source,
    page: req.page || 1,
  });
  if (result.error) {
    return { items: [], error: result.error };
  }
  return {
    items: result.items.slice(0, MAX_SEARCH_ITEMS).map(stripInternalFields),
  };
}

async function pluginInvokeTool(name, args) {
  var params = args && typeof args === 'object' ? args : {};

  if (name === 'search_anime_resources') {
    var query = String(params.query || '').trim();
    if (!query) {
      return { ok: false, error: 'query 参数不能为空，请提供番剧名称或关键词。' };
    }
    var source = String(params.source || 'all').trim().toLowerCase();
    if (source !== 'mikan' && source !== 'dmhy') source = 'all';
    var fansub = String(params.fansub || '').trim();
    var limit = Number(params.limit);
    if (!isFinite(limit) || limit <= 0) limit = DEFAULT_TOOL_LIMIT;
    limit = Math.min(MAX_TOOL_LIMIT, Math.max(1, Math.floor(limit)));

    var result = await searchAggregated({
      query: query,
      source: source === 'all' ? '' : source,
      page: 1,
      fansub: fansub,
    });
    if (result.error) {
      return {
        ok: false,
        query: query,
        source: source,
        count: 0,
        items: [],
        error: result.error,
      };
    }

    var sliced = result.items.slice(0, limit).map(function (item) {
      return {
        title: item.title,
        magnet: item.magnet,
        size: item.size || '',
        date: item.date || '',
        fansub: item.fansub || '',
        source: item.source || '',
      };
    });

    var payload = {
      ok: true,
      query: query,
      source: source,
      count: sliced.length,
      totalFound: result.items.length,
      items: sliced,
      nextStepHint:
        '请根据字幕组、语言和分辨率选定合适条目后，调用 download_anime_magnet({ magnet }) 或 downloads.add({ link: magnet }) 添加到本机下载队列；如需发送到局域网其他设备下载，可配合 ask_remote_agent 传递该磁力链接。',
    };
    if (result.warnings && result.warnings.length) {
      payload.warnings = result.warnings;
    }
    return payload;
  }

  if (name === 'download_anime_magnet') {
    var magnet = String(params.magnet || '').trim();
    if (!/^magnet:\?/i.test(magnet) || !extractInfoHash(magnet)) {
      return {
        ok: false,
        error: '无效的磁力链接：必须以 magnet:? 开头并包含有效的 btih 哈希。',
      };
    }
    if (typeof bern === 'undefined' || !bern || typeof bern.cli !== 'function') {
      return {
        ok: false,
        error: '当前运行环境不支持 bern.cli，无法直接调用下载器。',
      };
    }
    try {
      await bern.cli('downloads.add', { link: magnet });
      return {
        ok: true,
        magnet: magnet,
        infoHash: extractInfoHash(magnet),
        message: '已将磁力链接添加到 Erika 本机下载队列。',
      };
    } catch (error) {
      return {
        ok: false,
        magnet: magnet,
        error: '添加到下载队列失败：' + errorMessage(error),
      };
    }
  }

  throw new Error('未知的插件工具：' + name);
}

async function probeSource(label, fn) {
  var started = Date.now();
  try {
    var res = await fn();
    var elapsed = Date.now() - started;
    return {
      ok: true,
      line: '✓ ' + label + '：正常（' + elapsed + ' ms，节点 ' + res.endpoint + '，返回 ' + res.items.length + ' 条）',
    };
  } catch (error) {
    var failMs = Date.now() - started;
    return {
      ok: false,
      line: '✕ ' + label + '：失败（' + failMs + ' ms）— ' + errorMessage(error),
    };
  }
}

async function pluginHandleUIAction(id) {
  if (id !== 'test_connection') return null;
  var cfg = getConfig();
  var probeQuery = '芙莉莲';
  var results = await Promise.all([
    probeSource('蜜柑计划', function () {
      return searchMikan(probeQuery, cfg);
    }),
    probeSource('动漫花园', function () {
      return searchDmhy(probeQuery, 1, cfg);
    }),
  ]);
  var allOk = results[0].ok && results[1].ok;
  var anyOk = results[0].ok || results[1].ok;
  var title = allOk
    ? '两站连通正常'
    : anyOk
      ? '部分站点连通正常'
      : '两站均无法连通';
  var content =
    '测试关键词：「' +
    probeQuery +
    '」\n\n' +
    results[0].line +
    '\n' +
    results[1].line +
    (cfg.preferredFansubs.length
      ? '\n\n当前优先字幕组关键词：' + cfg.preferredFansubs.join('、')
      : '');
  ui.showDialog(title, content);
  return null;
}
