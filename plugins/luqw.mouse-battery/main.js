// 鼠标电量 · 岛仔状态页插件（宏碁 MC329 2.4G）
//
// 数据来自本机桥接服务（source.read: loopback）：acer_mc329_bridge.py 读 2.4G 接收器后返回 JSON。
// 只显示鼠标：状态页一行卡片，岛上常驻位单层胶囊（图标 + 电量条 + 百分比，充电加闪电）。
// refresh 每次从头执行，需要跨次保存的内容放 storage。
//
// 改写自 Renly1994/xiaotang-daozai-plugins 的 mchose.g98v3-battery（MIT），去掉了键盘那一路。

var BRIDGE_HINT = 'http://127.0.0.1:17359/status';
var START_HINT = 'python acer_mc329_bridge.py';
var MOUSE_FALLBACK = '无线鼠标';
var LOW_PCT = 20;          // 低于这个值转红并在状态页提醒

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function levelColor(pct) {
  if (pct === null || typeof pct !== 'number') return '$dim';
  if (pct >= 60) return '#4CC38A';
  if (pct >= 25) return '#F5A524';
  return '#E5484D';
}

// 充电状态只认四种，页面与常驻位共用同一套措辞
function chargeInfo(dev) {
  var s = dev && dev.chargeState;
  if (s === 'charging') return { key: 'charging', text: '充电中', bolt: true };
  if (s === 'full') return { key: 'full', text: '已充满', bolt: false };
  if (s === 'no-charge') return { key: 'idle', text: '未充电', bolt: false };
  return { key: 'unknown', text: '充电状态未知', bolt: false };
}

// 桥接给的原因码 → 用户看得懂的短句
function offlineLabel(code, fallback) {
  if (code === 'no-answer') return '设备休眠，暂无读数';
  if (code === 'not-connected') return '未检测到接收器';
  if (code === 'open-failed' || code === 'write-failed') return '接收器被占用';
  if (code === 'no-battery-feature') return '有线设备，无电池';
  return fallback;
}

function pickMouse(list) {
  for (var i = 0; i < list.length; i++) {
    if (list[i] && list[i].kind === 'mouse') return list[i];
  }
  return list.length ? list[0] : null;   // 桥接没标 kind 时兜底按鼠标显示
}

// 解析 bridge JSON：{devices, sampled, offline}
function parsePayload(source) {
  if (!source || source.status !== 'ready' || !source.text) return null;
  var data;
  try { data = JSON.parse(source.text); } catch (e) { return null; }
  if (!data || !Array.isArray(data.devices)) return null;

  var mouse = pickMouse(data.devices);
  var offline = data.offline && data.offline.length ? data.offline[0] : null;
  var sampled = typeof data.sampled === 'number' && data.sampled > 0 ? data.sampled : 0;

  return { mouse: mouse, at: sampled * 1000, offline: offline, broken: !mouse && !offline };
}

function shortName(dev) {
  var name = (dev && dev.name) || '';
  name = String(name).trim();
  if (!name || /receiver|无线设备/i.test(name)) return MOUSE_FALLBACK;
  return name;
}

function ageText(at) {
  if (!at) return '';
  var mins = Math.floor((Date.now() - at) / 60000);
  if (mins < 1) return '刚刚';
  if (mins < 60) return mins + ' 分钟前';
  var hours = Math.floor(mins / 60);
  if (hours < 24) return hours + ' 小时前';
  return Math.floor(hours / 24) + ' 天前';
}

// 鼠标小图标：全部用 rect 拼（宿主必定支持），主体用档位色、细节用 $track
function mouseGlyph(x, y, c, k) {
  k = k || 1;
  return [
    { rect: [x, y, 7 * k, 11 * k], r: 3.5 * k, fill: c },
    { rect: [x + 3 * k, y + 2 * k, 1.2 * k, 2.6 * k], r: 0.6 * k, fill: '$track' }
  ];
}

