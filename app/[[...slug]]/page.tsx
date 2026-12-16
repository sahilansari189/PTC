import { catalog } from "../database";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight, CalendarDays, MapPin, ArrowDown } from "lucide-react";
import River from "../river";
import { Board } from "../ui";
import { People, Form } from "../interactive";
import { hasDetail, pages, titles, forms } from "../data";
function Mission() {
  return (
    <>
      <section className="wrap missionBlock">
        <small>{"//"} 01 — OUR MISSION</small>
        <h2>Why should great tech opportunities be limited to metro cities?</h2>
        <p>
          Prayagraj has talented people, ambitious students and builders with
          ideas worth exploring. We’re creating a space where they can meet,
          learn, collaborate and ship real products together.
        </p>
      </section>
      <People />
    </>
  );
}
export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const path = (await params).slug?.join("/") || "";
  const { items, failed } = await catalog();
  if (failed && path.includes("/")) return null;
  const item = items.filter(hasDetail).find((x) => x.path === "/" + path);
  if (item) return <Board kind={item.kind} item={item} />;
  if (!pages.includes(path)) notFound();
  if (titles[path]) return <Board kind={path} />;
  if (forms.includes(path)) return <Form type={path} />;
  if (path === "about")
    return (
      <>
        <Mission />
        <section className="wrap">
          <h2>Organizing team</h2>
          <Link href="/volunteer">Help organize the next meetup ↗</Link>
        </section>
      </>
    );
  if (path)
    return (
      <section className="wrap">
        <h2>Code of conduct</h2>
        <p>
          Respect people of every background and experience level. Ask before photographing others. Harassment, discrimination and sharing private information without permission are prohibited. Report concerns to event organizers. Organizers may remove participants for unsafe behavior.
        </p>
      </section>
    );
  const line =
    "AI/ML ✳ WEB3 ✳ OPEN SOURCE ✳ STARTUPS ✳ DESIGN ✳ CLOUD ✳ HACKATHONS ✳ ROBOTICS ✳ CYBERSECURITY ✳ DEVELOPER TOOLS ✳ ";
  return (
    <>
      <div className="front">
        <div className="wrap opening">
          <River />
          <div className="introCopy">
            <small>
              <b>●</b> COMMUNITY ONLINE <em>— PRAYAGRAJ, INDIA</em>
            </small>
            <h1>
              WHERE <svg aria-hidden="true" viewBox="0 0 100 50">{[8,23,38].map(y=><path key={y} d={`M1 ${y} C32 ${y-22} 58 ${y+22} 99 ${y}`} fill="none" stroke="currentColor" strokeWidth="5"/>)}</svg>
              <br />
              PRAYAGRAJ
              <br />
              <span>BUILDS.</span>

            </h1>
            <p>
              A home for developers, designers, founders and curious minds who
              want to build something together in Prayagraj.
            </p>
            <div className="heroLinks">
              <Link className="btn primary" href="/join">
                Join the Community <ArrowUpRight />
              </Link>
              <Link className="btn" href="/events">
                <CalendarDays /> Explore Events
              </Link>
            </div>
          </div>
          <div className="location">
            <MapPin />
            25.4358° N, 81.8463° E<br />
            PRAYAGRAJ, UTTAR PRADESH, INDIA
          </div>
          <a className="scroll" href="#mission">
            SCROLL <ArrowDown />
          </a>
        </div>
      </div>
      <div className="ticker" id="mission">
        <div>
          {[0, 1].map((i) => (
            <span key={i}>
              {line
                .trim()
                .split(" ✳")
                .slice(0, -1)
                .map((x, j) => (
                  <span key={x} className={j % 3 === 0 ? "filled" : ""}>
                    {x} <b>✳</b>{" "}
                  </span>
                ))}
            </span>
          ))}
        </div>
      </div>
      <Mission />
      <Board kind="events" />
      <section className="wrap activities">
        <small>{"//"} WHAT WE DO</small>
        <h2>The Sangam of Technology, Talent & Ideas.</h2>
        <div className="cards">
          {[
            "Tech Meetups|Meet people working on interesting technology.",
            "Hackathons|Turn ambitious ideas into working prototypes.",
            "Build Nights|Bring your laptop and work alongside other builders.",
            "Workshops|Learn directly from practitioners.",
            "Open Source|Collaborate on public projects.",
            "Founder Circles|Talk through product challenges.",
            "Demo Days|Show your work and get feedback.",
            "Career Opportunities|Discover internships, jobs and collaborations.",
          ].map((s, i) => (
            <article key={s} className={i === 0 || i === 4 ? "double" : ""}>
              <small>
                0{i + 1} / <span>{"✳◈⌘✺⚛⚡☀⚙"[i]}</span>
              </small>
              <h3>{s.split("|")[0]}</h3>
              {s.split("|")[1]}
            </article>
          ))}
        </div>
      </section>
      {["explore", "builders", "projects", "gallery", "opportunities"].map(
        (k) => (
          <Board key={k} kind={k} />
        ),
      )}
      <section className="wrap partners">
        <h2>Let’s build the ecosystem together.</h2>
        <p>
          For companies, developer communities, universities, startups,
          incubators and sponsors.
        </p>
        {["Become a Partner", "Sponsor an Event", "Host a Meetup"].map((t) => (
          <Link key={t} href="/partner" className="btn">
            {t} ↗
          </Link>
        ))}
      </section>
      <Form type="join" />
    </>
  );
}

