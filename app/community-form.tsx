"use client";
import Link from "next/link";
import { useContext } from "react";
import { Membership } from "./membership";
import { usePathname, useRouter } from "next/navigation";
import { request } from "./member-profile";
import PictureCrop from "./picture-crop";
import { maxBytes } from "./media";
import { useWatch } from "react-hook-form";
import { useState, useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Submission, submissionSchema } from "./schema";
export function Form({ type }: { type: string }) {
  const email = useContext(Membership);
  const path = usePathname();
  if (type !== "join") return <Fields type={type} />;
  if (email === null) return null;
  if (!email) return (
    <section className="join">
      <div className="wrap">
        <h2>Join the community</h2>
        <p>Sign in with a verified email to apply. If you’re new, create an account first.</p>
        <button className="btn" type="button" onClick={() => window.dispatchEvent(new Event("ptc-login"))}>
          Sign in or create an account
        </button>
        <CommunityPolicies />
      </div>
    </section>
  );
  if (path !== "/join") return null;
  return <CheckRegistration key={email} email={email} />;
}

function CommunityPolicies() {
  return (
    <p className="col-span-full">
      Read the <Link className="underline" href="/terms">Terms and Conditions</Link>
      {" and "}<Link className="underline" href="/privacy">Privacy Policy</Link>.
    </p>
  );
}

function CheckRegistration({ email }: { email: string }) {
  const router = useRouter();
  const [state, update] = useState("checking");
  useEffect(() => {
    let active = true;
    async function check() {
      const { currentMemberClient } = await import("./member-client");
      const db = currentMemberClient();
      if (!db) throw Error();
      const profile = await request(db, email);
      if (!active) return;
      if (profile.status === "unregistered") update("new");
      else router.replace("/dashboard");
    }
    check().catch(() => {
      if (active) update("error");
    });
    return () => {
      active = false;
    };
  }, [email, router]);
  if (state === "new") return <Fields type="join" email={email} />;
  return (
    <p className="wrap" role="status">
      {state === "error"
        ? "Could not check your registration. Please retry from your dashboard."
        : "Checking your registration…"}
    </p>
  );
}

