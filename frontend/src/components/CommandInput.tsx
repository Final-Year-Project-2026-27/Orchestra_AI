"use client";
import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Play, Upload, X } from "lucide-react";
import { createRun } from "@/lib/api";
import { getFirebaseIdToken } from "@/lib/firebase";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000";

export function CommandInput() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const suggestions = [
    "How are companies mitigating prompt injection in RAG?",
    "Compare vector DB performance overheads at scale",
    "Recent consensus on multi-agent safety boundaries",
    "Summarize agent self-healing loops",
  ];

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowedExtensions = [".pdf", ".txt"];
    const hasExtension = allowedExtensions.some((ext) =>
      file.name.toLowerCase().endsWith(ext),
    );
    if (!hasExtension) {
      setError("Only PDF and TXT files are supported.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("File size must be less than 5MB.");
      return;
    }

    setUploadedFile(file);
    setError(null);
  };

  const handleRemoveFile = () => {
    setUploadedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleRun = async () => {
    if (isSubmitting) return;
    const submittedQuery = query.trim();
    if (!submittedQuery) return;

    setIsSubmitting(true);
    setError(null);

    try {
      // Upload file first if present
      let documentId: string | undefined;
      if (uploadedFile) {
        let token: string;
        try {
          token = await getFirebaseIdToken();
        } catch {
          setError("You are logged out. Please log in again.");
          return;
        }

        const formData = new FormData();
        formData.append("file", uploadedFile);

        // Do NOT set Content-Type here; the browser adds it for file uploads.
        const response = await fetch(`${API_BASE}/api/documents/upload`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });

        if (!response.ok) {
          const detail = await response.text();
          console.error("Upload failed:", response.status, detail);
          let reason = "";
          try {
            const parsed = JSON.parse(detail);
            reason = parsed.error || parsed.detail || "";
          } catch {
            reason = "";
          }
          setError(
            `Failed to upload document (${response.status}).${reason ? " " + reason : ""}`,
          );
          return;
        }

        const data = await response.json();
        documentId = data.document_id;
      }

      const sessionId = crypto.randomUUID();
      const timestamp = new Date().toISOString();
      saveResearchSession({
        id: sessionId,
        query: submittedQuery,
        status: "running",
        plan: [],
        steps: [],
        thread_id: undefined,
        document_id: documentId,
        created_at: timestamp,
        updated_at: timestamp,
      });

      setUploadedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      const run = await createRun(submittedQuery, documentId ? [documentId] : []);

      setUploadedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      router.push(`/workflows?run=${encodeURIComponent(run.id)}`);
    } catch (err) {
      console.error("Run failed:", err);
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      handleRun();
    }
  };

  return (
    <div className="w-full max-w-4xl mb-12 flex flex-col gap-4">
      {uploadedFile && (
        <div className="flex items-center gap-2 bg-[#1A1F2C] border border-[#2A3143] rounded-lg px-3 py-2 w-fit max-w-full">
          <div className="flex items-center gap-2 text-sm text-slate-300 min-w-0">
            <Upload size={14} className="shrink-0" />
            <span className="truncate max-w-[260px]">{uploadedFile.name}</span>
            <span className="text-xs text-slate-500 shrink-0">
              {(uploadedFile.size / 1024).toFixed(0)} KB
            </span>
          </div>
          <button
            type="button"
            onClick={handleRemoveFile}
            className="text-slate-500 hover:text-rose-400 transition-colors shrink-0"
            aria-label="Remove file"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 bg-[#131622] border border-[#212638] rounded-xl pl-4 pr-3 py-3 shadow-lg focus-within:border-indigo-500 transition-colors">
        <input
          type="text"
          className="flex-1 min-w-0 bg-transparent text-slate-200 placeholder-slate-500 focus:outline-none truncate"
          placeholder="Ask a question..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
        />

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.txt"
          className="hidden"
          onChange={handleFileSelect}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className={`shrink-0 p-2 rounded-lg transition-colors ${
            uploadedFile
              ? "bg-emerald-600/20 text-emerald-400"
              : "bg-[#1A1F2C] text-slate-400 hover:text-slate-200 hover:bg-[#212638]"
          }`}
          title="Upload PDF or TXT"
        >
          <Upload size={16} />
        </button>

        <span className="text-xs text-slate-500 hidden lg:inline-block shrink-0">
          ctrl + enter
        </span>

        <button
          type="button"
          onClick={handleRun}
          disabled={isSubmitting}
          className="shrink-0 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 disabled:cursor-not-allowed text-white text-sm font-medium px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
        >
          {isSubmitting ? "Uploading..." : "Run Orchestration"}
          {!isSubmitting && <Play size={14} fill="currentColor" />}
        </button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-rose-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2 text-xs">
        {suggestions.map((sugg, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setQuery(sugg)}
            className="px-3 py-1.5 rounded-full border border-[#212638] bg-[#0A0D15] text-slate-400 hover:text-slate-200 hover:border-slate-600 transition-colors"
          >
            {sugg}
          </button>
        ))}
      </div>
    </div>
  );
}