import { ShieldCheck, Route, ClipboardCheck } from "lucide-react";

export function FeatureCards() {
  return (
    <section
      aria-label="Agent pipeline architecture"
      className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-3"
    >
      <Card
        icon={<ShieldCheck size={22} className="text-light-tertiary" />}
        accent="text-light-tertiary"
        title="Guardrail-first"
        badge="Prompt Analysis"
        description="Every user prompt is pre-scanned and sanitized for structural payload threats and prompt injections before agent hand-off."
      />
      <Card
        icon={<Route size={22} className="text-good" />}
        accent="text-good"
        title="Parallel research"
        badge="Web + Vector Check"
        description="Orchestrator spawns concurrent query tasks directly querying live search indexes and vector DB embeddings."
      />
      <Card
        icon={<ClipboardCheck size={22} className="text-warn" />}
        accent="text-warn"
        title="Verified citations"
        badge="Accuracy Flags"
        description="Claims are cross-compared dynamically. Sources lacking cryptographic or structural proof are flagged for evaluation."
      />
    </section>
  );
}

function Card({
  title,
  description,
  icon,
  badge,
  accent,
}: {
  title: string;
  description: string;
  icon: React.ReactNode;
  badge: string;
  accent: string;
}) {
  return (
    <article className="flex h-full flex-col gap-4 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-sm bg-light-surface-container-high">
          {icon}
        </div>
        <span className={`font-label text-label-sm uppercase tracking-wider ${accent}`}>{badge}</span>
      </div>
      <div>
        <h2 className="mb-1.5 font-title text-title-lg text-light-on-surface">{title}</h2>
        <p className="text-pretty text-body-md text-light-on-surface-variant">{description}</p>
      </div>
    </article>
  );
}
