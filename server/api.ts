import { randomUUID } from "node:crypto";
import { generateSpec } from "../lib/ai.ts";
import { listProjects, saveProject, updateProject, deleteProject, reserveGeneration } from "../lib/db.ts";
import { body, json, sameOrigin, validId, workspace } from "../lib/http.ts";
import { object, parseBrief, parseProjectInput, type Project } from "../lib/spec.ts";

const services = { listProjects, saveProject, updateProject, deleteProject, reserveGeneration, generateSpec };
export type ApiServices = typeof services;

export function createApi(deps: ApiServices = services) {
  function methodNotAllowed(request: Request, allow: string, owner?: string) {
    return json({ error: "Method not allowed." }, request, owner, 405, { Allow: allow });
  }

  function status(request: Request) {
    if (request.method !== "GET") return methodNotAllowed(request, "GET");
    return json({ database: Boolean(process.env.MONGODB_URI), ai: Boolean(process.env.GEMINI_API_KEY) }, request);
  }

  async function projects(request: Request): Promise<Response> {
    const owner = workspace(request);
    const reply = (payload: unknown, code = 200) => json(payload, request, owner, code);
    if (request.method === "GET") {
      try { return reply({ projects: await deps.listProjects(owner) }); }
      catch { return reply({ error: "Project storage is unavailable. Check the MongoDB configuration." }, 503); }
    }
    if (!["POST", "PATCH", "DELETE"].includes(request.method)) return methodNotAllowed(request, "GET, POST, PATCH, DELETE", owner);
    if (!sameOrigin(request)) return json({ error: "Origin not permitted." }, request, undefined, 403);
    if (request.method === "POST") {
      let input;
      let source: Project["source"];
      try {
        const raw = object(await body(request));
        input = parseProjectInput(raw);
        source = raw.source === "sample" ? "sample" : "manual";
      } catch (error) { return reply({ error: error instanceof Error ? error.message : "Invalid project." }, 400); }
      try {
        const now = new Date().toISOString();
        return reply({ project: await deps.saveProject(owner, { ...input, id: randomUUID(), source, createdAt: now, updatedAt: now }) }, 201);
      } catch { return reply({ error: "Project storage is unavailable." }, 503); }
    }
    const url = new URL(request.url);
    // Accept the former path-based endpoint locally as well as the canonical query endpoint.
    const id = url.searchParams.get("id") ?? (url.pathname.startsWith("/api/projects/") ? url.pathname.slice("/api/projects/".length) : "");
    if (!validId(id)) return reply({ error: "Project not found." }, 404);
    if (request.method === "PATCH") {
      let input;
      try { input = parseProjectInput(await body(request)); }
      catch (error) { return reply({ error: error instanceof Error ? error.message : "Invalid project." }, 400); }
      try {
        const project = await deps.updateProject(owner, id, input);
        return project ? reply({ project }) : reply({ error: "Project not found." }, 404);
      } catch { return reply({ error: "Could not save your project." }, 503); }
    }
    try { return await deps.deleteProject(owner, id) ? reply({ deleted: true }) : reply({ error: "Project not found." }, 404); }
    catch { return reply({ error: "Could not delete your project." }, 503); }
  }

  async function generate(request: Request): Promise<Response> {
    const owner = workspace(request);
    const reply = (payload: unknown, code = 200) => json(payload, request, owner, code);
    if (request.method !== "POST") return methodNotAllowed(request, "POST", owner);
    if (!sameOrigin(request)) return json({ error: "Origin not permitted." }, request, undefined, 403);
    let brief;
    try { brief = parseBrief(await body(request)); }
    catch (error) { return reply({ error: error instanceof Error ? error.message : "Invalid brief." }, 400); }
    if (!process.env.GEMINI_API_KEY) return reply({ error: "AI generation requires GEMINI_API_KEY in the server environment." }, 503);
    try {
      if (!await deps.reserveGeneration()) return reply({ error: "Today's generation limit has been reached. Try again tomorrow." }, 429);
    } catch { return reply({ error: "MongoDB storage is unavailable. Check your database connection." }, 503); }
    try {
      const { spec, model } = await deps.generateSpec(brief);
      const now = new Date().toISOString();
      return reply({ project: await deps.saveProject(owner, {
        id: randomUUID(), brief, spec, completedTasks: [], source: "ai", model, createdAt: now, updatedAt: now
      }) }, 201);
    } catch (error) {
      const message = error instanceof Error && error.message.startsWith("Gemini") ? error.message : "Could not generate a complete specification. Please try again.";
      return reply({ error: message }, 502);
    }
  }

  async function handle(request: Request): Promise<Response> {
    const pathname = new URL(request.url).pathname.replace(/\/$/, "");
    if (pathname === "/api/status") return status(request);
    if (pathname === "/api/generate") return generate(request);
    if (pathname === "/api/projects" || pathname.startsWith("/api/projects/")) return projects(request);
    return json({ error: "Route not found." }, request, undefined, 404);
  }
  return { status, projects, generate, handle };
}

export const api = createApi();
