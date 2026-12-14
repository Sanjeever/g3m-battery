# Building and releasing G3M Battery

English · [简体中文](DEPLOYMENT.zh-CN.md)

G3M Battery targets Windows amd64 and arm64. The executable runs without an installer, administrator privileges or HECATE Connect.

## Local build

Use Go 1.25 or a compatible version, Node.js 24 and pnpm on Windows. Run these commands from the repository root.

```text
pnpm install:frontend
pnpm verify
pnpm build
```

The default output is `g3m-battery.exe` in the repository root. Use `pnpm build output.exe` to choose a different path. Release builds set `CGO_ENABLED=0` and target `GOARCH=amd64` and `GOARCH=arm64` separately. Complete the [acceptance checks](TESTING.md) before publishing.

The executable embeds the frontend and needs no Node.js installation or local service at runtime. The desktop window requires Microsoft WebView2 Runtime. Its profile is stored in `%LOCALAPPDATA%\G3M Battery\WebView2`. History remains in `%LOCALAPPDATA%\G3M Battery\history.json`.

## Release process

1. Set `cmd/g3m-battery/VERSION` to the target version, for example `1.5.0`.
2. Commit the change using an English Conventional Commit message.
3. Create an annotated tag prefixed with `v`. The version must match `VERSION` exactly.
4. Push `main` and the tag when ready to publish.

```text
git tag -a v1.5.0 -m "Release v1.5.0"
git push origin main v1.5.0
```

Pushing a tag matching `v*.*.*` triggers the GitHub Actions release workflow. It builds and publishes the following assets in a GitHub Release.

```text
g3m-battery-windows-amd64.exe
g3m-battery-windows-arm64.exe
```

CI checks formatting, whitespace, lint, frontend tests and build, Go tests, go vet and both target architectures. The release workflow also verifies that the tag matches the embedded version. The executable reads its version from `cmd/g3m-battery/VERSION` at build time.
