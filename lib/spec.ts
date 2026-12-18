export type Priority = "Must have" | "Should have" | "Could have";
export type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
export type Requirement = { title: string; description: string; priority: Priority; acceptance: string[] };
export type Story = { role: string; want: string; benefit: string; criteria: string[] };
export type Entity = { name: string; purpose: string; fields: string[] };
export type Endpoint = { method: Method; path: string; description: string };
export type Stack = { layer: string; technology: string; rationale: string };
export type Task = { title: string; phase: string; description: string; estimate: string };
export type Risk = { title: string; mitigation: string };
export type Spec = {
  summary: string;
  audience: string[];
  goals: string[];
  assumptions: string[];
  requirements: Requirement[];
  stories: Story[];
  entities: Entity[];
  endpoints: Endpoint[];
  stack: Stack[];
  tasks: Task[];
  risks: Risk[];
};
export type Brief = { name: string; idea: string; audience: string; constraints: string; platform: string };
export type Project = {
  id: string; brief: Brief; spec: Spec; completedTasks: number[];
  source: "ai" | "sample" | "manual"; model?: string;
  createdAt: string; updatedAt: string;
};

export const priorities: Priority[] = ["Must have", "Should have", "Could have"];
export const methods: Method[] = ["GET", "POST", "PUT", "PATCH", "DELETE"];
export const platforms = ["Web application", "Mobile application", "API / backend", "Desktop application"] as const;
export const emptyBrief: Brief = { name: "", idea: "", audience: "", constraints: "", platform: platforms[0] };
export const emptySpec: Spec = {
  summary: "", audience: [], goals: [], assumptions: [], requirements: [], stories: [],
  entities: [], endpoints: [], stack: [], tasks: [], risks: []
};

type FieldSchema =
  | { type: "string"; enum?: readonly string[] }
  | { type: "array"; items: FieldSchema }
  | { type: "object"; properties: Record<string, FieldSchema>; required: string[] };
const str = (): FieldSchema => ({ type: "string" });
const list = (items: FieldSchema): FieldSchema => ({ type: "array", items });
const record = (properties: Record<string, FieldSchema>): FieldSchema => ({
  type: "object", properties, required: Object.keys(properties)
});
const choice = (values: readonly string[]): FieldSchema => ({ type: "string", enum: values });
export const specSchema = record({
  summary: str(), audience: list(str()), goals: list(str()), assumptions: list(str()),
  requirements: list(record({ title: str(), description: str(), priority: choice(priorities), acceptance: list(str()) })),
  stories: list(record({ role: str(), want: str(), benefit: str(), criteria: list(str()) })),
  entities: list(record({ name: str(), purpose: str(), fields: list(str()) })),
  endpoints: list(record({ method: choice(methods), path: str(), description: str() })),
  stack: list(record({ layer: str(), technology: str(), rationale: str() })),
  tasks: list(record({ title: str(), phase: str(), description: str(), estimate: str() })),
  risks: list(record({ title: str(), mitigation: str() }))
});

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object.");
  return value as Record<string, unknown>;
}

function validate(value: unknown, schema: FieldSchema, path: string): unknown {
  if (schema.type === "string") {
    if (typeof value !== "string" || value.length > 3000 || (schema.enum && !schema.enum.includes(value))) {
      throw new Error(`Invalid value at ${path}.`);
    }
    return value.trim();
  }
  if (schema.type === "array") {
    if (!Array.isArray(value) || value.length > 40) throw new Error(`Invalid list at ${path}.`);
    return value.map((entry, i) => validate(entry, schema.items, `${path}[${i}]`));
  }
  const input = object(value);
  return Object.fromEntries(Object.entries(schema.properties).map(([key, field]) => [key, validate(input[key], field, `${path}.${key}`)]));
}

export function parseSpec(value: unknown): Spec {
  return validate(value, specSchema, "specification") as Spec;
}
export function parseBrief(value: unknown): Brief {
  const input = object(value);
  const read = (key: string, max: number, min = 0) => {
    const val = input[key];
    if (typeof val !== "string" || val.trim().length < min || val.length > max) {
      throw new Error(`Invalid ${key}: must contain ${min}–${max} characters.`);
    }
    return val.trim();
  };
  const brief = {
    name: read("name", 100, 2), idea: read("idea", 3000, 20),
    audience: read("audience", 300), constraints: read("constraints", 1000),
    platform: read("platform", 50, 1)
  };
  if (!platforms.some((platform) => platform === brief.platform)) throw new Error("Select a valid platform.");
  return brief;
}

export function parseCompleted(value: unknown, count: number): number[] {
  if (!Array.isArray(value) || value.length > 40 || value.some((x) => !Number.isInteger(x) || x < 0 || x >= count)) {
    throw new Error("Invalid completed tasks.");
  }
  return [...new Set(value as number[])].sort((a, b) => a - b);
}

export function parseProjectInput(value: unknown) {
  const input = object(value);
  const brief = parseBrief(input.brief);
  const spec = parseSpec(input.spec);
  return { brief, spec, completedTasks: parseCompleted(input.completedTasks, spec.tasks.length) };
}

export function progress(project: Pick<Project, "spec" | "completedTasks">) {
  return project.spec.tasks.length ? Math.round(project.completedTasks.length / project.spec.tasks.length * 100) : 0;
}

export function toMarkdown(project: Project): string {
  const { brief: b, spec: s } = project;
  const bullets = (values: string[]) => values.map((x) => `- ${x}`).join("\n") || "_None specified_";
  const heading = (name: string, body: string) => `## ${name}\n\n${body || "_None specified_"}\n`;
  const parts = [
    `# ${b.name}\n\n${s.summary}\n\n> Specification from SpecPilot. Review before implementation.\n`,
    heading("Project brief", `${b.idea}\n\n**Platform:** ${b.platform}\n\n**Audience:** ${b.audience || "Not specified"}\n\n**Constraints:** ${b.constraints || "Not specified"}`),
    heading("Target users", bullets(s.audience)), heading("Goals", bullets(s.goals)),
    heading("Assumptions and open questions", bullets(s.assumptions)),
    heading("Requirements", s.requirements.map((r, i) => `### FR-${String(i + 1).padStart(2, "0")} · ${r.title}\n**Priority:** ${r.priority}\n\n${r.description}\n\n**Acceptance criteria**\n${bullets(r.acceptance)}`).join("\n\n")),
    heading("User stories", s.stories.map(r => `### As a ${r.role}\nI want ${r.want}, so that ${r.benefit}.\n\n${bullets(r.criteria)}`).join("\n\n")),
    heading("Data model", s.entities.map(e => `### ${e.name}\n${e.purpose}\n\n${bullets(e.fields)}`).join("\n\n")),
    heading("API design", s.endpoints.map(e => `- **${e.method}** \u0060${e.path}\u0060 — ${e.description}`).join("\n")),
    heading("Technology stack", s.stack.map(x => `- **${x.layer}:** ${x.technology} — ${x.rationale}`).join("\n")),
    heading("Implementation roadmap", s.tasks.map((x, i) => `- [${project.completedTasks.includes(i) ? "x" : " "}] **${x.phase}: ${x.title}** (${x.estimate}) — ${x.description}`).join("\n")),
    heading("Risks and mitigations", s.risks.map(x => `- **${x.title}:** ${x.mitigation}`).join("\n"))
  ];
  return parts.join("\n");
}
