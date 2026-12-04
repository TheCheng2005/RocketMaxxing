package io.github.openrocketmcp.app;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.google.gson.JsonArray;
import com.google.gson.JsonElement;
import com.google.gson.JsonObject;
import com.google.gson.JsonParser;
import com.sun.net.httpserver.HttpServer;

import io.github.openrocketmcp.Main;
import io.github.openrocketmcp.mcp.McpServer;
import io.github.openrocketmcp.standards.Standards;
import io.github.openrocketmcp.tools.Context;

/** The assistant's loop against a stand-in for the Messages API: a tool call, its result, then the answer. */
class AssistantTest {
	HttpServer api;
	final List<JsonObject> requests = new ArrayList<>();
	final List<String> betas = new ArrayList<>();

	@AfterEach
	void stopApi() {
		if (api != null) {
			api.stop(0);
		}
		System.clearProperty("rocketmaxxing.anthropicBaseUrl");
	}

	void startApi(List<String> replies) throws IOException {
		api = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		api.createContext("/v1/messages", ex -> {
			JsonObject body = JsonParser.parseString(new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8)).getAsJsonObject();
			String reply;
			synchronized (requests) {
				requests.add(body);
				betas.add(String.valueOf(ex.getRequestHeaders().getFirst("anthropic-beta")));
				reply = replies.get(Math.min(requests.size() - 1, replies.size() - 1));
			}
			boolean stream = body.has("stream") && body.get("stream").getAsBoolean();
			byte[] out = (stream ? sse(reply) : reply).getBytes(StandardCharsets.UTF_8);
			ex.getResponseHeaders().add("Content-Type", stream ? "text/event-stream" : "application/json");
			ex.sendResponseHeaders(200, out.length);
			ex.getResponseBody().write(out);
			ex.close();
		});
		api.start();
		System.setProperty("rocketmaxxing.anthropicBaseUrl", "http://127.0.0.1:" + api.getAddress().getPort());
	}

	/** A whole message as the API streams it: start, each block (text in two pieces, tool input as JSON), delta, stop. */
	static String sse(String message) {
		JsonObject m = JsonParser.parseString(message).getAsJsonObject();
		JsonArray content = m.getAsJsonArray("content");
		JsonObject start = m.deepCopy();
		start.add("content", new JsonArray());
		start.add("stop_reason", com.google.gson.JsonNull.INSTANCE);
		// As the API does: the prompt's counts at the start, the output count (cumulative) at the end.
		JsonObject startUsage = m.getAsJsonObject("usage").deepCopy();
		startUsage.addProperty("output_tokens", 1);
		start.add("usage", startUsage);
		JsonObject endUsage = new JsonObject();
		endUsage.add("output_tokens", m.getAsJsonObject("usage").get("output_tokens"));
		StringBuilder b = new StringBuilder();
		java.util.function.BiConsumer<String, String> ev = (type, data) -> b.append("event: ").append(type).append("\ndata: ").append(data).append("\n\n");
		ev.accept("message_start", "{\"type\":\"message_start\",\"message\":" + start + "}");
		for (int i = 0; i < content.size(); i++) {
			JsonObject c = content.get(i).getAsJsonObject();
			if (c.get("type").getAsString().equals("text")) {
				String t = c.get("text").getAsString();
				ev.accept("content_block_start", "{\"type\":\"content_block_start\",\"index\":" + i + ",\"content_block\":{\"type\":\"text\",\"text\":\"\"}}");
				for (String piece : new String[] { t.substring(0, t.length() / 2), t.substring(t.length() / 2) }) {
					JsonObject d = new JsonObject();
					d.addProperty("type", "text_delta");
					d.addProperty("text", piece);
					ev.accept("content_block_delta", "{\"type\":\"content_block_delta\",\"index\":" + i + ",\"delta\":" + d + "}");
				}
			} else {
				JsonObject blank = c.deepCopy();
				blank.add("input", new JsonObject());
				ev.accept("content_block_start", "{\"type\":\"content_block_start\",\"index\":" + i + ",\"content_block\":" + blank + "}");
				JsonObject d = new JsonObject();
				d.addProperty("type", "input_json_delta");
				d.addProperty("partial_json", c.get("input").toString());
				ev.accept("content_block_delta", "{\"type\":\"content_block_delta\",\"index\":" + i + ",\"delta\":" + d + "}");
			}
			ev.accept("content_block_stop", "{\"type\":\"content_block_stop\",\"index\":" + i + "}");
		}
		ev.accept("message_delta", "{\"type\":\"message_delta\",\"delta\":{\"stop_reason\":\"" + m.get("stop_reason").getAsString()
				+ "\",\"stop_sequence\":null},\"usage\":" + endUsage + "}");
		ev.accept("message_stop", "{\"type\":\"message_stop\"}");
		return b.toString();
	}

	static String message(String stop, String content) {
		return "{\"id\":\"msg_1\",\"type\":\"message\",\"role\":\"assistant\",\"model\":\"claude-opus-5-5\",\"content\":" + content
				+ ",\"stop_reason\":\"" + stop + "\",\"stop_sequence\":null,\"usage\":{\"input_tokens\":1000,\"output_tokens\":500,\"cache_read_input_tokens\":20000,\"cache_creation_input_tokens\":0}}";
	}

	JsonObject call(McpServer s, String tool, String args) {
		JsonObject r = s.handleLine("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"tools/call\",\"params\":{\"name\":\"" + tool
				+ "\",\"arguments\":" + args + "}}").getAsJsonObject("result");
		String text = r.getAsJsonArray("content").get(0).getAsJsonObject().get("text").getAsString();
		assertFalse(r.get("isError").getAsBoolean(), tool + ": " + text);
		return JsonParser.parseString(text).getAsJsonObject();
	}

	@Test
	void runsToolsAndAnswers(@TempDir Path home) throws Exception {
		Context ctx = new Context(Standards.defaults());
		Path settings = home.resolve("assistant.json");
		McpServer s = Main.build(ctx, x -> AppTools.register(x, ctx, settings), false);
		String d = call(s, "open_design", "{\"example\": \"A simple model rocket\"}").get("designId").getAsString();

		// Off until the team turns it on, and the key never comes back to the page.
		assertFalse(call(s, "app_assistant", "{}").get("enabled").getAsBoolean());
		JsonObject set = call(s, "app_assistant_settings", "{\"enabled\": true, \"key\": \"sk-test\", \"model\": \"claude-sonnet-5-5\"}");
		assertTrue(set.get("hasKey").getAsBoolean());
		assertFalse(set.toString().contains("sk-test"));
		assertTrue(Files.readString(settings).contains("sk-test"), "kept in the settings file");

		startApi(List.of(
				message("tool_use", "[{\"type\":\"text\",\"text\":\"Checking the rules.\"},{\"type\":\"tool_use\",\"id\":\"tu_1\",\"name\":\"design_status\",\"input\":{\"designId\":\"" + d + "\"}}]"),
				message("end_turn", "[{\"type\":\"text\",\"text\":\"It is ready.\"}]")));
		String png = java.util.Base64.getEncoder().encodeToString(new byte[] { (byte) 0x89, 'P', 'N', 'G' });
		call(s, "app_assistant_send", "{\"text\": \"Is it ready?\", \"designId\": \"" + d + "\", \"images\": [{\"mediaType\": \"image/png\", \"data\": \"" + png + "\"}]}");
		JsonObject poll = null;
		for (int i = 0; i < 300; i++) {
			poll = call(s, "app_assistant_poll", "{}");
			if (!poll.get("running").getAsBoolean()) {
				break;
			}
			Thread.sleep(100);
		}
		List<String> kinds = new ArrayList<>();
		for (JsonElement e : poll.getAsJsonArray("events")) {
			kinds.add(e.getAsJsonObject().get("kind").getAsString());
		}
		assertEquals(List.of("you", "claude", "tool", "claude", "usage"), kinds, poll.toString());
		assertTrue(poll.getAsJsonArray("events").get(0).getAsJsonObject().getAsJsonArray("images").get(0).getAsString()
				.startsWith("data:image/png;base64,"), "the picture shows in the conversation");
		// Streamed, and what it used: 2 requests, priced by the model that answered (the stand-in answers as Opus 5.5:
		// $4 in, $0.20 cache read, $20 out per million), as when the API falls back to another model.
		JsonObject usage = poll.getAsJsonArray("events").get(4).getAsJsonObject().getAsJsonObject("usage");
		assertEquals(2, usage.get("requests").getAsInt());
		assertEquals(2000, usage.get("input").getAsLong());
		assertEquals(40000, usage.get("cacheRead").getAsLong());
		assertEquals(2 * (1000 * 4 + 20000 * 0.20 + 500 * 20) / 1e6, usage.get("cost").getAsDouble(), 1e-9);
		assertEquals(21000, usage.get("context").getAsLong(), "the last request's whole prompt");
		assertEquals(usage.get("cost").getAsDouble(), poll.getAsJsonObject("usage").get("cost").getAsDouble(), 1e-12, "the conversation's total");
		JsonObject tool = poll.getAsJsonArray("events").get(2).getAsJsonObject();
		assertTrue(tool.get("ok").getAsBoolean(), tool.toString());
		assertEquals("design_status", tool.get("tool").getAsString());
		assertFalse(tool.get("changed").getAsBoolean(), "a status report changes nothing");

		// The requests: the engine's tools (not the app's), cached; the design in the message; the tool's result sent back.
		assertEquals(2, requests.size());
		JsonObject first = requests.get(0);
		assertEquals("claude-sonnet-5-5", first.get("model").getAsString());
		JsonArray tools = first.getAsJsonArray("tools");
		assertTrue(tools.size() > 50);
		for (JsonElement t : tools) {
			assertFalse(t.getAsJsonObject().get("name").getAsString().startsWith("app_"));
		}
		assertTrue(tools.get(tools.size() - 1).getAsJsonObject().has("cache_control"));
		assertTrue(first.getAsJsonArray("system").get(0).getAsJsonObject().has("cache_control"));
		assertEquals("default", first.get("fallbacks").getAsString());
		assertTrue(betas.get(0).contains("server-side-fallback-2026-07-01"), betas.get(0));
		assertTrue(first.get("stream").getAsBoolean(), "the answer streams");
		JsonArray sent = first.getAsJsonArray("messages").get(0).getAsJsonObject().getAsJsonArray("content");
		assertEquals("image", sent.get(0).getAsJsonObject().get("type").getAsString(), "the picture goes first");
		assertTrue(sent.get(1).toString().contains("designId " + d));
		JsonArray second = requests.get(1).getAsJsonArray("messages");
		assertEquals(3, second.size());
		JsonObject result = second.get(2).getAsJsonObject().getAsJsonArray("content").get(0).getAsJsonObject();
		assertEquals("tool_result", result.get("type").getAsString());
		assertEquals("tu_1", result.get("tool_use_id").getAsString());

		// Pictures the API would refuse are stopped here, in plain words.
		JsonObject bad = s.handleLine("{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"app_assistant_send\","
				+ "\"arguments\":{\"text\":\"x\",\"images\":[{\"mediaType\":\"image/bmp\",\"data\":\"" + png + "\"}]}}}").getAsJsonObject("result");
		assertTrue(bad.get("isError").getAsBoolean());
		assertTrue(bad.toString().contains("PNG, JPEG, GIF or WebP"), bad.toString());

		// A refused request is said plainly; a failed turn leaves the conversation as it was.
		requests.clear();
		api.stop(0);
		startApi(List.of(message("refusal", "[]")));
		call(s, "app_assistant_send", "{\"text\": \"Something else\"}");
		for (int i = 0; i < 300 && call(s, "app_assistant_poll", "{}").get("running").getAsBoolean(); i++) {
			Thread.sleep(100);
		}
		JsonArray all = call(s, "app_assistant_poll", "{\"from\": 5}").getAsJsonArray("events");
		// The refusal is said plainly, then what the refused request used (it is billed like any other).
		assertEquals("error", all.get(all.size() - 2).getAsJsonObject().get("kind").getAsString());
		assertTrue(all.get(all.size() - 2).getAsJsonObject().get("text").getAsString().contains("declined"), all.toString());
		assertEquals("usage", all.get(all.size() - 1).getAsJsonObject().get("kind").getAsString());
		assertEquals(Map.of("reset", true).toString().replace("=", ":").replace("{", "{\"").replace(":", "\":"),
				call(s, "app_assistant_reset", "{}").toString());
	}
}
