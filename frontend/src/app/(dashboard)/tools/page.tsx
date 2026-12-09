"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BadgeCheck,
  Database,
  FileDown,
  FileText,
  Plus,
  Search,
  ShieldCheck,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { PageHero } from "@/components/PageHero";

type ToolCategory = "retrieval" | "verification" | "export";
type ToolStatus = "Connected" | "Enforced" | "Rate Limited";
type CategoryFilter = "all" | ToolCategory;

type Connector = {
  id: string;
  name: string;
  category: ToolCategory;
  status: ToolStatus;
  telemetry: string;
  description: string;
  icon: LucideIcon;
};

const INITIAL_TOOLS: Connector[] = [
  {
    id: "tool_web_search_v2",
    name: "Tavily Web Search",
    category: "retrieval",
    status: "Connected",
    telemetry: "1,420 calls · 310 ms",
    description: "Searches the web for current sources to ground agent research.",
    icon: Search,
  },
  {
    id: "tool_supabase_vec",
    name: "pgvector Knowledge Store",
    category: "retrieval",
    status: "Connected",
    telemetry: "3,890 calls · 48 ms",
    description: "Retrieves relevant knowledge from the shared vector store.",
    icon: Database,
  },
  {
    id: "tool_doc_ingest",
    name: "PDF & TXT Chunker",
    category: "export",
    status: "Connected",
    telemetry: "612 docs · 190 ms",
    description: "Extracts and chunks uploaded documents for retrieval.",
    icon: FileText,
  },
  {
    id: "tool_guardrail_v1",
    name: "Prompt Guardrail Scanner",
    category: "verification",
    status: "Enforced",
    telemetry: "342 scans · 38 ms",
    description: "Checks prompts and content against safety guardrails.",
    icon: ShieldCheck,
  },
  {
    id: "tool_cite_verifier",
    name: "Groundedness Citation Audit",
    category: "verification",
    status: "Connected",
    telemetry: "94.2% pass · 280 ms",
    description: "Audits generated claims against their cited sources.",
    icon: BadgeCheck,
  },
  {
    id: "tool_export_pdf",
    name: "Report PDF & MD Exporter",
    category: "export",
    status: "Rate Limited",
    telemetry: "184 exports · 120 ms",
    description: "Formats completed research reports as PDF or Markdown.",
    icon: FileDown,
  },
];

const CATEGORY_LABELS: Record<ToolCategory, string> = {
  retrieval: "Search & Retrieval",
  verification: "Verification",
  export: "Export & Parsing",
};

const FILTERS: { id: CategoryFilter; label: string }[] = [
  { id: "all", label: "All Tools" },
  { id: "retrieval", label: "Search & Retrieval" },
  { id: "verification", label: "Verification" },
  { id: "export", label: "Export & Parsing" },
];

const ENABLED_STORAGE_KEY = "orchestra.ai.tools.enabled";

function initialEnabledState() {
  return Object.fromEntries(INITIAL_TOOLS.map((tool) => [tool.id, true]));
}

function statusStyle(status: ToolStatus | "Disabled") {
  if (status === "Rate Limited") return "bg-[#FBF2E3] text-[#8A5A06]";
  if (status === "Disabled") return "bg-[#EEF0F4] text-[#62656D]";
  return "bg-[#EAF4EE] text-[#1D6B45]";
}

