import test from "node:test";
import assert from "node:assert/strict";
import { emptySpec, parseBrief, parseCompleted, parseProjectInput, parseSpec, progress, toMarkdown } from "../lib/spec.ts";
import { sampleProject, templates } from "../lib/sample.ts";
import { buildPrompt, extractSpec, generateSpec } from "../lib/ai.ts";

test("all example briefs pass server validation", () => {
  for (const template of templates) assert.deepEqual(parseBrief(template.brief), template.brief);
});

test("brief validation rejects insufficient input and unsupported platforms", () => {
  assert.throws(() => parseBrief({ ...sampleProject.brief, name: "" }), /name/);
  assert.throws(() => parseBrief({ ...sampleProject.brief, idea: "short" }), /idea/);
  assert.throws(() => parseBrief({ ...sampleProject.brief, platform: "unsupported" }), /platform/);
  assert.throws(() => parseBrief({ ...sampleProject.brief, idea: "x".repeat(3001) }), /idea/);
});

test("valid specifications are normalized and unknown fields are removed", () => {
  assert.deepEqual(parseSpec({ ...sampleProject.spec, extra: "ignore" }), sampleProject.spec);
  assert.equal(parseSpec({ ...emptySpec, summary: " hello " }).summary, "hello");
});

test("malformed model output cannot be persisted", () => {
  assert.throws(() => parseSpec({ summary: "incomplete" }));
  assert.throws(() => parseSpec({ ...sampleProject.spec, requirements: [{ ...sampleProject.spec.requirements[0], priority: "urgent" }] }), /priority/);
  assert.throws(() => parseSpec({ ...emptySpec, audience: Array(41).fill("x") }), /list/);
  assert.throws(() => parseSpec({ ...sampleProject.spec, endpoints: [{ method: "TRACE", path: "/api/", description: "bad" }] }), /method/);
});

test("completion data is validated and deduplicated", () => {
  assert.deepEqual(parseCompleted([2, 1, 1], 3), [1, 2]);
  assert.throws(() => parseCompleted([3], 3), /Invalid completed/);
  assert.throws(() => parseCompleted(["1"], 3), /Invalid completed/);
  assert.throws(() => parseCompleted([-1], 3), /Invalid completed/);
});

test("project patch parses only editable data; owner and model cannot be reassigned", () => {
  const result = parseProjectInput({ ...sampleProject, workspace: "malicious", source: "ai" });
  assert.deepEqual(Object.keys(result), ["brief", "spec", "completedTasks"]);
  assert.equal(result.brief.name, sampleProject.brief.name);
});

test("progress calculation handles completed and empty roadmaps", () => {
  assert.equal(progress(sampleProject), 20);
  assert.equal(progress({ spec: emptySpec, completedTasks: [] }), 0);
});

test("Markdown export contains major sections, endpoint paths and checked tasks", () => {
  const md = toMarkdown(sampleProject);
  for (const title of ["Requirements", "Data model", "API design", "Technology stack", "Implementation roadmap", "Risks and mitigations"]) assert.ok(md.includes("## " + title));
  assert.ok(md.includes("/api/bookings"));
  assert.ok(md.includes("- [x] **Foundation"));
  assert.ok(md.includes("- [ ]"));
});

test("prompt includes user context, constraints, and output instructions", () => {
  const prompt = buildPrompt(sampleProject.brief);
  assert.match(prompt, /Campus Venue Booking/);
  assert.match(prompt, /acceptance criteria/);
  assert.match(prompt, /Do not generate executable code/);
  assert.match(prompt, /Prevent conflicting time slots/);
});

test("valid Gemini model-output step is converted to a validated specification", () => {
  const spec = extractSpec({ status: "completed", steps: [
    { type: "thought", content: [{ type: "text", text: "do not include" }] },
    { type: "model_output", content: [{ type: "text", text: JSON.stringify(sampleProject.spec) }] }
  ] });
  assert.deepEqual(spec, sampleProject.spec);
});

