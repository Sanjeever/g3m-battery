# G3M Battery

English · [简体中文](README.zh-CN.md)

G3M Battery shows the battery level, connection and charging state of an Edifier HECATE G3M Pro mouse in the Windows system tray. It reads the mouse or its 2.4G receiver over HID. It runs as a standard user without HECATE Connect or a vendor driver.

## Using the app

Run the executable for your Windows architecture. The first reading appears in the tray. The app checks the battery every five seconds and responds to HID arrival and removal notifications. Right-click the icon to see the version, status and estimated time left, refresh the reading, open **View battery history**, change **Start with Windows** or **Quit**.

- A green icon means at least 50%, yellow means 20–49%, and red means below 20%. A lightning bolt indicates charging. A gray outline with a cross indicates an unavailable reading. Hover over the icon for the status.
- A reading below 20% triggers one notification unless the device is charging or fully charged. Charging, reaching full charge or returning to at least 20% resets the alert.
- Drag an empty part of the title bar to move the window. Double-click to maximize or restore it. Closing the window keeps the tray and monitoring active. Launching the app again opens the existing window.
- The language and appearance controls default to **System**. You can choose English or Simplified Chinese, and a light or dark theme. The app uses English if no supported Windows UI language matches. Saving the language updates the window, tray and future notifications. Recorded diagnostics retain their original text.

## Battery history

**Overview** shows the latest reading, estimated time left, last recorded charging duration and most recent continuous discharge from 100% to 20%. Hover or focus the information icons to check the estimate requirements and discharge definition.

Choose **24 hours** or **7 days**. Hover over the chart or use the arrow keys to inspect readings. The line breaks across gaps. The time bar distinguishes discharging, charging, missing data and device errors. Fully charged and unknown states appear under **Other states**. An error interval is counted once, even when readings are also missing.

**Device events** lists charging sessions that ended, recording gaps, disconnections, enumeration failures and read errors. Filter and page through the list. Open a row for details and choose **Show on chart** to locate the interval.

### How estimates work

The app uses up to six hours of recent continuous discharge on the same connection. It needs at least 30 minutes of readings and a drop of at least two percentage points. A restart, a connection change, a device error or a gap longer than ten minutes interrupts the calculation. Charging or insufficient data yields **No estimate**.

```text
discharge rate = (earlier percentage − current percentage) / elapsed hours
estimated hours left = current percentage / discharge rate
```

The reading is an estimate. Whole-percentage measurements, usage, lighting and connection changes affect accuracy.

### Local data and startup

| Location | Contents |
| --- | --- |
| `%LOCALAPPDATA%\G3M Battery\history.json` | Eight days of samples and incidents. Changes are recorded immediately and unchanged readings at five-minute intervals. |
| `%LOCALAPPDATA%\G3M Battery\WebView2` | WebView2 profile, including the appearance preference |
| `HKEY_CURRENT_USER\Software\G3M Battery` | The `Language` value stores `auto`, `en` or `zh-CN`. |
| `HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run` | Optional `G3MBattery` entry containing the quoted absolute executable path |

**Start with Windows** is off by default. Enabling it starts the app at sign-in for the current user. After moving the executable, enable the option again to save the new path. The app cannot recover readings for time when it was closed.

## Device protocol

Windows SetupAPI enumerates present HID interfaces. The app checks the device attributes and report capabilities. It tries wired devices first and proceeds to the next candidate if a read fails.

| Field | Required value |
| --- | --- |
| Vendor ID | `0x320F` |
| Product ID | `0x706B` wired or `0x706E` receiver |
| Usage page | `0xFF1C` |
| Usage | `0x0092` |
| Input and output report lengths | At least 64 bytes each |

The app opens the selected path with `CreateFileW`, sends a 64-byte report starting with `04 20 00 1A 06` followed by zeros using `WriteFile`, then waits for a `ReadFile` response. It checks the response length and the following zero-based fields.

| Offset | Meaning |
| --- | --- |
| `0`, `1`, `3` | Expected header bytes `04`, `20`, `1A` respectively |
| `7` | Reject a block marked `FF`. |
| `8` | Battery percentage, from 0 to 100 |
| `9` | Charge flag, interpreted below |

| Flag | Connection and level | Display |
| --- | --- | --- |
| `0x00` | Any | Not charging |
| `0x02` | Any | Charging |
| `0x01` | Wired, below 100% | Charging |
| `0x01` | Wired, 100% | Fully charged |
| Other combinations | Including `0x01` on a receiver | Unknown status |

These mappings reflect observations of this model. Other devices and firmware may report different values. The app queries status without changing mouse settings, charging or connection mode.

```mermaid
flowchart TD
    A[Launch, timer, manual refresh or HID change] --> B[Enumerate HID collections]
    B --> C{Matching candidate?}
    C -- Yes --> D[Try wired first, then receiver]
    C -- No --> E[Device unavailable]
    D --> F[Send report and read response]
    F --> G{Valid response?}
    G -- Yes --> H[Decode percentage, transport and charge]
    G -- More candidates --> D
    G -- No candidates left --> I[Read failed]
    H --> J[Publish BatteryState]
    E --> J
    I --> J
    J --> K[Update tray icon, tooltip and menu]
    J --> L[Record history and update visible window]
```

## Source layout

Go files below are in `cmd/g3m-battery`.

| Files | Responsibility |
| --- | --- |
| `hid_windows.go`, `battery_state_windows.go` | Device discovery, reports and state mapping |
| `history_windows.go`, `history_metrics_windows.go` | Storage, continuity, durations and estimates |
| `history_chart_windows.go`, `history_view_windows.go`, `timeline_windows.go` | Chart segments, snapshots, time intervals and events |
| `main_windows.go`, `app_windows.go` | Polling, Wails bindings and window lifecycle |
| `tray*_windows.go`, `icon_windows.go`, `startup_windows.go` | Windows messages, tray controls, notifications, icons and startup |
| `language_windows.go`, `messages_windows.go`, `locales/` | Language preference and shared desktop translations |
| `version_windows.go`, `VERSION`, `logo_windows_*.syso` | Embedded version and architecture-specific icon resources |
| `frontend/src` at the repository root | React, shadcn/ui, Tailwind CSS, i18next and ECharts |

## Build

On Windows with Go 1.25 or a compatible version, Node.js 24 and pnpm, run the following from the repository root.

```text
pnpm install:frontend
pnpm build
```

The resulting `g3m-battery.exe` embeds the frontend and requires Microsoft WebView2 Runtime. It runs without Node.js or a local server. Use `pnpm dev` to start the desktop app during development and `pnpm verify` before committing.

See [Testing](TESTING.md) and [Build and release](DEPLOYMENT.md) for the verification steps, Windows amd64 and arm64 artifacts, and tag-based GitHub Actions release process.
