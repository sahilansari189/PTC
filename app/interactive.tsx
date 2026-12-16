"use client";
import PictureCrop from "./picture-crop";
import { maxBytes } from "./media";
import { useWatch } from "react-hook-form";
import { useState, useEffect, useRef } from "react";
import { motion, useReducedMotion } from "motion/react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Submission, schema } from "./schema";
import { stats } from "./data";
const roles = [
  "Developer",
  "Student",
  "Founder",
  "Designer",
  "Researcher",
  "Freelancer",
  "Creator",
  "Beginner",
  "Tech Enthusiast",
];
export function People() {
  const [i, change] = useState(0),
    reduce = useReducedMotion();
  return (
    <section className="wrap peopleBlock">
      <div className="shifts">
        {[
          "Watching → Building",
          "Scrolling → Shipping",
          "Competing → Collaborating",
          "Searching → Creating",
          "Waiting → Starting",
        ].map((x) => (
          <motion.h3
            key={x}
            initial={reduce ? false : { opacity: 0.4, x: -15 }}
            whileInView={{ opacity: 1, x: 0 }}
          >
            <span>{x.split(" → ")[0]}</span> <b>→</b> {x.split(" → ")[1]}
          </motion.h3>
        ))}
      </div>
      {Object.keys(stats).length > 0 && (
        <p>
          Community in numbers ·{" "}
          {Object.entries(stats)
            .map(([k, v]) => k + " " + v)
            .join(" / ")}
        </p>
      )}
      <h2 className="mt-20">
        You’re welcome here if you’re a{" "}
        <button className="accent" onClick={() => change((i + 1) % 9)}>
          {roles[i]} {["⌘", "✎", "⚡", "◈", "⚛", "⌁", "✳", "☀", "⚙"][i]} ↻
        </button>
      </h2>
      <p>
        {
          [
            "Find people to build with, review your code and challenge your assumptions.",
            "Explore technology beyond your syllabus and work on something real.",
            "Meet potential collaborators, early users and fellow entrepreneurs.",
            "Test a prototype with local builders.",
            "Find collaborators to reproduce a result.",
            "Compare project scopes and swap referrals.",
            "Share a tutorial at a demo night.",
            "Bring your curiosity. No contribution graph required.",
            "Try hardware, cloud tools and new languages.",
          ][i]
        }
      </p>
    </section>
  );
}
export function Form({ type }: { type: string }) {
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
    resolver: zodResolver(schema),
    defaultValues: {
      type,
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
              const payload = JSON.stringify({
                ...data,
                showEmail: !!(visible && data.showEmail),
              });
              if (photo && !visible)
                return set(
                  "Enable a public profile to submit a picture, or remove the picture.",
                );
              const form = new FormData();
              form.append("payload", payload);
              if (photo) form.append("photo", photo);
              const r = await fetch(
                "/api/apply",
                photo
                  ? { method: "POST", body: form }
                  : {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: payload,
                    },
              );
              if (r.status === 415 || r.status === 413)
                return set(
                  "Choose a still JPEG, PNG or WebP up to 4 MB and 36 megapixels.",
                );
              if (r.status === 502)
                return set("Photo upload failed. Please try again.");

              set(
                r.status === 201
                  ? type === "join"
                    ? "Registration saved. Public profiles require approval. WhatsApp stays private."
                    : "Submission received."
                  : r.status === 503
                    ? "Submissions are offline. Nothing was saved."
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
            const field = k as keyof Submission;
            return (
              <label key={k}>
                {i < 8 ? label : null}
                <input
                  type={i >= 8 ? "checkbox" : i === 1 ? "email" : "text"}
                  {...register(field)}
                />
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
