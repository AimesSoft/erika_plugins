// JavaScript 弹幕引擎（Titan 外部原版引擎 · 无头 DOM 桥接 + Erika 原生 GPU 渲染）
// 原作者：Retr0（重写自 Nipaplay-plugins/titan_danmaku_renderer）
// 本插件不包含任何改写/翻译的 Titan 排版源码，而是在运行时按需通过
// `external.load('titan-bundle')` 拉取并校验原始 `titan-bundle.js`（SHA-256），
// 通过最小无头 DOM/时钟桥接获取真实 Titan 排版轨迹，再交由 Erika 原生 GPU 管线渲染。

var DEFAULT_VIEWPORT_W = 862;
var DEFAULT_VIEWPORT_H = 568;

var DEFAULTS = {
  speedPlus: 1.0,
  duration: 4.5,
  trackGap: 0.15,
  density: 1.0,
  limit: 300,
  fontScale: 1.0,
  opacity: 0.9,
  offsetTop: 8,
  preventShade: false,
  maxLength: 50,
};

var pluginUIEntries = [
  {
    id: 'speedPlus',
    placement: 'settings.danmaku',
    title: '速度倍率',
    textSetting: { hintText: '1.0', default: '1.0' },
  },
  {
    id: 'duration',
    placement: 'settings.danmaku',
    title: '基准持续时间（秒）',
    textSetting: { hintText: '4.5', default: '4.5' },
  },
  {
    id: 'trackGap',
    placement: 'settings.danmaku',
    title: '轨道间距比例',
    textSetting: { hintText: '0.15', default: '0.15' },
  },
  {
    id: 'density',
    placement: 'settings.danmaku',
    title: '同屏密度系数',
    textSetting: { hintText: '1.0', default: '1.0' },
  },
  {
    id: 'limit',
    placement: 'settings.danmaku',
    title: '最大同屏弹幕数',
    textSetting: { hintText: '300', default: '300' },
  },
  {
    id: 'fontScale',
    placement: 'settings.danmaku',
    title: '字号倍率',
    textSetting: { hintText: '1.0', default: '1.0' },
  },
  {
    id: 'opacity',
    placement: 'settings.danmaku',
    title: '不透明度',
    textSetting: { hintText: '0.9', default: '0.9' },
  },
  {
    id: 'offsetTop',
    placement: 'settings.danmaku',
    title: '顶部留白（像素）',
    textSetting: { hintText: '8', default: '8' },
  },
  {
    id: 'preventShade',
    placement: 'settings.danmaku',
    title: '防挡字幕',
    enabled: false,
  },
  {
    id: 'maxLength',
    placement: 'settings.danmaku',
    title: '单条最大字数',
    textSetting: { hintText: '50', default: '50' },
  },
];

