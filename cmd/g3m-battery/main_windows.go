//go:build windows

package main

import (
	"log"
	"time"

	"g3m-battery/frontend"
	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

const pollInterval = 5 * time.Second

func main() {
	app := newApp()
	if err := wails.Run(&options.App{
		Title: windowTitle(), Width: 1000, Height: 720, MinWidth: 760, MinHeight: 560,
		Frameless:          true,
		StartHidden:        true,
		AssetServer:        &assetserver.Options{Assets: frontend.Assets},
		Windows:            &windows.Options{Theme: windows.SystemDefault, WebviewUserDataPath: app.webviewPath},
		SingleInstanceLock: &options.SingleInstanceLock{UniqueId: "G3MBatteryTray", OnSecondInstanceLaunch: app.activate},
		OnStartup:          app.startup, OnDomReady: app.domReady, OnBeforeClose: app.beforeClose, OnShutdown: app.shutdown,
		Bind: []interface{}{app},
	}); err != nil {
		app.logger.Fatal(err)
	}
}

func monitorLoop(stop <-chan struct{}, refresh <-chan struct{}, publish func(BatteryState), logger *log.Logger, done chan<- struct{}) {
	defer close(done)
	ticker := time.NewTicker(pollInterval)
	defer ticker.Stop()

	pollAndPublish(publish, logger)
	for {
		select {
		case <-ticker.C:
			pollAndPublish(publish, logger)
		case <-refresh:
			pollAndPublish(publish, logger)
		case <-stop:
			return
		}
	}
}

func pollAndPublish(publish func(BatteryState), logger *log.Logger) {
	state := BatteryState{Percent: -1, UpdatedAt: time.Now()}

	candidates, err := enumerateCandidates()
	if err != nil {
		state.ErrorKind = ErrorEnumerate
		state.Error = err.Error()
		publish(state)
		return
	}
	if len(candidates) == 0 {
		state.ErrorKind = ErrorNoDevice
		state.Error = tr("noDevice")
		publish(state)
		return
	}

	var lastErr error
	for _, candidate := range candidates {
		percent, flag, err := readBattery(candidate.Path)
		if err != nil {
			lastErr = err
			continue
		}

		transport := transportForPID(candidate.ProductID)
		state = BatteryState{
			Percent: percent, RawFlag: flag, Transport: transport,
			Charge:    decodeChargeState(percent, flag, transport),
			ErrorKind: ErrorNone, UpdatedAt: time.Now(),
		}
		publish(state)
		return
	}

	if lastErr != nil {
		state.ErrorKind = ErrorRead
		state.Error = tr("readError") + ": " + lastErr.Error()
	} else {
		state.ErrorKind = ErrorRead
		state.Error = tr("readError")
	}
	publish(state)
}
