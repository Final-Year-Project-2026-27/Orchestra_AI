import { Wrench } from "lucide-react";

export default function ToolsPage() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-3 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-md border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface-variant">
        <Wrench size={26} aria-hidden="true" />
      </div>
      <h1 className="font-headline text-headline-md text-light-on-surface">Nothing is written here yet</h1>
      <p className="max-w-sm text-body-md text-light-on-surface-variant">
        Tools &amp; connectors are not available yet. They will show up on this page once they are ready.
      </p>
    </div>
  );
}
