# G3M Battery 项目约定

## 项目概览

这是一个使用 Go 编写的 Windows 托盘程序，用于读取漫步者 G3M Pro 鼠标或 2.4G 接收器的 HID 电量状态。项目不依赖 HECATE Connect，不需要管理员权限，当前仅支持 Windows。

核心数据流是：

```text
HID 枚举与读取 → BatteryState → 历史记录/续航计算 → 托盘展示
```

## 代码结构

- `cmd/g3m-battery/hid_windows.go`：枚举 HID、筛选目标设备、发送查询报文并读取响应；
- `cmd/g3m-battery/battery_state_windows.go`：连接方式、充电状态和错误类型；
- `cmd/g3m-battery/history_windows.go`：历史数据结构和采样持久化；
- `cmd/g3m-battery/history_metrics_windows.go`：历史连续性、充电/放电时长和续航估算；
- `cmd/g3m-battery/history_chart_windows.go`：历史采样连续分段；
- `cmd/g3m-battery/history_view_windows.go`：前端展示快照、状态区间和事件；
- `cmd/g3m-battery/app_windows.go`：Wails 绑定、历史窗口生命周期和托盘线程协调；
- `cmd/g3m-battery/timeline_windows.go`：时间区间与充电、采样中断事件；
- `frontend/src`：React、TypeScript、shadcn/ui、Tailwind CSS v4 和 ECharts 界面；
- `cmd/g3m-battery/main_windows.go`：监控循环、状态发布和程序生命周期；
- `cmd/g3m-battery/tray_windows.go`：隐藏窗口、设备通知注册和消息分发；
- `cmd/g3m-battery/tray_menu_windows.go`：托盘右键菜单和菜单动作；
- `cmd/g3m-battery/tray_notification_windows.go`：托盘图标通知和低电量提醒；
- `cmd/g3m-battery/icon_windows.go`：动态托盘图标；
- `cmd/g3m-battery/startup_windows.go`：当前用户开机启动；
- `cmd/g3m-battery/version_windows.go` / `cmd/g3m-battery/VERSION`：嵌入到程序中的版本号；
- `cmd/g3m-battery/logo_windows_*.syso`：不同架构的 Windows 程序图标资源。

## 开发约定

- 保持 Windows 构建约束；新增 Windows API 代码使用 `//go:build windows`；
- 使用 Go `1.25` 或兼容版本，第三方依赖保持最少；
- 使用 Wails v2 承载历史窗口，Node.js 24 和 pnpm 构建前端；
- 标题栏使用 Wails 拖动区域，导航、工具和窗口按钮排除在拖动区域外；
- 前端文案放在 `frontend/src/i18n/locales`，桌面共享文案放在 `cmd/g3m-battery/locales`。中英文键和参数保持一致，状态判断使用代码值；
- 对外文档用英文 `.md` 和简体中文 `.zh-CN.md`，同步更新并保留双向链接。提交信息统一使用英文 Conventional Commits；
- 历史页面必须在窗口内完整展示，不出现横向或纵向滚动条；事件使用分页，详情使用弹窗；
- Wails 使用主线程，托盘窗口创建、消息循环和销毁在同一个锁定的系统线程运行；关闭历史窗口只隐藏，托盘退出统一结束进程；
- HID 协议字段和状态映射必须保持显式，遇到未确认的原始值显示未知，不要静默猜测；
- 状态错误使用 `ErrorKind` 分类，不要在业务逻辑中解析中文错误文本；
- 历史数据保存在 `%LOCALAPPDATA%\G3M Battery\history.json`，历史详情通过应用内窗口展示；
- 历史数据只在当前进程会话内连接采样，进程重启后的首个采样不能跨越未运行时间参与连续计算；
- 历史文件使用临时文件和 Windows 原子替换保存，保存失败时保留 dirty 状态并在后续采样重试；
- 修改历史数据结构时同步更新 `historyDataVersion` 或提供迁移逻辑；
- 续航估算必须明确标记为估算，数据不足时返回“暂无估算”；
- 修改 Go 文件后运行 `gofmt`，并检查 `git diff --check`；
- 保持改动小而集中，不要顺手重构无关代码或修改无关格式。

## 构建和发布

本地构建：

```text
pnpm install:frontend
pnpm verify
pnpm build
```

发布流程：

1. 将 `cmd/g3m-battery/VERSION` 改为目标版本；
2. 使用 Conventional Commits 提交，例如 `chore: bump version to 1.5.0`；
3. 创建带注释的版本标签，例如 `git tag -a v1.5.0 -m "Release v1.5.0"`；
4. 推送 `main` 和对应标签，例如 `git push origin main v1.5.0`。

GitHub Actions 会在推送匹配 `v*.*.*` 的标签后构建 Windows amd64 和 arm64 产物并创建 Release。

日常使用 `pnpm dev`、`pnpm fmt` 和 `pnpm lint`。详细测试约定见 `TESTING.zh-CN.md`，发布约定见 `DEPLOYMENT.zh-CN.md`。

## 验收重点

- 有线和 2.4G 接收器连接时，电量、连接方式和充电状态显示一致；
- 设备断连、读取失败和重新连接不会产生重复历史事件；
- 历史窗口能打开，24 小时和 7 天曲线能正常显示；
- 没有足够连续放电数据时，右键菜单显示“暂无估算”；
- 不要把未运行程序期间的时间跨越计算为充电或放电时长。
