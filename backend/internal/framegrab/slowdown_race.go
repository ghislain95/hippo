//go:build race

package framegrab

// slowdown is how many times SoftStop a request may let the child decode. Under the race
// detector, so in tests only, a decoding is many times slower, more so on a loaded machine.
const slowdown = 20
