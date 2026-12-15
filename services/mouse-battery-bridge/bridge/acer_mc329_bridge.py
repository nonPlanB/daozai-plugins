# -*- coding: utf-8 -*-
"""宏碁 MC329（2.4G 接收器 VID 248A / PID 5C2F）电量桥接服务。

岛仔插件只读本机回环 HTTP，所以这里把接收器的 HID 查询包成 GET /status。

协议来源：office.xcgaming.net 前端 JS（厂商自己的 WebHID 实现）——
  命令帧 33 字节：e[0]=0x00（Windows 下 hidapi 要求的 report-id 占位）
                  e[1]=命令号  e[2..31]=参数  e[32]=sum(e[5..31]) & 0xFF
  getDeviceInfo = 0x10（只读查询）
  回包 32 字节： o[0]=命令回显   o[4..7]=deviceId(ASCII)  o[8..9]=固件版本
                o[10]=ic_type    o[11]=回报率档位
                o[12]=charge_flag  o[13]=battery_value(0-100)  o[14]=connect_status

实测（MC329 / ZN29 / 固件 v5.33）：00 10 00...00 00 -> 10 00 01 0f 5a 4e 32 39 33 05 12 02 00 4d 01 ...

只发 0x10 这条只读查询，不写任何设备配置，不联网。
"""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

HOST, PORT = "127.0.0.1", 17359
LOG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge.log")


def log(msg: str):
    try:
        if os.path.exists(LOG_PATH) and os.path.getsize(LOG_PATH) > 256 * 1024:
            os.replace(LOG_PATH, LOG_PATH + ".1")
        with open(LOG_PATH, "a", encoding="utf-8") as fh:
            fh.write("%s %s\n" % (time.strftime("%Y-%m-%d %H:%M:%S"), msg))
    except Exception:
        pass


def _fatal(msg: str):
    """后台无控制台（pythonw）：致命错误只写日志的话用户什么都看不到，所以再弹个窗。"""
    log("FATAL " + msg)
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, msg + "\n\n日志：" + LOG_PATH, "鼠标电量桥接", 0x10)
    except Exception:
        pass


def _detach_console():
    """脱离继承来的控制台。

    用 start 或双击 .bat 启动时，进程会挂在那个黑色 cmd 窗口上：窗口一关，系统
    给它发 CTRL_CLOSE_EVENT，桥接就跟着死了。FreeConsole 之后进程不再属于任何
    控制台，窗口关闭与它无关；cmd 退出时那个窗口也会正常消失。

    想在终端里看输出时用：python acer_mc329_bridge.py --console
    """
    if os.name != "nt":
        return
    try:
        import ctypes
        k = ctypes.windll.kernel32
        before = k.GetConsoleWindow()
        k.FreeConsole()
        after = k.GetConsoleWindow()
        log("console: before=%s after=%s detached=%s" % (before, after, after == 0))
    except Exception:
        pass
    try:
        devnull = open(os.devnull, "w")
        sys.stdout = sys.stderr = devnull
    except Exception:
        pass


try:
    import hid
except Exception as exc:
    _fatal("缺少 hidapi 依赖：%s\n\n请运行：python -m pip install hidapi" % exc)
    raise SystemExit(1)

# 只打开这一个接收器的这一个厂商集合（usage_page 0xFF01 / usage 0x10），其余一律不碰。
TARGET_VID, TARGET_PID = 0x248A, 0x5C2F
TARGET_USAGE_PAGE, TARGET_USAGE = 0xFF01, 0x10

WRITE_SIZE = 33          # 0x00 占位 + 32 字节数据
READ_SIZE = 32
CMD_DEVICE_INFO = 0x10
ATTEMPTS = 3
READ_TIMEOUT_MS = 150
EXCHANGE_TIMEOUT_S = 0.4

# 设备库里的型号名（来自厂商前端 JSON），认不出就显示原始 deviceId
DEVICE_NAMES = {
    "ZN29": "MC329",
    "ZN90": "OMR288", "ZN91": "OCC314", "ZN92": "MI2", "Z289": "Z289",
    "C057": "OMR288", "2291": "M91", "7581": "WM758B", "0155": "ZG155",
    "0805": "M805", "6070": "RF607S", "2055": "CM2055", "2057": "WM2057",
}
CHARGE = {0: "no-charge", 1: "charging", 2: "full"}

WORKER_INTERVAL = 5.0      # 有读数时的采集间隔
IDLE_INTERVAL = 15.0       # 全部休眠/离线时拉长间隔，少打扰 USB
SLEEP_BACKOFF_S = 20.0     # 整轮无应答后的退避期：期间不打开设备、不发帧
ENUM_TTL_S = 30.0

_lock = threading.Lock()
_hid = threading.Lock()
_wake = threading.Event()
_worker = {"thread": None}
_cache = {"mono": float("-inf"), "at": 0.0, "payload": None}
_last_sample = {"at": 0}
_last_device: dict = {}
_enum_cache = {"mono": float("-inf"), "entries": None}
_backoff = {"until": 0.0}