function Fields({ type, email }: { type: string; email?: string }) {
  const router = useRouter();
  const [msg, set] = useState("");
  const picture = useRef<HTMLInputElement>(null);
  const [preview, show] = useState("");
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Submission>({
    resolver: zodResolver(submissionSchema),
    defaultValues: {
      type,
      email: email ?? "",
      role: "",
      volunteer: type === "volunteer",
      speaker: type === "speak",
      public: false,
      consent: false,
    },
  });
  const visible = useWatch({ control, name: "public" });
  return (
    <section className="join">
      <div className="wrap">
        <h2>
          {type === "join" ? (
            <>
              Good things happen
              <br />
              when builders meet.
            </>
          ) : type === "submit" ? (
            "Submit your project"
          ) : (
            type
          )}
        </h2>
        {type === "join" && (
          <p>
            Your next teammate, mentor, co-founder or friend might already be
            here.
          </p>
        )}
        <form
          noValidate
          onSubmit={handleSubmit(async (data, event) => {
            if (process.env.FORMS_ENABLED !== "yes")
              return set("Submissions are offline. Nothing was saved.");
            try {
              const photo = (
                event?.target as HTMLFormElement
              )?.querySelector<HTMLInputElement>("input[type=file]")
                ?.files?.[0];
              const payload = JSON.stringify(type === "contact" ? {
                type: "contact", name: data.name, email: data.email, interests: data.interests,
              } : {
                ...data,
                showEmail: !!(visible && data.showEmail),
              });
              if (photo && !visible)
                return set(
                  "Enable a public profile to submit a picture, or remove the picture.",
                );
              const headers = new Headers();
              if (type === "join") {
                const { currentMemberClient } = await import("./member-client");
                const auth = currentMemberClient()?.auth;
                const session = (await auth?.getSession())?.data.session;
                if (!session) return set("Sign in with a verified email to apply.");
                headers.set("Authorization", "Bearer " + session.access_token);
              }
              const form = new FormData();
              form.append("payload", payload);
              if (photo) form.append("photo", photo);
              if (!photo) headers.set("Content-Type", "application/json");
              const r = await fetch(
                "/api/apply",
                photo
                  ? { method: "POST", body: form, headers }
                  : {
                      method: "POST",
                      headers,
                      body: payload,
                    },
              );
              if (r.status === 201 && email) {
                router.replace("/dashboard");
                return;
              }
              if (r.status === 415 || r.status === 413)
                return set(
                  "Choose a still JPEG, PNG or WebP up to 4 MB and 36 megapixels.",
                );
              if (r.status === 401 || r.status === 403)
                return set("Sign in with the verified email shown on this form, then retry.");
              if (r.status === 409)
                return set("Please sign in and check your dashboard or contact an organizer.");
              if (r.status === 429)
                return set("Submission limit reached. Please try again later.");
              if (r.status === 502)
                return set("Photo upload failed. Please try again.");

              set(
                r.status === 201
                  ? "Thank you. Eligible submissions will be reviewed."
                  : r.status === 503
                    ? "Unable to confirm the submission. Please check with the organizers before retrying."
                    : "Submission failed. Please try again.",
              );
            } catch {
              set("Connection error. Please retry.");
            }
          })}
        >
          {type === "join" && (
            <div className="joinPhoto">
              <label>
                Profile picture (optional)
                <input
                  type="file"
                  ref={picture}
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    show("");
                    set("");
                    if (!file) return;
                    if (
                      !file.size ||
                      file.size > maxBytes ||
                      !["image/jpeg", "image/png", "image/webp"].includes(
                        file.type,
                      )
                    ) {
                      e.target.value = "";
                      set("Use a JPEG, PNG or WebP up to 4 MB.");
                      return;
                    }
                    show(URL.createObjectURL(file));
                  }}
                />
              </label>
              <div>JPEG, PNG or WebP · 4 MB max · For public profiles only</div>
              {preview && (
                <>
                  <div
                    className="avatar"
                    role="img"
                    aria-label="Profile picture preview"
                    style={{ backgroundImage: "url(" + preview + ")" }}
                  />
                  <PictureCrop
                    onApply={(files) => {
                      const field = picture.current;
                      if (field) {
                        field.files = files;
                        field.dispatchEvent(
                          new Event("change", { bubbles: true }),
                        );
                      }
                    }}
                    preview={preview}
                    busy={isSubmitting}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (picture.current) picture.current.value = "";
                      show("");
                      set("");
                    }}
                  >
                    Remove picture
                  </button>
                </>
              )}
            </div>
          )}
          {Object.entries({
            name: "Full name",
            email: "Email",
            role: "Current role",
            interests:
              type === "join"
                ? "Technology interests"
                : type === "submit"
                  ? "Project description and URL"
                  : "Message or proposal",
            company: "College or company (optional)",
            phone: "WhatsApp (optional)",
            github: "GitHub URL (optional)",
            linkedin: "LinkedIn URL (optional)",
            volunteer: "Interested in volunteering",
            speaker: "Interested in speaking",
            consent: "I consent to community communications",
            public:
              type === "join"
                ? "Publish my name, role, interests, photo, GitHub and LinkedIn after approval"
                : "Show my profile publicly (optional)",
          }).map(([k, label], i) => {
            if (
              type === "contact" &&
              !["name", "email", "interests"].includes(k)
            )
              return null;
            const field = k as keyof Submission;
            return (
              <label key={k}>
                {i < 8 ? label : null}
                {field === "interests" && type === "contact" ? (
                  <textarea rows={4} {...register("interests")} />
                ) : (
                  <input
                    type={i >= 8 ? "checkbox" : i === 1 ? "email" : "text"}
                    readOnly={field === "email" && !!email}
                    {...register(field)}
                  />
                )}
                {i >= 8 ? label : null}
                {errors[field] && <b role="alert"> {errors[field]?.message}</b>}
              </label>
            );
          })}
          {type === "join" && (
            <div className="col-span-full">
              {visible && (
                <label>
                  <input type="checkbox" {...register("showEmail")} />
                  Show my email address on my public profile
                </label>
              )}
              <div>WhatsApp is always private.</div>
            </div>
          )}
          <CommunityPolicies />
          <button className="btn" disabled={isSubmitting}>
            {isSubmitting
              ? "Sending…"
              : type === "join"
                ? "Count Me In ↗"
                : "Send ↗"}
          </button>
          <strong role="status">{msg}</strong>
        </form>
      </div>
    </section>
  );
}
