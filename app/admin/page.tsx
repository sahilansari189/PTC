import Dashboard from "./dashboard";
import "./admin.css";
export const metadata = {
  title: "Content studio | Prayagraj Tech Community",
  robots: { index: false, follow: false },
};
export default function Admin() {
  const url = process.env.SUPABASE_URL,
    key = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!url?.startsWith("https://") || !key?.startsWith("sb_publishable_"))
    return (
      <main className="wrap">
        <h2>Admin sign-in unavailable</h2>Configure the Supabase HTTPS URL and
        publishable key.
      </main>
    );
  return <Dashboard url={url} apiKey={key} />;
}
