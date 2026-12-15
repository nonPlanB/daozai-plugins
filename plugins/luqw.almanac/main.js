const DAY = 86400000;
const BEIJING_OFFSET = 8 * 3600000;
const STORAGE_LIMIT = 256 * 1024;
const TERM_NAMES = new Set(
    "立春 雨水 惊蛰 春分 清明 谷雨 立夏 小满 芒种 夏至 小暑 大暑 立秋 处暑 白露 秋分 寒露 霜降 立冬 小雪 大雪 冬至 小寒 大寒".split(" ")
);
const EVENT_FIELDS = new Set(["UID", "SUMMARY", "DESCRIPTION", "DTSTART", "DTEND", "STATUS"]);
const EVENT_KINDS = new Map([
    ["holiday", "holiday"], ["compensateday", "work"], ["solarTerm", "term"],
    ["CitizenHoliday", "festival"], ["PartialCitizenHoliday", "festival"], ["festival", "festival"]
]);
const INK = "#332720";
const MUTED = "#715D50";
const RED = "#A83E32";
const PAPER = "#FAF1E3";
const WORK = "#5B6470";
const WORK_BG = "#E3E5E8";
const FAINT = "#8A7566";

// 农历（查表法）。数据表覆盖 1900-2100 年，原始数据来自香港天文台，
// 十六进制压缩格式参考 jjonline/calendar.js。
// 位含义：低 4 位 = 闰月月份（0 = 无闰月），bit16 = 闰月是否 30 天，
// bit15..bit4 = 第 1..12 月是否 30 天（1 = 30 天，0 = 29 天）。
const LUNAR_INFO = [
    0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900-1909
    0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910-1919
    0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920-1929
    0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930-1939
    0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940-1949
    0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950-1959
    0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960-1969
    0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970-1979
    0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980-1989
    0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, // 1990-1999
    0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000-2009
    0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010-2019
    0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020-2029
    0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030-2039
    0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040-2049
    0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, // 2050-2059
    0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060-2069
    0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070-2079
    0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080-2089
    0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090-2099
    0x0d520 // 2100
];
const LUNAR_MONTHS = ["", "正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];
const LUNAR_DAY_TENS = ["初", "十", "廿", "卅"];
const LUNAR_DIGITS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十"];

function lunarLeapMonth(year) { return LUNAR_INFO[year - 1900] & 0xf; }

function lunarLeapDays(year) {
    return lunarLeapMonth(year) ? (LUNAR_INFO[year - 1900] & 0x10000 ? 30 : 29) : 0;
}

function lunarMonthDays(year, month) {
    return LUNAR_INFO[year - 1900] & (0x10000 >> month) ? 30 : 29;
}

function lunarYearDays(year) {
    let sum = 348;
    for (let bit = 0x8000; bit > 0x8; bit >>= 1) sum += LUNAR_INFO[year - 1900] & bit ? 1 : 0;
    return sum + lunarLeapDays(year);
}

// 公历日序号 -> 农历；超出 1900-01-31 ~ 2100-12-31 时返回 null。
function lunarDate(day) {
    const base = dayNumber("1900-01-31");
    if (day < base || day > dayNumber("2100-12-31")) return null;
    let offset = day - base;
    let index = 1900;
    let span = 0;
    for (; index < 2101 && offset > 0; index++) {
        span = lunarYearDays(index);
        offset -= span;
    }
    if (offset < 0) {
        offset += span;
        index--;
    }
    const year = index;
    const leap = lunarLeapMonth(year);
    let isLeap = false;
    for (index = 1; index < 13 && offset > 0; index++) {
        if (leap > 0 && index === leap + 1 && !isLeap) {
            index--;
            isLeap = true;
            span = lunarLeapDays(year);
        } else {
            span = lunarMonthDays(year, index);
        }
        if (isLeap && index === leap + 1) isLeap = false;
        offset -= span;
    }
    if (offset === 0 && leap > 0 && index === leap + 1) {
        if (isLeap) {
            isLeap = false;
        } else {
            isLeap = true;
            index--;
        }
    }
    if (offset < 0) {
        offset += span;
        index--;
    }
    return {year, month: index, day: offset + 1, isLeap};
}

function lunarDayName(day) {
    if (day === 10) return "初十";
    if (day === 20) return "二十";
    if (day === 30) return "三十";
    return LUNAR_DAY_TENS[Math.floor((day - 1) / 10)] + LUNAR_DIGITS[day % 10];
}

// 形如「冬月初七」「闰六月」「除夕」；超出数据范围返回 null。
function lunarLabel(day) {
    const lunar = lunarDate(day);
    if (!lunar) return null;
    if (!lunar.isLeap && lunar.month === 12 && lunar.day === lunarMonthDays(lunar.year, 12)) return "除夕";
    return (lunar.isLeap ? "闰" : "") + LUNAR_MONTHS[lunar.month] + "月" + lunarDayName(lunar.day);
}

function dayNumber(iso) {
    const ms = Date.parse(iso + "T00:00:00Z");
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === iso
        ? ms / DAY : NaN;
}

function readDate(digits) {
    if (!digits || !/^\d{8}$/.test(digits)) return NaN;
    return dayNumber(digits.slice(0, 4) + "-" + digits.slice(4, 6) + "-" + digits.slice(6));
}

function unescapeText(value) {
    return value.replace(/\\([nN,;\\])/g, (_, ch) => /n/i.test(ch) ? "\n" : ch);
}

function readSchedule(event, kind) {
    const localTime = params => params === "" || params === ";TZID=Asia/Shanghai";
    if (!localTime(event.startType) || !localTime(event.endType)) throw new Error("安排时区有误");
    const startClock = /^([0-9]{8})T([0-9]{6})$/.exec(event.DTSTART ?? "");
    const endClock = /^([0-9]{8})T([0-9]{6})$/.exec(event.DTEND ?? "");
    if (!startClock || !endClock) throw new Error("缺少安排时段");
    const start = readDate(startClock[1]);
    const last = readDate(endClock[1]);
    if (kind === "holiday") {
        // ChinaCalendar 用北京时间 23:59:59 表示最后一天，内部统一为排他结束日期。
        if (startClock[2] !== "000000" || endClock[2] !== "235959") throw new Error("放假时段有误");
    } else {
        const clock = /^(?:[01]\d|2[0-3])[0-5]\d[0-5]\d$/;
        if (start !== last || !clock.test(startClock[2]) || !clock.test(endClock[2]) || startClock[2] >= endClock[2]) {
            throw new Error("补班时段有误");
        }
    }
    return [start, last + 1];
}

function normalize(event) {
    const id = event.UID ?? "";
    const type = /^\d{8}T\d{6}_([a-zA-Z]+)_[\w-]+@YangH9$/.exec(id)?.[1];
    const kind = EVENT_KINDS.get(type);
    if (!kind) return null;
    const title = unescapeText(event.SUMMARY ?? "").trim();
    const schedule = kind === "holiday" || kind === "work";
    const pattern = kind === "holiday" ? /^「(.+?) 假期」/ : /^「(.+?) 补班」/;
    const name = (schedule ? pattern : /^『([^』]+)』$/).exec(title)?.[1];

    // 上游还把数九、三伏等季节条目归入 solarTerm，只保留正式的二十四节气。
    if (kind === "term" && !TERM_NAMES.has(name)) return null;
    if (!schedule && (event.startType !== ";VALUE=DATE" || event.endType !== ";VALUE=DATE")) {
        throw new Error("全天事件格式有误");
    }
    const [start, end] = schedule ? readSchedule(event, kind)
        : [readDate(event.DTSTART), readDate(event.DTEND)];
    if (!name || name.length > 48 || /[\x00-\x1f\x7f-\x9f]/.test(name)
        || !Number.isFinite(start) || !Number.isFinite(end) || end <= start || end - start > 31
        || (kind === "term" && end !== start + 1) || event.unsupported) {
        throw new Error("日历事件格式有误");
    }
    const time = kind === "term"
        ? /香港时间((?:[01]\d|2[0-3]):[0-5]\d)(?=\s|[；;。]|$)/.exec(unescapeText(event.DESCRIPTION ?? ""))?.[1]
        : undefined;
    return {kind, name, start, end, time};
}

function calendarFields(raw) {
    if (raw.length > STORAGE_LIMIT) throw new Error("订阅数据过大");
    if (raw.charCodeAt(0) === 0xfeff) raw = raw.slice(1);
    if (!raw.startsWith("BEGIN:VCALENDAR")
        || !raw.slice(-40).trimEnd().endsWith("END:VCALENDAR")) {
        throw new Error("日历边界有误");
    }
    // 缓存参与展示的字段。较大的节日说明和每次发布重写的时间戳不影响展示。
    const unfolded = raw.includes("\n ") || raw.includes("\n\t") ? raw.replace(/\r?\n[ \t]/g, "") : raw;
    const fields = unfolded.match(/^(?:(?:BEGIN|END|VERSION|X-WR-TIMEZONE|UID|SUMMARY|DTSTART|DTEND|RRULE|RDATE|EXDATE|RECURRENCE-ID|DURATION|STATUS)(?:;[^:\r\n]*)?:[^\r\n]*|DESCRIPTION:[^\r\n]*香港时间[^\r\n]*)/gm);
    return fields.join("\n");
}

function readCalendar(fields) {
    const lines = fields.split("\n");
    if (lines.length > 6000) throw new Error("订阅行数过多");
    const stack = [];
    const events = new Map();
    let event = null;
    let started = false;
    let version = false;
    let timeZone = false;
    for (const line of lines) {
        const colon = line.indexOf(":");
        if (colon < 1) throw new Error("日历行格式有误");
        const semi = line.indexOf(";");
        const key = line.slice(0, semi > 0 && semi < colon ? semi : colon);
        if (key === "BEGIN") {
            const value = line.slice(colon + 1);
            if (stack.length === 0) {
                if (started || value !== "VCALENDAR") throw new Error("缺少日历头");
                started = true;
            }
            if (value === "VEVENT") {
                if (stack.length !== 1) throw new Error("事件结构有误");
                event = {};
            }
            if (stack.length >= 8) throw new Error("日历层级过深");
            stack.push(value);
        } else if (key === "END") {
            const value = line.slice(colon + 1);
            if (!stack.length || stack.pop() !== value) throw new Error("日历边界有误");
            if (value !== "VEVENT") continue;
            const id = event.UID;
            const cancelled = id && event.STATUS === "CANCELLED";
            const row = cancelled ? null : normalize(event);
            event = null;
            if (!row && !cancelled) continue;
            const signature = row ? [row.kind, row.name, row.start, row.end, row.time].join("\n") : "CANCELLED";
            if (events.has(id) && events.get(id).signature !== signature) {
                throw new Error("事件 UID 冲突");
            }
            events.set(id, {row, signature});
            if (events.size > 512) throw new Error("订阅事件过多");
        } else if (stack.length === 0) {
            throw new Error("日历边界有误");
        } else if (stack.length === 1 && key === "VERSION") {
            version = line.slice(colon + 1) === "2.0";
        } else if (stack.length === 1 && key === "X-WR-TIMEZONE") {
            timeZone = line.slice(colon + 1) === "Asia/Shanghai";
        } else if (event && stack.length === 2) {
            if (EVENT_FIELDS.has(key)) {
                if (Object.hasOwn(event, key)) throw new Error("重复日历字段");
                event[key] = line.slice(colon + 1);
                if (key === "DTSTART") event.startType = line.slice(key.length, colon);
                if (key === "DTEND") event.endType = line.slice(key.length, colon);
            } else if (["RRULE", "RDATE", "EXDATE", "RECURRENCE-ID", "DURATION"].includes(key)) {
                event.unsupported = true;
            }
        }
    }
    if (stack.length || !version || !timeZone || !events.size) throw new Error("日历不完整");
    const rows = Array.from(events.values(), item => item.row).filter(Boolean)
        .sort((a, b) => a.start - b.start || a.end - b.end);
    if (!rows.some(row => row.kind === "holiday") || !rows.some(row => row.kind === "term")) {
        throw new Error("缺少放假安排或节气");
    }
    const snapshot = {fields, events: rows};
    // 非 ASCII UTF-16 单元最多占 3 个 UTF-8 字节。
    if (JSON.stringify(snapshot).length * 3 > STORAGE_LIMIT) throw new Error("日历缓存过大");
    return snapshot;
}

function dateParts(day) {
    const date = new Date(day * DAY);
    return {year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate()};
}

function shortDate(day) {
    const d = dateParts(day);
    return d.month + "月" + d.day + "日";
}

function dateRange(row) {
    const first = shortDate(row.start);
    if (row.end === row.start + 1) return first;
    const a = dateParts(row.start);
    const b = dateParts(row.end - 1);
    if (a.year !== b.year) return a.year + "年" + first + "–" + b.year + "年" + shortDate(row.end - 1);
    return first + "–" + (a.month === b.month ? b.day + "日" : shortDate(row.end - 1));
}

function drawPage(day, calendar, message) {
    const nodes = [];
    const rect = (x, y, w, h, fill, r = 0) => nodes.push({rect: [x, y, w, h], fill, r});
    const text = (value, x, y, size, fill = INK, options = {}) =>
        nodes.push({text: value, at: [x, y], size, fill, ...options});
    const right = (value, x, y, size, fill) => text(value, x, y, size, fill, {align: "right"});
    const line = (x1, y1, x2, y2, stroke) => nodes.push({line: [x1, y1, x2, y2], stroke, width: 1});
    const heading = (value, x, y, width) => text(value, x, y, 13, INK, {weight: 700, max_width: width});
    const badge = (x, y, kind) => {
        const rest = kind === "holiday";
        rect(x, y, 22, 20, rest ? "#F2DFD0" : WORK_BG, 10);
        text(rest ? "休" : "班", x + 11, y + 14, 11, rest ? RED : WORK, {align: "center", weight: 700});
    };

    const records = calendar?.events ?? [];
    const arrangements = records.filter(row => row.end > day && (row.kind === "holiday" || row.kind === "work"));
    const terms = records.filter(row => row.start >= day && row.kind === "term");
    const festivals = records.filter(row => row.start >= day && row.kind === "festival"
        && !terms.some(term => term.start === row.start && term.name === row.name));
    const term = terms[0];

    rect(0, 0, 387, 276, PAPER, 14);
    rect(15, 14, 3, 18, RED, 1);
    heading(shortDate(day) + " · 周" + "日一二三四五六"[new Date(day * DAY).getUTCDay()], 25, 31, 155);
    const lunar = lunarLabel(day);
    right(dateParts(day).year + "年" + (lunar ? " · 农历" + lunar : ""), 372, 31, 10, MUTED);
    const todayRows = records.filter(row => row.start <= day && day < row.end);
    const todayKind = todayRows.some(row => row.kind === "work") ? "work"
        : todayRows.some(row => row.kind === "holiday") ? "holiday" : null;
    if (todayKind) badge(192, 15, todayKind);
    line(15, 42, 372, 42, "#E0CDB8");

    heading("放假与补班", 15, 64, 140);
    if (arrangements.length > 3) right("共 " + arrangements.length + " 条", 200, 64, 10, MUTED);
    if (arrangements.length) {
        arrangements.slice(0, 3).forEach((row, index) => {
            const y = 80 + index * 31;
            badge(15, y - 7, row.kind);
            text(row.name, 43, y + 3, 12, INK, {max_width: 148});
            text(dateRange(row), 43, y + 16, 10, MUTED, {max_width: 148});
        });
    } else {
        text(calendar ? "暂无后续安排" : "等待同步", 15, 94, 11, MUTED);
    }

    rect(210, 53, 162, 116, {linear: [[210, 53], [368, 168]], stops: [[0, "#B24D3B"], [1, "#873226"]]}, 11);
    const ornament = [
        {circle: [348, 98, 26], stroke: "#FFE6CD80", width: 1},
        {circle: [348, 98, 18], stroke: "#FFE6CD80", width: 1},
        {circle: [348, 98, 5], fill: "#FFE6CDA0"},
        {path: "M301 156 Q330 119 377 139 M294 170 Q332 133 377 153", stroke: "#FFE6CD66", width: 1}
    ];
    nodes.push({group: ornament, clip: [212, 57, 158, 108]});
    text("最近节气", 224, 76, 10, "#FFE4CD");
    text(term ? term.name : "待更新", 222, 117, 30, "#FFF5E8", {weight: 700, max_width: 141});
    if (term) {
        const days = term.start - day;
        text(days ? "还有 " + days + " 天" : "今天", 224, 138, 12, "#FFF5E8");
        text(shortDate(term.start) + (term.time ? " · " + term.time : ""), 224, 156, 10, "#FFE4CD");
    } else {
        text(calendar ? "等待来源公布" : "同步后显示", 224, 148, 11, "#FFF5E8");
    }

    line(15, 181, 372, 181, "#E0CDB8");
    heading("后续节气", 15, 200, 180);
    if (terms.length > 4) right("共 " + (terms.length - 1) + " 个", 372, 200, 10, MUTED);
    const upcoming = terms.slice(1, 4);
    if (upcoming.length) {
        upcoming.forEach((row, index) => {
            const x = 15 + index * 121;
            rect(x, 207, 114, 23, "#EBDCC8", 5);
            text(row.name, x + 7, 223, 11);
            right(shortDate(row.start), x + 107, 223, 10, MUTED);
        });
    } else {
        text("暂无后续节气", 15, 222, 11, MUTED);
    }
    if (festivals.length) {
        const first = festivals[0];
        const wait = first.start - day;
        const statutory = records.some(row => row.kind === "holiday" && row.start <= first.start && first.start < row.end);
        text("下一个节日  " + first.name + " · " + shortDate(first.start)
            + (wait ? " · 还有 " + wait + " 天" : " · 今天")
            + (statutory ? "" : " · 非假日"), 15, 247, 10, MUTED, {max_width: 357});
    }
    text(message, 15, 265, 10, FAINT, {max_width: 357});
    return {height: 276, nodes};
}

function coverageMessage(snapshot, day) {
    const schedule = snapshot.events.filter(row => row.kind === "holiday" || row.kind === "work");
    const terms = snapshot.events.filter(row => row.kind === "term");
    const lastYear = records => records.length
        ? dateParts(records.reduce((last, row) => Math.max(last, row.end - 1), records[0].start)).year
        : 0;
    const scheduleYear = lastYear(schedule);
    const termYear = lastYear(terms);
    const coverage = scheduleYear && scheduleYear === termYear
        ? "数据覆盖至 " + scheduleYear + " 年"
        : (scheduleYear ? "放假安排至 " + scheduleYear + " 年" : "放假安排待更新")
            + (termYear ? " · 节气至 " + termYear + " 年" : " · 节气待更新");
    const date = dateParts(day);
    const last = Math.min(scheduleYear || termYear, termYear || scheduleYear);
    if (date.year > last || (date.year === last && date.month === 12)) {
        return coverage + " · " + Math.max(date.year, last + 1) + " 年数据待更新";
    }
    return coverage;
}

function nextRefresh(now, beijingDay, offsetMinutes) {
    const nextBeijingMidnight = (beijingDay + 1) * DAY - BEIJING_OFFSET;
    const offset = offsetMinutes * 60000;
    const nextLocalMidnight = (Math.floor((now + offset) / DAY) + 1) * DAY - offset;
    return Math.min(nextBeijingMidnight, nextLocalMidnight) / 1000;
}

function refresh(input) {
    const source = input.sources?.calendar;
    const snapshot = Array.isArray(input.storage?.events) && input.storage.events.length ? input.storage : null;
    const authorized = source?.status === "ready";
    const now = input.now;
    const day = Math.floor((now + BEIJING_OFFSET) / DAY);
    const next_refresh_at = nextRefresh(now, day, input.tz?.offset_minutes ?? 480);
    let calendar = null;
    let storage = snapshot;
    let state = "idle";
    let label = source?.status === "offline" ? "订阅离线" : "等待授权";
    let message = source?.status === "offline" ? "等待订阅恢复"
        : "在「设置 → 插件」为开放万年历授权数据源";
    if (authorized) {
        try {
            if (typeof source.text !== "string") throw new Error("订阅响应为空");
            const fields = calendarFields(source.text);
            calendar = snapshot?.fields === fields ? snapshot : readCalendar(fields);
            state = "succeeded";
            label = "订阅已同步";
            message = coverageMessage(calendar, day);
            storage = calendar;
        } catch {
            calendar = snapshot;
            state = "error";
            label = "订阅数据有误";
            message = calendar ? "订阅数据有误 · 保留上次同步" : "订阅数据有误 · 等待下次同步";
        }
    }

    const localDay = dayNumber(input.today);
    const today = calendar?.events.filter(row => row.start <= localDay && localDay < row.end) ?? [];
    const work = today.find(row => row.kind === "work");
    const holiday = today.find(row => row.kind === "holiday");
    const term = calendar?.events.find(row => row.kind === "term" && row.start >= day);
    const days = term ? term.start - day : 0;
    return {
        status: {state, label},
        canvas: drawPage(day, calendar, message),
        marker: work ? "调休上班" : holiday ? holiday.name + "放假" : "",
        pinned: term ? {text: days ? "距" + term.name + " " + days + " 天" : "今日" + term.name, icon: "clock"} : null,
        storage,
        next_refresh_at
    };
}
