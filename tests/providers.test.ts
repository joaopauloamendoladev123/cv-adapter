import { afterEach, describe, expect, it, vi } from "vitest";
import { extractJson } from "../src/core/llm/json";
import { createProvider } from "../src/core/llm/registry";

const req = { system: "s", user: "u" };
const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe("extractJson", () => {
  it("tolera cercas de código e texto ao redor", () => {
    expect(JSON.parse(extractJson('Aqui está:\n```json\n{"a":1}\n```'))).toEqual({ a: 1 });
    expect(() => extractJson("sem json")).toThrow();
  });
});

describe("registro de provedores", () => {
  it("exige chave e modelo onde necessário", () => {
    expect(() => createProvider({ providerId: "anthropic" })).toThrow(/chave/i);
    expect(() => createProvider({ providerId: "openai", apiKey: "k" })).toThrow(/modelo/i);
    expect(() => createProvider({ providerId: "ollama" })).toThrow(/modelo/i);
    expect(createProvider({ providerId: "anthropic", apiKey: "k" }).id).toBe("anthropic");
  });
});

describe("OpenAI", () => {
  it("envia a chave e lê o JSON da resposta", async () => {
    const fetchMock = vi.fn().mockResolvedValue(ok({ choices: [{ message: { content: '{"cv":{}}' } }] }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await createProvider({ providerId: "openai", apiKey: "sk-x", model: "m" }).complete(req);
    expect(out).toBe('{"cv":{}}');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(init.headers.Authorization).toBe("Bearer sk-x");
    expect(JSON.parse(init.body).response_format).toEqual({ type: "json_object" });
  });
});

describe("Ollama", () => {
  it("chama o servidor local e explica erro de origem", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(ok({ message: { content: '{"cv":{}}' } })));
    const p = createProvider({ providerId: "ollama", model: "m" });
    expect(await p.complete(req)).toBe('{"cv":{}}');
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("forbidden", { status: 403 })));
    await expect(p.complete(req)).rejects.toThrow(/OLLAMA_ORIGINS/);
  });
});

describe("Anthropic", () => {
  it("faz streaming com fallback e devolve o JSON do texto", async () => {
    const events = [
      { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-sonnet-5-5", content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 } } },
      { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } },
      { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: '{"cv":{"ok":true}}' } },
      { type: "content_block_stop", index: 0 },
      { type: "message_delta", delta: { stop_reason: "end_turn", stop_sequence: null }, usage: { output_tokens: 5 } },
      { type: "message_stop" },
    ];
    const sse = events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join("");
    const fetchMock = vi.fn().mockResolvedValue(new Response(sse, { status: 200, headers: { "content-type": "text/event-stream" } }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await createProvider({ providerId: "anthropic", apiKey: "sk-ant-x" }).complete(req);
    expect(JSON.parse(out)).toEqual({ cv: { ok: true } });
    const [, init] = fetchMock.mock.calls[0];
    const body = JSON.parse(init.body);
    expect(body).toMatchObject({ model: "claude-sonnet-5-5", stream: true, fallbacks: "default", output_config: { effort: "medium" } });
    const headers = new Headers(init.headers);
    expect(headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(headers.get("anthropic-dangerous-direct-browser-access")).toBe("true");
  });
});

describe("Anthropic com Haiku", () => {
  it("não envia fallbacks (o Haiku 5.5 não tem recuo no servidor)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("event: error\ndata: {}\n\n", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await createProvider({ providerId: "anthropic", apiKey: "k", model: "claude-haiku-5-5" }).complete(req).catch(() => {});
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.fallbacks).toBeUndefined();
  });
});
