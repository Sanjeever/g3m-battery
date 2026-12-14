//go:build windows

package main

import (
	"fmt"
	"strings"
	"sync/atomic"

	wailsruntime "github.com/wailsapp/wails/v2/pkg/runtime"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

const preferencesKey = `Software\G3M Battery`

type Language struct {
	Preference string `json:"preference"`
	Locale     string `json:"locale"`
}

var english atomic.Bool

func resolveLocale(tags []string) string {
	for _, tag := range tags {
		tag = strings.ToLower(strings.ReplaceAll(tag, "_", "-"))
		switch {
		case tag == "zh", tag == "zh-cn", tag == "zh-sg", tag == "zh-hans", strings.HasPrefix(tag, "zh-hans-"):
			return "zh-CN"
		case tag == "en", strings.HasPrefix(tag, "en-"):
			return "en"
		}
	}
	return "en"
}

func languageFor(pref string) (Language, error) {
	switch pref {
	case "auto":
		tags, err := windows.GetUserPreferredUILanguages(windows.MUI_LANGUAGE_NAME)
		if err != nil {
			return Language{}, err
		}
		return Language{pref, resolveLocale(tags)}, nil
	case "en", "zh-CN":
		return Language{pref, pref}, nil
	default:
		return Language{}, fmt.Errorf("unsupported language %q", pref)
	}
}

func readLanguage() (Language, error) {
	key, err := registry.OpenKey(registry.CURRENT_USER, preferencesKey, registry.QUERY_VALUE)
	if err == registry.ErrNotExist {
		return languageFor("auto")
	}
	if err != nil {
		return Language{}, err
	}
	defer key.Close()
	pref, _, err := key.GetStringValue("Language")
	if err == registry.ErrNotExist {
		return languageFor("auto")
	}
	if err != nil {
		return Language{}, err
	}
	return languageFor(pref)
}

func windowTitle() string {
	if english.Load() {
		return "G3M Pro Battery History"
	}
	return "G3M Pro 电量历史"
}

func (a *App) GetLanguage() Language {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.language
}

func (a *App) SetLanguage(pref string) (Language, error) {
	<-a.ready
	next, err := languageFor(pref)
	if err != nil {
		return Language{}, err
	}
	key, _, err := registry.CreateKey(registry.CURRENT_USER, preferencesKey, registry.SET_VALUE)
	if err != nil {
		return Language{}, err
	}
	defer key.Close()
	a.mu.Lock()
	defer a.mu.Unlock()
	if err = key.SetStringValue("Language", pref); err != nil {
		return Language{}, err
	}
	a.language = next
	english.Store(next.Locale == "en")
	wailsruntime.WindowSetTitle(a.ctx, windowTitle())
	if a.tray != nil {
		postMessageW.Call(uintptr(a.tray.hwnd), wmTrayUpdate, 0, 0)
	}
	return next, nil
}
