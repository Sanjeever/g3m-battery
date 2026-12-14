//go:build windows

package main

import (
	_ "embed"
	"encoding/json"
)

//go:embed locales/en.json
var enJSON []byte

//go:embed locales/zh-CN.json
var zhJSON []byte

func catalog(data []byte) map[string]string {
	var values map[string]string
	if err := json.Unmarshal(data, &values); err != nil {
		panic(err)
	}
	return values
}

var enMessages, zhMessages = catalog(enJSON), catalog(zhJSON)

func tr(key string) string {
	messages := zhMessages
	if english.Load() {
		messages = enMessages
	}
	value, ok := messages[key]
	if !ok {
		panic("missing translation: " + key)
	}
	return value
}
