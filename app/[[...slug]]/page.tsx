import { ActivitySketch, PartnerSketch } from "../home-sketches";
export { generateMetadata } from "./metadata";
import Image from "next/image";
import { mediaPath } from "../media";
import { blogPage, blogTags, catalog, lookupDetail } from "../database";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowUpRight, CalendarDays, MapPin, ArrowDown } from "lucide-react";
import River from "../river";
import { Board } from "../ui";
import {boardPage,homeBoards} from "../boards";
import { HeroAction } from "../membership";
import { People, Form } from "../interactive";
import { directory, socialUrl, hasDetail, pages, titles, forms } from "../data";
async function getOrganisers(){ const result=await catalog("organisers");if(result.failed)throw Error("Content unavailable");return result.items;}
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
  if (path.includes("/")) {
    const { items, failed } = await lookupDetail(path);
    if (failed) throw Error("Content unavailable");
    const item = items.find(hasDetail);
    if(item && item.path!=="/"+path) redirect(item.path);
    if (item) return <Board kind={item.kind} item={item} />;
  }
  if (!pages.includes(path)) notFound();
  if (path === "blog") {
    const [page, tags] = await Promise.all([blogPage(), blogTags()]);
    return <Board key="blog" kind="blog" items={page.items} pagination={{tags, more:page.more}} />;
  }
  if (Object.hasOwn(titles,path)) {
    return <Board key={path} kind={path} {...await boardPage(path)} />;
}
  if (forms.includes(path)) return <Form type={path} />;
  if (path === "about")
    return (
      <>
        <Mission />
        <section className="wrap">
          <h2>Organizing team</h2>
          <ul className="organisers">
            {directory(await getOrganisers(), "organisers").map(
              ({ name, path, links }) => (
                <li key={path}>
                  {mediaPath.test(links.Image) ? (
                    <Image
                      unoptimized
                      src={links.Image}
                      alt=""
                      width={120}
                      height={120}
                    />
                  ) : (
                    <span className="initials" aria-hidden="true">
                      {name
                        .split(/\s+/)
                        .slice(0, 2)
                        .map((n) => n[0])
                        .join("")}
                    </span>
                  )}
                  <div>
                    <strong>{name}</strong>
                    <div className="teamProfiles">
                      {Object.entries(links)
                        .filter(
                          ([label, url]) => label !== "Image" && socialUrl(url),
                        )
                        .map(([label, url]) => {
                          const profile = new URL(url);
                          const handle =
                            label === "X" &&
                            /^(www\.)?(x|twitter)\.com$/.test(profile.hostname)
                              ? profile.pathname.split("/")[1]
                              : "";
                          return (
                            <a
                              key={label}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              {label}
                              {handle && " · @" + handle}{" "}
                              <ArrowUpRight size={16} aria-hidden="true" />
                            </a>
                          );
                        })}
                    </div>
                  </div>
                </li>
              ),
            )}
          </ul>
          <Link href="/volunteer">Help organize the next meetup ↗</Link>
        </section>
      </>
    );
  if (path)
    return (
      <section className="wrap">
        <h2>Code of conduct</h2>
        <p>
          Respect people of every background and experience level. Ask before
          photographing others. Harassment, discrimination and sharing private
          information without permission are prohibited. Report concerns to
          event organizers. Organizers may remove participants for unsafe
          behavior.
        </p>
      </section>
    );
  const line =
    "AI/ML ✳ WEB3 ✳ OPEN SOURCE ✳ STARTUPS ✳ DESIGN ✳ CLOUD ✳ HACKATHONS ✳ ROBOTICS ✳ CYBERSECURITY ✳ DEVELOPER TOOLS ✳ ";
  const home=await homeBoards();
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
              WHERE{" "}
              <svg aria-hidden="true" viewBox="0 0 100 50">
                {[8, 23, 38].map((y) => (
                  <path
                    key={y}
                    d={`M1 ${y} C32 ${y - 22} 58 ${y + 22} 99 ${y}`}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                  />
                ))}
              </svg>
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
              <HeroAction />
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
      <Board kind="events" {...home("events")} />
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
                0{i + 1} <ActivitySketch index={i} />
              </small>
              <h3>{s.split("|")[0]}</h3>
              {s.split("|")[1]}
            </article>
          ))}
        </div>
      </section>
      {["explore", "builders", "projects", "gallery", "opportunities"].map(
        (k) => (
          <Board key={k} kind={k} {...home(k)} />
        ),
      )}
      <section className="wrap partners">
        <PartnerSketch />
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