function clamp(value, min, max) {
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function round2(value) {
  return Math.round(value * 100) / 100;
}

function readNum(key, fallback, min, max) {
  var raw = typeof settings !== 'undefined' && settings && typeof settings.getText === 'function'
    ? settings.getText(key, String(fallback))
    : String(fallback);
  var num = parseFloat(raw);
  if (!isFinite(num)) num = fallback;
  return clamp(num, min, max);
}

function readInt(key, fallback, min, max) {
  return Math.round(readNum(key, fallback, min, max));
}

function readBool(key, fallback) {
  if (typeof settings !== 'undefined' && settings && typeof settings.getSwitch === 'function') {
    return settings.getSwitch(key, fallback);
  }
  return !!fallback;
}

function readConfig() {
  return {
    speedPlus: readNum('speedPlus', DEFAULTS.speedPlus, 0.25, 4.0),
    duration: readNum('duration', DEFAULTS.duration, 1.5, 20.0),
    trackGap: readNum('trackGap', DEFAULTS.trackGap, 0.0, 1.0),
    density: readNum('density', DEFAULTS.density, 0.1, 3.0),
    limit: readInt('limit', DEFAULTS.limit, 10, 2000),
    fontScale: readNum('fontScale', DEFAULTS.fontScale, 0.4, 2.5),
    opacity: readNum('opacity', DEFAULTS.opacity, 0.1, 1.0),
    offsetTop: readInt('offsetTop', DEFAULTS.offsetTop, 0, 200),
    preventShade: readBool('preventShade', DEFAULTS.preventShade),
    maxLength: readInt('maxLength', DEFAULTS.maxLength, 5, 200),
  };
}

function parseColorNumber(raw) {
  if (typeof raw === 'number' && isFinite(raw)) {
    return (Math.floor(raw) & 0xffffff) >>> 0;
  }
  if (typeof raw === 'string') {
    var s = raw.trim();
    if (s.charAt(0) === '#') s = s.slice(1);
    if (s.length === 3) {
      s = s.charAt(0) + s.charAt(0) + s.charAt(1) + s.charAt(1) + s.charAt(2) + s.charAt(2);
    }
    if (s.length === 6) {
      var hex = parseInt(s, 16);
      if (isFinite(hex)) return (hex & 0xffffff) >>> 0;
    }
    var rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
    if (rgb) {
      var r = clamp(parseInt(rgb[1], 10) || 0, 0, 255);
      var g = clamp(parseInt(rgb[2], 10) || 0, 0, 255);
      var b = clamp(parseInt(rgb[3], 10) || 0, 0, 255);
      return ((r << 16) | (g << 8) | b) >>> 0;
    }
    var dec = parseInt(s, 10);
    if (isFinite(dec)) return (dec & 0xffffff) >>> 0;
  }
  return 0xffffff;
}

function mapInputMode(item) {
  var raw = item && (item.mode !== undefined ? item.mode : item.type);
  if (typeof raw === 'number' && isFinite(raw)) {
    if (raw === 4 || raw === 5 || raw === 6) return raw;
    return 1;
  }
  if (typeof raw === 'string') {
    var lower = raw.trim().toLowerCase();
    if (lower === 'bottom' || lower === '4') return 4;
    if (lower === 'top' || lower === '5') return 5;
    if (lower === 'reverse' || lower === '6') return 6;
  }
  return 1;
}

function extractCssNumber(css, name) {
  if (!css) return null;
  var re = new RegExp(name + '\\s*:\\s*(-?\\d+(?:\\.\\d+)?)');
  var m = re.exec(css);
  if (!m) return null;
  var n = parseFloat(m[1]);
  return isFinite(n) ? n : null;
}

// ---------------------------------------------------------------------------
// Minimal headless DOM / Clock bridge for unmodified `titan-bundle.js`
// (Zero WebView required — runs directly inside Erika's QuickJS-NG host)
// ---------------------------------------------------------------------------

var _shimInstalled = false;
var _simEpoch = 1000000;
var _simNow = _simEpoch;
var _OrigDate = Date;
var _intervals = [];
var _FakeElement = null;
var _titanEngineCtor = null;
var _titanBootPromise = null;
var _activeCapture = null;
var _activeTrackGap = 0;

function _estimateTextWidth(text, fontSize) {
  var w = 0;
  var s = String(text || '');
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if (code > 127) {
      w += fontSize;
    } else if (code === 32) {
      w += fontSize * 0.34;
    } else {
      w += fontSize * 0.56;
    }
  }
  return Math.max(fontSize, Math.ceil(w));
}

function _tickIntervals() {
  for (var i = 0; i < _intervals.length; i++) {
    var iv = _intervals[i];
    if (_simNow >= iv.next) {
      iv.next = _simNow + iv.ms;
      try {
        iv.fn();
      } catch (_) {}
    }
  }
}

