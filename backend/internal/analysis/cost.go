package analysis

// Prices are the standard prices of the analysis model, in US dollars per million tokens
// (config.Prices, ANALYSIS_INPUT_PRICE_USD_PER_MTOK and ANALYSIS_OUTPUT_PRICE_USD_PER_MTOK).
type Prices struct {
	InputPerMTok  float64
	OutputPerMTok float64
}

// Ratios of the price (RG-80, ADR-0021, design D12 of apply-batch-results), checked on
// 2026-11-07 and again on 2026-11-30 at
// https://platform.claude.com/docs/en/about-claude/pricing: the Batch API charges half the
// standard prices, and the cache multipliers stack with that discount; a direct call
// (analyze-and-retry design D11) pays the standard prices, the cache multipliers applying to
// the standard input price.
const (
	batchDiscount     = 0.5
	standardPrice     = 1
	cacheWrite5mRatio = 1.25
	cacheWrite1hRatio = 2
	cacheReadRatio    = 0.1
)

// Prices of a web search (RG-81, web-supplement design D7), checked on 2026-12-22 at
// https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool and at
// https://platform.claude.com/docs/en/about-claude/pricing: 10 $ for 1,000 searches, beside the tokens,
// what a search brings back being input; five times the prices for a prompt of more than 100,000 tokens.
const (
	webSearchPriceUSD   = 0.01
	longPromptTokens    = 100_000
	longPromptSurcharge = 5
)

// BatchCost is the cost in US dollars of the tokens u at the batch price of p: half of the
// input price times input tokens, 1.25 times it per 5-minute cache-write token, 2 times per
// 1-hour one, 0.1 times per cache-read token, plus the output price times output tokens.
func BatchCost(u Usage, p Prices) float64 { return cost(u, p, batchDiscount) }

// CallCost is the cost in US dollars of the tokens u of a direct call at the standard price of
// p: the formula of BatchCost without the batch discount.
func CallCost(u Usage, p Prices) float64 { return cost(u, p, standardPrice) }

// cost is the cost in US dollars of the tokens u at the prices p times ratio.
func cost(u Usage, p Prices, ratio float64) float64 {
	input := float64(u.Input) + cacheWrite5mRatio*float64(u.CacheWrite5m) + cacheWrite1hRatio*float64(u.CacheWrite1h) +
		cacheReadRatio*float64(u.CacheRead)
	return ratio * (input*p.InputPerMTok + float64(u.Output)*p.OutputPerMTok) / 1e6
}

// WebSearchCost is the cost in US dollars of the answer to a web search that used u: its searches, and
// its tokens as CallCost, five times dearer once the input tokens of the whole answer pass 100,000. The
// service may count that threshold turn by turn: the dearer reading is kept.
func WebSearchCost(u Usage, p Prices) float64 {
	tokens := CallCost(u, p)
	if u.Input+u.CacheWrite5m+u.CacheWrite1h+u.CacheRead > longPromptTokens {
		tokens *= longPromptSurcharge
	}
	return float64(u.WebSearches)*webSearchPriceUSD + tokens
}
