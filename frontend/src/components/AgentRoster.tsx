import Link from "next/link";
import { ChevronRight } from "lucide-react";

// Static reference roster of the pipeline workers (display only).
const AGENTS = [
  { name: "Guardrail Sanitizer", id: "agent-guard-01", role: "Prompt injection & schema check", status: "Active", latency: "42 ms", runs: "342" },
  { name: "Vector Retriever", id: "agent-vec-04", role: "Dense & sparse chunk lookup", status: "Running", latency: "185 ms", runs: "298" },
  { name: "Web Indexer", id: "agent-web-02", role: "Live academic & technical crawl", status: "Running", latency: "610 ms", runs: "214" },
  { name: "Citation Verifier", id: "agent-cite-03", role: "Cross-claim provenance audit", status: "Active", latency: "340 ms", runs: "318" },
];

export function AgentRoster() {
  return (
    <section
      aria-label="Active agent roster"
      className="overflow-hidden rounded-md border border-light-outline-variant bg-light-surface-container-lowest"
    >
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-light-outline-variant px-6 py-4">
        <div>
          <h2 className="font-title text-title-lg text-light-on-surface">Orchestration Agent Roster</h2>
          <p className="text-body-md text-light-on-surface-variant">
            Specialized workers executing parallel retrieval, verification, and synthesis
          </p>
        </div>
        <Link
          href="/workflows"
          className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm border border-light-outline-variant px-3.5 py-2 font-label text-label-md text-light-on-surface transition-colors duration-150 hover:bg-light-surface-container"
        >
          Inspect Live Workflows <ChevronRight size={15} />
        </Link>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead className="border-b border-light-outline-variant bg-light-surface-container-low">
            <tr>
              {["Agent", "Role", "Status"].map((h) => (
                <th key={h} scope="col" className="px-6 py-3 font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">{h}</th>
              ))}
              {["Avg Latency", "Runs Today"].map((h) => (
                <th key={h} scope="col" className="px-6 py-3 text-right font-label text-label-md uppercase tracking-wider text-light-on-surface-variant">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-light-outline-variant">
            {AGENTS.map((a) => (
              <tr key={a.id} className="transition-colors duration-150 hover:bg-light-surface-container">
                <td className="px-6 py-4">
                  <p className="font-title text-title-md text-light-on-surface">{a.name}</p>
                  <p className="font-mono text-mono-md text-light-on-surface-variant">{a.id}</p>
                </td>
                <td className="px-6 py-4 text-body-md text-light-on-surface-variant">{a.role}</td>
                <td className="whitespace-nowrap px-6 py-4">
                  <span className={`rounded-full px-2.5 py-0.5 font-label text-label-sm ${a.status === "Active" ? "bg-good text-on-good" : "bg-info text-on-info"}`}>
                    {a.status}
                  </span>
                </td>
                <td className="whitespace-nowrap px-6 py-4 text-right font-mono text-mono-md tabular-nums text-light-on-surface">{a.latency}</td>
                <td className="whitespace-nowrap px-6 py-4 text-right font-mono text-mono-md tabular-nums text-light-on-surface">{a.runs}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