def build_frame(command: int, params: dict | None = None) -> bytes:
    e = bytearray(WRITE_SIZE)
    e[1] = command & 0xFF
    for idx, val in (params or {}).items():
        e[idx] = val & 0xFF
    e[32] = sum(e[5:32]) & 0xFF          # 厂商校验和口径
    return bytes(e)


def parse_reply(buf) -> dict | None:
    """按 命令回显 / 长度 / 电量范围 判定。设备会主动推 0xC0-0xC2 的数据包，这里只认 0x10 应答。"""
    b = bytes(buf)
    if len(b) < 15 or b[0] != CMD_DEVICE_INFO:
        return None
    level = b[13]
    if level > 100:
        return None
    device_id = "".join(chr(c) for c in b[4:8] if 0 < c < 128)
    flag = b[12]
    return {
        "device_id": device_id,
        "battery": level,
        "charge_flag": flag,
        "chargeState": CHARGE.get(flag, "unknown"),
        "charging": flag == 1,
        "connect": b[14],
        "firmware": "v%d.%02X" % (b[9], b[8]),   # 与厂商页面同口径：o[9] 为主版本，o[8] 为两位十六进制次版本
    }


def is_target(entry: dict) -> bool:
    return (entry.get("vendor_id") == TARGET_VID
            and entry.get("product_id") == TARGET_PID
            and entry.get("usage_page") == TARGET_USAGE_PAGE
            and entry.get("usage") == TARGET_USAGE)


def target_collections(force: bool = False):
    now = time.monotonic()
    if (not force and _enum_cache["entries"] is not None
            and now - _enum_cache["mono"] < ENUM_TTL_S):
        return _enum_cache["entries"]
    entries = [d for d in hid.enumerate(TARGET_VID, TARGET_PID) if is_target(d)]
    _enum_cache["mono"], _enum_cache["entries"] = now, entries
    return entries


def describe_targets():
    return [{
        "path": str(d.get("path"))[:48],
        "vid": "%04x" % d["vendor_id"],
        "pid": "%04x" % d["product_id"],
        "usage_page": "%04x" % d["usage_page"],
        "usage": "%02x" % d["usage"],
        "interface": d.get("interface_number"),
        "product": d.get("product_string"),
    } for d in target_collections()]


def read_device(entry: dict) -> dict:
    dev = hid.device()
    try:
        dev.open_path(entry["path"])
    except (OSError, IOError) as exc:
        return {"online": False, "code": "open-failed", "reason": "打开失败（可能被网页驱动/其他程序占用）：%s" % exc}
    try:
        try:
            while dev.read(READ_SIZE, timeout_ms=30):   # 清掉历史推送包
                pass
        except (OSError, ValueError):
            pass
        frame = build_frame(CMD_DEVICE_INFO)
        for _ in range(ATTEMPTS):
            try:
                sent = dev.write(frame)
            except (OSError, ValueError) as exc:
                return {"online": False, "code": "write-failed", "reason": "发送失败：%s" % exc}
            if sent != WRITE_SIZE:
                return {"online": False, "code": "write-failed", "reason": "报文被截断：%d/%d" % (sent, WRITE_SIZE)}
            deadline = time.time() + EXCHANGE_TIMEOUT_S
            while time.time() < deadline:
                try:
                    resp = dev.read(READ_SIZE, timeout_ms=READ_TIMEOUT_MS)
                except (OSError, ValueError):
                    break
                got = parse_reply(resp) if resp else None
                if got:
                    if got["connect"] != 1:
                        return {"online": False, "code": "no-answer",
                                "reason": "接收器在，鼠标可能休眠（动一下即可恢复）"}
                    return {"online": True, **got}
        return {"online": False, "code": "no-answer", "reason": "设备没有回应（鼠标可能休眠）"}
    finally:
        try:
            dev.close()
        except Exception:
            pass


