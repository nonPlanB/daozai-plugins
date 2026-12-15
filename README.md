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
| 版本 | 1.0.0 | 1.1.0 |
| 运行时 | `js`（入口 `main.js`） | `js`（入口 `main.js`） |
| 归属 | `status`（状态页） | `status`（状态页） |
| 刷新间隔 | 3600 秒 | 10 秒 |
| 数据源 | `https://yangh9.github.io/ChinaCalendar/calendar_1.ics` | `http://127.0.0.1:17359/status`（loopback） |
| 权限 | `source.read: https` | `source.read: loopback` |
| 常驻位 | 距下一个节气 N 天 | 电量胶囊 |
| 能力 | `status.page` `status.canvas` `calendar.marker` `island.pinned` `timer` `storage` | `status.page` `status.canvas` `island.pinned` `settings` `storage` `timer` |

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

状态页画布 387×276，纸质米色配色（`#FAF1E3` / 墨色 `#332720` / 朱红 `#A83E32` / 灰蓝 `#5B6470`）。

### 显示内容

| 区域 | 内容 |
|---|---|
| 顶栏 | 当前日期 · 星期（按**北京时间**计算）；右侧显示年份与农历；当天放假 / 补班时在日期后加一枚 `休` / `班` 徽章 |
| 放假与补班 | 最多 3 条后续安排，`休`（朱红）/ `班`（灰蓝）胶囊标签 + 名称 + 日期区间；超过 3 条时右上角提示「共 N 条」 |
| 最近节气卡片 | 下一个节气名称、倒计时（`还有 N 天` / `今天`）、日期（上游未提供交节时刻时只显示日期） |
| 后续节气 | 再往后 3 个节气及日期；超过 3 个时右上角提示「共 N 个」 |
| 下一个节日 | 最近一个节日名称 + 日期 + 倒计时；非法定节日追加「非假日」 |
| 底部 | 数据覆盖范围，如「数据覆盖至 2027 年」（较淡的灰，与上一行区分） |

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
- **交节时刻**取自 `DESCRIPTION` 里的「香港时间 HH:MM」——**上游订阅目前不含该字段**（实测 0 处），
  所以卡片上只显示日期；不是正则写错，是数据源没给
