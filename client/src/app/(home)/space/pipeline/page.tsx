import { PipelineIso } from "@/components/sidebar-iso-icons";

export const metadata = { title: "Agent Pipeline" };

export default function AgentPipelinePage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-10 text-center">
      <PipelineIso className="size-24 text-neutral-800 dark:text-neutral-200" grid />
      <h1 className="text-2xl font-semibold tracking-tight">Agent Pipeline</h1>
      <p className="max-w-sm text-sm text-muted-foreground">
        Chain agents into workflows, where one agent&apos;s output feeds the next. Coming soon.
      </p>
    </div>
  );
}