test("incomplete, interrupted and malformed Gemini results fail clearly", () => {
  assert.throws(() => extractSpec({ status: "failed" }), /did not complete/);
  assert.throws(() => extractSpec({ steps: [] }), /did not contain/);
  assert.throws(() => extractSpec({ output_text: "invalid JSON" }));
  assert.throws(() => extractSpec({ output_text: JSON.stringify(emptySpec) }), /incomplete/);
});

test("Gemini adapter sends structured schema, keeps key in a header, and parses response (mock network)", async () => {
  const previous = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "unit-test-only";
  const previousFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/interactions");
      const headers = new Headers(init?.headers);
      assert.equal(headers.get("x-goog-api-key"), "unit-test-only");
      const body = JSON.parse(String(init?.body));
      assert.equal(body.response_format.mime_type, "application/json");
      assert.equal(body.store, false);
      assert.ok(["low", "minimal"].includes(body.generation_config.thinking_level));
      assert.ok(!String(init?.body).includes("unit-test-only"));
      return Response.json({ status: "completed", output_text: JSON.stringify(sampleProject.spec) });
    };
    const result = await generateSpec(sampleProject.brief);
    assert.deepEqual(result.spec, sampleProject.spec);
  } finally {
    globalThis.fetch = previousFetch;
    if (previous === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = previous;
  }
});

test("Gemini adapter falls back once on provider overload and records the successful model", async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.GEMINI_MODEL;
  const oldFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "unit-test-only";
  process.env.GEMINI_MODEL = "gemini-4-hydrogen";
  const models: string[] = [];
  try {
    globalThis.fetch = async (_url, init) => {
      models.push(JSON.parse(String(init?.body)).model);
      return models.length === 1
        ? new Response(null, { status: 503 })
        : Response.json({ status: "completed", output_text: JSON.stringify(sampleProject.spec) });
    };
    const result = await generateSpec(sampleProject.brief);
    assert.deepEqual(models, ["gemini-4-hydrogen", "gemini-3.1-flash-lite"]);
    assert.equal(result.model, "gemini-3.1-flash-lite");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  }
});


test("Gemini fallback handles stalled requests and incomplete output, but never invents a specification", async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.GEMINI_MODEL;
  const oldFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "unit-test-only";
  process.env.GEMINI_MODEL = "gemini-4-hydrogen";
  try {
    for (const mode of ["timeout", "incomplete", "both-invalid"]) {
      let calls = 0;
      globalThis.fetch = async () => {
        calls++;
        if (calls === 1 && mode === "timeout") throw new DOMException("test timeout", "TimeoutError");
        if (calls === 1 || mode === "both-invalid") return Response.json({ status: "completed", output_text: "{}" });
        return Response.json({ status: "completed", output_text: JSON.stringify(sampleProject.spec) });
      };
      if (mode === "both-invalid") await assert.rejects(generateSpec(sampleProject.brief), /incomplete specification/);
      else assert.equal((await generateSpec(sampleProject.brief)).model, "gemini-3.1-flash-lite");
      assert.equal(calls, mode === "both-invalid" ? 3 : 2);
    }
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  }
});


test("Gemini attempts a third free-tier model after two temporary failures", async () => {
  const oldKey = process.env.GEMINI_API_KEY;
  const oldModel = process.env.GEMINI_MODEL;
  const oldFetch = globalThis.fetch;
  process.env.GEMINI_API_KEY = "unit-test-only";
  process.env.GEMINI_MODEL = "gemini-4-hydrogen";
  const models: string[] = [];
  try {
    globalThis.fetch = async (_url, init) => {
      models.push(JSON.parse(String(init?.body)).model);
      return models.length < 3 ? new Response(null, { status: 503 }) : Response.json({ status: "completed", output_text: JSON.stringify(sampleProject.spec) });
    };
    const result = await generateSpec(sampleProject.brief);
    assert.deepEqual(models, ["gemini-4-hydrogen", "gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]);
    assert.equal(result.model, "gemini-3.5-flash-lite");
  } finally {
    globalThis.fetch = oldFetch;
    if (oldKey === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = oldKey;
    if (oldModel === undefined) delete process.env.GEMINI_MODEL; else process.env.GEMINI_MODEL = oldModel;
  }
});
