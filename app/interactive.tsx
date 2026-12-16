"use client";
import dynamic from "next/dynamic";
import { useState } from "react";
import { stats } from "./data";

export const Form = dynamic(() =>
  import("./community-form").then((module) => module.Form),
);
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
  const [i, change] = useState(0);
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
          <h3 key={x}>
            <span>{x.split(" → ")[0]}</span> <b>→</b> {x.split(" → ")[1]}
          </h3>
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
