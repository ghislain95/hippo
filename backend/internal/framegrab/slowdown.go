//go:build !race

package framegrab

// slowdown is how many times SoftStop a request may let the child decode. Nothing in a
// binary that is run.
const slowdown = 1
