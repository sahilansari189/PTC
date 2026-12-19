import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Terms and Conditions | Prayagraj Tech Community",
  description: "Read the rules for using the Prayagraj Tech Community website and submitting profiles, projects, or writing.",
  alternates: { canonical: "/terms" },
};

export default function Terms() {
  return (
    <article
      className="wrap policy"
      style={{ maxWidth: 840, paddingBlock: "clamp(48px,8vw,104px)" }}
    >
      <small>PRAYAGRAJ TECH COMMUNITY / WEBSITE POLICIES</small>
      <h1 style={{ fontSize: "clamp(2.6rem,7vw,5rem)", lineHeight: 1.08, marginBlock: "24px" }}>
        Terms and Conditions
      </h1>
      <p>
        These terms explain what we expect when you use this website, apply to
        join Prayagraj Tech Community, or submit content for review.
      </p>
      <section>
        <h2>Accounts and community participation</h2>
        <p>
          Use your own account and provide accurate information. Do not impersonate
          another person, spam the community, harass anyone, or interfere with the
          site. Follow the <Link className="underline" href="/code-of-conduct">Code of Conduct</Link>.
          A verified email is required to apply for membership. A registration or
          submission does not guarantee approval or a place at an event.
        </p>
      </section>
      <section>
        <h2>What you submit</h2>
        <p>
          Only submit work or media you have the right to share. Do not include
          someone else’s private information without their permission. You keep
          ownership of your work. To submit an article, recap, or ship log,
          sign in with your verified email and use an approved public Builder
          profile. Your submission goes to organizers for review. If approved,
          PTC may display it on the site with the byline from your Builder
          profile. Organizers can decline or remove content that violates these rules.
        </p>
      </section>
      <section>
        <h2>Profile visibility and privacy</h2>
        <p>
          Signing in or applying does not publish a Builder profile. A profile
          becomes public only if you opt in and an organizer approves it.
          The Join form asks for community communications consent separately
          from public-profile consent. You can use the contact form without
          joining or agreeing to community updates. Read our{" "}
          <Link className="underline" href="/privacy">Privacy Policy</Link> for
          how we handle account and registration data, and how to request changes or removal.
        </p>
      </section>
      <section>
        <h2>External links and events</h2>
        <p>
          Other organizers may run events or services linked from the site.
          Check their current event details and registration terms before signing up.
        </p>
      </section>
      <section>
        <h2>Questions or concerns</h2>
        <p>
          Use the <Link className="underline" href="/contact">contact form</Link> to
          ask about these terms, flag content, or request that an approved submission be removed.
        </p>
      </section>
    </article>
  );
}