// 状态页里的一行（高 50）：图标 + 标签 + 型号 + 大号百分比 + 状态 + 余量条
function rowNodes(y, dev, pct, stale, offlineText) {
  var info = chargeInfo(dev);
  var col = stale ? '$dim' : levelColor(pct);
  var subtitle;
  if (pct === null) subtitle = offlineText || (dev ? '暂无读数' : '未连接');
  else if (stale) subtitle = '旧读数 · ' + info.text;
  else subtitle = '2.4G 无线 · ' + info.text;

  var nodes = mouseGlyph(22, y + 5, pct === null ? '$dim' : col, 1.2);
  nodes.push({ text: '鼠标', at: [46, y + 16], size: 11, fill: '$muted', max_width: 40 });
  nodes.push({ text: shortName(dev), at: [84, y + 16], size: 13, weight: 700, fill: '$text', max_width: 150 });
  nodes.push({ text: pct === null ? '—' : (stale ? '旧 ' + pct + '%' : pct + '%'), at: [365, y + 18], size: 18, weight: 800, align: 'right', fill: pct === null ? '$dim' : col });
  nodes.push({ text: subtitle, at: [46, y + 34], size: 10, fill: '$muted', max_width: 300 });
  nodes.push({ rect: [22, y + 40, 343, 8], r: 4, fill: '$track' });
  if (pct !== null && pct > 0) {
    nodes.push({ rect: [22, y + 40, 343 * pct / 100, 8], r: 4, fill: stale ? '$dim' : col });
  }
  return nodes;
}

function pageCanvas(mouse, pct, stale, offlineText, hint) {
  var h = hint ? 86 : 70;
  var nodes = [{ rect: [0, 0, 387, h], r: 14, fill: '$card' }];
  nodes = nodes.concat(rowNodes(14, mouse, pct, stale, offlineText));
  if (hint) {
    // 低电量提示直接画在画布里（宿主不会替我们展示 status.alert 到展开页）
    nodes.push({ text: hint, at: [22, 78], size: 10, weight: 700, fill: '#E5484D', max_width: 343 });
  }
  return { height: h, nodes: nodes };
}

// 闪电只属于「正在充电」：坐标随行高计算，保证落在条与数字之间
function boltPath(x, y) {
  return 'M' + (x + 2.2) + ' ' + (y + 2.4) + ' L' + (x + 6) + ' ' + (y + 2.4) +
    ' L' + (x + 3.6) + ' ' + (y + 5.6) + ' L' + (x + 6.2) + ' ' + (y + 5.6) +
    ' L' + (x + 0.4) + ' ' + (y + 10) + ' L' + (x + 2.4) + ' ' + (y + 6.2) +
    ' L' + (x + 0.6) + ' ' + (y + 6.2) + ' Z';
}

// 常驻胶囊：单层 —— 图标 + 条 + 数字（充电加闪电）
// 宿主硬性要求「常驻画布高度须在 22 到 28 之间」（daozai 0.6.77 校验规则），
// 低于 22 整个输出会被判为「状态数据格式无效」。所以高度固定 22，
// 单行内容按 11px 的行高垂直居中（y = 5.5）。
function pinnedCanvas(pct, stale, charging) {
  var y = 5.5;
  var col = stale ? '$dim' : levelColor(pct);
  var nodes = mouseGlyph(3.5, y + 0.2, col, 1);
  nodes.push({ rect: [16, y + 4, 54, 4], r: 2, fill: '$track' });
  if (pct !== null && pct > 0) {
    nodes.push({ rect: [16, y + 4, 54 * pct / 100, 4], r: 2, fill: stale ? '$dim' : col });
  }
  if (charging && !stale) {
    nodes.push({ path: boltPath(71.2, y + 1), fill: '$text' });
  }
  nodes.push({
    text: pct === null ? '—' : (stale ? '旧' + pct : pct + '%'),
    at: [102, y + 9.3], size: 9.5, weight: 700, align: 'right',
    fill: pct === null ? '$dim' : (stale ? '$dim' : col)
  });
  return { width: 104, height: 22, fit_width: true, nodes: nodes };
}

