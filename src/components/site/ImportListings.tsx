import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { ArrowRight, FileSpreadsheet, Link2, ShieldCheck } from "lucide-react";

/** Entry to the durable, reviewed spreadsheet-import workflow. */
export function ImportListings() {
  return (
    <div className="mb-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-brand">
            <FileSpreadsheet className="size-5" />
          </div>
          <div>
            <h2 className="font-semibold">Import your existing portfolio</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Upload CSV or Excel, match your columns, review every row and confirm before private
              drafts are created.
            </p>
          </div>
        </div>
        <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
          <Link to="/import-listings">
            Review a spreadsheet
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
      <p className="mt-4 flex items-start gap-2 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        Duplicate checks run again at confirmation. Imports create free private drafts. Paid
        capacity is checked only when you publish.
      </p>
    </div>
  );
}

/** Entry to the public-URL listing reader. */
export function ImportFromUrl() {
  return (
    <div className="mb-5 rounded-xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <div className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 text-brand">
            <Link2 className="size-5" />
          </div>
          <div>
            <h2 className="font-semibold">Paste a listing URL</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-muted-foreground">
              Read a public listing into a private draft, then write a teaser and information
              memorandum when the listing has a Deal Pack.
            </p>
          </div>
        </div>
        <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90">
          <Link to="/import-from-url">
            Paste a URL
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </div>
  );
}
