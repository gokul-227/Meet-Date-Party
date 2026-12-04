import { Skeleton } from "@/components/ui";

/** Loading placeholder shaped like a dating profile card. */
export function ProfileCardSkeleton({ label = "Loading" }: { label?: string }) {
  return (
    <div className="dating-skeleton" role="status" aria-busy="true" aria-label={label}>
      <Skeleton height={0} style={{ aspectRatio: "4 / 5", height: "auto", borderRadius: 8 }} />
      <Skeleton width="55%" height={16} />
      <Skeleton width="85%" />
      <Skeleton width="40%" />
    </div>
  );
}
