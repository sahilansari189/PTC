export function siteUrl(value = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
  ? "https://" + process.env.VERCEL_URL
  : process.env.SITE_URL) {
  const url = new URL(
    value ||
      (process.env.NODE_ENV === "development"
        ? "http://localhost:3000"
        : "https://prayagraj-tech-community.vercel.app"),
  );
  if (
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    !(
      url.protocol === "https:" ||
      (process.env.VERCEL_ENV !== "production" &&
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname))
    )
  )
    throw Error("Set SITE_URL to the public HTTPS origin.");
  return url.origin;
}
