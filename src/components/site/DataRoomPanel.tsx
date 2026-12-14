import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { acceptDataRoomNda, dataRoomState, openDataRoomFile, uploadDataRoomFile } from "@/lib/broker-products.functions";
import { useAuth } from "@/hooks/use-auth";

export function DataRoomPanel({ listingId }: { listingId: string }) {
  const { user } = useAuth();
  const load = useServerFn(dataRoomState);
  const accept = useServerFn(acceptDataRoomNda);
  const upload = useServerFn(uploadDataRoomFile);
  const open = useServerFn(openDataRoomFile);
  const [state, setState] = useState<Awaited<ReturnType<typeof load>> | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    void load({ data: { listingId } }).then(setState).catch(() => setState(null));
  }, [user?.id, listingId, load]);

  if (!user || !state?.available) return null;

  async function agree(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await accept({ data: { listingId, signerName: name } });
      setState(await load({ data: { listingId } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The undertaking could not be saved.");
    } finally {
      setBusy(false);
    }
  }

  async function sendFile(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const base64 = await fileToBase64(file);
      await upload({ data: { listingId, fileName: file.name, contentType: file.type || "application/octet-stream", base64 } });
      setState(await load({ data: { listingId } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The file could not be uploaded.");
    } finally {
      setBusy(false);
    }
  }

  async function view(documentId: string) {
    setError(null);
    try {
      const result = await open({ data: { documentId } });
      window.open(result.url, "_blank", "noopener");
      setState(await load({ data: { listingId } }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The file could not be opened.");
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-border p-5">
      <h2 className="text-lg font-medium">Document room</h2>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">Documents stay private until you accept the confidentiality undertaking. Opening a file is recorded for the broker.</p>
      {!state.accepted ? (
        <form onSubmit={agree} className="mt-4 grid gap-3">
          <p className="text-sm leading-6">{state.undertaking}</p>
          <Input aria-label="Your name" required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
          <Button type="submit" disabled={busy} className="bg-brand text-brand-foreground hover:bg-brand/90">Accept and continue</Button>
        </form>
      ) : (
        <div className="mt-4">
          {state.owner && (
            <label className="mb-4 block text-sm">
              Add a file (8MB maximum)
              <input className="mt-2 block text-sm" type="file" disabled={busy} onChange={(event) => void sendFile(event.target.files?.[0])} />
            </label>
          )}
          <ul className="space-y-2 text-sm">
            {state.documents.length === 0 && <li className="text-muted-foreground">No documents have been added.</li>}
            {state.documents.map((document: { id: string; file_name: string }) => (
              <li key={document.id} className="flex items-center justify-between gap-3 border-t border-border py-2">
                <span>{document.file_name}</span>
                <button type="button" className="text-brand underline" onClick={() => void view(document.id)}>Open</button>
              </li>
            ))}
          </ul>
          {state.owner && state.views.length > 0 && (
            <div className="mt-4">
              <h3 className="text-sm font-medium">View log</h3>
              <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                {state.views.map((view, index) => (
                  <li key={`${view.document_id}-${view.viewed_at}-${index}`}>{new Date(view.viewed_at).toLocaleString("en-AU")} · {view.viewer_id}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </section>
  );
}

function fileToBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result ?? "");
      resolve(value.slice(value.indexOf(",") + 1));
    };
    reader.onerror = () => reject(new Error("The file could not be read."));
    reader.readAsDataURL(file);
  });
}
