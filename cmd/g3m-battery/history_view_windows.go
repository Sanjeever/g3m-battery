//go:build windows

package main

import "time"

type HistoryPoint struct {
	At        int64  `json:"at"`
	Percent   int    `json:"percent"`
	Transport string `json:"transport"`
	Charge    string `json:"charge"`
}

type HistoryBand struct {
	From int64  `json:"from"`
	To   int64  `json:"to"`
	Kind string `json:"kind"`
}

type HistoryEvent struct {
	StartPercent int    `json:"start_percent"`
	EndPercent   int    `json:"end_percent"`
	Kind         string `json:"kind"`
	StartedAt    int64  `json:"started_at"`
	EndedAt      int64  `json:"ended_at"`
	Message      string `json:"message"`
}

type HistoryCurrent struct {
	Percent   int           `json:"percent"`
	Transport string        `json:"transport"`
	Charge    string        `json:"charge"`
	Error     string        `json:"error"`
	Detail    string        `json:"detail"`
	UpdatedAt int64         `json:"updated_at"`
	LastValid *HistoryPoint `json:"last_valid"`
}

type HistoryView struct {
	From            int64            `json:"from"`
	To              int64            `json:"to"`
	Current         HistoryCurrent   `json:"current"`
	Segments        [][]HistoryPoint `json:"segments"`
	Bands           []HistoryBand    `json:"bands"`
	Events          []HistoryEvent   `json:"events"`
	Remaining       string           `json:"remaining"`
	RemainingReason string           `json:"remaining_reason"`
	CurrentCharging string           `json:"current_charging"`
	LastCharging    string           `json:"last_charging"`
	LastDischarge   string           `json:"last_discharge"`
	HistoryError    string           `json:"history_error"`
}

func historyPoint(sample historySample) HistoryPoint {
	state := BatteryState{Transport: sample.Transport, Charge: sample.Charge}
	return HistoryPoint{At: sample.At, Percent: sample.Percent, Transport: state.transportText(), Charge: state.chargeText()}
}

func buildHistoryView(data historyData, state BatteryState, historyError string, hours int, now time.Time) HistoryView {
	metrics := buildHistoryMetrics(data, now)
	view := HistoryView{
		From: now.Add(-time.Duration(hours) * time.Hour).Unix(), To: now.Unix(),
		Current:  HistoryCurrent{Percent: state.Percent, Transport: state.transportText(), Charge: state.chargeText(), Detail: state.Error},
		Segments: make([][]HistoryPoint, 0), Bands: make([]HistoryBand, 0), Events: make([]HistoryEvent, 0),
		Remaining: remainingTextFor(data, state, now), LastCharging: "暂无记录", LastDischarge: "暂无记录", HistoryError: historyError,
	}
	if !state.UpdatedAt.IsZero() {
		view.Current.UpdatedAt = state.UpdatedAt.Unix()
	}
	if state.Error != "" {
		view.Current.Error = errorKindText(state.ErrorKind)
	}
	if metrics.hasLastSample {
		point := historyPoint(metrics.lastSample)
		view.Current.LastValid = &point
	}
	if metrics.hasCurrentCharging && state.Error == "" && state.Charge == ChargeCharging {
		view.CurrentCharging = formatHistoryDuration(metrics.currentCharging)
	}
	if metrics.hasLastCharging {
		view.LastCharging = formatHistoryDuration(metrics.lastCharging)
	}
	if metrics.hasLastDischarge {
		view.LastDischarge = formatHistoryDuration(metrics.lastDischarge)
	}
	if view.Remaining == "暂无估算" {
		view.RemainingReason = historyEstimateHint(data, metrics, now)
	}
	chartData := data
	if state.Error == "" && state.Percent >= 0 && !state.UpdatedAt.IsZero() {
		point := historySample{At: state.UpdatedAt.Unix(), Percent: state.Percent, Transport: state.Transport, Charge: state.Charge}
		if len(data.Samples) == 0 || point.At > data.Samples[len(data.Samples)-1].At {
			chartData.Samples = append(append([]historySample(nil), data.Samples...), point)
		}
	}
	for _, samples := range historyChartSegments(chartData, view.From, view.To) {
		segment := make([]HistoryPoint, 0, len(samples))
		for _, sample := range samples {
			segment = append(segment, historyPoint(sample))
		}
		view.Segments = append(view.Segments, segment)
	}
	addBand := func(from, to int64, kind string) {
		from, to = max(from, view.From), min(to, view.To)
		if to > from {
			view.Bands = append(view.Bands, HistoryBand{From: from, To: to, Kind: kind})
		}
	}
	for index := 1; index < len(chartData.Samples); index++ {
		before, after := chartData.Samples[index-1], chartData.Samples[index]
		if !historySamplesContinuous(chartData, before, after) {
			addBand(before.At, after.At, "gap")
		} else if before.Charge == ChargeCharging {
			addBand(before.At, after.At, "charging")
		}
	}
	if len(chartData.Samples) == 0 {
		addBand(view.From, view.To, "gap")
	} else {
		addBand(view.From, chartData.Samples[0].At, "gap")
		addBand(chartData.Samples[len(chartData.Samples)-1].At, view.To, "gap")
	}
	for index := len(data.Incidents) - 1; index >= 0; index-- {
		incident := data.Incidents[index]
		end := incident.EndedAt
		if end == 0 {
			end = view.To
		}
		if incident.StartedAt > view.To || end < view.From {
			continue
		}
		view.Events = append(view.Events, HistoryEvent{Kind: errorKindText(incident.Kind), StartedAt: incident.StartedAt, EndedAt: incident.EndedAt, Message: incident.Message})
		addBand(incident.StartedAt, end, "incident")
	}
	return view
}

func historyEstimateHint(data historyData, metrics historyMetrics, now time.Time) string {
	if metrics.hasActiveIncident {
		return "当前存在读取异常，暂不估算"
	}
	if len(data.Samples) < 2 {
		return "需要至少两次连续有效采样"
	}
	last := data.Samples[len(data.Samples)-1]
	if data.sessionStartedAt != 0 && last.At < data.sessionStartedAt {
		return "等待本次启动后的有效采样"
	}
	if last.Charge != ChargeNormal {
		return "充电或状态变化时不估算"
	}
	if now.Unix()-last.At > int64(historyMaxSampleGap/time.Second) {
		return "最近采样已超过 10 分钟"
	}
	return "需要连续 30 分钟且下降至少 2%"
}