export default function ToolsPage() {
  const [tools, setTools] = useState(INITIAL_TOOLS);
  const [enabledById, setEnabledById] = useState<Record<string, boolean>>(initialEnabledState);
  const [storageLoaded, setStorageLoaded] = useState(false);
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const [showRegistration, setShowRegistration] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [toolId, setToolId] = useState("");
  const [category, setCategory] = useState<ToolCategory>("retrieval");
  const [description, setDescription] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ENABLED_STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const toggles = Object.entries(parsed).reduce<Record<string, boolean>>(
            (result, [id, value]) => {
              if (typeof value === "boolean") result[id] = value;
              return result;
            },
            {},
          );
          setEnabledById((current) => ({ ...current, ...toggles }));
        }
      }
    } catch (error) {
      console.error("Could not load tool preferences", error);
    } finally {
      setStorageLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!storageLoaded) return;
    try {
      window.localStorage.setItem(ENABLED_STORAGE_KEY, JSON.stringify(enabledById));
    } catch (error) {
      console.error("Could not save tool preferences", error);
    }
  }, [enabledById, storageLoaded]);

  const visibleTools = useMemo(
    () => (filter === "all" ? tools : tools.filter((tool) => tool.category === filter)),
    [filter, tools],
  );
  const summary = tools.reduce(
    (counts, tool) => {
      if (!enabledById[tool.id]) counts.disabled += 1;
      else if (tool.status === "Rate Limited") counts.degraded += 1;
      else counts.healthy += 1;
      return counts;
    },
    { healthy: 0, degraded: 0, disabled: 0 },
  );

  const registerTool = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanId = toolId.trim();
    if (!cleanName || !cleanId) {
      setFormError("Enter a connector name and tool ID.");
      return;
    }
    if (tools.some((tool) => tool.id.toLowerCase() === cleanId.toLowerCase())) {
      setFormError("That tool ID is already registered.");
      return;
    }

    setTools((current) => [
      {
        id: cleanId,
        name: cleanName,
        category,
        status: "Connected",
        telemetry: "Custom connector · local",
        description: description.trim() || "Custom connector registered in this session.",
        icon: Wrench,
      },
      ...current,
    ]);
    setEnabledById((current) => ({ ...current, [cleanId]: true }));
    setFilter("all");
    setName("");
    setToolId("");
    setDescription("");
    setFormError(null);
    setShowRegistration(false);
  };

  return (
    <div className="space-y-6">
      <PageHero
        title="Tools & Connectors"
        subtitle="Manage external search indexes, vector stores, document parsers, and guardrail utilities available to Orchestra AI agents."
        aside={
          <button
            type="button"
            onClick={() => {
              setShowRegistration((shown) => !shown);
              setFormError(null);
            }}
            className="inline-flex items-center gap-2 rounded-[9px] bg-white px-4 py-2.5 font-label text-label-lg text-[#18191D] transition-colors hover:bg-[#EEF0F4]"
          >
            {showRegistration ? <X size={17} /> : <Plus size={17} />}
            {showRegistration ? "Close" : "Register Tool"}
          </button>
        }
      >
        <div className="-mb-2 mt-1 flex flex-col gap-4 border-t border-[#2C2E34] pt-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Tool categories">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              const label =
                item.id === "all" ? `${item.label} (${tools.length})` : item.label;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(item.id)}
                  className={`rounded-full px-3.5 py-2 font-label text-label-md transition-colors ${
                    active
                      ? "bg-white text-[#18191D]"
                      : "bg-[#2C2E34] text-[#C4C7CE] hover:bg-[#3A3C43]"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="font-mono text-mono-md tabular-nums text-[#C4C7CE]" aria-live="polite">
            {summary.healthy} healthy · {summary.degraded} degraded
            {summary.disabled > 0 ? ` · ${summary.disabled} disabled` : ""}
          </p>
        </div>
      </PageHero>

      {showRegistration && (
        <section
          aria-labelledby="register-tool-heading"
          className="rounded-[12px] border border-[#D6D9DF] bg-white p-5 sm:p-6"
        >
          <div className="mb-5">
            <h2 id="register-tool-heading" className="font-headline text-title-lg text-[#18191D]">
              Register a custom connector
            </h2>
            <p className="mt-1 text-body-md text-[#62656D]">
              This connector is added to the current page session.
            </p>
          </div>
          <form onSubmit={registerTool} className="grid gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5 font-label text-label-md text-[#62656D]">
              Connector name
              <input
                required
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="rounded-[9px] border border-[#D6D9DF] bg-white px-3 py-2.5 text-body-md text-[#18191D] outline-none focus:border-[#62656D]"
                placeholder="Internal Search"
              />
            </label>
            <label className="flex flex-col gap-1.5 font-label text-label-md text-[#62656D]">
              Tool ID
              <input
                required
                value={toolId}
                onChange={(event) => setToolId(event.target.value)}
                className="rounded-[9px] border border-[#D6D9DF] bg-white px-3 py-2.5 font-mono text-mono-md text-[#18191D] outline-none focus:border-[#62656D]"
                placeholder="tool_internal_search"
              />
            </label>
            <label className="flex flex-col gap-1.5 font-label text-label-md text-[#62656D]">
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value as ToolCategory)}
                className="rounded-[9px] border border-[#D6D9DF] bg-white px-3 py-2.5 text-body-md text-[#18191D] outline-none focus:border-[#62656D]"
              >
                {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 font-label text-label-md text-[#62656D]">
              Description
              <input
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                className="rounded-[9px] border border-[#D6D9DF] bg-white px-3 py-2.5 text-body-md text-[#18191D] outline-none focus:border-[#62656D]"
                placeholder="What this connector provides"
              />
            </label>
            {formError && (
              <p role="alert" className="text-label-md text-[#B3261E] md:col-span-2">
                {formError}
              </p>
            )}
            <div className="flex justify-end md:col-span-2">
              <button
                type="submit"
                className="rounded-[9px] bg-[#18191D] px-4 py-2.5 font-label text-label-lg text-white transition-colors hover:bg-[#2C2E34]"
              >
                Add connector
              </button>
            </div>
          </form>
        </section>
      )}

      <section
        role="tabpanel"
        aria-label={filter === "all" ? "All tools" : CATEGORY_LABELS[filter]}
        className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
      >
        {visibleTools.map((tool) => {
          const enabled = enabledById[tool.id] ?? true;
          const status = enabled ? tool.status : "Disabled";
          const Icon = tool.icon;
          return (
            <article
              key={tool.id}
              className="flex h-full flex-col rounded-[12px] border border-[#D6D9DF] bg-white p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-[#EEF0F4] text-[#18191D]">
                  <Icon size={20} aria-hidden="true" />
                </span>
                <span className={`rounded-full px-2.5 py-1 font-label text-label-sm ${statusStyle(status)}`}>
                  {status}
                </span>
              </div>
              <div className="mt-5 flex-1">
                <h2 className="font-headline text-title-lg text-[#18191D]">{tool.name}</h2>
                <p className="mt-1 font-mono text-mono-md text-[#62656D]">{tool.id}</p>
                <span className="mt-3 inline-flex rounded-full bg-[#F2F3F5] px-2.5 py-1 font-label text-label-sm text-[#62656D]">
                  {CATEGORY_LABELS[tool.category]}
                </span>
                <p className="mt-3 text-body-md leading-6 text-[#62656D]">{tool.description}</p>
              </div>
              <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#D6D9DF] pt-4">
                <p className="font-mono text-mono-md tabular-nums text-[#62656D]">{tool.telemetry}</p>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enabled}
                  onClick={() =>
                    setEnabledById((current) => ({ ...current, [tool.id]: !enabled }))
                  }
                  className={`rounded-full px-3 py-1.5 font-label text-label-sm transition-colors ${
                    enabled
                      ? "bg-[#EAF4EE] text-[#1D6B45] hover:bg-[#DCEFE3]"
                      : "bg-[#EEF0F4] text-[#62656D] hover:bg-[#E1E4EA]"
                  }`}
                >
                  {enabled ? "Enabled" : "Disabled"}
                </button>
              </footer>
            </article>
          );
        })}
      </section>
    </div>
  );
}
