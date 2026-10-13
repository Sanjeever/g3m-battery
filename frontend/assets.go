//go:build windows

package frontend

import "embed"

//go:embed all:dist
var Assets embed.FS
