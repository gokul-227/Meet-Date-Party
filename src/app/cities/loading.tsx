import { CitiesHubSkeleton } from "@/components/hubs/cities-hub";

export default function CitiesLoading() {
  return (
    <main className="mdp-main" id="main-content" style={{ maxWidth: 1180, margin: "0 auto", padding: 16 }}>
      <CitiesHubSkeleton />
    </main>
  );
}
