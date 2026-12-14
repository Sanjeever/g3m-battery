//go:build windows

package main

import (
	"cmp"
	"slices"
)

// 时间条覆盖整个视窗。异常优先于无记录，只有连续采样之间才计入充放电。
func (v *HistoryView) timeline(data historyData) {
	add := func(start, end int64, kind string) {
		start, end = max(start, v.From), min(end, v.To)
		if start >= end {
			return
		}
		if n := len(v.Bands); n > 0 && v.Bands[n-1].To == start && v.Bands[n-1].Kind == kind {
			v.Bands[n-1].To = end
			return
		}
		v.Bands = append(v.Bands, HistoryBand{From: start, To: end, Kind: kind})
	}
	event := func(e HistoryEvent) {
		if e.StartedAt <= v.To && (e.EndedAt == 0 || e.EndedAt > v.From) {
			v.Events = append(v.Events, e)
		}
	}
	for _, incident := range data.Incidents {
		event(HistoryEvent{Kind: errorKey(incident.Kind), StartedAt: incident.StartedAt, EndedAt: incident.EndedAt, Message: incident.Message})
	}
	incidents := data.Incidents
	gap := func(start, end int64, interior bool) {
		cursor := start
		for len(incidents) > 0 && incidents[0].StartedAt < end {
			i := incidents[0]
			stop := i.EndedAt
			if stop == 0 {
				stop = v.To
			}
			if stop > cursor {
				add(cursor, i.StartedAt, "gap")
				add(max(cursor, i.StartedAt), min(stop, end), "incident")
				cursor = stop
			}
			if stop > end {
				break
			}
			incidents = incidents[1:]
		}
		add(cursor, end, "gap")
		if interior && cursor == start && end > start {
			event(HistoryEvent{Kind: "interruption", StartedAt: start, EndedAt: end})
		}
	}
	if len(data.Samples) == 0 {
		gap(v.From, v.To, false)
		slices.Reverse(v.Events)
		return
	}
	gap(v.From, data.Samples[0].At, false)
	var charging *historySample
	for i := 1; i < len(data.Samples); i++ {
		a, b := data.Samples[i-1], data.Samples[i]
		if !historySamplesContinuous(data, a, b) {
			charging = nil
			gap(a.At, b.At, true)
			continue
		}
		switch a.Charge {
		case ChargeCharging:
			add(a.At, b.At, "charge")
			if charging == nil {
				charging = &data.Samples[i-1]
			}
			if b.Charge == ChargeFull || b.Charge == ChargeNormal {
				kind := "chargeEnd"
				if b.Charge == ChargeFull {
					kind = "completed"
				}
				event(HistoryEvent{Kind: kind, StartedAt: charging.At, EndedAt: b.At, StartPercent: charging.Percent, EndPercent: b.Percent})
			}
			if b.Charge != ChargeCharging {
				charging = nil
			}
		case ChargeNormal:
			add(a.At, b.At, "active")
		default:
			add(a.At, b.At, "other")
		}
	}
	gap(data.Samples[len(data.Samples)-1].At, v.To, false)
	slices.SortStableFunc(v.Events, func(a, b HistoryEvent) int { return cmp.Compare(b.StartedAt, a.StartedAt) })
}
