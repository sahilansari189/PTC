import type { SupabaseClient } from "@supabase/supabase-js";
export type Profile = {
  topic?: string;
  status: string;
  name: string;
  role: string;
  interests: string;
  github: string;
  linkedin: string;
  showEmail: boolean;
  image: string;
  slug: string;
  open: boolean;
};
export async function request(db: SupabaseClient, email: string, body?: FormData) {
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session || session.user.email !== email)
    throw Error("Sign in again to load your profile.");
  const response = await fetch("/api/member", {
    method: body ? "POST" : "GET",
    headers: { Authorization: "Bearer " + session.access_token },
    cache: "no-store",
    body,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || "Unable to load profile.");
  return data as Profile;
}
