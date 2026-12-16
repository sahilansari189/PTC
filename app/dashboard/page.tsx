import Dashboard from "./profile";
import "./dashboard.css";
export const metadata = {
  title: "My builder profile | Prayagraj Tech Community",
  robots: { index: false, follow: false },
};
export default function MemberPage() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  return (
    <Dashboard
      config={
        url?.startsWith("https://") && key?.startsWith("sb_publishable_")
          ? { url, key }
          : undefined
      }
    />
  );
}
