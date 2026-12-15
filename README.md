# daozai-plugins · 岛仔本地插件合集

两个自用的**岛仔（Daozai）**桌面插件：**开放万年历** 与 **鼠标电量**。

两者都是**本地插件**（`from_market: false`），不走插件集市，安装方式为「开发者工具 → 安装本地插件」。

> `plugins/` 下是**插件包本身**（`plugin.json` + `main.js` + `cover.png`），岛仔只加载这三类文件。
> 鼠标电量还依赖一个跑在岛仔之外的**本机读取服务（bridge）**，它不属于插件包，
> 但已一并收录在 `services/mouse-battery-bridge/`，详见 [鼠标电量](#鼠标电量-luqwmouse-battery) 一节。

---

## 目录结构

```
daozai-plugins/
├── README.md
├── .gitignore
├── .gitattributes
├── plugins/                     岛仔加载的插件包
│   ├── luqw.almanac/            开放万年历
│   │   ├── plugin.json          插件清单
│   │   ├── main.js              插件逻辑
│   │   └── cover.png            封面
│   └── luqw.mouse-battery/      鼠标电量
│       ├── plugin.json          插件清单
│       ├── main.js              插件逻辑（状态页一行 + 常驻位单层胶囊）
│       ├── cover.png            封面
│       └── LICENSE              MIT
└── services/                    插件之外的配套程序（岛仔不加载）
    └── mouse-battery-bridge/    鼠标电量的本机读取服务
        ├── bridge/
        │   ├── acer_mc329_bridge.py   读取服务（读 HID，只读查询）
        │   ├── start_bridge.bat       双击后台启动
        │   └── stop_bridge.bat        停止
        └── tools/
            └── make_cover.py          封面生成脚本（纯标准库）
```

---

## 插件一览

| | 开放万年历 | 鼠标电量 |
|---|---|---|
| 插件 id | `luqw.almanac` | `luqw.mouse-battery` |
| 作者 | 小唐 | 小卢 |
| 版本 | 1.0.0 | 1.0.0 |
| 运行时 | `js`（入口 `main.js`） | `js`（入口 `main.js`） |
| 归属 | `status`（状态页） | `status`（状态页） |
| 刷新间隔 | 3600 秒 | 10 秒 |
| 数据源 | `https://yangh9.github.io/ChinaCalendar/calendar_1.ics` | `http://127.0.0.1:17359/status`（loopback） |
| 权限 | `source.read: https` | `source.read: loopback` |
| 常驻位 | 距下一个节气 N 天 | 电量胶囊 |
| 能力 | `status.page` `status.canvas` `calendar.marker` `island.pinned` `timer` `storage` | `status.page` `status.canvas` `island.pinned` `storage` `timer` |

---

## 通用安装步骤

1. 岛仔 → **设置 → 插件 → 已安装 → 开发者工具 → 安装本地插件…**
2. 选中 `plugins/<插件 id>/plugin.json`，确认安装并**启用**
3. 进入**插件详情 → 授权数据源**，按插件需要授权（万年历授权 HTTPS 订阅；鼠标电量授权 loopback 地址）
4. 如需常驻在岛上：**插件详情 → 钉在岛上**（或设置里的常驻位开关）

> 提示：岛仔会把装好的插件整包缓存到
> `C:\Users\luqw\AppData\Roaming\Daozai\local-plugins\local-<插件 id>.json`。
> **改磁盘上的 `main.js` 不会自动生效**，需要在岛仔里重新安装 / 重载该本地插件。

---

## 开放万年历 `luqw.almanac`

状态页画布 387×276，纸质米色配色（`#FAF1E3` / 墨色 `#332720` / 朱红 `#A83E32` / 墨绿 `#37604D`）。

### 显示内容

| 区域 | 内容 |
|---|---|
| 顶栏 | 当前日期 · 星期（按**北京时间**计算），右侧标注「北京时间」 |
| 放假与补班 | 最多 3 条后续安排，`休`（红）/ `班`（绿）标签 + 名称 + 日期区间 |
| 最近节气卡片 | 下一个节气名称、倒计时（`还有 N 天` / `今天`）、日期与交节时刻 |
| 后续节气 | 再往后 3 个节气及日期 |
| 近日节日 | 最近一个节日名称 + 日期 |
| 底部 | 数据覆盖范围，如「放假安排至 2027 年 · 节气至 2027 年」 |

### 常驻位与日历标记

- **常驻位（pinned）**：`距<节气> N 天`；当天交节时显示 `今日<节气>`，图标 `clock`
- **日历标记（calendar.marker）**：当天是调休上班 → `调休上班`；当天放假 → `<节日名>放假`；否则留空

### 数据源与授权

- 订阅地址：`https://yangh9.github.io/ChinaCalendar/calendar_1.ics`
- 授权域名：`yangh9.github.io`；刷新间隔 3600 秒（上游 `minRefreshSeconds` 也是 3600）
- 展示署名：`ChinaCalendar · YangH9`（对应截图左下角「数据来源」）

安装后若未授权，状态页会提示「在「设置 → 插件」为开放万年历授权数据源」。

### 运行逻辑（改代码前建议先看）

- **解析严格**：`UID` 必须形如 `YYYYMMDDTHHMMSS_<type>_<…>@YangH9`，`type` 映射为
  `holiday`（放假）/ `compensateday`（补班）/ `solarTerm`（节气）/
  `CitizenHoliday` `PartialCitizenHoliday` `festival`（节日）
- **只保留正式二十四节气**：上游把数九、三伏等也归入 `solarTerm`，这里按节气名白名单过滤
- **交节时刻**取自 `DESCRIPTION` 里的「香港时间 HH:MM」
- **上限保护**：订阅数据 ≤ 256 KB、行数 ≤ 6000、事件 ≤ 512、单个事件跨度 ≤ 31 天；
  缓存快照（`storage.fields` + `storage.events`）序列化后也不超过 256 KB
- **完整性校验**：日历头尾、`VERSION:2.0`、`X-WR-TIMEZONE:Asia/Shanghai` 缺一不可；
  必须同时含有放假安排和节气，否则整份订阅判为有误
- **去重与消解**：`STATUS:CANCELLED` 的事件用于覆盖同 `UID` 的旧记录；
  同 `UID` 内容冲突直接报错
- **容错**：订阅解析失败时保留上次同步的快照，状态标为「订阅数据有误」；离线时标「订阅离线」
- **下次刷新**：取「下一个北京时间零点」与「下一个本地零点」中较早的一个

### 来源

插件文件取自本机验证目录
`E:\code\GitHub\xiaotang-daozai\target\almanac-verification\plugin\`（作者 **小唐**），
本仓库为逐字节拷贝归档（sha256 一致）。源目录未附带 LICENSE 文件。

---

## 鼠标电量 `luqw.mouse-battery`

只显示鼠标电量的岛仔插件。状态页一行 + 常驻位单层胶囊。

### 依赖：本机读取服务（bridge）⚠️

插件本身**不直接读硬件**，它通过 loopback 向本机读取服务要数据：

```
http://127.0.0.1:17359/status      ← plugin.json 里的 loopbackDefaultUrl
```

读取服务已收录在 `services/mouse-battery-bridge/`（原始工程 `D:\HaixingData\luqw\mouse-battery\`，逐字节拷贝）：

| 文件 | 作用 |
|---|---|
| `bridge/acer_mc329_bridge.py` | 读取服务（读 HID，只读查询），411 行 |
| `bridge/start_bridge.bat` | 双击后台启动 |
| `bridge/stop_bridge.bat` | 停止（按进程名匹配，见下） |
| `tools/make_cover.py` | 封面生成脚本，纯标准库，输出 1280×720 PNG |

几个要知道的行为：

- **路径全部相对**：`start_bridge.bat` 用 `cd /d "%~dp0"` + `"%~dp0acer_mc329_bridge.py"`，bridge 的日志路径由 `__file__` 推出，所以整个目录搬到任意位置都能跑
- **日志位置**：运行后在 `bridge/` 同目录写 `bridge.log`（超过 256 KB 自动轮转为 `bridge.log.1`），已被 `.gitignore` 排除
- **单实例**：启动时先探测 `http://127.0.0.1:17359/status`，已有服务在跑就记「已有实例在运行，本次退出」；端口被占用则弹窗报错。**本仓库这份和原工程那份互斥，同时只能有一个在跑**
- **`stop_bridge.bat` 按进程名杀**：匹配命令行含 `acer_mc329_bridge` 的所有进程，也就是它会把**原工程那份**也一并停掉
- **`make_cover.py` 用法**：`python tools/make_cover.py [输出路径]`，不带参数则写当前目录的 `cover.png`；只依赖标准库（`struct` / `zlib`），不需要 Pillow

### 安装步骤

1. **装依赖**（只需一次）：`pip install hidapi`
2. **启动读取服务**：双击 `services/mouse-battery-bridge/bridge/start_bridge.bat`
   自检：`curl http://127.0.0.1:17359/status`
   会弹一个黑色窗口并显示 `[OK]`，**可以直接关掉**，服务不受影响
   （桥接启动时会调 `FreeConsole()` 脱离控制台，日志里有 `console: before=… after=0 detached=True` 可核对）
3. **安装插件**：岛仔 → 设置 → 插件 → 已安装 → 开发者工具 → 安装本地插件… → 选 `plugins/luqw.mouse-battery/plugin.json`，启用
4. **授权数据源**：插件详情 → 授权数据源 → `http://127.0.0.1:17359/status`
5. **停用旧插件**：若之前装了集市版「键鼠电量」（`mchose.g98v3-battery`），请停用，避免两个胶囊

> 读取服务没启动时，插件显示「桥接服务未启动」；之前读到过数据的话会保留旧读数并标灰。

### 设备与协议（逆向自厂商网页驱动 office.xcgaming.net）

- 设备：宏碁 MC329 · 2.4G，VID `0x248A` / PID `0x5C2F`，产品名 `Wireless-Receiver`，设备号 `ZN29`
- 只打开厂商自定义集合 `usage_page 0xFF01 / usage 0x10`（interface 2），其余集合一律不碰
- 命令帧 33 字节：`e[0]=0x00`（Windows report-id 占位）、`e[1]=命令号`、`e[2..31]=参数`、`e[32]=sum(e[5..31]) & 0xFF`
- `getDeviceInfo = 0x10`（**只读**），回包 32 字节：

| 偏移 | 含义 |
|---|---|
| `o[0]` | 命令回显（0x10） |
| `o[4..7]` | deviceId（ASCII，如 `ZN29`） |
| `o[8..9]` | 固件版本（`o[9]` 主版本，`o[8]` 两位十六进制次版本） |
| `o[10]` | ic_type |
| `o[11]` | 回报率档位 |
| `o[12]` | charge_flag（0 未充 / 1 充电 / 2 满） |
| `o[13]` | **battery_value（0–100）** |
| `o[14]` | connect_status（1 = 鼠标在线） |

实测：`00 10 00…00` → `10 00 01 0f 5a 4e 32 39 33 05 12 02 00 4d 01 …`（ZN29 / v5.33 / 77% / 未充电 / 在线）

只发 `0x10` 这一条只读查询，**不写任何设备配置，不联网**。

### 宿主校验规则（改 `main.js` 前必看）

岛仔 0.6.77 对插件输出有硬性校验，违反任何一条，整个输出会被判为「状态数据格式无效」：

| 规则 | 本插件取值 |
|---|---|
| 常驻画布高度 22–28 | 22（单行垂直居中，**不能再改成 11**） |
| 常驻画布宽度 1–156 | 104 |
| 常驻画布最多 60 个节点 | 5–6 |
| `fit_width` 须为布尔 | `true` |
| 画布最多 1500 个节点 / 嵌套 8 层 | 远低于上限 |
| 文字节点必须有 `at` 和 `size`，颜色只能在 `fill`/`color` 里定义一次 | 是 |
| 路径只支持 M L H V Q C Z，坐标 -2000~2000 | 是 |
| 状态页布局 1–10 个组件 | 1 |

### 已知限制

- 终端里看输出调试：`python acer_mc329_bridge.py --console`（不脱离控制台）。
  正常后台运行时**不要**加这个参数，否则关窗口会把服务一起关掉。
- 后台模式下没有控制台，致命错误（缺 hidapi、端口被占用）会弹窗提示并写进 `bridge.log`。
- 已有一个实例在跑时再启动会直接退出（日志记「已有实例在运行」），不会抢端口——本仓库这份与原工程那份互斥；`stop_bridge.bat` 按进程名匹配，会把两份都停掉。
- `charge_flag` 的取值含义厂商前端只透传不解释，0/1/2 是按常见约定映射的，充电状态建议实际充一次验证。
- 鼠标休眠时接收器不回应，服务会保留上次读数并标 `stale`（插件显示「旧 77」并转灰），动一下鼠标即可恢复。
- 浏览器打开 office.xcgaming.net 并连接设备时，两边会抢应答包，建议关掉那个标签页。
- 换鼠标型号时：改 `TARGET_VID/TARGET_PID/TARGET_USAGE_PAGE/TARGET_USAGE`，并在 `DEVICE_NAMES` 里补型号名。

---

## 修改与重载

1. 编辑 `plugins/<插件 id>/main.js` 或 `plugin.json`
2. 岛仔 → 设置 → 插件 → 开发者工具 → **重新安装本地插件**（或卸载后重装），再启用
3. 岛仔会把新内容重新写入 `local-plugins/local-<插件 id>.json` 缓存

### 如何确认岛仔当前加载的是哪一份

```python
import json
d = json.load(open(r"C:\Users\luqw\AppData\Roaming\Daozai\local-plugins\local-luqw.almanac.json", encoding="utf-8"))
print(d["origin"])        # 源 plugin.json 的真实路径
print(d["from_market"])   # False = 本地插件
print(len(d["package"]["source"]))  # 缓存的 main.js 字符数，可与磁盘文件比对
```

把 `d["package"]["source"]` 与磁盘上的 `main.js` 逐字符比对，一致即说明加载的就是该目录。

---

## 许可与来源

| 插件 | 许可 | 说明 |
|---|---|---|
| `luqw.almanac` | 源目录未附 LICENSE | 作者 **小唐**；本仓库仅作拷贝归档，版权归原作者 |
| `luqw.mouse-battery` | [MIT](plugins/luqw.mouse-battery/LICENSE) | Copyright (c) 2026 **小卢**；`main.js` 衍生自 Renly1994 的 `mchose.g98v3-battery`（2025） |
| `services/mouse-battery-bridge/` | 未单独附 LICENSE | 取自同一工程 `D:\HaixingData\luqw\mouse-battery\`，作者 **小卢**；本仓库仅作拷贝归档 |

第三方数据：万年历订阅数据来自 [ChinaCalendar · YangH9](https://yangh9.github.io/ChinaCalendar/calendar_1.ics)，版权归其作者所有，本仓库不收录任何日历数据。