function installHeadlessDomShim() {
  if (_shimInstalled) return;
  _shimInstalled = true;

  var g = globalThis;
  g.window = g;
  g.self = g;

  var b64Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  if (typeof g.atob !== 'function') {
    g.atob = function (str) {
      var s = String(str).replace(/[=\s]+$/g, '');
      var out = '';
      for (var i = 0; i < s.length; ) {
        var a = b64Chars.indexOf(s.charAt(i++));
        var b = b64Chars.indexOf(s.charAt(i++));
        var c = b64Chars.indexOf(s.charAt(i++));
        var d = b64Chars.indexOf(s.charAt(i++));
        var n = (a << 18) | (b << 12) | ((c < 0 ? 0 : c) << 6) | (d < 0 ? 0 : d);
        out += String.fromCharCode((n >> 16) & 255);
        if (c >= 0) out += String.fromCharCode((n >> 8) & 255);
        if (d >= 0) out += String.fromCharCode(n & 255);
      }
      return out;
    };
  }

  function FakeStyle() {
    this._map = {};
    this._cssText = '';
  }
  FakeStyle.prototype.setProperty = function (k, v) {
    this._map[k] = String(v);
  };
  FakeStyle.prototype.removeProperty = function (k) {
    delete this._map[k];
  };
  FakeStyle.prototype.getPropertyValue = function (k) {
    return this._map[k] || '';
  };
  Object.defineProperty(FakeStyle.prototype, 'cssText', {
    get: function () { return this._cssText; },
    set: function (v) { this._cssText = String(v); },
  });

  function FakeElement(tag, w, h) {
    this.tagName = String(tag || 'DIV').toUpperCase();
    this.nodeName = this.tagName;
    this.nodeType = 1;
    this.children = [];
    this.childNodes = this.children;
    this.parentNode = null;
    this.parentElement = null;
    this.style = new FakeStyle();
    this.dataset = {};
    this._attrs = {};
    this._text = '';
    this._w = w === undefined ? null : w;
    this._h = h === undefined ? null : h;
    this.className = '';
    this.id = '';
    var cl = {};
    this.classList = {
      add: function () {
        for (var i = 0; i < arguments.length; i++) cl[arguments[i]] = true;
      },
      remove: function () {
        for (var i = 0; i < arguments.length; i++) delete cl[arguments[i]];
      },
      contains: function (x) {
        return !!cl[x];
      },
      toggle: function (x, f) {
        if (f === undefined) {
          if (cl[x]) delete cl[x];
          else cl[x] = true;
        } else if (f) {
          cl[x] = true;
        } else {
          delete cl[x];
        }
      },
    };
  }

  Object.defineProperties(FakeElement.prototype, {
    textContent: {
      get: function () { return this._text; },
      set: function (v) {
        this._text = String(v == null ? '' : v);
        if (!this._text) this.children.length = 0;
      },
    },
    innerText: {
      get: function () { return this._text; },
      set: function (v) { this._text = String(v == null ? '' : v); },
    },
    innerHTML: {
      get: function () { return this._text; },
      set: function (v) {
        this._text = String(v == null ? '' : v);
        if (!this._text) this.children.length = 0;
      },
    },
    offsetWidth: {
      get: function () {
        if (this._w !== null) return this._w;
        var fs = extractCssNumber(this.style._cssText, '--fontSize') || 25;
        return _estimateTextWidth(this._text, fs);
      },
    },
    offsetHeight: {
      get: function () {
        if (this._h !== null) return this._h;
        var fs = extractCssNumber(this.style._cssText, '--fontSize') || 25;
        return Math.ceil(fs * 1.2);
      },
    },
    clientWidth: { get: function () { return this.offsetWidth; } },
    clientHeight: { get: function () { return this.offsetHeight; } },
    firstChild: { get: function () { return this.children[0] || null; } },
    lastChild: { get: function () { return this.children[this.children.length - 1] || null; } },
  });

  FakeElement.prototype.getBoundingClientRect = function () {
    return {
      left: 0,
      top: 0,
      right: this.offsetWidth,
      bottom: this.offsetHeight,
      width: this.offsetWidth,
      height: this.offsetHeight,
    };
  };
  FakeElement.prototype.appendChild = function (c) {
    if (c && c.nodeType === 11) {
      for (var i = 0; i < c.children.length; i++) this.appendChild(c.children[i]);
      c.children.length = 0;
      return c;
    }
    if (c) {
      if (c.parentNode) c.parentNode.removeChild(c);
      c.parentNode = this;
      c.parentElement = this;
      this.children.push(c);
    }
    return c;
  };
  FakeElement.prototype.append = function () {
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i] && typeof arguments[i] === 'object') this.appendChild(arguments[i]);
    }
  };
  FakeElement.prototype.prepend = FakeElement.prototype.append;
  FakeElement.prototype.insertBefore = function (c) { return this.appendChild(c); };
  FakeElement.prototype.removeChild = function (c) {
    var i = this.children.indexOf(c);
    if (i >= 0) {
      this.children.splice(i, 1);
      c.parentNode = null;
      c.parentElement = null;
    }
    return c;
  };
  FakeElement.prototype.remove = function () {
    if (this.parentNode) this.parentNode.removeChild(this);
  };
  FakeElement.prototype.setAttribute = function (k, v) {
    this._attrs[k] = String(v);
    if (k === 'class') this.className = String(v);
    if (k === 'id') this.id = String(v);
  };
  FakeElement.prototype.getAttribute = function (k) {
    return k in this._attrs ? this._attrs[k] : null;
  };
  FakeElement.prototype.removeAttribute = function (k) {
    delete this._attrs[k];
  };
  FakeElement.prototype.addEventListener = function () {};
  FakeElement.prototype.removeEventListener = function () {};
  FakeElement.prototype.querySelector = function () { return null; };
  FakeElement.prototype.querySelectorAll = function () { return []; };
  FakeElement.prototype.getElementsByTagName = function () { return []; };
  FakeElement.prototype.getElementsByClassName = function () { return []; };
  FakeElement.prototype.contains = function (el) {
    var p = el;
    while (p) {
      if (p === this) return true;
      p = p.parentNode;
    }
    return false;
  };
  FakeElement.prototype.cloneNode = function () {
    return new FakeElement(this.tagName, null, null);
  };

  _FakeElement = FakeElement;

  var head = new FakeElement('head', 0, 0);
  var body = new FakeElement('body', DEFAULT_VIEWPORT_W, DEFAULT_VIEWPORT_H);
  var docEl = new FakeElement('html', DEFAULT_VIEWPORT_W, DEFAULT_VIEWPORT_H);
  var canvas2d = {
    font: '25px sans-serif',
    measureText: function (t) {
      var m = /(\d+(?:\.\d+)?)px/.exec(this.font);
      return { width: _estimateTextWidth(t, m ? parseFloat(m[1]) : 25) };
    },
    fillText: function () {},
    strokeText: function () {},
    clearRect: function () {},
    save: function () {},
    restore: function () {},
    scale: function () {},
    translate: function () {},
  };

  g.document = {
    documentElement: docEl,
    head: head,
    body: body,
    hidden: false,
    visibilityState: 'visible',
    createElement: function (tag) {
      var el = new FakeElement(tag, null, null);
      var low = String(tag).toLowerCase();
      if (low === 'canvas') {
        el.getContext = function () { return canvas2d; };
      } else if (low === 'a') {
        el.protocol = 'https:';
        el.host = 'www.bilibili.com';
        el.hostname = 'www.bilibili.com';
        el.port = '';
        el.pathname = '/';
        el.search = '';
        el.hash = '';
        Object.defineProperty(el, 'href', {
          get: function () { return el._href || 'https://www.bilibili.com/'; },
          set: function (v) {
            el._href = String(v || '');
            var m = /^(https?:)\/\/([^/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(el._href);
            if (m) {
              el.protocol = m[1];
              el.host = m[2];
              el.hostname = m[2].split(':')[0];
              el.port = m[2].split(':')[1] || '';
              el.pathname = m[3] || '/';
              el.search = m[4] || '';
              el.hash = m[5] || '';
            }
          },
        });
      }
      return el;
    },
    createElementNS: function (_, tag) { return new FakeElement(tag, null, null); },
    createTextNode: function (t) { return { nodeType: 3, textContent: String(t || '') }; },
    createDocumentFragment: function () { return new FakeElement('#fragment', 0, 0); },
    getElementById: function () { return null; },
    querySelector: function (sel) {
      return sel === 'head' ? head : sel === 'body' ? body : null;
    },
    querySelectorAll: function () { return []; },
    getElementsByTagName: function (t) {
      return t === 'head' ? [head] : t === 'body' ? [body] : [];
    },
    addEventListener: function () {},
    removeEventListener: function () {},
  };

  function StubWorker() {}
  StubWorker.prototype.postMessage = function () {};
  StubWorker.prototype.terminate = function () {};
  StubWorker.prototype.addEventListener = function () {};
  StubWorker.prototype.removeEventListener = function () {};

  function StubBlob() {}
  function StubImage() {}
  function StubXHR() {}
  function StubEvent(t) { this.type = t; }
  function StubCustomEvent(t, d) { this.type = t; this.detail = d && d.detail; }
  function StubCSSStyleDeclaration() {}
  function StubObserver() {}
  StubObserver.prototype.observe = function () {};
  StubObserver.prototype.disconnect = function () {};
  function StubURL(u, base) {
    this.href = String(u || '');
    if (base && !/^https?:/i.test(this.href)) {
      this.href = String(base).replace(/\/[^/]*$/, '/') + this.href.replace(/^\//, '');
    }
  }
  StubURL.prototype.toString = function () { return this.href; };
  StubURL.createObjectURL = function () { return ''; };
  StubURL.revokeObjectURL = function () {};

  g.Worker = StubWorker;
  g.Blob = StubBlob;
  g.Image = StubImage;
  g.XMLHttpRequest = StubXHR;
  g.Event = StubEvent;
  g.CustomEvent = StubCustomEvent;
  g.CSSStyleDeclaration = StubCSSStyleDeclaration;
  g.MutationObserver = StubObserver;
  g.ResizeObserver = StubObserver;
  g.IntersectionObserver = StubObserver;
  g.URL = StubURL;
  g.Element = FakeElement;
  g.HTMLElement = FakeElement;
  g.Node = { ELEMENT_NODE: 1, TEXT_NODE: 3 };
  g.navigator = { userAgent: 'Mozilla/5.0 Chrome/120.0', platform: 'Win32', language: 'zh-CN' };
  g.location = {
    href: 'https://www.bilibili.com/',
    protocol: 'https:',
    host: 'www.bilibili.com',
    hostname: 'www.bilibili.com',
    pathname: '/',
    search: '',
    hash: '',
  };
  g.screen = { width: 1920, height: 1080 };
  g.devicePixelRatio = 1;
  g.innerWidth = DEFAULT_VIEWPORT_W;
  g.innerHeight = DEFAULT_VIEWPORT_H;
  g.performance = { now: function () { return _simNow; } };
  g.setTimeout = function () { return 1; };
  g.clearTimeout = function () {};
  g.setInterval = function (fn, ms) {
    var id = _intervals.length + 1;
    var step = Math.max(10, Number(ms) || 1000);
    _intervals.push({ id: id, fn: fn, ms: step, next: _simNow + step });
    return id;
  };
  g.clearInterval = function (id) {
    for (var i = 0; i < _intervals.length; i++) {
      if (_intervals[i].id === id) {
        _intervals.splice(i, 1);
        break;
      }
    }
  };
  g.requestAnimationFrame = function () { return 1; };
  g.cancelAnimationFrame = function () {};
  g.getComputedStyle = function (el) { return el && el.style ? el.style : new FakeStyle(); };
  g.matchMedia = function () {
    return { matches: false, addListener: function () {}, removeListener: function () {} };
  };
  g.addEventListener = function () {};
  g.removeEventListener = function () {};
  g.dispatchEvent = function () { return true; };
  g.localStorage = { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} };
  g.sessionStorage = g.localStorage;
}

function ensureTitanEngine() {
  if (_titanEngineCtor) {
    return Promise.resolve(_titanEngineCtor);
  }
  if (_titanBootPromise) {
    return _titanBootPromise;
  }
  installHeadlessDomShim();
  _titanBootPromise = external.load('titan-bundle').then(function () {
    var jsonp = globalThis.nanoWidgetsJsonp;
    if (!jsonp || typeof jsonp.push !== 'function') {
      throw new Error('外部 titan-bundle.js 未初始化 nanoWidgetsJsonp');
    }
    var wp = null;
    jsonp.push([[99000], { 99000: function () {} }, function (r) { wp = r; }]);
    if (!wp || typeof wp.e !== 'function') {
      throw new Error('无法获取 Titan webpack 运行时');
    }
    return wp.e(765).then(function () {
      var mod = wp(7765);
      var Ctor = mod && (mod.ZP || mod.default || mod);
      if (typeof Ctor !== 'function') {
        throw new Error('未能从 titan-bundle.js 解析 Titan 引擎构造器');
      }
      _titanEngineCtor = Ctor;
      return Ctor;
    });
  }).catch(function (err) {
    _titanBootPromise = null;
    throw err;
  });
  return _titanBootPromise;
}

function installTitanModelHooks(engine) {
  var modeMap = engine && engine.manager && engine.manager.modeMap;
  if (!modeMap || !modeMap['1'] || !modeMap['1'].model) return;
  var baseProto = Object.getPrototypeOf(modeMap['1'].model.prototype);
  if (!baseProto || baseProto.__erikaPatched) return;
  baseProto.__erikaPatched = true;

  var origFirstShow = baseProto.firstShow;
  baseProto.firstShow = function () {
    var ret = origFirstShow ? origFirstShow.apply(this, arguments) : undefined;
    if (_activeCapture && this && this.textData) {
      var css = this.element && this.element.style ? this.element.style._cssText : '';
      _activeCapture.push({
        mode: this.textData.mode,
        text: this.textData.text,
        showTime: this.showTime,
        endTime: this.endTime,
        duration: this.duration,
        x: this.x,
        y: this.y,
        width: this.width,
        height: this.height,
        fontSize: this.fontSize,
        color: this.textData.color,
        css: css,
      });
    }
    return ret;
  };

  // Same track-gap collision height patch used by the original Titan plugin.
  var patchedProtos = [];
  var keys = Object.keys(modeMap);
  for (var i = 0; i < keys.length; i++) {
    var entry = modeMap[keys[i]];
    var proto = entry && entry.model && entry.model.prototype;
    if (!proto) continue;
    var target = typeof proto.beforeCollisionCheck === 'function' ? proto : baseProto;
    if (!target || target.__erikaGapPatched || patchedProtos.indexOf(target) >= 0) continue;
    target.__erikaGapPatched = true;
    patchedProtos.push(target);
    (function (p) {
      var orig = p.beforeCollisionCheck;
      if (typeof orig !== 'function') return;
      p.beforeCollisionCheck = function () {
        var r = orig.apply(this, arguments);
        if (_activeTrackGap > 0 && typeof this.height === 'number' && isFinite(this.height)) {
          this.height = this.height * (1 + _activeTrackGap);
        }
        return r;
      };
    })(target);
  }
}

function pluginOnInitialize() {
  if (typeof extend !== 'undefined' && extend && typeof extend.danmakuEngine === 'function') {
    extend.danmakuEngine({
      id: 'titan',
      name: 'Titan（JavaScript 弹幕引擎）',
    });
  }
}

function pluginHandleUIAction() {
  return null;
}

async function pluginRenderDanmaku(input) {
  var Engine = await ensureTitanEngine();
  var cfg = readConfig();
  var hostSettings = (input && input.settings) || {};
  var viewport = (input && input.viewport) || {};
  var viewW = Number(viewport.width) > 0 ? Number(viewport.width) : DEFAULT_VIEWPORT_W;
  var viewH = Number(viewport.height) > 0 ? Number(viewport.height) : DEFAULT_VIEWPORT_H;

  var baseFontSize = clamp(
    Number(hostSettings.fontSize) > 0 ? Number(hostSettings.fontSize) : 25,
    12,
    64
  );
  var finalFontSize = Math.round(clamp(baseFontSize * cfg.fontScale, 12, 72));
  var hostOpacity = clamp(
    Number(hostSettings.opacity) > 0 ? Number(hostSettings.opacity) : 1.0,
    0.05,
    1.0
  );
  var alpha = round2(clamp(cfg.opacity * hostOpacity, 0.05, 1.0));
  var displayArea = clamp(
    Number(hostSettings.displayArea) > 0 ? Number(hostSettings.displayArea) : 1.0,
    0.1,
    1.0
  );
  var blockTop = !!hostSettings.blockTop;
  var blockBottom = !!hostSettings.blockBottom;
  var blockScroll = !!hostSettings.blockScroll;

  var rawItems = (input && Array.isArray(input.items)) ? input.items : [];
  var feed = [];
  for (var i = 0; i < rawItems.length; i++) {
    var src = rawItems[i];
    if (!src) continue;
    var text = String(src.content != null ? src.content : (src.text != null ? src.text : '')).trim();
    if (!text) continue;
    if (text.length > cfg.maxLength) {
      text = text.slice(0, cfg.maxLength);
    }
    var mode = mapInputMode(src);
    if (mode === 5 && blockTop) continue;
    if (mode === 4 && blockBottom) continue;
    if ((mode === 1 || mode === 6) && blockScroll) continue;
    var timeSec = Number(src.time);
    if (!isFinite(timeSec) || timeSec < 0) timeSec = 0;
    var itemSize = Number(src.fontSize) > 0
      ? Math.round(clamp(Number(src.fontSize) * cfg.fontScale, 12, 72))
      : finalFontSize;
    feed.push({
      text: text,
      mode: mode,
      size: itemSize,
      color: parseColorNumber(src.color),
      stime: Math.round(timeSec * 1000),
      dmid: String(i + 1),
    });
  }

  if (feed.length === 0) {
    return { items: [] };
  }

  feed.sort(function (a, b) {
    return a.stime - b.stime;
  });

  var roll = new _FakeElement('div', viewW, viewH);
  var inside = new _FakeElement('div', viewW, viewH);
  var rot = new _FakeElement('div', viewW, viewH);
  var curT = 0;
  var captured = [];

  _intervals.length = 0;
  _simEpoch += 10000000;
  _simNow = _simEpoch;
  _activeCapture = captured;
  _activeTrackGap = cfg.trackGap;

  // Temporarily align Date with simulated playback time so Titan's internal
  // live-rate window tracks episode timeline instead of wall-clock batch speed.
  var SyncDate = function () {
    if (arguments.length === 0) return new _OrigDate(_simNow);
    if (arguments.length === 1) return new _OrigDate(arguments[0]);
    return new _OrigDate(
      arguments[0],
      arguments[1],
      arguments[2] || 1,
      arguments[3] || 0,
      arguments[4] || 0,
      arguments[5] || 0,
      arguments[6] || 0
    );
  };
  SyncDate.now = function () { return _simNow; };
  SyncDate.UTC = _OrigDate.UTC;
  SyncDate.parse = _OrigDate.parse;
  SyncDate.prototype = _OrigDate.prototype;

  var engine = null;
  globalThis.Date = SyncDate;
  try {
    engine = new Engine({
      id: 'erika-titan',
      container: roll,
      dom: { insideWrap: inside, rotateDom: rot },
      setting: {
        visible: true,
        opacity: alpha,
        fontFamily: 'sans-serif',
        bold: true,
        preventShade: cfg.preventShade,
        duration: cfg.duration,
        speedPlus: cfg.speedPlus,
        speedSync: true,
        fontBorder: 0,
        fontSize: 1,
        fullScreenSync: false,
        area: Math.round(displayArea * 100),
        limit: cfg.limit,
        density: cfg.density,
        videoSpeed: 1,
        isRecyclingDom: true,
        isRecyclingModel: false,
        canBindMove: false,
        forbidEvents: true,
        forbidShrinkState: true,
        offsetTop: cfg.offsetTop,
        preTime: 1,
      },
      fn: {
        timelineSync: function () { return curT; },
        filter: function () { return false; },
      },
      modes: [],
    });

    installTitanModelHooks(engine);

    // Feed in chunks of <= 150 items so Titan sorts its timeline synchronously
    // on the main thread without offloading to a browser Web Worker.
    for (var k = 0; k < feed.length; k += 150) {
      engine.addList(feed.slice(k, k + 150));
    }
    engine.resize();
    engine.seek(0);

    var lastStep = -1;
    var lastSec = 0;
    for (var j = 0; j < feed.length; j++) {
      var sec = feed[j].stime / 1000;
      lastSec = sec;
      if (lastStep >= 0 && sec - lastStep < 0.02) continue;
      lastStep = sec;
      curT = sec;
      _simNow = _simEpoch + Math.round(sec * 1000);
      _tickIntervals();
      engine.manager.fetchAndInitDm(sec, sec);
      engine.manager.beforeCollisionCheck();
      engine.manager.collisionCheck();
      engine.manager.render(sec, sec);
    }

    // Flush the tail window so comments sharing the final timestamp emit.
    var tailSec = lastSec + 0.05;
    curT = tailSec;
    _simNow = _simEpoch + Math.round(tailSec * 1000);
    _tickIntervals();
    engine.manager.fetchAndInitDm(tailSec, tailSec);
    engine.manager.beforeCollisionCheck();
    engine.manager.collisionCheck();
    engine.manager.render(tailSec, tailSec);
  } finally {
    globalThis.Date = _OrigDate;
    _activeCapture = null;
    _intervals.length = 0;
    if (engine && typeof engine.dispose === 'function') {
      try { engine.dispose(); } catch (_) {}
    }
  }

  // Convert Titan's real laid-out trajectories into Erika Mode 7 GPU items.
  var out = [];
  for (var m = 0; m < captured.length; m++) {
    var it = captured[m];
    var start = isFinite(it.showTime) ? it.showTime : 0;
    var cssDur = extractCssNumber(it.css, '--duration');
    var dur = (cssDur && cssDur > 0.1)
      ? cssDur
      : (isFinite(it.endTime) && it.endTime > start ? (it.endTime - start) : cfg.duration);
    dur = clamp(dur, 0.5, 30.0);

    var w = isFinite(it.width) && it.width > 0 ? it.width : _estimateTextWidth(it.text, it.fontSize || finalFontSize);
    var y = isFinite(it.y) ? it.y : cfg.offsetTop;
    var x1 = 0;
    var x2 = 0;

    if (it.mode === 4 || it.mode === 5) {
      x1 = isFinite(it.x) ? it.x : (viewW - w) / 2;
      x2 = x1;
    } else if (it.mode === 6) {
      var revOffset = extractCssNumber(it.css, '--offset');
      var revDelta = extractCssNumber(it.css, '--translateX');
      if (revOffset !== null && revDelta !== null && revDelta > 0) {
        x1 = revOffset;
        x2 = revOffset + revDelta;
      } else {
        x1 = -w;
        x2 = viewW;
      }
    } else {
      var offset = extractCssNumber(it.css, '--offset');
      var delta = extractCssNumber(it.css, '--translateX');
      if (offset !== null && delta !== null) {
        x1 = offset;
        x2 = offset + delta;
      } else {
        x1 = viewW;
        x2 = -w;
      }
    }

    out.push({
      time: round2(Math.max(0, start)),
      text: it.text,
      x1: round2(x1),
      y1: round2(y),
      x2: round2(x2),
      y2: round2(y),
      duration: round2(dur),
      fontSize: Math.round(it.fontSize || finalFontSize),
      color: parseColorNumber(it.color),
      alphaFrom: alpha,
      alphaTo: alpha,
    });
  }

  return { items: out };
}
