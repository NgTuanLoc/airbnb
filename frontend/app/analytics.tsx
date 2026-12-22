import { connection } from "next/server";
import Script from "next/script";

/** Umami page views (the AppHost sets both under `aspire run`, the id once the site is added in Umami). */
export async function Analytics() {
  // The build has neither setting: they're read per request.
  await connection();
  const url = process.env.UMAMI_URL;
  const websiteId = process.env.UMAMI_WEBSITE_ID;
  if (!url || !websiteId) return null;
  return <Script src={`${url}/script.js`} data-website-id={websiteId} strategy="afterInteractive" />;
}