def _collect_hid() -> dict:
    devices, errors = [], []
    targets = target_collections()
    if not targets:
        errors.append({"id": "%04x:%04x" % (TARGET_VID, TARGET_PID),
                       "name": "宏碁 2.4G 接收器", "code": "not-connected",
                       "reason": "没有枚举到接收器（%04x:%04x）" % (TARGET_VID, TARGET_PID)})
    asleep = _backoff["until"] > time.monotonic()
    for entry in targets:
        if asleep:                       # 退避期内不打开、不发帧，直接复用上次读数
            if _last_device:
                devices.append({**_last_device, "stale": True})
            else:
                errors.append({"id": "%04x:%04x" % (TARGET_VID, TARGET_PID), "name": "宏碁 MC329",
                               "code": "no-answer", "reason": "接收器在，鼠标可能休眠（动一下即可恢复）"})
            continue
        reading = read_device(entry)
        if reading.get("online"):
            dev_id = reading["device_id"]
            snapshot = {
                "id": "%04x:%04x" % (TARGET_VID, TARGET_PID),
                "name": "Acer " + DEVICE_NAMES.get(dev_id, dev_id or "无线鼠标"),
                "kind": "mouse",
                "link": "2.4G",
                "online": True,
                "battery": reading["battery"],
                "chargeState": reading["chargeState"],
                "charging": reading["charging"],
                "stale": False,
                "sampled": int(time.time()),
                # 以下是给排查用的附加字段，插件不消费
                "deviceId": dev_id,
                "firmware": reading["firmware"],
            }
            devices.append(snapshot)
            _last_device.clear()
            _last_device.update(snapshot)
            _backoff["until"] = 0.0
        else:
            if reading.get("code") in ("no-answer", "open-failed", "write-failed"):
                _backoff["until"] = time.monotonic() + SLEEP_BACKOFF_S
            errors.append({"id": "%04x:%04x" % (TARGET_VID, TARGET_PID), "name": "宏碁 MC329",
                           "code": reading.get("code"), "reason": reading.get("reason")})
            if _last_device:              # 接收器还在，只是这轮没应答：保留旧读数并标 stale
                devices.append({**_last_device, "stale": True})

    fresh = [d for d in devices if not d.get("stale") and isinstance(d.get("sampled"), int)]
    if fresh:
        _last_sample["at"] = max(d["sampled"] for d in fresh)
    return {
        "ok": bool(devices),
        "fresh": bool(fresh),
        "updated": int(time.time()),
        "sampled": _last_sample["at"] or None,
        "devices": devices,
        "offline": errors,
        "bridge": "acer-mc329-battery 1.0.0",
    }


def collect() -> dict:
    t0 = time.time()
    with _hid:
        payload = _collect_hid()
    with _lock:
        _cache["mono"], _cache["at"], _cache["payload"] = time.monotonic(), time.time(), payload
    took = (time.time() - t0) * 1000
    if took > 800:
        log("采集耗时 %.0fms（设备休眠/被占用）" % took)
    return payload


def _worker_loop():
    while True:
        interval = WORKER_INTERVAL
        try:
            payload = collect()
            if not payload.get("fresh"):
                interval = IDLE_INTERVAL
        except Exception:
            log("后台采集异常：\n" + traceback.format_exc())
        _wake.wait(interval)
        _wake.clear()


def start_worker() -> None:
    th = _worker["thread"]
    if th is not None and th.is_alive():
        return
    _worker["thread"] = threading.Thread(target=_worker_loop, daemon=True, name="battery-collect")
    _worker["thread"].start()


def peek_cache():
    with _lock:
        return _cache["payload"]


def cached_collect(force: bool = False) -> dict:
    """HTTP 只读缓存，永不阻塞在 HID 上；首次请求才同步采集一次。"""
    start_worker()
    if force:
        _wake.set()
    payload = peek_cache()
    if payload is None:
        payload = collect()
    return payload


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"

    def log_message(self, fmt, *args):
        pass

    def _send(self, code: int, body: bytes, ctype: str):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlparse(self.path).path
        try:
            if path in ("/", "/status"):
                body = json.dumps(cached_collect(), ensure_ascii=False).encode("utf-8")
                self._send(200, body, "application/json; charset=utf-8")
            elif path == "/diag":
                payload = {
                    "target": {"vid": "%04x" % TARGET_VID, "pid": "%04x" % TARGET_PID,
                               "usage_page": "%04x" % TARGET_USAGE_PAGE, "usage": "%02x" % TARGET_USAGE},
                    "matched": describe_targets(),
                    "status": peek_cache(),
                    "cachedAt": int(_cache["at"]) or None,
                    "log": LOG_PATH,
                }
                self._send(200, json.dumps(payload, ensure_ascii=False, indent=1).encode("utf-8"),
                           "application/json; charset=utf-8")
            else:
                self._send(404, b'{"error":"not found"}', "application/json; charset=utf-8")
        except Exception:
            log("request failed:\n" + traceback.format_exc())
            try:
                self._send(500, b'{"ok":false,"error":"bridge error"}', "application/json; charset=utf-8")
            except Exception:
                pass


class ExclusiveServer(ThreadingHTTPServer):
    allow_reuse_address = False      # 同端口只允许一个实例，避免"假成功"


def _already_running() -> bool:
    try:
        import urllib.request
        with urllib.request.urlopen("http://%s:%d/status" % (HOST, PORT), timeout=1.5) as r:
            return r.status == 200
    except Exception:
        return False


def main(argv=None):
    argv = list(sys.argv[1:] if argv is None else argv)
    if "--console" not in argv:
        _detach_console()
    if _already_running():
        log("已有实例在运行，本次退出")
        return
    try:
        server = ExclusiveServer((HOST, PORT), Handler)
    except OSError as exc:
        _fatal("端口 %d 已被占用：%s" % (PORT, exc))
        return
    log("listening on http://%s:%d/status" % (HOST, PORT))
    try:
        server.serve_forever()
    except Exception:
        log("crashed:\n" + traceback.format_exc())
        raise


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as exc:
        _fatal("桥接异常退出：%s" % exc)
