import { MongoClient, type Db, type Collection } from "mongodb";
import type { Project } from "./spec.ts";

type StoredProject = Project & { _id: string; workspace: string };
type Quota = { _id: string; count: number; expiresAt: Date };
const globalDb = globalThis as typeof globalThis & { specpilotMongo?: Promise<MongoClient> };
let indexes: Promise<void> | undefined;

export async function database(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MongoDB is not configured.");
  if (!globalDb.specpilotMongo) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 5000 });
    globalDb.specpilotMongo = client.connect().catch(async error => {
      globalDb.specpilotMongo = undefined;
      await client.close().catch(() => {});
      throw error;
    });
  }
  return (await globalDb.specpilotMongo).db(process.env.MONGODB_DB || "specpilot");
}

async function collection(): Promise<Collection<StoredProject>> {
  const db = await database();
  const coll = db.collection<StoredProject>("projects");
  if (!indexes) {
    indexes = Promise.all([
      coll.createIndex({ workspace: 1, updatedAt: -1 }),
      db.collection<Quota>("generationQuota").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
    ]).then(() => undefined).catch(error => { indexes = undefined; throw error; });
  }
  await indexes;
  return coll;
}

function publicProject(row: StoredProject): Project {
  const { _id, workspace, ...project } = row;
  return project;
}
export async function listProjects(workspace: string): Promise<Project[]> {
  const rows = await (await collection()).find({ workspace }).sort({ updatedAt: -1 }).limit(100).toArray();
  return rows.map(publicProject);
}
export async function saveProject(workspace: string, project: Project): Promise<Project> {
  await (await collection()).insertOne({ ...project, _id: project.id, workspace });
  return project;
}
export async function updateProject(workspace: string, id: string, update: Pick<Project, "brief" | "spec" | "completedTasks">): Promise<Project | null> {
  const result = await (await collection()).findOneAndUpdate(
    { _id: id, workspace },
    { $set: { ...update, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return result ? publicProject(result) : null;
}
export async function deleteProject(workspace: string, id: string): Promise<boolean> {
  return (await (await collection()).deleteOne({ _id: id, workspace })).deletedCount === 1;
}

// Atomic deployment-wide daily limit, including attempts from newly created workspaces.
export async function reserveGeneration(): Promise<boolean> {
  const limit = Number(process.env.DAILY_GENERATION_LIMIT || 40);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 10000) throw new Error("Invalid generation limit.");
  const day = new Date().toISOString().slice(0, 10);
  const coll = (await database()).collection<Quota>("generationQuota");
  const expiresAt = new Date(Date.parse(day + "T00:00:00Z") + 2 * 86400000);
  try { await coll.updateOne({ _id: day }, { $setOnInsert: { count: 0, expiresAt } }, { upsert: true }); }
  catch (error) { if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) throw error; }
  return (await coll.updateOne({ _id: day, count: { $lt: limit } }, { $inc: { count: 1 } })).modifiedCount === 1;
}
