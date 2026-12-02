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
    <div className="grid gap-6 lg:grid-cols-5">
      <div className="lg:col-span-3">
        <RecentResearchSessions showAgentsLink />
      </div>
      <KnowledgeBasePanel documents={documents} loading={loading} />
    </div>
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
    <section className="lg:col-span-2 rounded-xl border border-[#1e2330] bg-[#10131E]">
      <header className="flex items-center justify-between border-b border-[#1e2330] px-5 py-4">
        <h2 className="text-sm font-semibold text-white">Knowledge Base Activity</h2>
        <Link
          href="/memory"
          className="flex items-center gap-1 text-xs font-medium text-indigo-400 hover:text-indigo-300"
        >
          Explore <ChevronRight size={13} />
        </Link>
      </header>

      <div className="divide-y divide-[#1e2330]">
        {loading && <PanelLoading label="Loading knowledge base..." />}

        {!loading && documents.length === 0 && (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            No documents indexed yet. Upload documents on the Memory page to start chunking.
          </p>
        )}

        {!loading &&
          documents.map((doc) => (
            <article key={doc.id} className="flex items-center gap-3 px-5 py-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#212638] bg-[#181C2A]">
                <FileText size={17} className="text-indigo-400" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="truncate text-sm font-medium text-slate-100">
                  {doc.filename}
                </h3>
                <p className="mt-1 truncate text-xs text-slate-500">
                  {doc.collection} · {doc.chunks} chunk
                  {doc.chunks === 1 ? "" : "s"} · {formatRelativeTime(doc.created_at)}
                </p>
              </div>
              <CheckCircle2 size={16} className="shrink-0 text-emerald-400" aria-label="Indexed" />
            </article>
          ))}
      </div>
    </section>
  );
}

function PanelLoading({ label }: { label: string }) {
  return (
    <div className="flex items-center justify-center gap-2 px-5 py-10 text-sm text-slate-500">
      <span
        aria-hidden="true"
        className="h-4 w-4 animate-spin rounded-full border-2 border-slate-600 border-t-transparent"
      />
      {label}
    </div>
  );
}