- **农历**：内嵌 1900–2100 年查表数据**本地计算**，不依赖数据源；超出该区间时顶栏只显示年份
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
`E:\code\GitHub\xiaotang-daozai\target\almanac-verification\plugin\`（作者 **小唐**）。
本仓库与该目录保持逐字节一致（sha256 相同），但**内容已含本地修改**，不再是原始版本。
源目录未附带 LICENSE 文件。

本地修改（2026-12-15）：

- 顶栏增加年份与农历（内嵌 1900–2100 查表数据；数据源自香港天文台，压缩表格式参考 jjonline/calendar.js）
- 「班」徽章由绿色改为中性灰蓝，「休」保持朱红；徽章由方角改为胶囊形
- 放假与补班、后续节气在超量时显示「共 N 条 / 共 N 个」提示
- 节日行改为「下一个节日 · 日期 · 还有 N 天」，非法定节日标注「非假日」
- 底部状态行调淡，文案去重为「数据覆盖至 N 年」
- 节气卡片装饰圆环提高不透明度；节气胶囊底色加深；当天放假 / 补班时顶栏加徽章

---

## 鼠标电量 `luqw.mouse-battery`

只显示鼠标电量的岛仔插件。状态页一行 + 常驻位单层胶囊。

### 设置项

| 设置 | 类型 | 默认 | 作用范围 |
|---|---|---|---|
| 岛上显示方式 | `choice`（分段控件） | 进度条 + 数字 | 只影响**岛上常驻胶囊**；功能页始终是「进度条 + 数字」 |

| 选项 | 胶囊内容 | 声明宽度 / 未充电实测 / 充电实测 |
|---|---|---|
| 进度条 + 数字 | 图标 + 50px 进度条 + 百分比；充电时条与数字之间加闪电 | 104 / 104 / 104 |
| 仅数字 | 图标 + 百分比；充电时数字**后**加闪电 | 58 / 48 / 57.2 |
| 仅进度条 | 图标 + 进度条；充电时条后加闪电 | 78 / 70 / 77.4 |

- 数值以**字符串**形式放在 `input.settings['island-display']`。宿主会保证给出合法值（没存过就给 `default`），
  插件侧仍然兜底：任何不是 `number` / `bar` 的值都按 `both` 处理，旧缓存里没这个键也不会出错。
- 数字一律**右对齐**在固定 x 上，所以胶囊宽度不会随「7% / 76% / 100%」跳动；
  充电时闪电会使胶囊变宽（仅数字 / 仅进度条两种模式），拔掉就缩回去。
- 进度条宽 50（不是 54）：数字右对齐在 102，而实测微软雅黑 9.5px 粗体的「100%」宽 26.4px，
  左边缘落在 75.6；条缩短后闪电右边缘在 73.4，**充电到 100% 时数字不会压到闪电**（1.0.0 会压 1.8px）。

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

### 开机自启（把 bridge 做成常驻）

`start_bridge.bat` 是"双击启动一次"的设计：它用 `start ""` 拉起一个脱离的 Python 进程后自己就退出了（先试 pythonw，失败则回退 python）。想让它开机自动跑，得借助 **任务计划程序** 或 **服务包装器**。

#### 先搞清楚三件事

1. **`.bat` 不能直接注册成 Windows 服务**。服务进程必须自己向服务控制管理器（SCM）报告状态，`cmd.exe` 不会做这件事，
   所以 `sc create ... binPath= "cmd /c xxx.bat"` 这类写法启动时会报 **错误 1053（服务没有及时响应启动或控制请求）**，不要用。
   要做成"真正的服务"，得用 NSSM 这类包装器（见方案 C）。
2. **"登录时启动" ≠ "开机启动"**。前者在你登录桌面后才跑（在你的用户会话里，弹窗可见）；后者在登录前就跑
   （Session 0，没有桌面，**弹窗看不见**）。日常台式机用前者就够。
3. **bridge 出致命错误时会弹窗并阻塞**。`acer_mc329_bridge.py` 的 `_fatal()` 先写 `bridge.log`，再调
   `MessageBoxW` 弹窗（缺 hidapi、端口被占用等）。在 Session 0 里这个对话框**看不见且永不返回**，
   进程会卡死，表现为"任务显示在运行，但端口没起来"。这是方案 B / C 的主要风险。

#### 准备 1：确认解释器绝对路径

任务计划需要**绝对路径**。先找出哪个 Python 能 `import hid`：

```powershell
python -c "import sys, hid; print(sys.executable)"
```

**直接用 `python.exe`，不要用 `pythonw.exe`**：bridge 启动后第一件事就是调 `FreeConsole()`，
用 `python.exe` 同样不会留黑窗口（实测日志 `console: before=… after=0 detached=True`）。
本机可用：`D:\Python\Python313\python.exe`。

> ⚠️ **本机 `pythonw.exe` 启动被拒**：CreateProcess 返回 Win32 错误 **786**（「管理员对该程序没有访问权限」），
> `D:\Python\Python313` 和海星自带的两个 Python 都一样，疑似终端安全软件拦截 GUI 子系统程序。
> 用 pythonw 建任务会直接失败（`LastTaskResult = 2147943186`，事件 203 指向 pythonw.exe），改用 `python.exe` 即可。

> ⚠️ 如果解析出来的是 `D:\haixing\resources\app\vendor\python\`（海星客户端自带的 Python），
> 建议改用独立安装的 Python 并单独 `pip install hidapi`——客户端升级或卸载会让这个路径失效，自启任务会跟着挂。

#### 准备 2：停掉正在跑的实例

桥接是**单实例**的：17359 端口上已有服务时，新实例会记「已有实例在运行，本次退出」。配置自启前先停掉手动启动的那份：

```powershell
# 先看有哪些
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*acer_mc329_bridge*' } |
  Select-Object ProcessId, CommandLine

# 确认无误后停掉（等价于双击 bridge/stop_bridge.bat）
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*acer_mc329_bridge*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
```

#### 方案 A：任务计划程序 · 登录时启动（推荐）

跑在你的用户会话里，弹窗可见，不会踩 Session 0 的坑。

**图形界面**

1. `Win+R` → `taskschd.msc` → 右侧「创建任务…」（**不是**「创建基本任务」）
2. **常规**：名称填 `DaozaiMouseBatteryBridge`；选「只在用户登录时运行」；勾选「以最高权限运行」
3. **触发器** → 新建 → 开始任务选「登录时」→ 确定
4. **操作** → 新建 → 操作「启动程序」
   - 程序或脚本：`D:\Python\Python313\python.exe`
   - 添加参数：`"E:\code\daozai-plugins\services\mouse-battery-bridge\bridge\acer_mc329_bridge.py"`（含引号）
   - 起始于：`E:\code\daozai-plugins\services\mouse-battery-bridge\bridge`
5. **条件**：取消勾选「只有在计算机使用交流电源时才启动」（笔记本必改）
6. **设置**：取消勾选「如果任务运行时间超过以下时间，停止任务」；勾选「如果错过计划开始时间，则尽快启动任务」
7. 确定 → 任务列表里右键「运行」验证

**PowerShell 一键创建**（管理员 PowerShell）

```powershell
$bridge = "E:\code\daozai-plugins\services\mouse-battery-bridge\bridge"
$py     = "D:\Python\Python313\python.exe"
$task   = "DaozaiMouseBatteryBridge"

