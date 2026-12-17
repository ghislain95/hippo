package soundcopy

import "encoding/binary"

// packetTables are the tables of a track that say how many packets it has and where they are.
type packetTables struct {
	count   uint64
	size    uint64 // of every packet, when sizes is nil
	sizes   []byte // uint32 each
	offsets []byte // of the chunks, uint32 each, uint64 when wide
	wide    bool
	runs    []byte // first chunk, packets in a chunk, description: uint32 each
	times   []byte // packets, time of each: uint32 each
}

const (
	runWidth  = 12
	timeWidth = 8
)

func at32(b []byte, i int) uint64 { return uint64(binary.BigEndian.Uint32(b[4*i:])) }

// packetTablesOf reads the tables of stbl, and refuses them unless they all count the same packets.
func packetTablesOf(stbl map[string][]byte) (packetTables, error) {
	var t packetTables
	var err error
	sizes := stbl["stsz"]
	if len(sizes) < 12 {
		return t, refusal(ReasonDamaged)
	}
	t.size, t.count = at32(sizes, 1), at32(sizes, 2)
	if t.size == 0 {
		if t.sizes, err = entriesOf(sizes, 8, 4); err != nil {
			return t, err
		}
	}
	narrow, hasNarrow := stbl["stco"]
	wide, hasWide := stbl["co64"]
	switch {
	case hasNarrow == hasWide:
		return t, refusal(ReasonDamaged)
	case hasWide:
		t.wide = true
		t.offsets, err = entriesOf(wide, 4, 8)
	default:
		t.offsets, err = entriesOf(narrow, 4, 4)
	}
	if err != nil {
		return t, err
	}
	if t.runs, err = entriesOf(stbl["stsc"], 4, runWidth); err != nil {
		return t, err
	}
	if t.times, err = entriesOf(stbl["stts"], 4, timeWidth); err != nil {
		return t, err
	}
	if timed, _ := t.timed(); timed != t.count {
		return t, refusal(ReasonDamaged)
	}
	return t, t.checkRuns()
}

func (t packetTables) chunks() int {
	if t.wide {
		return len(t.offsets) / 8
	}
	return len(t.offsets) / 4
}

func (t packetTables) offset(chunk int) uint64 {
	if t.wide {
		return binary.BigEndian.Uint64(t.offsets[8*chunk:])
	}
	return at32(t.offsets, chunk)
}

func (t packetTables) sizeOf(packet uint64) uint64 {
	if t.sizes == nil {
		return t.size
	}
	return uint64(binary.BigEndian.Uint32(t.sizes[4*packet:]))
}

// timed returns how many packets the table of times has and how long they last, at the timescale
// of the track. The time has no sense, and may have overflowed, when the packets are not counted
// and bounded first.
func (t packetTables) timed() (packets, time uint64) {
	for i := 0; i < len(t.times)/4; i += 2 {
		packets += at32(t.times, i)
		time += at32(t.times, i) * at32(t.times, i+1)
	}
	return packets, time
}

// checkRuns refuses runs that do not start at the first chunk, do not follow each other, or do
// not give as many packets as there are sizes. No sum overflows: a table holds less than 2^20
// chunks and runs, of less than 2^32 packets each.
func (t packetTables) checkRuns() error {
	chunks, packets := uint64(t.chunks()), uint64(0) //nolint:gosec // a length
	runs := len(t.runs) / runWidth
	if runs == 0 && chunks > 0 {
		return refusal(ReasonDamaged)
	}
	for i := range runs {
		first, end := at32(t.runs, 3*i), chunks+1
		if i+1 < runs {
			end = at32(t.runs, 3*(i+1))
		}
		if (i == 0 && first != 1) || first >= end || end > chunks+1 {
			return refusal(ReasonDamaged)
		}
		packets += (end - first) * at32(t.runs, 3*i+1)
	}
	if packets != t.count {
		return refusal(ReasonDamaged)
	}
	return nil
}

// eachChunk gives the place of each chunk, its first packet and its number of packets.
func (t packetTables) eachChunk(visit func(offset, first, packets uint64) error) error {
	run, first := 0, uint64(0)
	for chunk := range t.chunks() {
		if 3*(run+1) < len(t.runs)/4 && at32(t.runs, 3*(run+1)) == uint64(chunk)+1 {
			run++
		}
		packets := at32(t.runs, 3*run+1)
		if err := visit(t.offset(chunk), first, packets); err != nil {
			return err
		}
		first += packets
	}
	return nil
}

// length is the number of bytes of packets packets from first. It cannot overflow: either each
// size is in the table, or both factors are below 2^32.
func (t packetTables) length(first, packets uint64) uint64 {
	if t.sizes == nil {
		return packets * t.size
	}
	length := uint64(0)
	for packet := first; packet < first+packets; packet++ {
		length += t.sizeOf(packet)
	}
	return length
}
