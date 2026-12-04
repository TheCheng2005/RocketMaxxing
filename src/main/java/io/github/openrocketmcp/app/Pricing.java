package io.github.openrocketmcp.app;

import java.util.Map;

/**
 * What a request to the Claude API costs, from its tokens (USD per million tokens, Anthropic's published prices for the
 * Claude API; a 5-minute cache write is 1.25x the input price). Models not listed (a fallback the API chose) are not
 * priced: the cost shows as unknown rather than guessed.
 */
final class Pricing {
	private Pricing() {
	}

	/** Input, 5-minute cache write, cache read, output. */
	record Rate(double input, double cacheWrite, double cacheRead, double output) {
	}

	static final Map<String, Rate> RATES = Map.of(
			"claude-opus-5-5", new Rate(4, 5, 0.20, 20),
			"claude-sonnet-5-5", new Rate(2, 2.5, 0.10, 10),
			"claude-haiku-5-5", new Rate(0.10, 0.125, 0.01, 0.50),
			"claude-opus-5", new Rate(5, 6.25, 0.50, 25),
			"claude-opus-4-8", new Rate(5, 6.25, 0.50, 25),
			"claude-opus-4-7", new Rate(5, 6.25, 0.50, 25),
			"claude-sonnet-5", new Rate(2, 2.5, 0.20, 10));

	/** Claude Haiku 5.5 over 100,000 prompt tokens (cache reads and writes included) costs five times as much. */
	static final Rate HAIKU_LONG = new Rate(0.50, 0.625, 0.05, 2.50);

	/** The cost of one request in USD, or null for a model without a listed price. */
	static Double cost(String model, long input, long output, long cacheRead, long cacheWrite) {
		Rate r = RATES.get(model);
		if (r == null) {
			return null;
		}
		if (model.equals("claude-haiku-5-5") && input + cacheRead + cacheWrite > 100_000) {
			r = HAIKU_LONG;
		}
		return (input * r.input() + cacheWrite * r.cacheWrite() + cacheRead * r.cacheRead() + output * r.output()) / 1e6;
	}
}
