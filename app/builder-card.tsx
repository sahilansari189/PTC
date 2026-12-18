"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { type Item, socialUrl } from "./data";
import { mediaPath } from "./media";

export type AuthorProfile = { name: string; username: string; image?: string };

export function initials(value: unknown) {
  const words =
    typeof value === "string" ? value.trim().split(/\s+/).filter(Boolean) : [];
  return (
    Array.from(
      words
        .slice(0, 2)
        .map((word) => Array.from(word)[0]?.toUpperCase())
        .join(""),
    )
      .slice(0, 2)
      .join("") || "B"
  );
}

export function BuilderAvatar({
  name,
  image,
}: {
  name?: unknown;
  image?: unknown;
}) {
  const source =
    typeof image === "string" && (mediaPath.test(image) || socialUrl(image))
      ? image
      : "";
  const [failed, setFailed] = useState("");
  return (
    <span className="builderAvatar">
      {source && source !== failed ? (
        <Image
          unoptimized
          fill
          loading="lazy"
          src={source}
          alt=""
          onError={() => setFailed(source)}
        />
      ) : (
        <span aria-hidden="true">{initials(name)}</span>
      )}
    </span>
  );
}

export function AuthorLine({
  profile,
  legacy,
  date,
}: {
  profile?: AuthorProfile | null;
  legacy?: string;
  date?: string;
}) {
  const name =
    (typeof profile?.name === "string" && profile.name.trim()) ||
    (typeof legacy === "string" && legacy.trim()) ||
    "Community member";
  const username =
    typeof profile?.username === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(profile.username)
      ? profile.username
      : "";
  return (
    <div className="publicationAuthor">
      <BuilderAvatar name={name} image={profile?.image} />
      <div>
        {username ? (
          <Link href={"/builders/" + username}>{name}</Link>
        ) : (
          <strong>{name}</strong>
        )}
        {username && <span>@{username}</span>}
        {date && <time dateTime={date}>{date}</time>}
      </div>
    </div>
  );
}

export default function BuilderCard({
  item,
  detail = false,
}: {
  item: Item;
  detail?: boolean;
}) {
  const name =
    typeof item.name === "string" && item.name.trim()
      ? item.name.trim()
      : "Community builder";
  const username =
    typeof item.path === "string" && /^\/builders\/[a-z0-9-]+$/.test(item.path)
      ? item.path.split("/").pop()
      : "";
  const links = item.links ?? {};
  const socials = Object.entries(links).filter(([label, url]) => {
    if (typeof url !== "string") return false;
    if (label === "Email") return /^mailto:[^\s@?&#%]+@[^\s@?&#%]+$/.test(url);
    return (
      ["GitHub", "LinkedIn", "X", "Twitter", "Website"].includes(label) &&
      socialUrl(url) &&
      !/(?:wa\.me|whatsapp\.com)/i.test(url)
    );
  });
  return (
    <article className={"builderCard" + (detail ? " builderDetail" : "")}>
      <BuilderAvatar name={name} image={links.Image} />
      <div className="builderIdentity">
        {item.featured && <small>Builder of the month</small>}
        <h3>
          {username ? (
            <Link href={item.path}>
              {name} <span aria-hidden="true">↗</span>
            </Link>
          ) : (
            name
          )}
        </h3>
        {username && <span className="builderHandle">@{username}</span>}
        {typeof item.tag === "string" && item.tag.trim() && (
          <p className="builderRole">{item.tag}</p>
        )}
      </div>
      {typeof item.body === "string" && item.body.trim() && (
        <p className="builderDescription">{item.body}</p>
      )}
      <div className="builderActions">
        {item.open === true && <small>Open to collaboration</small>}
        {!!socials.length && (
          <div className="builderSocials">
            {socials.map(([label, url]) => (
              <a className="profileLink" key={label} href={url}>
                {label === "Email" ? url.slice(7) : label} ↗
              </a>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
