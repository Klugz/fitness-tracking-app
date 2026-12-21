import { isDeepStrictEqual } from "node:util";
import { maxSyncBytes, uploadSchema, type CloudCopy, type Upload } from "./cloud-protocol";

export interface SyncBackend {
  authenticate(token: string): Promise<string | null>;
  read(userId: string): Promise<CloudCopy>;
  compareAndSave(userId: string, upload: Upload): Promise<CloudCopy>;
}

function reply(status: number, body: unknown = { error: "Sync unavailable" }) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Authorization" },
  });
}

async function readBody(request: Request) {
  if (!request.body || !request.headers.get("content-type")?.startsWith("application/json")) {
    return reply(400);
  }
  if (Number(request.headers.get("content-length")) > maxSyncBytes) return reply(413);
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0;
  let raw = "";
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxSyncBytes) {
      await reader.cancel();
      return reply(413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  try {
    const body = JSON.parse(raw + decoder.decode());
    const parsed = uploadSchema.safeParse(body);
    // Refuse to discard unknown fields from a newer version of the app.
    if (!parsed.success || !isDeepStrictEqual(body.payload, parsed.data.payload)) return reply(400);
    return parsed.data;
  } catch {
    return reply(400);
  }
}

export async function syncRequest(request: Request, backend: SyncBackend) {
  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return reply(401);
  try {
    // The expected account is only a guard against a tab switching users mid-sync.
    // Ownership always comes from the verified token, never the header or body.
    const userId = await backend.authenticate(token);
    if (!userId) return reply(401);
    if (request.headers.get("x-crux-user") !== userId) return reply(403);
    if (request.method === "GET") return reply(200, await backend.read(userId));
    if (request.method !== "PUT") return reply(405);

    const upload = await readBody(request);
    if (upload instanceof Response) return upload;
    const current = await backend.compareAndSave(userId, upload);
    // A lost response followed by the same request is a successful retry.
    const saved =
      current.revision === upload.revision + 1 &&
      current.changeId === upload.changeId &&
      isDeepStrictEqual(current.payload, upload.payload);
    return reply(saved ? 200 : 409, current);
  } catch {
    // Auth or database failures must not be treated as an empty remote notebook.
    return reply(503);
  }
}
