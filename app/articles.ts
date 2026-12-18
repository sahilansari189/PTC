import type { SupabaseClient } from "@supabase/supabase-js";
export type SubmissionRow = {
  id: string;
  title: string;
  author: string;
  tag: string;
  body?: string;
  images?: string[];
  live?: string;
  review: string;
  created_at: string;
};
export async function articles(
  db: SupabaseClient,
  method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE",
  body?: object,
  review = false,
  author = false,
) {
  const {
    data: { session },
  } = await db.auth.getSession();
  if (!session) throw Error("Please sign in again.");
  const response = await fetch(
    "/api/articles" + (review ? "?review=1" : author ? "?author=1" : ""),
    {
      method,
      cache: "no-store",
      headers: {
        ...(body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        Authorization: "Bearer " + session.access_token,
      },
      body:
        body instanceof FormData
          ? body
          : body
            ? JSON.stringify(body)
            : undefined,
    },
  );
  const result = await response.json();
  if (!response.ok) throw Error(result.error || "Please retry.");
  return result;
}
