//go:build windows

package main

import (
	"slices"
	"testing"
)

func TestTimelinePartitionsHistory(t *testing.T) {
	data := historyData{Samples: []historySample{
		testHistorySample(100, 40, ChargeCharging), testHistorySample(200, 60, ChargeCharging), testHistorySample(300, 100, ChargeFull),
		testHistorySample(400, 100, ChargeNormal), testHistorySample(500, 98, ChargeNormal), testHistorySample(700, 94, ChargeNormal),
		testHistorySample(1500, 80, ChargeUnknown), testHistorySample(1600, 80, ChargeUnknown),
	}, Incidents: []historyIncident{{Kind: ErrorRead, StartedAt: 520, EndedAt: 600}, {Kind: ErrorNoDevice, StartedAt: 1650}}}
	v := HistoryView{From: 150, To: 1700}
	v.timeline(data)
	want := []HistoryBand{{150, 300, "charge"}, {300, 400, "other"}, {400, 500, "active"}, {500, 520, "gap"}, {520, 600, "incident"}, {600, 1500, "gap"}, {1500, 1600, "other"}, {1600, 1650, "gap"}, {1650, 1700, "incident"}}
	if !slices.Equal(v.Bands, want) {
		t.Fatalf("bands: %+v", v.Bands)
	}
	if len(v.Events) != 4 || v.Events[0].Kind != "disconnected" || v.Events[1].Kind != "interruption" || v.Events[2].Kind != "read" || v.Events[3].Kind != "completed" || v.Events[3].StartPercent != 40 || v.Events[3].StartedAt != 100 {
		t.Fatalf("events: %+v", v.Events)
	}
}

func TestTimelineBreaksAtRestart(t *testing.T) {
	v := HistoryView{From: 100, To: 300}
	v.timeline(historyData{sessionStartedAt: 200, Samples: []historySample{
		testHistorySample(100, 50, ChargeCharging), testHistorySample(200, 100, ChargeFull),
	}})
	if len(v.Events) != 1 || v.Events[0].Kind != "interruption" || !slices.Equal(v.Bands, []HistoryBand{{100, 300, "gap"}}) {
		t.Fatalf("restart produced charging: %+v", v)
	}
}
