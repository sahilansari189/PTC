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
  const profileId = builderId(id);
  // Change visibility in one conditional write. Never rebuild an edited
  // profile from the original application or overwrite a newer decision.
  if (decision === "revoke" || decision === "restore") {
    const publish = decision === "restore";
    const update = server
      .from("community_content")
      .update({ published: publish })
      .eq("id", profileId)
      .eq("kind", "builders")
      .eq("published", !publish);
    if (publish) update.eq("profile_consent", true);
    const result = await update.select("*").maybeSingle();
    if (result.error || !result.data)
      throw Error("Could not change approval. Refresh and check profile status and consent.");
    await onChange?.(p.email);
    return result.data;
  }
  const current = await server
    .from("community_content")
    .select("*")
    .eq("id", profileId)
    .maybeSingle();
  if (current.error) throw Error("Unable to check existing profile.");
  if (current.data) {
    if (
      decision === "approve" &&
      current.data.kind === "builders" &&
      current.data.published &&
      current.data.profile_consent
    )
      return current.data;
    throw Error("This profile already exists. Manage it in Builders.");
  }
  if (decision === "reject") {
    const result = await server
      .from("applications")
      .update({ payload: { ...p, review: "rejected" } })
      .eq("id", id)
      .select("id")
      .single();
    if (result.error) throw Error("Could not record rejection.");
    await onChange?.(p.email);
    return null;
  }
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
  const { data: profile, error: failure } = await server
    .from("community_content")
    .insert({
      id: profileId,
      kind: "builders",
      slug: prefix + "-" + profileId.slice(0, 8),
      name: p.name.trim(),
      tag: p.role.trim(),
      body: p.interests.trim(),
      links,
      published: true,
      profile_consent: true,
    })
    .select("*")
    .single();
  if (failure)
    throw Error("Could not publish. Refresh to check the registration status.");
  await onChange?.(p.email);
  return profile;
}
