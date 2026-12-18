import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

// Stable public identifier independent of name edits. Never expose the application ID.
export function builderId(id: string) {
  const h = createHash("sha256")
    .update("ptc:builder:" + id)
    .digest("hex");
  return [
    h.slice(0, 8),
    h.slice(8, 12),
    "5" + h.slice(13, 16),
    "a" + h.slice(17, 20),
    h.slice(20, 32),
  ].join("-");
}
export async function review(
  server: SupabaseClient,
  id: string,
  decision: "approve" | "reject" | "revoke" | "restore",
  onChange?: (email: string) => Promise<void>,
) {
  const { data, error } = await server
    .from("applications")
    .select("payload")
    .eq("id", id)
    .eq("payload->>type", "join")
    .maybeSingle();
  if (error || !data) throw Error("Registration could not be loaded.");
  const p = data.payload;
  if (decision !== "revoke" && p.public !== true)
    throw Error("Public profile consent is required.");
  if (decision === "approve" && typeof p.verified_member !== "string")
    throw Error("Ask this applicant to sign in with their verified email and submit a new Join application.");
  const profileId = builderId(id);
  async function commit(candidate: { slug: string; links: Record<string, string> } | null) {
    const actor = process.env.INBOX_ADMIN_ID;
    if (!actor) throw Error("Inbox administrator unavailable.");
    const result = await server.rpc("review_membership", {
      actor, registration: id, decision, expected: p, candidate,
    });
    if (result.error)
      throw Error(result.error.code === "PT409"
        ? "Ask the member to sign in and open their dashboard before publication."
        : "Review could not be completed. Refresh the inbox to check the current status.");
    await onChange?.(p.email);
    return result.data;
  }
  if (decision !== "approve") return commit(null);
  const fields = [p.name, p.role, p.interests];
  if (
    fields.some(
      (v) =>
        typeof v !== "string" ||
        !v.trim() ||
        /@|(?:\d\D*){7}|https?:|wa\.me|whatsapp\.com/i.test(v),
    )
  )
    throw Error(
      "Public fields must be complete and free of contact details or URLs.",
    );

  const links: Record<string, string> = {};
  const phone = String(p.phone || "")
    .replace(/\D/g, "")
    .slice(-10);
  const safe = (v: string) => !phone || !v.replace(/\D/g, "").includes(phone);
  if (
    p.showEmail === true &&
    typeof p.email === "string" &&
    /^[^\s@?&#%]+@[^\s@?&#%]+$/.test(p.email) &&
    safe(p.email)
  )
    links.Email = "mailto:" + p.email;
  if (
    /^https:\/\/(www\.)?github\.com\/[a-z0-9-]+\/?$/i.test(p.github) &&
    safe(p.github)
  )
    links.GitHub = p.github;
  const linkedin = String(p.linkedin || "").split(/[?#]/)[0];
  if (
    /^https:\/\/([a-z]+\.)?linkedin\.com\/in\/[a-z0-9_-]+\/?$/i.test(
      linkedin,
    ) &&
    safe(linkedin)
  )
    links.LinkedIn = linkedin;
  if (/^\/api\/media\?key=builders\/[0-9a-f-]{36}\.webp$/.test(p.photo))
    links.Image = p.photo;
  const prefix =
    p.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .slice(0, 60)
      .replace(/^-|-$/g, "") || "builder";
  return commit({ slug: prefix + "-" + profileId.slice(0, 8), links });
}
