import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The dev-only "N" badge sits over the phone's bottom tab bar.
  devIndicators: false,
};

export default withNextIntl(nextConfig);
