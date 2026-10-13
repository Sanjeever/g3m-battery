//go:build windows

package main

func historyChartSegments(data historyData, start, end int64) [][]historySample {
	segments := make([][]historySample, 0)
	var segment []historySample
	var previous historySample
	hasPrevious := false
	for _, sample := range data.Samples {
		if sample.At < start || sample.At > end {
			continue
		}
		if hasPrevious && !historySamplesContinuous(data, previous, sample) {
			if len(segment) > 0 {
				segments = append(segments, segment)
			}
			segment = nil
		}
		segment = append(segment, sample)
		previous = sample
		hasPrevious = true
	}
	if len(segment) > 0 {
		segments = append(segments, segment)
	}
	return segments
}
