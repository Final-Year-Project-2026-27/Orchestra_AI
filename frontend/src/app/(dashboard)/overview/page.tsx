import { Activity, Users, Database, Zap } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { ResearchOverview } from "@/components/ResearchOverview";

export default function OverviewPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        title="System Overview"
        subtitle="High-level metrics and active orchestration state of your Orchestra AI cluster."
      />

      <section
        aria-label="Cluster metrics"
        className="grid grid-cols-1 items-stretch gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard title="Active Agents" value="12" icon={<Users size={22} className="text-light-tertiary" />} />
        <StatCard title="Workflows Live" value="4" icon={<Activity size={22} className="text-good" />} />
        <StatCard title="Memory Used" value="1.2 GB" icon={<Database size={22} className="text-warn" />} />
        <StatCard title="Tasks / Hour" value="342" icon={<Zap size={22} className="text-light-primary" />} />
      </section>

      <ResearchOverview />
    </div>
  );
}

function StatCard({ title, value, icon }: { title: string; value: string; icon: React.ReactNode }) {
  return (
    <article className="flex h-full items-center gap-4 rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-5">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-sm bg-light-surface-container-high">
        {icon}
      </div>
      <div>
        <p className="text-body-md text-light-on-surface-variant">{title}</p>
        <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">{value}</p>
      </div>
    </article>
  );
}
