"use client";

import Dexie from "dexie";
import { useCallback, useEffect, useState } from "react";
import { dataSchema, type Data } from "./model";
import { notebook } from "./schedule";
import { program } from "./program";
import { getCloudUser, pullCloud, pushCloud, type CloudCopy, type CloudUser } from "./cloud";

type RecordCopy = {
  scope: string;
  data: Data;
  revision: number;
  pending: string | null;
  conflict: CloudCopy | null;
};
type Stored = RecordCopy & { version: number };
const cloud = { pullCloud, pushCloud };
const stale = "Another tab changed this notebook. Download a backup of your edits before reloading.";

/** Each tab owns one immutable account scope. Every local write compares the last durable version. */
export class JournalFile {
  private queue = Promise.resolve();
  private syncing = false;
  private version: number;
  private writes = 0;
  private record: RecordCopy;
  private syncError = "";
  storageError = "";
  changed = () => {};

  private constructor(
    private db: Dexie,
    readonly user: CloudUser | null,
    initial: Stored,
    private remote: typeof cloud,
  ) {
    this.record = initial;
    this.version = initial.version;
  }

  static async open(user: CloudUser | null, name = "crux-journal", remote = cloud) {
    const db = new Dexie(name);
    db.version(1).stores({ books: "scope" });
    const scope = user?.id ?? "device";
    const books = db.table<Stored, string>("books");
    try {
      const initial = await db.transaction("rw", books, async () => {
        const saved = await books.get(scope);
        if (saved) {
          dataSchema.parse(saved.data);
          return saved;
        }
        const entry: Stored = {
          scope, data: notebook(program), version: 1, revision: 0, pending: null, conflict: null,
        };
        await books.add(entry);
        return entry;
      });
      return new JournalFile(db, user, initial, remote);
    } catch (error) {
      db.close();
      throw error;
    }
  }

  get current() { return this.record; }
  get saving() { return this.writes > 0; }
  get error() {
    return this.storageError || (this.record.conflict
      ? "Two notebook versions need your review in Settings."
      : this.syncError);
  }
  get status() {
    if (this.storageError) return "Save failed";
    if (this.saving) return "Saving…";
    if (!this.user) return "On this device";
    if (this.record.conflict) return "Review sync";
    if (this.syncing) return "Syncing…";
    if (this.syncError || this.record.pending) return "Sync pending";
    return this.record.revision ? "Synced" : "On this device";
  }

  private save(record: RecordCopy) {
    this.record = record;
    this.writes++;
    this.changed();
    this.queue = this.queue.then(async () => {
      const books = this.db.table<Stored, string>("books");
      const version = this.version + 1;
      await this.db.transaction("rw", books, async () => {
        if ((await books.get(record.scope))?.version !== this.version) throw new Error(stale);
        dataSchema.parse(record.data);
        await books.put({ ...record, version });
      });
      this.version = version;
      this.storageError = "";
    }).catch(error => {
      this.storageError = error?.message === stale ? stale :
        "Changes are only in memory. Download a full backup before closing, then retry in Settings.";
    }).finally(() => {
      this.writes--;
      this.changed();
    });
  }

  replace(data: Data) {
    this.save({ ...this.record, data, pending: this.user ? crypto.randomUUID() : null });
  }

  async flush() {
    while (this.saving) await this.queue;
    if (this.storageError) throw new Error(this.storageError);
  }

  async sync() {
    if (this.syncing) return;
    this.syncing = true;
    this.syncError = "";
    this.changed();
    try {
      if (this.storageError) this.save(this.record);
      await this.flush();
      if (!this.user || this.record.conflict) return;
      const { scope, pending, data, revision } = this.record;
      if (pending) {
        const result = await this.remote.pushCloud(scope, data, revision, pending);
        if (!result.ok) this.save({ ...this.record, conflict: result.copy });
        else this.save({
          ...this.record,
          revision: result.copy.revision,
          // The athlete may have entered more sets while this request was running.
          pending: this.record.pending === pending ? null : this.record.pending,
        });
      } else {
        const copy = await this.remote.pullCloud(scope);
        if (copy.revision === revision) return;
        if (this.record.pending || !copy.payload || copy.revision < revision) {
          this.save({ ...this.record, conflict: copy });
        } else {
          this.save({ ...this.record, data: copy.payload, revision: copy.revision });
        }
      }
      await this.flush();
    } catch (error) {
      this.syncError = error instanceof Error ? error.message : "Cloud unavailable. Retry in Settings.";
    } finally {
      this.syncing = false;
      this.changed();
    }
  }

  resolve(choice: "device" | "cloud") {
    const copy = this.record.conflict;
    if (!copy || (choice === "cloud" && !copy.payload)) return;
    this.save({
      ...this.record,
      data: choice === "cloud" ? copy.payload! : this.record.data,
      pending: choice === "device" ? crypto.randomUUID() : null,
      revision: copy.revision,
      conflict: null,
    });
  }

  close() {
    this.changed = () => {};
    this.db.close();
  }
}

export function useJournal() {
  const [file, setFile] = useState<JournalFile | null>(null);
  const [startupError, setStartupError] = useState("");
  const [, refresh] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let active: JournalFile | undefined;
    async function start() {
      const user = await getCloudUser();
      if (cancelled) return;
      active = await JournalFile.open(user);
      if (cancelled) return active.close();
      active.changed = () => refresh(n => n + 1);
      setFile(active);
    }
    start().catch(() => {
      if (!cancelled) setStartupError("Couldn’t open your notebook. Check browser storage and connection, then reload. Keep your site data intact.");
    });
    return () => { cancelled = true; active?.close(); };
  }, []);

  useEffect(() => {
    if (!file) return;
    const sync = () => { if (file.user && navigator.onLine) void file.sync(); };
    const warn = (event: BeforeUnloadEvent) => {
      if (file.saving || file.storageError) { event.preventDefault(); event.returnValue = true; }
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      window.removeEventListener("beforeunload", warn);
    };
  }, [file]);

  // Wait until the latest edit is durable. Retry failed network writes at a slower cadence.
  const status = file?.status ?? "Opening…";
  useEffect(() => {
    if (!file?.user || status !== "Sync pending") return;
    const timer = setTimeout(() => { if (navigator.onLine) void file.sync(); }, file.error ? 30_000 : 900);
    return () => clearTimeout(timer);
  }, [file, file?.current.pending, status]);

  const replace = useCallback((data: Data) => file?.replace(data), [file]);
  return {
    data: file?.current.data ?? null,
    scope: file?.current.scope ?? "loading",
    status,
    error: file?.error || startupError,
    replace,
    file,
  };
}
