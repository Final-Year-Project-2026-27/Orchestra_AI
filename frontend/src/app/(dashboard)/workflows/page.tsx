import { Suspense } from "react";
import { TaskExecutionView, WorkflowHero } from "@/components/TaskExecutionView";

export default function WorkflowsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-col gap-6">
          <WorkflowHero />
          <p className="text-body-md text-light-on-surface-variant">Loading workflow...</p>
        </div>
      }
    >
      <TaskExecutionView />
    </Suspense>
  );
}
