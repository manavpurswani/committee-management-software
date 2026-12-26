/** The public address of this deployment, for the sitemap, robots file and search metadata. */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
