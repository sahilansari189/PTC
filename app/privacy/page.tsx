import Link from "next/link";

export const metadata = {
  alternates: { canonical: "/privacy" },
  title: "Privacy policy | Prayagraj Tech Community",
  description:
    "How Prayagraj Tech Community handles member accounts, registrations and public profiles.",
};

const sections = [
  [
    "Explore filters",
    "Bookmarks and votes are saved in your browser. When you select Bookmarks or Trending on Explore, the browser sends the corresponding public post paths to our server and Supabase to fetch or sort the results. These filters do not add bookmarks or votes to your public profile.",
  ],
  [
    "Community writing",
    "We store your submitted writing, public byline and account identifier for moderation. Content administrators can review submissions. Approved posts show your byline, text, submission date and any submitted images or project link. Avoid including private information in your writing.",
  ],
  [
    "Website analytics",
    "We use Vercel Web Analytics to see which pages people visit and how often. We remove query strings and fragments from page addresses before sending pageviews.",
  ],
  [
    "Signing in with Google",
    "When you choose Google, Google shares your account identifier, name, email address, verification status and profile picture if available. Supabase Auth uses these details to sign you in. We use your verified email to match your registration, then link it to your account ID so you can keep your profile if your email changes. We do not request access to your Gmail messages or Google Drive.",
  ],
  [
    "Joining the community",
    "We use details you submit, such as your name, email, WhatsApp number, role, interests and messages, to review registrations, respond to requests and coordinate community activities. We use your communication preferences for community updates. You can contact us about privacy without subscribing to community communications. Your WhatsApp number stays private and is excluded from the public Builders directory.",
  ],
  [
    "What other people can see",
    "Signing in alone does not publish a profile. Previous usernames continue to redirect to your published profile after a rename. If you opt in and an organizer approves your profile, visitors can see your name, role, interests, uploaded photo and social links. Your email appears only if you choose to display it. Public profiles and images can be indexed or copied by others. You can edit your profile in the member dashboard.",
  ],
  [
    "Storage and service providers",
    "Supabase handles authentication, database records and image storage. Our hosting provider processes requests, including IP addresses and browser information, to deliver and protect the site. Authorized organizers review submissions. Your browser stores session information, preferences, bookmarks and votes. Sign out on shared devices.",
  ],
  [
    "Retention and removal",
    "We keep account and registration details while needed to manage membership, respond to requests and meet legal obligations. You can ask us to correct or delete your data, unpublish your profile or stop community messages. We may verify your identity before acting. Removing Google access does not by itself delete your community account.",
  ],
];

export default function Privacy() {
  return (
    <article
      className="wrap policy"
      style={{ maxWidth: 840, paddingBlock: "clamp(48px,8vw,104px)" }}
    >
      <small>PRAYAGRAJ TECH COMMUNITY / 16 DEC 2026</small>
      <h1
        style={{
          fontSize: "clamp(2.6rem,7vw,5rem)",
          lineHeight: 1.08,
          marginBlock: "24px",
        }}
      >
        Privacy policy
      </h1>
      <p>
        Prayagraj Tech Community uses your information to run this website,
        connect members and organize events in Prayagraj, India.
      </p>
      {[...sections, ["Contact the organizers", ""]].map(([title, body]) => (
        <div key={title}>
          <h2
            style={{
              fontSize: "clamp(1.4rem,3vw,2rem)",
              letterSpacing: "-0.03em",
              margin: "0 0 12px",
            }}
          >
            {title}
          </h2>
          <p style={{ lineHeight: 1.75 }}>
            {body || (
              <>
                Use our{" "}
                <Link className="underline" href="/contact">
                  contact form
                </Link>{" "}
                with your registration email and describe your privacy request.
                Please leave out passwords and sign-in codes.
              </>
            )}
          </p>
        </div>
      ))}
    </article>
  );
}
