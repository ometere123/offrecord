import type { NextConfig } from 'next';
import { CHAIN, NEAR_ORIGIN, NETWORKS } from './src/settings.ts';

// /tip and /claim get their own strict policy from src/proxy.ts. They are left out here, so each page sends exactly one policy.
const policy = (connect: string) => `default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src ${connect}; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
const servers = NETWORKS[CHAIN].servers.join(' '), forTrace = [...new Set([...NETWORKS[97].servers, ...NETWORKS[CHAIN].servers, NEAR_ORIGIN])].join(' ');
// What each public page may reach once it has loaded. The desk may reach the two BNB Chain servers and nothing else, not even us.
const PAGES: [string, string][] = [['/((?!tip(?:/|$)|claim(?:/|$)|desk$|trace$).*)', "'self'"], ['/desk', servers], ['/trace', forTrace]];

const config: NextConfig = {
  poweredByHeader: false,
  env: { COMMIT: process.env.VERCEL_GIT_COMMIT_SHA ?? '' }, // Public. The pages link to the code they were built from.
  distDir: process.env.TEST_DIST || '.next', // The browser tests build into their own folder.
  experimental: { globalNotFound: true }, // The site has two root layouts, so a missing page needs its own.
  turbopack: { root: import.meta.dirname },
  headers: async () => [
    { source: '/(.*)', headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ...PAGES.map(([source, connect]) => ({ source, headers: [{ key: 'Content-Security-Policy', value: policy(connect) }] })),
  ],
};
export default config;
