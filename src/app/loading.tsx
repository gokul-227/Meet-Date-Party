import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <main className="standalone-state state-loading" aria-busy="true">
      <section className="state-card" role="status" aria-live="polite">
        <div className="state-spinner" aria-hidden="true" />
        <span className="sr-only">Loading</span>
        <div className="state-loading-lines" aria-hidden="true">
          <Skeleton width="55%" height={16} />
          <Skeleton width="75%" height={11} />
          <Skeleton width="40%" height={11} />
        </div>
      </section>
    </main>
  );
}
