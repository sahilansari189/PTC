import test from "node:test";
import assert from "node:assert/strict";
import { schedule, calendar, eventEnd, eventLabel } from "../app/events.ts";
import { excerpt, items } from "../app/data.ts";
import { siteUrl } from "../app/site-url.ts";
import { usernameIssue } from "../app/username.ts";

test("overnight event uses local IST for display and UTC in calendars", () => {
  const date = "2026-12-20";
  const event = {
    date,
    ...schedule(date, "23:30", "2026-12-21T01:00"),
    name: "Local, meetup",
    path: "/events/local",
  };
  assert.equal(eventLabel(event), "2026-12-20 23:30 – 2026-12-21 01:00 IST");
  assert.equal(eventEnd(event), Date.parse("2026-12-20T19:30:00Z"));
  assert.match(
    calendar(event),
    /DTSTART:20261220T180000Z\r\nDTEND:20261220T193000Z/,
  );
  assert.throws(() => schedule(date, "18:00", "2026-12-20T17:00"));
  assert.throws(() => schedule(date, "18:00", ""));
});
test("legacy events use dates without invented times", () => {
  const event = { date: "2026-12-31", name: "Local", path: "/events/local" };
  assert.match(calendar(event), /DTEND;VALUE=DATE:20270101/);
  assert.equal(eventEnd(event), Date.parse("2026-12-31T18:30:00Z"));
});
test("clean article previews and public URLs", () => {
  assert.equal(excerpt("Start [image:1]\n\nend [image:2]"), "Start end");
  assert.equal(siteUrl("https://example.org/"), "https://example.org");
  assert.throws(() => siteUrl("https://example.org/path"));
  assert.deepEqual(items, []);
});
test("builder usernames", () => {
  assert.equal(usernameIssue("local-user"), "");
  assert.ok(usernameIssue("bad--name"));
  assert.ok(usernameIssue("admin"));
});
