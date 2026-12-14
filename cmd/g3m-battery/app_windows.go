//go:build windows

package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"runtime"
	"sync"
	"time"

	"github.com/wailsapp/wails/v2/pkg/options"
	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
	language    Language
	ctx         context.Context
	logger      *log.Logger
	webviewPath string
	ready       chan struct{}
	refresh     chan struct{}
	stop        chan struct{}
	monitorDone chan struct{}
	trayDone    chan struct{}
	tray        *trayApp
	history     *historyStore
	mu          sync.Mutex
	current     BatteryState
	historyErr  error
	trayErr     error
	visible     bool
	quitting    bool
}

func newApp() *App {
	cache, err := os.UserCacheDir()
	if err != nil {
		log.Fatal(err)
	}
	language, err := readLanguage()
	if err != nil {
		log.Printf("Cannot read language preference: %v", err)
		language = Language{"auto", "en"}
	}
	english.Store(language.Locale == "en")
	return &App{
		language:    language,
		logger:      log.New(os.Stderr, "g3m-battery: ", log.LstdFlags),
		webviewPath: filepath.Join(cache, "G3M Battery", "WebView2"),
		ready:       make(chan struct{}), refresh: make(chan struct{}, 1), stop: make(chan struct{}),
		current: BatteryState{Percent: -1},
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	defer close(a.ready)
	a.history, a.historyErr = newHistoryStore()
	if a.historyErr != nil {
		a.logger.Printf("初始化历史记录失败: %v", a.historyErr)
	}
	type trayResult struct {
		tray *trayApp
		err  error
	}
	started := make(chan trayResult)
	a.trayDone = make(chan struct{})
	go func() {
		runtime.LockOSThread()
		defer runtime.UnlockOSThread()
		defer close(a.trayDone)
		tray, err := newTray(a.logger, a.RefreshBattery, func() { go a.showWindow() }, func(state BatteryState) string {
			if a.history == nil {
				return tr("noEstimate")
			}
			return a.history.remainingText(state)
		})
		if err == nil {
			tray.onQuit = func() { go a.quit() }
		}
		started <- trayResult{tray, err}
		if err == nil {
			tray.run(nil)
			go a.quit()
		}
	}()
	result := <-started
	a.tray, a.trayErr = result.tray, result.err
	if result.err != nil {
		a.logger.Printf("初始化托盘失败: %v", result.err)
		return
	}
	a.tray.setHistoryError(a.historyErr)
	a.monitorDone = make(chan struct{})
	go monitorLoop(a.stop, a.refresh, a.publish, a.logger, a.monitorDone)
}

func (a *App) domReady(context.Context) {
	<-a.ready
	a.mu.Lock()
	failed := a.trayErr != nil || a.historyErr != nil
	a.mu.Unlock()
	if failed {
		a.showWindow()
	}
}

func (a *App) publish(state BatteryState) {
	a.mu.Lock()
	a.current = state
	if a.history != nil {
		a.historyErr = a.history.record(state)
	}
	err, visible := a.historyErr, a.visible
	a.mu.Unlock()
	if err != nil {
		a.logger.Printf("记录电量历史失败: %v", err)
	}
	a.tray.setHistoryError(err)
	a.tray.setState(state)
	if visible {
		wailsruntime.EventsEmit(a.ctx, "history:changed")
	}
}

func (a *App) GetHistory(hours int) (HistoryView, error) {
	<-a.ready
	if hours != 24 && hours != 168 {
		return HistoryView{}, fmt.Errorf(tr("invalidRange"), hours)
	}
	if a.trayErr != nil {
		return HistoryView{}, a.trayErr
	}
	a.mu.Lock()
	state, historyErr := a.current, errorText(a.historyErr)
	var data historyData
	if a.history != nil {
		data = a.history.snapshot()
	}
	a.mu.Unlock()
	return buildHistoryView(data, state, historyErr, hours, time.Now()), nil
}

func (a *App) RefreshBattery() {
	select {
	case a.refresh <- struct{}{}:
	default:
	}
}

func (a *App) activate(options.SecondInstanceData) { a.showWindow() }

func (a *App) showWindow() {
	<-a.ready
	a.mu.Lock()
	a.visible = true
	a.mu.Unlock()
	wailsruntime.WindowUnminimise(a.ctx)
	wailsruntime.WindowShow(a.ctx)
	wailsruntime.EventsEmit(a.ctx, "history:visibility", true)
}

func (a *App) beforeClose(ctx context.Context) bool {
	a.mu.Lock()
	hide := !a.quitting && a.trayErr == nil
	a.visible = false
	a.mu.Unlock()
	if hide {
		wailsruntime.EventsEmit(ctx, "history:visibility", false)
		wailsruntime.WindowHide(ctx)
	}
	return hide
}

func (a *App) quit() {
	<-a.ready
	a.mu.Lock()
	if a.quitting {
		a.mu.Unlock()
		return
	}
	a.quitting = true
	a.mu.Unlock()
	wailsruntime.Quit(a.ctx)
}

func (a *App) shutdown(context.Context) {
	close(a.stop)
	if a.monitorDone != nil {
		<-a.monitorDone
	}
	if a.tray != nil {
		postMessageW.Call(uintptr(a.tray.hwnd), wmTrayStop, 0, 0)
	}
	<-a.trayDone
}
