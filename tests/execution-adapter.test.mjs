import test from "node:test";
import assert from "node:assert/strict";
import { createExecutionAdapter } from "../scripts/execution-adapter.mjs";

test("execution-adapter: supports OpenAI-compatible free providers with strict identity & zero-price headers", async () => {
  const seen = [];
  const adapter = createExecutionAdapter({
    fetchImpl: async (url, init) => {
      seen.push({ url, headers: init.headers, body: JSON.parse(init.body) });
      return new Response(JSON.stringify({
        id: "resp-1",
        model: "google/gemma-4-31b-it:free",
        choices: [{
          index: 0,
          finish_reason: "tool_calls",
          message: {
            role: "assistant",
            content: null,
            tool_calls: [{ id: "tc_1", type: "function", function: { name: "read_file", arguments: "{\"path\":\"src/app.js\"}" } }],
          },
        }],
        usage: { prompt_tokens: 40, completion_tokens: 15, total_tokens: 55 },
      }), { status: 200, headers: { "content-type": "application/json" } });
    },
  });

  const result = await adapter.invoke({
    route: {
      engine: "free",
      provider: "openrouter",
      modelId: "google/gemma-4-31b-it:free",
      modelFamily: "gemma",
      baseUrl: "https://openrouter.ai/api/v1",
      apiFormat: "openai_chat",
      billingMode: "free-zero-charge",
      apiKeyRequired: true,
    },
    apiKey: "or-secret-key",
    messages: [{ role: "user", content: "Read src/app.js" }],
    tools: [{ type: "function", function: { name: "read_file", parameters: { type: "object", properties: {} } } }],
    maxTokens: 1024,
  });

  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.equal(seen[0].headers.Authorization, "Bearer or-secret-key");
  assert.deepEqual(seen[0].body.provider, { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0 } });
  assert.equal(result.observedModel, "google/gemma-4-31b-it:free");
  assert.equal(result.toolCalls.length, 1);
  assert.equal(result.toolCalls[0].name, "read_file");
  assert.equal(result.usage.totalTokens, 55);
  assert.match(result.rawRequestSha256, /^[a-f0-9]{64}$/);
  assert.match(result.rawResponseSha256, /^[a-f0-9]{64}$/);
});

test("execution-adapter: blocks silent model substitution and non-free OpenRouter on free route", async () => {
  const adapter = createExecutionAdapter({
    fetchImpl: async () => new Response(JSON.stringify({
      id: "resp-bad",
      model: "openai/gpt-4o",
      choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "hi" } }],
      usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
    }), { status: 200 }),
  });

  await assert.rejects(() => adapter.invoke({
    route: {
      engine: "free",
      provider: "openrouter",
      modelId: "openai/gpt-4o",
      modelFamily: "gpt",
      baseUrl: "https://openrouter.ai/api/v1",
      apiFormat: "openai_chat",
      billingMode: "free-zero-charge",
      apiKeyRequired: true,
    },
    apiKey: "k",
    messages: [{ role: "user", content: "hi" }],
  }), /:free/);

  await assert.rejects(() => adapter.invoke({
    route: {
      engine: "free",
      provider: "groq",
      modelId: "openai/gpt-oss-120b",
      modelFamily: "gpt-oss",
      baseUrl: "https://api.groq.com/openai/v1",
      apiFormat: "openai_chat",
      billingMode: "free-zero-charge",
      apiKeyRequired: true,
    },
    apiKey: "k",
    messages: [{ role: "user", content: "hi" }],
  }), /model identity mismatch/i);
});

test("execution-adapter: supports Anthropic Messages format and user-selected CLI engines", async () => {
  const adapter = createExecutionAdapter({
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://api.anthropic.com/v1/messages");
      const body = JSON.parse(init.body);
      assert.equal(body.system, "Be concise.");
      return new Response(JSON.stringify({
        id: "msg_1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-5",
        stop_reason: "end_turn",
        content: [{ type: "text", text: "Verified." }],
        usage: { input_tokens: 20, output_tokens: 5 },
      }), { status: 200 });
    },
    cliRunner: async ({ engine, model, prompt }) => ({
      text: `CLI(${engine}:${model}): ${prompt}`,
      observedModel: model,
      usage: { inputTokens: 10, outputTokens: 10, totalTokens: 20, cost: 0 },
      providerRequestId: "cli-1",
    }),
  });

  const ant = await adapter.invoke({
    route: {
      engine: "anthropic",
      provider: "anthropic",
      modelId: "claude-sonnet-4-5",
      modelFamily: "claude",
      baseUrl: "https://api.anthropic.com/v1",
      apiFormat: "anthropic_messages",
      billingMode: "user-authorized-api",
      apiKeyRequired: true,
    },
    apiKey: "ant-key",
    messages: [
      { role: "system", content: "Be concise." },
      { role: "user", content: "Check" },
    ],
  });
  assert.equal(ant.text, "Verified.");
  assert.equal(ant.usage.totalTokens, 25);

  const cli = await adapter.invoke({
    route: {
      engine: "codex",
      provider: "codex",
      modelId: "codex-default",
      modelFamily: "codex",
      apiFormat: "cli",
      billingMode: "user-subscription",
      apiKeyRequired: false,
    },
    messages: [{ role: "user", content: "Run check" }],
  });
  assert.match(cli.text, /CLI\(codex:codex-default\)/);
  assert.equal(cli.billingMode, "user-subscription");
});
