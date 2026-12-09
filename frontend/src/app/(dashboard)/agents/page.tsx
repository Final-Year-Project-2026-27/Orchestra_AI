import { Network } from "lucide-react";
import { CommandInput } from "@/components/CommandInput";
import { FeatureCards } from "@/components/FeatureCards";
import { AgentRoster } from "@/components/AgentRoster";
import { PageHero } from "@/components/PageHero";

export default function AgentsPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHero
        title="Ask a question. Watch the agents work."
        subtitle="Initiate automated deep-dive parallel research with real-time multi-agent tracing and fact-checking."
        aside={
          <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-light-primary-container px-3.5 py-1.5 font-label text-label-md text-hero-ink">
            <Network size={16} aria-hidden="true" />
            12 Agents Ready
          </span>
        }
      >
        <CommandInput />
      </PageHero>
      <FeatureCards />
      <AgentRoster />
    </div>
  );
}
