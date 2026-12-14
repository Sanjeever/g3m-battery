//go:build windows

package main

import (
	"testing"
	"time"
)

func TestHistoryViewUsesLiveStateAndSplitsSession(t *testing.T) {
	now := time.Unix(3300, 0)
	data := historyData{sessionStartedAt: 3000, Samples: []historySample{
		testHistorySample(2900, 82, ChargeNormal),
		testHistorySample(3000, 80, ChargeNormal),
	}}
	state := BatteryState{Percent: 80, Transport: TransportWired, Charge: ChargeNormal, UpdatedAt: now}
	view := buildHistoryView(data, state, "", 24, now)
	if view.Current.UpdatedAt != 3300 || view.Current.LastValid.At != 3000 {
		t.Fatalf("live state and persisted sample were mixed: %+v", view.Current)
	}
	if len(view.Segments) != 2 {
		t.Fatalf("session gap was connected: %+v", view.Segments)
	}
	if view.Segments[1][len(view.Segments[1])-1].At != now.Unix() || len(data.Samples) != 2 {
		t.Fatal("live chart point was not appended separately from persisted history")
	}
	if view.Remaining != nil || view.RemainingReason != "reasonDrop" {
		t.Fatalf("unexpected estimate: %+v", view)
	}
}

func TestHistoryViewFiltersOverlappingEventsAndClipsBands(t *testing.T) {
	now := time.Unix(200000, 0)
	from := now.Add(-24 * time.Hour).Unix()
	data := historyData{Incidents: []historyIncident{
		{Kind: ErrorRead, StartedAt: from - 100, EndedAt: from - 1},
		{Kind: ErrorRead, StartedAt: from - 50, EndedAt: from + 50},
		{Kind: ErrorNoDevice, StartedAt: now.Unix() - 20},
	}}
	view := buildHistoryView(data, BatteryState{Percent: -1, ErrorKind: ErrorNoDevice, Error: "未连接", UpdatedAt: now}, "保存失败", 24, now)
	if len(view.Events) != 2 || view.Events[0].Kind != "disconnected" {
		t.Fatalf("unexpected events: %+v", view.Events)
	}
	for _, band := range view.Bands {
		if band.From < from || band.To > now.Unix() {
			t.Fatalf("band exceeds selected range: %+v", band)
		}
	}
	if view.Current.Percent != -1 || view.Current.Error != "disconnected" || view.HistoryError != "保存失败" {
		t.Fatalf("errors were hidden: %+v", view)
	}
}

func TestHistoryViewSharesTrayEstimate(t *testing.T) {
	now := time.Unix(4000, 0)
	data := historyData{Samples: []historySample{
		testHistorySample(2200, 90, ChargeNormal), testHistorySample(2800, 88, ChargeNormal),
		testHistorySample(3400, 86, ChargeNormal), testHistorySample(4000, 84, ChargeNormal),
	}}
	state := BatteryState{Percent: 84, Charge: ChargeNormal, Transport: TransportWired, UpdatedAt: now}
	view := buildHistoryView(data, state, "", 24, now)
	if view.Remaining == nil || *view.Remaining != 7*3600 || remainingTextFor(data, state, now) != "约 7 小时" {
		t.Fatalf("estimate differs from tray: %v", view.Remaining)
	}
	state.Percent = 83
	if got := buildHistoryView(data, state, "", 24, now).Remaining; got != nil {
		t.Fatalf("stale sample produced an estimate: %v", got)
	}
}
