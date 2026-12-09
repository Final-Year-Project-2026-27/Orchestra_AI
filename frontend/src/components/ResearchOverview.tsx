"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, ChevronRight, FileText } from "lucide-react";
import {
  fetchKnowledgeDocuments,
  formatRelativeTime,
  type KnowledgeDocument,
} from "@/lib/api";
import { RecentResearchSessions } from "@/components/RecentResearchSessions";

export function ResearchOverview() {
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetchKnowledgeDocuments(5)
      .then((result) => {
        if (!active) return;
        setDocuments(result);
      })
      .catch((error: unknown) => {
        console.error("Could not load knowledge base documents", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <section
      aria-label="Recent sessions and knowledge base"
      className="grid grid-cols-1 items-start gap-6 lg:grid-cols-5"
    >
      <div className="lg:col-span-3">
        <RecentResearchSessions showAgentsLink />
      </div>
      <KnowledgeBasePanel documents={documents} loading={loading} />
    </section>
  );
}

function KnowledgeBasePanel({
  documents,
  loading,
}: {
  documents: KnowledgeDocument[];
  loading: boolean;
}) {
  return (
    <article className="overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest lg:col-span-2">
      <header className="flex items-center justify-between border-b border-light-outline-variant px-6 py-4">
        <h2 className="font-title text-title-md text-light-on-surface">Knowledge Base Activity</h2>
        <Link
          href="/memory"
          className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap font-label text-label-md text-light-tertiary hover:underline"
        >
          Explore <ChevronRight size={15} />
        </Link>
      </header>

      <div className="divide-y divide-light-outline-variant">
        {loading && <PanelLoading label="Loading knowledge base..." />}

        {!loading && documents.length === 0 && (
          <p className="px-6 py-10 text-center text-body-md text-light-on-surface-variant">
            No documents indexed yet. Upload documents on the Memory page to start chunking.
          </p>
        )}

        {!loading &&
          documents.map((doc) => (
            <div key={doc.id} className="flex items-center gap-3.5 px-6 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm bg-light-surface-container-high">
                <FileText size={18} className="text-light-tertiary" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate font-title text-title-md text-light-on-surface">{doc.filename}</h3>
                <p className="mt-0.5 truncate font-mono text-mono-md text-light-on-surface-variant">
                  {doc.collection} · {doc.chunks} chunk{doc.chunks === 1 ? "" : "s"} ·{" "}
                  {formatRelativeTime(doc.created_at)}
                </p>
              </div>
              <CheckCircle2 size={20} className="shrink-0 text-good" aria-label="Indexed" />
            </div>
          ))}
      </div>
    </article>
  );
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 px-6 py-10 text-body-md text-light-on-surface-variant">
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-light-outline-variant border-t-light-primary"
      />
      {label}
    </div>
  );
}
