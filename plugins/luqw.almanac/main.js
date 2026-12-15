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
const GREEN = "#37604D";
const PAPER = "#FAF1E3";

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

    const records = calendar?.events ?? [];
    const arrangements = records.filter(row => row.end > day && (row.kind === "holiday" || row.kind === "work"));
    const terms = records.filter(row => row.start >= day && row.kind === "term");
    const festivals = records.filter(row => row.start >= day && row.kind === "festival"
        && !terms.some(term => term.start === row.start && term.name === row.name));
    const term = terms[0];

    rect(0, 0, 387, 276, PAPER, 14);
    rect(15, 14, 3, 18, RED, 1);
    heading(shortDate(day) + " · 周" + "日一二三四五六"[new Date(day * DAY).getUTCDay()], 25, 31, 155);
    right("北京时间", 372, 31, 10, MUTED);
    line(15, 42, 372, 42, "#E0CDB8");

    heading("放假与补班", 15, 64, 140);
    if (arrangements.length) {
        arrangements.slice(0, 3).forEach((row, index) => {
            const y = 80 + index * 31;
            const rest = row.kind === "holiday";
            rect(15, y - 7, 21, 20, rest ? "#F2DFD0" : "#DCE8DA", 4);
            text(rest ? "休" : "班", 25.5, y + 7, 11, rest ? RED : GREEN, {align: "center", weight: 700});
            text(row.name, 43, y + 3, 12, INK, {max_width: 148});
            text(dateRange(row), 43, y + 16, 10, MUTED, {max_width: 148});
        });
    } else {
        text(calendar ? "暂无后续安排" : "等待同步", 15, 94, 11, MUTED);
    }

    rect(210, 53, 162, 116, {linear: [[210, 53], [368, 168]], stops: [[0, "#B24D3B"], [1, "#873226"]]}, 11);
    const ornament = [
        {circle: [348, 98, 26], stroke: "#FFE6CD40", width: 1},
        {circle: [348, 98, 18], stroke: "#FFE6CD40", width: 1},
        {circle: [348, 98, 5], fill: "#FFE6CD60"},
        {path: "M301 156 Q330 119 377 139 M294 170 Q332 133 377 153", stroke: "#FFE6CD43", width: 1}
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
    const upcoming = terms.slice(1, 4);
    if (upcoming.length) {
        upcoming.forEach((row, index) => {
            const x = 15 + index * 121;
            rect(x, 207, 114, 23, "#F0E2D1", 5);
            text(row.name, x + 7, 223, 11);
            right(shortDate(row.start), x + 107, 223, 10, MUTED);
        });
    } else {
        text("暂无后续节气", 15, 222, 11, MUTED);
    }
    if (festivals.length) {
        const first = festivals[0];
        text("近日节日  " + first.name + " · " + shortDate(first.start), 15, 247, 10, MUTED, {max_width: 357});
    }
    text(message, 15, 265, 10, MUTED, {max_width: 357});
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
    const coverage = (scheduleYear ? "放假安排至 " + scheduleYear + " 年" : "放假安排待更新")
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
