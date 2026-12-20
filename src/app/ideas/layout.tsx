// Shell of the free ideas tool: public top bar, content and footer. No sign-in needed to use anything here.
import { AuthGateProvider, GatePrompts } from "@/components/auth-gate";
import { PublicBar } from "@/components/public-bar";
import { PublicFooter } from "@/components/public/kit";
import "@/app/public-kit.css";
import "./ideas.css";

export default function IdeasLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGateProvider>
      <div className="pk ideas">
        <PublicBar active="events" />
        <main className="pk-main" id="main-content">
          <GatePrompts />
          {children}
        </main>
        <PublicFooter />
      </div>
    </AuthGateProvider>
  );
}
