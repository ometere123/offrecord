import type { NextConfig } from 'next';

// /tip and /claim get their own strict policy from src/proxy.ts. They are left out here, so each page sends exactly one policy.
const publicPolicy = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

const config: NextConfig = {
  poweredByHeader: false,
  distDir: process.env.TEST_DIST || '.next', // The browser tests build into their own folder.
  experimental: { globalNotFound: true }, // The site has two root layouts, so a missing page needs its own.
  turbopack: { root: import.meta.dirname },
  headers: async () => [
    { source: '/(.*)', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    { source: '/((?!tip(?:/|$)|claim(?:/|$)).*)', headers: [{ key: 'Content-Security-Policy', value: publicPolicy }] },
  ],
};
export default config;