$action    = New-ScheduledTaskAction -Execute $py -Argument "`"$bridge\acer_mc329_bridge.py`"" -WorkingDirectory $bridge
$trigger   = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Highest
$settings  = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) `
    -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)

Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings `
    -Description "鼠标电量桥接（岛仔插件 luqw.mouse-battery）"
```

> `-ExecutionTimeLimit ([TimeSpan]::Zero)` 表示**不限时长**。不设的话任务有默认运行时长上限（通常 3 天），
> 到点系统会把 bridge 杀掉，表现为"用了几天后插件突然显示桥接服务未启动"。

**如果一定要跑 `start_bridge.bat` 而不是直接指向解释器**

把上面的 `$action` 换成：

```powershell
$action = New-ScheduledTaskAction -Execute "cmd.exe" -Argument "/c `"$bridge\start_bridge.bat`"" -WorkingDirectory $bridge
```

两个已知问题，所以更推荐直接指向解释器（`python.exe` + 脚本路径）：

- bat 内部用 `start ""` 把解释器拉成**脱离的子进程**，任务本身约 5–9 秒后（两次 `ping` + `curl` 自检）就显示"已完成"，
  之后任务状态不再反映 bridge 是否存活，出问题不好排查。
- bat 的失败分支里有 `pause`（找不到带 hidapi 的解释器 / 自检失败时会等按键）。计划任务里没人按键，**任务会一直挂着**。

#### 方案 B：任务计划程序 · 开机启动（登录前就绪）

和方案 A 只差触发器和运行账户：

```powershell
$trigger   = New-ScheduledTaskTrigger -AtStartup -RandomDelay (New-TimeSpan -Seconds 30)
$principal = New-ScheduledTaskPrincipal -UserId "SYSTEM" -LogonType ServiceAccount -RunLevel Highest
```

- 30 秒随机延迟是让 USB 接收器先完成枚举（bridge 找不到设备时不会退出，只会在 `/status` 里报错，所以延迟不是硬性要求，但能少一次无效轮询）
- SYSTEM 账户需要对 bridge 目录有**写权限**（要写 `bridge.log`）。本地磁盘一般没问题；如果仓库放在 `C:\Program Files` 这类目录要先授权
- **风险**：SYSTEM 跑在 Session 0，bridge 出致命错误时的 `MessageBoxW` 看不见且不返回 → 进程卡死。
  上线前先确认 hidapi 装好、17359 没被占用

#### 方案 C：NSSM 注册成真正的 Windows 服务

1. 下载 NSSM：<https://nssm.cc/download>。稳定版是 **2.24**（2014-08-31）；
   官方页面注明 **Windows 10 Creators Update 及更新系统建议用预发布版 2.24-101-g897c7ad**，否则服务可能启动失败
2. 解压，管理员 PowerShell 执行（路径按实际改）：

```powershell
$nssm = "C:\nssm\nssm-2.24-101-g897c7ad\win64\nssm.exe"
$bridge = "E:\code\daozai-plugins\services\mouse-battery-bridge\bridge"

& $nssm install DaozaiMouseBatteryBridge "D:\Python\Python313\python.exe" "$bridge\acer_mc329_bridge.py"
& $nssm set DaozaiMouseBatteryBridge AppDirectory $bridge
& $nssm set DaozaiMouseBatteryBridge Start SERVICE_AUTO_START
& $nssm set DaozaiMouseBatteryBridge AppExit Default Restart
& $nssm start DaozaiMouseBatteryBridge
```

也可以 `& $nssm install DaozaiMouseBatteryBridge`（不带参数）打开图形界面，在 Application 页填 Path / Arguments / Startup directory。

卸载：

```powershell
& $nssm stop DaozaiMouseBatteryBridge
& $nssm remove DaozaiMouseBatteryBridge confirm
```

装好后在 `services.msc` 里就能像普通服务一样启停。**注意它同样跑在 Session 0**，方案 B 的弹窗风险一样存在。

#### 验证

```powershell
# 1. 端口有没有起来
curl http://127.0.0.1:17359/status

