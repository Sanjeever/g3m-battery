//go:build windows

package main

import (
	"regexp"
	"slices"
	"testing"
	"time"
)

func TestDesktopMessages(t *testing.T) {
	if len(enMessages) != len(zhMessages) {
		t.Fatal("locale key sets differ")
	}
	format := regexp.MustCompile(`% ?[a-zA-Z%]`)
	for key, en := range enMessages {
		zh := zhMessages[key]
		if zh == "" || en == "" || !slices.Equal(format.FindAllString(en, -1), format.FindAllString(zh, -1)) {
			t.Errorf("inconsistent message %q: %q / %q", key, en, zh)
		}
	}
	english.Store(true)
	defer english.Store(false)
	state := BatteryState{Percent: 52, Transport: TransportReceiver, Charge: ChargeNormal}
	if got := state.tooltip(); got != "G3M Pro · 52% · 2.4G receiver · Not charging" {
		t.Fatal(got)
	}
	if got := state.menuLines(formatHistoryDuration(90 * time.Minute)); got[4] != "Estimated time left: 1 h 30 min" {
		t.Fatal(got)
	}
	state.ErrorKind, state.Error = ErrorRead, "原始诊断"
	if got := state.tooltip(); got != "G3M Pro · 52% · Battery read failed" {
		t.Fatal(got)
	}
	english.Store(false)
	if got := state.tooltip(); got != "G3M Pro · 52% · 读取失败" {
		t.Fatal(got)
	}
}

func TestLanguagePreference(t *testing.T) {
	for _, tc := range []struct {
		tags []string
		want string
	}{
		{[]string{"fr", "zh-Hans-CN", "en"}, "zh-CN"},
		{[]string{"zh_SG"}, "zh-CN"},
		{[]string{"en-GB", "zh-CN"}, "en"},
		{[]string{"zh-Hant-TW", "ja"}, "en"},
		{nil, "en"},
	} {
		if got := resolveLocale(tc.tags); got != tc.want {
			t.Errorf("%v: got %q, want %q", tc.tags, got, tc.want)
		}
	}
	for _, pref := range []string{"en", "zh-CN"} {
		got, err := languageFor(pref)
		if err != nil || got != (Language{pref, pref}) {
			t.Errorf("preference %q: %+v %v", pref, got, err)
		}
	}
	if _, err := languageFor("fr"); err == nil {
		t.Fatal("invalid preference accepted")
	}
}
