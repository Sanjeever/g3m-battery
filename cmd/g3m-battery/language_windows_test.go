//go:build windows

package main

import "testing"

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
