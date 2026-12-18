// 哔哩哔哩链接播放（Erika 原生版）
// 原作者：Misuzu（移植并原生增强自 Nipaplay-plugins/bilibili.link_playback）

var VALID_QUALITIES = { '16': true, '32': true, '64': true, '80': true };

var pluginUIEntries = [
  {
    id: 'quality',
    placement: 'settings.player',
    title: '默认清晰度',
    selectSetting: {
      default: '64',
      options: [
        { value: '64', label: '720P 高清' },
        { value: '80', label: '1080P 高清' },
        { value: '32', label: '480P 清晰' },
        { value: '16', label: '360P 流畅' },
      ],
    },
  },
  {
    id: 'autoDanmaku',
    placement: 'settings.player',
    title: '自动加载 B 站弹幕',
    enabled: true,
  },
  {
    id: 'sessdata',
    placement: 'settings.player',
    title: 'SESSDATA',
    textSetting: {
      hintText: '留空免登录播放',
      default: '',
      secret: true,
    },
  },
];

function getSettingText(key, fallback) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getText === 'function') {
    return settings.getText(key, fallback);
  }
  return fallback;
}

function getSettingSwitch(key, fallback) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function') {
    return settings.getSwitch(key, fallback);
  }
  return !!fallback;
}

function syncUIState() {
  pluginUIEntries[1].enabled = getSettingSwitch('autoDanmaku', true);
}

function pluginOnInitialize() {
  syncUIState();
}

function pluginHandleUIAction(id) {
  if (id === 'autoDanmaku') {
    syncUIState();
  }
  return null;
}

function selectedQuality() {
  var raw = String(getSettingText('quality', '64') || '64').trim();
  return VALID_QUALITIES[raw] ? raw : '64';
}

function autoDanmakuEnabled() {
  return getSettingSwitch('autoDanmaku', true);
}

