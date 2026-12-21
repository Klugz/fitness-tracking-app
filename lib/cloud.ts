"use client";

import type { SupabaseClient } from "@supabase/supabase-js";
import { copySchema, maxSyncBytes, type CloudCopy } from "./cloud-protocol";

export type { CloudCopy };
export type CloudUser = { id: string; email: string };

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
export const cloudEnabled = Boolean(url && key);

let browserClient: Promise<SupabaseClient> | undefined;
function client() {
  if (!url || !key) throw new Error("Cloud sync isn’t configured on this device.");
  browserClient ??= import("@supabase/supabase-js").then(({ createClient }) =>
    createClient(url, key, { auth: { detectSessionInUrl: false } }),
  );
  return browserClient;
}

export async function getCloudUser(): Promise<CloudUser | null> {
  if (!cloudEnabled) return null;
  // A cached identity is useful for offline display. The server rechecks every request.
  const { data, error } = await (await client()).auth.getSession();
  if (error) throw new Error("Unable to check sign-in. Try again when connected.");
  const user = data.session?.user;
  return user?.email ? { id: user.id, email: user.email } : null;
}

export async function requestCode(email: string) {
  const { error } = await (await client()).auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false },
  });
  if (error) throw new Error("Couldn’t send a code. Check your email address or try again later.");
}

export async function verifyCode(email: string, code: string): Promise<CloudUser> {
  const { data, error } = await (await client()).auth.verifyOtp({
    email: email.trim(),
    type: "email",
    token: code.trim(),
  });
  if (error || !data.session || !data.user?.email) {
    throw new Error("Unable to verify the code. Check it or request a new one.");
  }
  return { id: data.user.id, email: data.user.email };
}

export async function signOut() {
  const { error } = await (await client()).auth.signOut({ scope: "local" });
  if (error) throw new Error("Sign-out could not be confirmed. Check your connection.");
}

async function sync(userId: string, body?: string) {
  if (body && new TextEncoder().encode(body).length > maxSyncBytes) {
    throw new Error("This notebook exceeds the sync limit. Save a full backup.");
  }
  const { data, error } = await (await client()).auth.getSession();
  if (error || !data.session || data.session.user.id !== userId) {
    throw new Error("Sign in to the account linked to this notebook to sync.");
  }
  const response = await fetch("/api/sync", {
    method: body ? "PUT" : "GET",
    body,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(25_000),
    headers: {
      Authorization: `Bearer ${data.session.access_token}`,
      "X-Crux-User": userId,
      ...(body && { "Content-Type": "application/json" }),
    },
  });
  if (!response.ok && !(body && response.status === 409)) {
    if (response.status === 401) throw new Error("Sign in again to resume cloud sync.");
    if (response.status === 403) throw new Error("This notebook belongs to a different account.");
    if (response.status === 400) throw new Error("Check the notebook data or update the app.");
    throw new Error("Cloud sync is unavailable. Your local changes remain on this device.");
  }
  const parsed = copySchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("Incompatible cloud data. Update the app before syncing.");
  return { ok: response.ok, copy: parsed.data };
}

export async function pullCloud(userId: string): Promise<CloudCopy> {
  return (await sync(userId)).copy;
}

export async function pushCloud(userId: string, payload: unknown, revision: number, changeId: string) {
  return sync(userId, JSON.stringify({ revision, changeId, payload }));
}
