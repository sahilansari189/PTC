"use client";

import { Analytics, type BeforeSend } from "@vercel/analytics/next";

// OAuth callbacks and password recovery links can contain credentials.
const pageOnly: BeforeSend = (event) => ({
  ...event,
  url: event.url.split(/[?#]/, 1)[0],
});

export default function SiteAnalytics() {
  return <Analytics beforeSend={pageOnly} />;
}
