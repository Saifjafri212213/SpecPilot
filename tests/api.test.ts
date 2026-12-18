import test from "node:test";
import assert from "node:assert/strict";
import { createApi, type ApiServices } from "../server/api.ts";
import { BODY_LIMIT, body, validId } from "../lib/http.ts";
import { sampleProject } from "../lib/sample.ts";
import type { Project } from "../lib/spec.ts";

const origin = "https://specpilot.example";
const brief = sampleProject.brief;
const input = { brief, spec: sampleProject.spec, completedTasks: [0] };
function request(path: string, method = "GET", data?: unknown, cookie?: string, source = origin) {
  return new Request(origin + path, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(method !== "GET" ? { Origin: source } : {}),
      ...(data === undefined ? {} : { "Content-Type": "application/json" })
    },
    ...(data === undefined ? {} : { body: JSON.stringify(data) })
  });
}
function fixture(overrides: Partial<ApiServices> = {}) {
  const records = new Map<string, Map<string, Project>>();
  const store = (owner: string) => {
    if (!records.has(owner)) records.set(owner, new Map());
    return records.get(owner)!;
  };
  const services: ApiServices = {
    listProjects: async owner => Array.from(store(owner).values()),
    saveProject: async (owner, project) => { store(owner).set(project.id, project); return project; },
    updateProject: async (owner, id, update) => {
      const project = store(owner).get(id);
      if (!project) return null;
      const result = { ...project, ...update, updatedAt: new Date().toISOString() };
      store(owner).set(id, result); return result;
    },
    deleteProject: async (owner, id) => store(owner).delete(id),
    reserveGeneration: async () => true,
    generateSpec: async () => ({ spec: sampleProject.spec, model: "test-model" }),
    ...overrides
  };
  return createApi(services);
}
function cookieFrom(response: Response) {
  const value = response.headers.get("set-cookie")!;
  assert.match(value, /HttpOnly/); assert.match(value, /SameSite=Lax/); assert.match(value, /Secure/);
  const cookie = value.split(";")[0];
  assert.ok(validId(cookie.split("=")[1]));
  return cookie;
}

test("REST API creates, retrieves, updates and deletes a project scoped to a browser cookie", async () => {
  const api = fixture();
  const first = await api.handle(request("/api/projects"));
  assert.equal(first.status, 200);
  const cookie = cookieFrom(first);
  assert.deepEqual(await first.json(), { projects: [] });
  const created = await api.handle(request("/api/projects", "POST", { ...input, source: "ai" }, cookie));
  assert.equal(created.status, 201);
  const { project } = await created.json() as { project: Project };
  assert.equal(project.source, "manual");
  assert.ok(validId(project.id));
  const another = await api.handle(request("/api/projects"));
  assert.deepEqual(await another.json(), { projects: [] });
  const otherCookie = cookieFrom(another);
  const edit = { ...input, brief: { ...brief, name: "Campus Club Hub" } };
  const denied = await api.handle(request(`/api/projects?id=${project.id}`, "PATCH", edit, otherCookie));
  assert.equal(denied.status, 404);
  const updated = await api.handle(request(`/api/projects?id=${project.id}`, "PATCH", edit, cookie));
  assert.equal(updated.status, 200);
  const found = await api.handle(request("/api/projects", "GET", undefined, cookie));
  const list = await found.json() as { projects: Project[] };
  assert.equal(list.projects[0].brief.name, "Campus Club Hub");
  const deletion = await api.handle(request(`/api/projects/${project.id}`, "DELETE", undefined, otherCookie));
  assert.equal(deletion.status, 404);
  const deleted = await api.handle(request(`/api/projects?id=${project.id}`, "DELETE", undefined, cookie));
  assert.equal(deleted.status, 200);
  assert.deepEqual(await (await api.handle(request("/api/projects", "GET", undefined, cookie))).json(), { projects: [] });
});

test("write endpoints reject cross-origin requests and malformed data", async () => {
  const api = fixture();
  const rejected = await api.handle(request("/api/projects", "POST", input, undefined, "https://other.example"));
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("set-cookie"), null);
  assert.equal((await api.handle(request("/api/projects", "POST", { brief: {} }))).status, 400);
  assert.equal((await api.handle(request("/api/projects?id=invalid", "PATCH", input))).status, 404);
  assert.equal((await api.handle(request("/api/projects", "PUT", input))).status, 405);
  assert.equal((await api.handle(request("/api/missing"))).status, 404);
});

test("streamed JSON request size is bounded", async () => {
  const req = request("/api/projects", "POST", { input: "x".repeat(BODY_LIMIT + 1) });
  await assert.rejects(body(req), /too large/);
});

test("status exposes configuration booleans but never secret values", async () => {
  const api = fixture();
  const response = await api.handle(request("/api/status"));
  const result = await response.json() as Record<string, unknown>;
  assert.deepEqual(Object.keys(result).sort(), ["ai", "database"]);
  assert.equal(typeof result.ai, "boolean");
  assert.equal(typeof result.database, "boolean");
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("AI API validates and persists mock generation, respects quota and does not save failures", async () => {
  const original = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "unit-test-key";
  try {
    const api = fixture();
    const response = await api.handle(request("/api/generate", "POST", brief));
    assert.equal(response.status, 201);
    const cookie = cookieFrom(response);
    const generated = await response.json() as { project: Project };
    assert.equal(generated.project.source, "ai");
    assert.equal(generated.project.model, "test-model");
    assert.equal((await api.handle(request("/api/projects", "GET", undefined, cookie))).status, 200);
    const limited = fixture({ reserveGeneration: async () => false });
    assert.equal((await limited.handle(request("/api/generate", "POST", brief))).status, 429);
    let writes = 0;
    const failing = fixture({ generateSpec: async () => { throw new Error("Gemini request failed (HTTP 503)."); }, saveProject: async (_, project) => { writes++; return project; } });
    assert.equal((await failing.handle(request("/api/generate", "POST", brief))).status, 502);
    assert.equal(writes, 0);
  } finally { if (original === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = original; }
});
