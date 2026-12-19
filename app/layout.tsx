import type { Metadata } from "next";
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
const homeTitle = "Prayagraj Tech Community | Local Tech Meetups & Builders";
const homeDescription =
  "Find tech meetups, local builders, and community projects in Prayagraj (Allahabad). Meet people to learn, build, and collaborate with.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: homeTitle,
  description: homeDescription,
  openGraph: {
    siteName: "Prayagraj Tech Community",
    locale: "en_IN",
  },
  twitter: { card: "summary_large_image" },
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
