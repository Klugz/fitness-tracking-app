import { PrismaPg } from "@prisma/adapter-pg";
import { createClient } from "@supabase/supabase-js";
import { PrismaClient, type AthleteState } from "../../../generated/prisma/client";
import { copySchema } from "../../../lib/cloud-protocol";
import { syncRequest, type SyncBackend } from "../../../lib/cloud-server";

export const runtime = "nodejs";

const shared = globalThis as typeof globalThis & { cruxDb?: PrismaClient };

function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Database unavailable");
  shared.cruxDb ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString, max: 3, connectionTimeoutMillis: 6000 }),
  });
  return shared.cruxDb;
}

function copy(row: AthleteState | null) {
  return copySchema.parse({
    revision: row?.revision ?? 0,
    updatedAt: row?.updatedAt.toISOString() ?? null,
    payload: row?.payload ?? null,
    changeId: row?.changeId ?? null,
  });
}

const backend: SyncBackend = {
  async authenticate(token) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) throw new Error("Auth unavailable");
    const { auth } = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await auth.getUser(token);
    if (error && (!error.status || error.status >= 500 || error.status === 429)) throw error;
    if (error || !data.user?.email_confirmed_at || data.user.is_anonymous) return null;
    return data.user.id;
  },
  async read(userId) {
    return copy(await database().athleteState.findUnique({ where: { userId } }));
  },
  async compareAndSave(userId, { changeId, revision, payload }) {
    return database().$transaction(async ({ athleteState }) => {
      const data = { changeId, payload, revision: revision + 1, updatedAt: new Date() };
      if (revision === 0) {
        await athleteState.createMany({ data: [{ userId, ...data }], skipDuplicates: true });
      } else {
        await athleteState.updateMany({
          where: { userId, revision, changeId: { not: changeId } },
          data,
        });
      }
      return copy(await athleteState.findUnique({ where: { userId } }));
    });
  },
};

export const GET = (request: Request) => syncRequest(request, backend);
export const PUT = GET;
