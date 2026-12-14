//go:build windows

package main

import (
	"fmt"
	"time"
)

type Transport int

const (
	TransportUnknown Transport = iota
	TransportWired
	TransportReceiver
)

type ChargeState int

const (
	ChargeUnknown ChargeState = iota
	ChargeCharging
	ChargeFull
	ChargeNormal
)

type ErrorKind int

const (
	ErrorNone ErrorKind = iota
	ErrorNoDevice
	ErrorEnumerate
	ErrorRead
	ErrorUnknown
)

type BatteryState struct {
	Percent   int
	RawFlag   byte
	Transport Transport
	Charge    ChargeState
	ErrorKind ErrorKind
	UpdatedAt time.Time
	Error     string
}

func transportForPID(pid uint16) Transport {
	switch pid {
	case targetPIDWired:
		return TransportWired
	case targetPIDReceiver:
		return TransportReceiver
	default:
		return TransportUnknown
	}
}

func decodeChargeState(percent int, flag byte, transport Transport) ChargeState {
	switch flag {
	case 0x02:
		return ChargeCharging
	case 0x01:
		if transport == TransportWired {
			if percent == 100 {
				return ChargeFull
			}
			return ChargeCharging
		}
	case 0x00:
		return ChargeNormal
	}
	return ChargeUnknown
}

func (s BatteryState) transportText() string {
	return tr(s.transportKey())
}
func (s BatteryState) transportKey() string {
	switch s.Transport {
	case TransportWired:
		return "wired"
	case TransportReceiver:
		return "receiver"
	default:
		return "unknownTransport"
	}
}

func (s BatteryState) chargeText() string {
	return tr(s.chargeKey())
}
func (s BatteryState) chargeKey() string {
	switch s.Charge {
	case ChargeCharging:
		return "charging"
	case ChargeFull:
		return "full"
	case ChargeNormal:
		return "normal"
	default:
		return "unknownCharge"
	}
}

func (s BatteryState) tooltip() string {
	if s.Error != "" {
		if s.Percent >= 0 {
			return fmt.Sprintf("G3M Pro · %d%% · %s", s.Percent, errorKindText(s.ErrorKind))
		}
		return "G3M Pro · " + errorKindText(s.ErrorKind)
	}
	return fmt.Sprintf("G3M Pro · %d%% · %s · %s", s.Percent, s.transportText(), s.chargeText())
}

func (s BatteryState) menuLines(remainingText string) []string {
	lines := []string{fmt.Sprintf(tr("version"), applicationVersion())}
	if s.Error != "" {
		if s.Percent >= 0 {
			return append(lines,
				fmt.Sprintf(tr("battery"), s.Percent),
				fmt.Sprintf(tr("connection"), s.transportText()),
				fmt.Sprintf(tr("status"), errorKindText(s.ErrorKind)),
			)
		}
		return append(lines, s.tooltip())
	}
	return append(lines,
		fmt.Sprintf(tr("battery"), s.Percent),
		fmt.Sprintf(tr("connection"), s.transportText()),
		fmt.Sprintf(tr("status"), s.chargeText()),
		fmt.Sprintf(tr("remaining"), remainingText),
	)
}