function refresh(input) {
  var source = input.source || {};
  var store = input.storage || {};
  var parsed = parsePayload(source);

  if (source.status === 'unconfigured') {
    return {
      status: { state: 'idle', label: '请授权桥接地址', summary: '插件详情 → 授权数据源，填写 ' + BRIDGE_HINT },
      canvas: {
        height: 116,
        nodes: [
          { rect: [0, 0, 387, 116], r: 14, fill: '$card' },
          { text: '还没有授权数据源', at: [22, 44], size: 15, weight: 700, fill: '$text' },
          { text: '插件详情 → 授权数据源 → 填写', at: [22, 68], size: 12, fill: '$muted' },
          { text: BRIDGE_HINT, at: [22, 88], size: 12, fill: '$accent' }
        ]
      },
      pinned: { canvas: pinnedCanvas(null, true, false) },
      storage: store
    };
  }

  var mouse = parsed && parsed.mouse ? parsed.mouse : null;

  if (!mouse) {
    var label, summary;
    if (source.status === 'offline') {
      label = '桥接服务未启动';
      summary = '运行 ' + START_HINT + '，再授权 ' + BRIDGE_HINT;
    } else if (!parsed || parsed.broken) {
      label = '桥接回包异常';
      summary = '检查 ' + BRIDGE_HINT + ' 是否返回 devices 数组';
    } else {
      label = offlineLabel(parsed.offline && parsed.offline.code, '暂无设备数据');
      summary = (parsed.offline && parsed.offline.reason) || '接收器没有回包';
    }

    var oldM = typeof store.mouse_level === 'number' ? store.mouse_level : null;

    // 曾经读到过数据：这次失败多半是瞬时的，保留上次读数上屏，
    // 避免宿主因为一次失联把整条电量条撤下，出现"消失十几秒又回来"的闪烁。
    if (oldM !== null) {
      return {
        status: {
          state: 'succeeded',
          label: '鼠标 ' + oldM + '%（旧读数）',
          summary: '桥接暂不可达（' + label + '）· 上次读数 ' + ageText(store.at),
          metrics: [{ label: '鼠标', value: oldM + '%' }],
          observed_at: Math.floor((store.at || Date.now()) / 1000)
        },
        canvas: pageCanvas({ battery: oldM, stale: true }, oldM, true, label, null),
        pinned: { canvas: pinnedCanvas(oldM, true, false) },
        storage: store
      };
    }

    return {
      status: { state: 'offline', label: label, summary: summary },
      canvas: pageCanvas(null, null, true, label, null),
      pinned: { canvas: pinnedCanvas(null, true, false) },
      storage: store
    };
  }

  var pct = typeof mouse.battery === 'number' ? clamp(mouse.battery, 0, 100) : null;
  var info = chargeInfo(mouse);

  // 逐设备判断新旧：优先用该设备自己的 devices[].sampled，缺失时退回全局 sampled
  function staleOf(dev, p) {
    if (!dev || p === null) return true;
    if (dev.stale === true) return true;
    var ms = (typeof dev.sampled === 'number' && dev.sampled > 0) ? dev.sampled * 1000 : parsed.at;
    if (!ms) return true;
    var age = Date.now() - ms;
    return age > 30000 || age < -5000;
  }

  var stale = staleOf(mouse, pct);

  var nextStorage = {
    mouse_level: pct === null ? (typeof store.mouse_level === 'number' ? store.mouse_level : null) : pct,
    at: parsed.at || Date.now()
  };
  // storage 只要有变化宿主就会回写整个插件文件，数值没变时保持原样
  if (nextStorage.mouse_level === (typeof store.mouse_level === 'number' ? store.mouse_level : null) && store.at) {
    nextStorage.at = store.at;
  }

  // 低电量提示：只针对新鲜读数，旧读数不提示
  var lowHint = (pct !== null && !stale && pct < LOW_PCT)
    ? '电量偏低：鼠标 ' + pct + '%，记得补电' : null;

  var label = pct === null ? '鼠标 无读数'
    : '鼠标 ' + pct + '%' + (stale ? '（旧）' : (info.key === 'charging' ? ' 充电中' : (info.key === 'full' ? ' 已充满' : '')));
  var summary = shortName(mouse) + ' · ' + (stale ? '旧读数 ' + ageText(parsed.at) : '实时');
  var low = pct !== null && !stale && pct < LOW_PCT;

  return {
    status: {
      state: low ? 'error' : 'succeeded',
      label: label,
      summary: summary,
      metrics: [{ label: '鼠标', value: pct === null ? '未知' : pct + '%' }],
      alert: low ? '鼠标电量偏低，记得补电' : undefined,
      observed_at: parsed.at ? Math.floor(parsed.at / 1000) : Math.floor(Date.now() / 1000)
    },
    canvas: pageCanvas(mouse, pct, stale, null, lowHint),
    pinned: { canvas: pinnedCanvas(pct, stale, info.bolt) },
    storage: nextStorage
  };
}
