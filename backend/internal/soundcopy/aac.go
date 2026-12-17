package soundcopy

import "encoding/binary"

// aac is all that is kept of the description of a sound: numbers of closed lists, so that nothing
// else of it can pass (design D1).
type aac struct {
	objectType uint32 // 2 (LC), 5 (HE) or 29 (HE v2)
	rate       uint32 // index in aacRates
	channels   uint32 // 1 to 7
	extension  uint32 // index in aacRates of the rate rebuilt from types 5 and 29
}

const (
	aacLC         = 2
	aacHE         = 5
	aacHEv2       = 29
	packetSamples = 1024 // at aacRates[rate], whatever the type
)

var aacRates = [...]uint32{96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350}

func (a aac) hertz() uint32 { return aacRates[a.rate] }

const (
	soundEntryHeader = 28 // of an mp4a entry, before its boxes
	audioStream      = 0x40
)

// aacOf reads the one description of stsd.
func aacOf(stsd []byte) (aac, error) {
	codec := refusal(ReasonCodec)
	if len(stsd) < 8 {
		return aac{}, refusal(ReasonDamaged)
	}
	var entries [][]byte
	var kind string
	if err := eachBox(stsd[8:], func(k string, body []byte) error {
		kind, entries = k, append(entries, body)
		return nil
	}); err != nil {
		return aac{}, err
	}
	if at32(stsd, 1) != 1 || len(entries) != 1 || kind != "mp4a" || len(entries[0]) < soundEntryHeader {
		return aac{}, codec
	}
	boxes, err := boxesOf(entries[0][soundEntryHeader:], "esds")
	if err != nil {
		return aac{}, err
	}
	esds := boxes["esds"]
	if len(esds) < 4 {
		return aac{}, codec
	}
	stream, ok := descriptorOf(esds[4:], 3)
	if !ok || len(stream) < 3 || stream[2]&0xE0 != 0 { // no optional field before the next descriptor
		return aac{}, codec
	}
	decoder, ok := descriptorOf(stream[3:], 4)
	if !ok || len(decoder) < 13 || decoder[0] != audioStream {
		return aac{}, codec
	}
	config, ok := descriptorOf(decoder[13:], 5)
	if !ok {
		return aac{}, codec
	}
	return configOf(config)
}

// descriptorOf returns the body of the descriptor that b starts with, when it has this tag.
func descriptorOf(b []byte, tag byte) ([]byte, bool) {
	if len(b) == 0 || b[0] != tag {
		return nil, false
	}
	length := 0
	for i := 1; i <= 4 && i < len(b); i++ { // 7 bits a byte, 4 bytes at most
		length = length<<7 | int(b[i]&0x7F)
		if b[i]&0x80 == 0 {
			body := b[i+1:]
			if length > len(body) {
				return nil, false
			}
			return body[:length], true
		}
	}
	return nil, false
}

// configOf reads an AAC configuration. What may follow it is not read.
func configOf(b []byte) (aac, error) {
	var padded [4]byte
	read := copy(padded[:], b) * 8
	word, used := binary.BigEndian.Uint32(padded[:]), 0
	next := func(width int) uint32 {
		value := word << used >> (32 - width)
		used += width
		return value
	}
	a := aac{objectType: next(5), rate: next(4), channels: next(4)}
	core := a.objectType
	if a.objectType == aacHE || a.objectType == aacHEv2 {
		a.extension, core = next(4), next(5)
	}
	// 1 024 samples a packet, and no dependency nor extension of the core.
	plain := next(3) == 0
	if core != aacLC || !plain || used > read || a.channels < 1 || a.channels > 7 ||
		int(a.rate) >= len(aacRates) || int(a.extension) >= len(aacRates) {
		return aac{}, refusal(ReasonCodec)
	}
	return a, nil
}

// config writes the configuration that configOf reads.
func (a aac) config() []byte {
	if a.objectType == aacLC {
		return be16(aacLC<<11 | a.rate<<7 | a.channels<<3)
	}
	return binary.BigEndian.AppendUint32(nil, a.objectType<<27|a.rate<<23|a.channels<<19|a.extension<<15|aacLC<<10)
}
