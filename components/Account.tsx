"use client";

import { useState } from "react";
import { Cloud, Download, HardDrive, RefreshCw } from "lucide-react";
import { cloudEnabled, requestCode, signOut, verifyCode } from "../lib/cloud";
import type { useJournal } from "../lib/journal";
import type { Data } from "../lib/model";
import { backup } from "../lib/transfer";
import "./account.css";

function download(data: Data, source: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(backup(data))], { type: "application/json" }));
  link.download = `crux-${source}-backup.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function counts(data: Data) {
  const log = data.blocks.flatMap(b => b.slots).map(s => s.visit);
  return `${log.filter(v => v?.status === "complete").length} visits · ${log.filter(v => v?.status === "draft").length} drafts`;
}

export default function Account({ journal }: { journal: ReturnType<typeof useJournal> }) {
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { file, status } = journal;
  if (!file) return null;
  const { data, conflict, pending } = file.current;

  async function run(task: () => Promise<void>) {
    setError("");
    setBusy(true);
    try { await task(); }
    catch (err) { setError(err instanceof Error ? err.message : "Please try again."); }
    finally { setBusy(false); }
  }

  return <section className="card padded crux-account">
    <h2>{file.user ? <Cloud /> : <HardDrive />} {file.user ? "Cloud sync" : "Device storage"}</h2>
    <p className="muted">{file.user
      ? `${file.user.email} · ${status}. Only sign in on a personal device. A local copy stays here for offline use.`
      : "Your sessions are saved in this browser. Download a full backup before changing devices or clearing site data."}</p>

    {file.storageError && <button className="btn" onClick={() => void file.sync()}>Retry local save</button>}
    {cloudEnabled && !file.user && <details>
      <summary>Sign in for cloud sync</summary>
      <p className="muted">An invited account uses a separate notebook and syncs all entries, including symptoms. To move device entries, download a full backup before signing in and restore it afterward.</p>
      <form onSubmit={event => {
        event.preventDefault();
        void run(async () => {
          if (!sent) {
            await requestCode(email);
            setSent(true);
          } else {
            await file.flush();
            await verifyCode(email, code);
            window.location.reload();
          }
        });
      }}>
        <label>Email address<input type="email" autoComplete="email" required disabled={sent || busy}
          value={email} onChange={e => setEmail(e.target.value)} /></label>
        {sent && <label>Code from your email<input inputMode="numeric" autoComplete="one-time-code"
          required value={code} onChange={e => setCode(e.target.value)} /></label>}
        <div className="account-actions">
          <button className="btn primary" disabled={busy}>{busy ? "Please wait…" : sent ? "Verify code" : "Send code"}</button>
          {sent && <button className="btn" type="button" disabled={busy} onClick={() => { setSent(false); setCode(""); setError(""); }}>Start over</button>}
        </div>
      </form>
    </details>}

    {conflict && <div className="account-conflict">
      <strong>Choose which version to keep</strong>
      <p className="muted">The two copies changed independently. Review each backup. Choosing one will download the other as a safety copy before replacing it.</p>
      <p>Device · {counts(data)}</p>
      <p>Cloud · {conflict.payload ? counts(conflict.payload) : "Empty"} {conflict.updatedAt && `· ${new Date(conflict.updatedAt).toLocaleString()}`}</p>
      <div className="account-actions">
        <button className="btn" onClick={() => download(data, "device")}><Download /> Device copy</button>
        {conflict.payload && <button className="btn" onClick={() => download(conflict.payload!, "cloud")}><Download /> Cloud copy</button>}
      </div>
      <div className="account-actions">
        {(["device", "cloud"] as const).map(source => source === "cloud" && !conflict.payload ? null :
          <button className="btn" key={source} onClick={() => {
            if (!window.confirm(`Keep the ${source} notebook and replace the other version?`)) return;
            if (source === "cloud") download(data, "device");
            else if (conflict.payload) download(conflict.payload, "cloud");
            file.resolve(source);
          }}>Keep {source} version</button>)}
      </div>
    </div>}

    {file.user && <div className="account-actions">
      {!conflict && <button className="btn primary" disabled={busy || status === "Syncing…"}
        onClick={() => void run(() => file.sync())}><RefreshCw /> Sync now</button>}
      <button className="btn" disabled={busy} onClick={() => void run(async () => {
        if ((pending || conflict) && !window.confirm("Unsynced work will stay on this device until you sign back in. Sign out?")) return;
        await file.flush();
        await signOut();
        window.location.reload();
      })}>Sign out</button>
    </div>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
