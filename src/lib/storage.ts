import { del, get, put } from "@vercel/blob";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInitialSeedData } from "./seed-data";
import type { WorkspaceData } from "./types";

const STATE_BLOB_PATH = "workspace/bai-state-v1.json";
const LOCAL_DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_STATE_PATH = path.join(LOCAL_DATA_DIR, "bai-state-v1.json");

export function isCloudBlobConfigured(): boolean {
  return Boolean(
    process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID
  );
}

async function streamToText(stream: ReadableStream<Uint8Array>): Promise<string> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  const total = chunks.reduce((sum, c) => sum + c.byteLength, 0);
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8").decode(merged);
}

export async function loadWorkspaceData(): Promise<WorkspaceData> {
  if (isCloudBlobConfigured()) {
    try {
      const result = await get(STATE_BLOB_PATH, {
        access: "private",
        useCache: false,
      });
      if (result && result.statusCode === 200 && result.stream) {
        const text = await streamToText(result.stream);
        const parsed = JSON.parse(text) as WorkspaceData;
        if (parsed && Array.isArray(parsed.documents)) {
          if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
          return parsed;
        }
      }
    } catch (err) {
      console.warn("[storage] Failed to read cloud blob state, initializing seed:", err);
    }
    const seed = createInitialSeedData();
    await saveWorkspaceData(seed);
    return seed;
  }

  // Local filesystem persistence fallback for local dev
  try {
    const raw = await readFile(LOCAL_STATE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as WorkspaceData;
    if (parsed && Array.isArray(parsed.documents)) {
      if (!Array.isArray(parsed.tasks)) parsed.tasks = [];
      return parsed;
    }
  } catch {
    // First local run
  }
  const seed = createInitialSeedData();
  await saveWorkspaceData(seed);
  return seed;
}

export async function saveWorkspaceData(data: WorkspaceData): Promise<void> {
  const payload = JSON.stringify(data);
  if (isCloudBlobConfigured()) {
    await put(STATE_BLOB_PATH, payload, {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType: "application/json; charset=utf-8",
    });
    return;
  }

  await mkdir(LOCAL_DATA_DIR, { recursive: true });
  await writeFile(LOCAL_STATE_PATH, payload, "utf-8");
}

export async function updateWorkspaceData<T>(
  updater: (data: WorkspaceData) => T | Promise<T>
): Promise<{ data: WorkspaceData; result: T }> {
  const data = await loadWorkspaceData();
  const result = await updater(data);
  await saveWorkspaceData(data);
  return { data, result };
}

export async function saveRawDocumentFile(
  docId: string,
  ext: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "bin";
  const relPath = `docs/raw/${docId}.${safeExt}`;

  if (isCloudBlobConfigured()) {
    await put(relPath, buffer, {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType,
    });
    return relPath;
  }

  const fullPath = path.join(LOCAL_DATA_DIR, relPath);
  await mkdir(path.dirname(fullPath), { recursive: true });
  await writeFile(fullPath, buffer);
  return relPath;
}

export async function readRawDocumentFile(
  rawBlobPath: string
): Promise<{ buffer: Buffer; contentType: string } | null> {
  if (isCloudBlobConfigured()) {
    try {
      const result = await get(rawBlobPath, {
        access: "private",
        useCache: false,
      });
      if (!result || result.statusCode !== 200 || !result.stream) return null;
      const reader = result.stream.getReader();
      const chunks: Uint8Array[] = [];
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) chunks.push(value);
      }
      return {
        buffer: Buffer.concat(chunks.map((c) => Buffer.from(c))),
        contentType: result.blob.contentType || "application/octet-stream",
      };
    } catch {
      return null;
    }
  }

  try {
    const fullPath = path.join(LOCAL_DATA_DIR, rawBlobPath);
    const buf = await readFile(fullPath);
    const ext = path.extname(rawBlobPath).toLowerCase();
    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".docx"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : ext === ".xlsx"
            ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            : "application/octet-stream";
    return { buffer: buf, contentType };
  } catch {
    return null;
  }
}

export async function deleteRawDocumentFile(rawBlobPath?: string): Promise<void> {
  if (!rawBlobPath) return;
  if (isCloudBlobConfigured()) {
    try {
      await del(rawBlobPath);
    } catch {
      // ignore missing blob
    }
    return;
  }
  try {
    await unlink(path.join(LOCAL_DATA_DIR, rawBlobPath));
  } catch {
    // ignore missing local file
  }
}
