import { Check, Cpu, Database, HardDrive } from "lucide-react";
import { PageHero } from "@/components/PageHero";
import { MemoryHistory } from "@/components/MemoryHistory";

function UsageCard({
  icon: Icon,
  title,
  value,
  limit,
  percent,
  caption,
  progressColor,
}: {
  icon: typeof Cpu;
  title: string;
  value: string;
  limit: string;
  percent: number;
  caption: string;
  progressColor: string;
}) {
  return (
    <article className="rounded-[12px] border border-[#D6D9DF] bg-white p-5 sm:p-6">
      <header className="mb-6 flex items-center gap-3">
        <span className="flex h-10 w-10 items-center justify-center rounded-[9px] bg-[#EEF0F4] text-[#18191D]">
          <Icon size={19} aria-hidden="true" />
        </span>
        <h2 className="font-headline text-title-md text-[#18191D]">{title}</h2>
      </header>
      <div className="mb-2 flex items-end justify-between gap-3">
        <span className="font-mono text-3xl font-semibold tabular-nums tracking-tight text-[#18191D]">
          {value}
        </span>
        <span className="pb-1 font-mono text-mono-md tabular-nums text-[#62656D]">{limit}</span>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-[#EEF0F4]"
        role="progressbar"
        aria-label={title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className={`h-full rounded-full ${progressColor}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-label-md text-[#62656D]">{caption}</p>
    </article>
  );
}

export default function MemoryPage() {
  return (
    <div className="space-y-6">
      <PageHero
        title="Memory & Tokens"
        subtitle="Your research history, exported reports, and vector storage allocation."
        aside={
          <span className="inline-flex items-center rounded-full bg-[#2C2E34] px-3.5 py-2 font-label text-label-md text-[#F5F6F8]">
            Pro Plan · Active
          </span>
        }
      />

      <section
        aria-label="Plan allocation"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        <UsageCard
          icon={Cpu}
          title="Token Usage (Cycle)"
          value="7.8M"
          limit="/ 10M limit"
          percent={78}
          caption="78% of monthly allocation used"
          progressColor="bg-[#2A5A9E]"
        />
        <UsageCard
          icon={HardDrive}
          title="Vector Storage"
          value="1.2 GB"
          limit="/ 5.0 GB"
          percent={24}
          caption="24% of vector storage used"
          progressColor="bg-[#1D6B45]"
        />
        <article className="rounded-[12px] border border-[#D6D9DF] bg-white p-5 sm:p-6">
          <header className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-[9px] bg-[#EEF0F4] text-[#18191D]">
                <Database size={19} aria-hidden="true" />
              </span>
              <h2 className="font-headline text-title-md text-[#18191D]">Pro Plan</h2>
            </div>
            <span className="rounded-full bg-[#EAF4EE] px-2.5 py-1 font-label text-label-sm text-[#1D6B45]">
              ACTIVE
            </span>
          </header>
          <ul className="mt-6 space-y-3">
            {["10M tokens per month", "5 GB vector storage", "Up to 15 parallel agents"].map(
              (benefit) => (
                <li key={benefit} className="flex items-center gap-2.5 text-body-md text-[#62656D]">
                  <Check size={16} className="shrink-0 text-[#1D6B45]" aria-hidden="true" />
                  {benefit}
                </li>
              ),
            )}
          </ul>
        </article>
      </section>

      <MemoryHistory />
    </div>
  );
}
