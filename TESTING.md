# Testing G3M Battery

English · [简体中文](TESTING.zh-CN.md)

## Automated checks

Run the Windows-specific tests on a Windows workstation or runner. From the repository root, run the following commands.

```text
pnpm install:frontend
pnpm verify
git diff --check
```

| Command | Purpose |
| --- | --- |
| `pnpm dev` | Build the frontend and run the Windows tray app |
| `pnpm dev:frontend` | Start Vite. A standalone browser has no Wails device bindings. |
| `pnpm fmt` / `pnpm fmt:check` | Format files or check formatting with Oxfmt and gofmt |
| `pnpm typecheck` | Check TypeScript types |
| `pnpm lint` | Run Oxlint, build the frontend and run go vet |
| `pnpm test` | Run frontend tests, build the frontend and run Go tests |
| `pnpm verify` | Run formatting, lint, tests and the frontend build in CI order |

Before running `pnpm test:go` separately, run `pnpm build:frontend` so Go can embed `frontend/dist`.

Go tests cover protocol parsing, state mapping, language selection, history storage, incident handling, session boundaries and estimates. Frontend tests mock the Wails bridge to check range switches, out-of-order requests, window controls, failed language changes, event navigation, retries and gaps in chart data. Verify the HID device and the native Windows tray separately.

## Windows acceptance checks

- Check the battery level, wired connection, charging and full states over USB. Check the battery and connection through the 2.4G receiver.
- Connect both devices. Confirm wired priority and fallback to the receiver if the wired read fails.
- Disconnect, reconnect and recover from a read failure. Confirm that repeated polls do not duplicate incidents.
- Check that a low-battery notification appears once below 20% when the device is neither charging nor full. Recover to 20% or above and check the next low-battery cycle.
- Open battery history. Switch between 24 hours and 7 days. Verify that the chart breaks across missing data.
- Check both the default and minimum window sizes without page scrolling. Filter events, change pages, open a detail dialog and locate the event on the chart.
- In both languages, drag and double-click the title bar, then minimize, maximize, restore and close the window. Check that navigation and toolbar actions do not drag the window.
- Test system, light and dark themes. Restart to check persistence. After changing language, check the window, tray menu, tooltip and subsequent notifications.
- Close the window and verify that monitoring continues. Launch the app again and check that it reuses the existing window. Choose **Quit** from the tray to stop the process.
- Verify charge duration, the 100% to 20% discharge observation and **No estimate** when data is insufficient.
- Restart the app immediately after quitting. Confirm that downtime is excluded from charge and discharge durations and the estimate.
- Move the executable and confirm that a stale startup path is not shown as enabled. Test startup, refresh, history and quit from the tray.
