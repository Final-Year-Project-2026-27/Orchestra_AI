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

      // Create the run on the server. The backend starts the planner itself.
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
    <div className="flex flex-col gap-3">
      {uploadedFile && (
        <div className="flex w-fit max-w-full items-center gap-2 rounded-sm bg-light-primary-container px-3 py-2">
          <div className="flex min-w-0 items-center gap-2 text-body-md text-hero-ink">
            <Upload size={14} className="shrink-0" />
            <span className="max-w-[260px] truncate">{uploadedFile.name}</span>
            <span className="shrink-0 font-mono text-mono-md text-hero-muted">
              {(uploadedFile.size / 1024).toFixed(0)} KB
            </span>
          </div>
          <button
            type="button"
            onClick={handleRemoveFile}
            className="shrink-0 text-hero-muted transition-colors hover:text-hero-ink"
            aria-label="Remove file"
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-2 pl-4 text-light-on-surface focus-within:ring-2 focus-within:ring-light-tertiary sm:flex-nowrap">
        <input
          type="text"
          aria-label="Ask a research question"
          className="min-w-0 flex-1 truncate border-none bg-transparent p-1.5 font-body text-body-lg text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none"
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
          className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-sm transition-colors duration-150 ${
            uploadedFile
              ? "bg-good text-on-good"
              : "bg-light-surface-container-high text-light-on-surface-variant hover:text-light-on-surface"
          }`}
          title="Upload PDF or TXT"
          aria-label="Upload PDF or TXT"
        >
          <Upload size={18} />
        </button>

        <span className="hidden shrink-0 px-2 font-mono text-mono-md text-light-on-surface-variant lg:inline-block">
          ctrl + enter
        </span>

        <button
          type="button"
          onClick={handleRun}
          disabled={isSubmitting}
          className="inline-flex shrink-0 items-center gap-2 rounded-sm bg-light-primary px-4 py-2.5 font-label text-label-lg text-light-on-primary transition-colors duration-150 hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Starting..." : "Run Orchestration"}
          {!isSubmitting && <Play size={14} fill="currentColor" />}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-sm bg-light-error-container px-3 py-2 text-body-md text-light-on-error-container">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {suggestions.map((sugg, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => setQuery(sugg)}
            className="rounded-full bg-light-primary-container px-3.5 py-1.5 text-left font-label text-label-md text-hero-muted transition-colors duration-150 hover:text-hero-ink"
          >
            {sugg}
          </button>
        ))}
      </div>
    </div>
  );
}
