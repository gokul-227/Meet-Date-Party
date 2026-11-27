import "./globals.css";
import "./states.css";
import "./social.css";
import "./dating.css";
export const metadata = {
  title: "Meet-Date-Party — Meet. Connect. Belong.",
  description: "One community for creators, real connections and dating.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