# 2. 任务状态（方案 A / B）
Get-ScheduledTask -TaskName DaozaiMouseBatteryBridge | Select-Object TaskName, State
Get-ScheduledTaskInfo -TaskName DaozaiMouseBatteryBridge | Select-Object LastRunTime, LastTaskResult   # LastTaskResult = 0 即成功

# 3. 日志（bridge 自己写的）
Get-Content "E:\code\daozai-plugins\services\mouse-battery-bridge\bridge\bridge.log" -Tail 20
```

#### 停用 / 卸载（方案 A / B）

```powershell
Stop-ScheduledTask      -TaskName DaozaiMouseBatteryBridge                    # 停本次运行
Disable-ScheduledTask   -TaskName DaozaiMouseBatteryBridge                    # 保留配置但不再自启
Unregister-ScheduledTask -TaskName DaozaiMouseBatteryBridge -Confirm:$false   # 彻底删除
```

#### 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 任务失败，`LastTaskResult` = `2147943186`，事件 203 指向 `pythonw.exe` | pythonw 启动被拒（Win32 错误 786） | 动作里的解释器改成 `python.exe` |
| 任务显示"正在运行"，插件却仍提示「桥接服务未启动」 | 进程卡在 Session 0 的 `MessageBoxW`，或端口没绑上 | 看 `bridge.log` 有没有 `FATAL`；改用方案 A |
| 开机后没自动起来 | 触发器是「登录时」 | 登录后才会启动；要登录前就绪请用方案 B / C |
| 新实例一启动就退出 | 17359 上已有实例（旧的手动实例） | 先停掉旧的，见「准备 2」 |
| 报错误 1053 / 服务启动失败 | 用了 `sc create` 指向 `.bat` | `.bat` 不能直接当服务，改用方案 A 或 C |
| `bridge.log` 根本没写出来 | 运行账户对 bridge 目录无写权限 | 授权目录，或把运行账户改回当前用户 |
| 跑几天后插件突然显示「桥接服务未启动」 | 任务被默认运行时长上限杀掉 | `-ExecutionTimeLimit ([TimeSpan]::Zero)` |
| 鼠标休眠后显示「旧 77」并转灰 | 正常行为，接收器休眠不回包 | 动一下鼠标即可恢复 |

> 想彻底消除 Session 0 的弹窗风险，可以给 bridge 加一个 `--no-dialog` 开关（致命错误只写日志、不弹窗）。
> 当前代码**没有**这个开关，需要的话可以加。

---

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
| 常驻画布高度**必须正好 22**（宿主判 `height != 22` 即报错） | 22（单行垂直居中，**不能再改成 11**） |
| 常驻画布宽度 1–156 | 104 / 58 / 78（随显示方式） |
| 常驻画布最多 60 个节点 | 3–6 |
| 声明了 `settings` 就必须同时声明 `settings` 能力，否则清单无效 | 是 |
| `choice` 需 2–6 项、value 唯一、`default` 必须是选项之一 | 3 项，default `both` |
| `fit_width` 须为布尔 | `true` |
| 画布最多 1500 个节点 / 嵌套 8 层 | 远低于上限 |
| 文字节点必须有 `at` 和 `size`，颜色只能在 `fill`/`color` 里定义一次 | 是 |
| 路径只支持 M L H V Q C Z，坐标 -2000~2000 | 是 |
| 状态页布局 1–10 个组件 | 1 |

`fit_width: true` 时宿主不是直接用声明宽度，而是**实测**：取所有节点右边缘的最大值 + 4，
再以声明宽度为上限。所以声明宽度必须不小于内容最右边缘，否则多出来的部分会被裁掉；
声明得偏大则无害，宿主会自动收缩。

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
| `luqw.almanac` | 源目录未附 LICENSE | 作者 **小唐**；本仓库含本地修改（见「来源」一节），版权归原作者 |
| `luqw.mouse-battery` | [MIT](plugins/luqw.mouse-battery/LICENSE) | Copyright (c) 2026 **小卢**；`main.js` 衍生自 Renly1994 的 `mchose.g98v3-battery`（2025） |
| `services/mouse-battery-bridge/` | 未单独附 LICENSE | 取自同一工程 `D:\HaixingData\luqw\mouse-battery\`，作者 **小卢**；本仓库仅作拷贝归档 |

第三方数据：万年历订阅数据来自 [ChinaCalendar · YangH9](https://yangh9.github.io/ChinaCalendar/calendar_1.ics)，版权归其作者所有，本仓库不收录任何日历数据。
