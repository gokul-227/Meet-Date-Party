// Shell of the free ideas tool: public top bar, content and footer. No sign-in needed to use anything here.
import { AuthGateProvider, GatePrompts } from "@/components/auth-gate";
import { PublicBar } from "@/components/public-bar";
import { PublicFooter } from "@/components/public/kit";
import { viewer } from "@/lib/security";
import "@/app/public-kit.css";
import "./ideas.css";

export default async function IdeasLayout({ children }: { children: React.ReactNode }) {
  const signedIn = !!(await viewer());
  return (
    <AuthGateProvider signedIn={signedIn}>
      <div className="pk ideas">
        <PublicBar active="events" signedIn={signedIn} />
        <main className="pk-main" id="main-content">
          <GatePrompts />
          {children}
        </main>
        <PublicFooter />
      </div>
    </AuthGateProvider>
  );
}