function sanitizeHeaderValue(value) {
  return String(value || '').replace(/[\r\n\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim();
}

function sessdataValue() {
  var raw = sanitizeHeaderValue(getSettingText('sessdata', ''));
  if (!raw) return '';
  if (/^sessdata=/i.test(raw)) {
    raw = raw.slice(9).trim();
  }
  return raw;
}

function requestHeaders() {
  var headers = {
    'User-Agent': 'Mozilla/5.0',
    'Referer': 'https://www.bilibili.com/',
  };
  var sessdata = sessdataValue();
  if (sessdata) {
    headers.Cookie = 'SESSDATA=' + sessdata;
  }
  return headers;
}

function getHeader(headers, name) {
  if (!headers || typeof headers !== 'object') return '';
  var target = name.toLowerCase();
  for (var key in headers) {
    if (Object.prototype.hasOwnProperty.call(headers, key) && key.toLowerCase() === target) {
      return headers[key];
    }
  }
  return '';
}

function request(url, state) {
  return {
    type: 'request',
    request: { url: url, headers: requestHeaders() },
    state: state,
  };
}

function requestPlayUrl(bvid, title, pages, selected) {
  var qn = selectedQuality();
  var source = 'https://www.bilibili.com/video/' + bvid + '/?p=' + selected.page;
  var displayTitle = pages.length > 1 ? title + ' · ' + selected.title : title;
  var apiUrl =
    'https://api.bilibili.com/x/player/playurl?bvid=' + encodeURIComponent(bvid) +
    '&cid=' + encodeURIComponent(selected.id) +
    '&qn=' + encodeURIComponent(qn) +
    '&fnval=1&fnver=0&fourk=0&platform=html5&high_quality=1';
  return request(apiUrl, {
    stage: 'play',
    cid: selected.id,
    sourceUrl: source,
    title: title,
    displayTitle: displayTitle,
  });
}

function begin(url, redirects) {
  if (redirects > 5) throw new Error('短链接重定向次数过多');
  var parsed = /^https?:\/\/([^/?#]+)([^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(String(url || '').trim());
  if (!parsed) return null;
  var host = parsed[1].toLowerCase();
  if (host === 'b23.tv' || host === 'www.b23.tv' || host === 'bili2233.cn') {
    return request(url, { stage: 'redirect', url: url, redirects: redirects });
  }
  if (host !== 'bilibili.com' && host !== 'www.bilibili.com' && host !== 'm.bilibili.com') {
    return null;
  }
  var id = /^\/video\/(BV[0-9a-zA-Z]+|av[0-9]+)(?:\/|$)/i.exec(parsed[2]);
  if (!id) throw new Error('请使用普通视频链接');
  var identifier = id[1];
  var query = /^av/i.test(identifier)
    ? 'aid=' + identifier.slice(2)
    : 'bvid=' + encodeURIComponent('BV' + identifier.slice(2));
  var pageMatch = /(?:^|&)p=(\d+)(?:&|$)/.exec(parsed[3] || '');
  return request('https://api.bilibili.com/x/web-interface/view?' + query, {
    stage: 'info',
    page: pageMatch ? Number(pageMatch[1]) : 1,
  });
}

function readData(response) {
  if (!response || response.status !== 200) {
    throw new Error('远端请求失败（HTTP ' + (response ? response.status : '?') + '）');
  }
  var result;
  try {
    result = JSON.parse(response.body);
  } catch (_) {
    throw new Error('远端没有返回有效的数据');
  }
  if (!result || result.code !== 0 || !result.data) {
    throw new Error('解析失败：' + ((result && (result.message || result.code)) || '数据为空'));
  }
  return result.data;
}

function pluginResolveUrl(input) {
  var state = input && input.state;
  if (!state) return begin(input && input.url, 0);

  if (state.stage === 'redirect') {
    var response = input.response;
    if (response && response.status >= 300 && response.status < 400) {
      var location = getHeader(response.headers, 'location');
      if (!location) throw new Error('短链接没有返回目标地址');
      if (location.indexOf('//') === 0) location = 'https:' + location;
      if (location.charAt(0) === '/') {
        var originMatch = state.url.match(/^https?:\/\/[^/]+/i);
        if (!originMatch) throw new Error('短链接目标地址无效');
        location = originMatch[0] + location;
      }
      var next = begin(location, state.redirects + 1);
      if (!next) throw new Error('短链接指向了不支持的地址');
      return next;
    }
    throw new Error('无法展开短链接，请使用完整视频链接');
  }

  if (state.stage === 'info') {
    var data = readData(input.response);
    if (!data.bvid || !data.title || !Array.isArray(data.pages) || !data.pages.length) {
      throw new Error('没有找到可播放的分集');
    }
    var pages = data.pages.map(function (page) {
      if (!page.cid || !page.page) throw new Error('分集数据不完整');
      return {
        id: String(page.cid),
        page: page.page,
        title: 'P' + page.page + ' ' + (page.part || data.title),
      };
    });
    if (pages.length === 1) {
      return requestPlayUrl(data.bvid, data.title, pages, pages[0]);
    }
    var preferred = pages.filter(function (page) {
      return page.page === state.page;
    })[0];
    return {
      type: 'select',
      title: data.title,
      items: pages,
      preferredId: preferred ? preferred.id : pages[0].id,
      state: {
        stage: 'selected',
        bvid: data.bvid,
        title: data.title,
        pages: pages,
      },
    };
  }

  if (state.stage === 'selected') {
    var selected = state.pages.filter(function (page) {
      return page.id === input.selectedId;
    })[0];
    if (!selected) throw new Error('所选分集不存在');
    return requestPlayUrl(state.bvid, state.title, state.pages, selected);
  }

  if (state.stage === 'play') {
    var playback = readData(input.response);
    if (!Array.isArray(playback.durl) || !playback.durl.length || !playback.durl[0].url) {
      throw new Error('未取得可播放地址，当前清晰度或视频可能需要登录或暂不可用');
    }
    if (playback.durl.length !== 1) {
      throw new Error('当前媒体包含多个片段，暂不支持此格式');
    }
    var mediaUrl = playback.durl[0].url;
    if (mediaUrl.indexOf('//') === 0) mediaUrl = 'https:' + mediaUrl;
    if (!/^https?:\/\//i.test(mediaUrl)) throw new Error('播放地址无效');

    var headers = requestHeaders();
    var playResult = {
      type: 'play',
      url: mediaUrl,
      sourceUrl: state.sourceUrl,
      title: state.displayTitle,
      searchTitle: state.title,
      headers: headers,
    };
    if (autoDanmakuEnabled() && state.cid) {
      playResult.danmakuUrl = 'https://comment.bilibili.com/' + encodeURIComponent(state.cid) + '.xml';
      playResult.danmakuHeaders = headers;
      playResult.danmakuName = 'Bilibili · ' + state.displayTitle;
    }
    return playResult;
  }

  throw new Error('未知的解析状态');
}
