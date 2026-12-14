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
	Remaining       *int64           `json:"remaining"`
	RemainingReason string           `json:"remaining_reason"`
	CurrentCharging *int64           `json:"current_charging"`
	LastCharging    *int64           `json:"last_charging"`
	LastDischarge   *int64           `json:"last_discharge"`
	HistoryError    string           `json:"history_error"`
}

func historyPoint(sample historySample) HistoryPoint {
	state := BatteryState{Transport: sample.Transport, Charge: sample.Charge}
	return HistoryPoint{At: sample.At, Percent: sample.Percent, Transport: state.transportKey(), Charge: state.chargeKey()}
}

func seconds(d time.Duration) *int64 {
	value := int64(d / time.Second)
	return &value
}

func buildHistoryView(data historyData, state BatteryState, historyError string, hours int, now time.Time) HistoryView {
	metrics := buildHistoryMetrics(data, now)
	view := HistoryView{
		From: now.Add(-time.Duration(hours) * time.Hour).Unix(), To: now.Unix(),
		Current:  HistoryCurrent{Percent: state.Percent, Transport: state.transportKey(), Charge: state.chargeKey(), Detail: state.Error},
		Segments: make([][]HistoryPoint, 0), Bands: make([]HistoryBand, 0), Events: make([]HistoryEvent, 0),
		HistoryError: historyError,
	}
	if !state.UpdatedAt.IsZero() {
		view.Current.UpdatedAt = state.UpdatedAt.Unix()
	}
	if state.Error != "" {
		view.Current.Error = errorKey(state.ErrorKind)
	}
	if metrics.hasLastSample {
		point := historyPoint(metrics.lastSample)
		view.Current.LastValid = &point
	}
	if metrics.hasCurrentCharging && state.Error == "" && state.Charge == ChargeCharging {
		view.CurrentCharging = seconds(metrics.currentCharging)
	}
	if metrics.hasLastCharging {
		view.LastCharging = seconds(metrics.lastCharging)
	}
	if metrics.hasLastDischarge {
		view.LastDischarge = seconds(metrics.lastDischarge)
	}
	if remaining, ok := remainingFor(data, state, now); ok {
		view.Remaining = seconds(remaining)
	} else {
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
	view.timeline(chartData)
	return view
}

func historyEstimateHint(data historyData, metrics historyMetrics, now time.Time) string {
	if metrics.hasActiveIncident {
		return "reasonIncident"
	}
	if len(data.Samples) < 2 {
		return "reasonSamples"
	}
	last := data.Samples[len(data.Samples)-1]
	if data.sessionStartedAt != 0 && last.At < data.sessionStartedAt {
		return "reasonSession"
	}
	if last.Charge != ChargeNormal {
		return "reasonState"
	}
	if now.Unix()-last.At > int64(historyMaxSampleGap/time.Second) {
		return "reasonStale"
	}
	return "reasonDrop"
}
