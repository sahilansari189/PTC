import { siteUrl } from "./site-url";
import SiteAnalytics from "./site-analytics";
import { catalog } from "./database";
export const dynamic = "force-dynamic";
import "@fontsource-variable/geist";
import "@fontsource/jetbrains-mono/latin-500.css";
import "./style.css";
import "./navbar.css";
import "./hero.css";
import "./home.css";
import "./pages.css";
import "./motion.css";
import "./builder-card.css";
import { Shell } from "./ui";
export const metadata = {
  metadataBase: new URL(siteUrl()),
  title: "Prayagraj Tech Community • Where Prayagraj Builds.",
  description:
    "The Sangam of Technology, Talent & Ideas. Find events, projects and collaborators in Prayagraj.",
};
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const data = await catalog("socials");
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  const config =
    url?.startsWith("https://") && key?.startsWith("sb_publishable_")
      ? { url, key }
      : undefined;
  return (
    <html lang="en">
      <body>
        <Shell {...data} config={config}>
          {children}
        </Shell>
        <SiteAnalytics />
      </body>
    </html>
  );
}
