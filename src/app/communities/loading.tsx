import { CommunitiesHubSkeleton } from "@/components/hubs/communities-hub";

export default function CommunitiesLoading() {
  return (
    <main className="mdp-main" id="main-content" style={{ maxWidth: 1180, margin: "0 auto", padding: 16 }}>
      <CommunitiesHubSkeleton />
    </main>
  );
}
