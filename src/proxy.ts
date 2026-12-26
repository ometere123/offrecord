// The strict policy for /tip and /claim, with a new nonce for every request.
import { NextResponse } from 'next/server';

export const config = { matcher: ['/tip/:path*', '/claim/:path*'] };

export function proxy() {
  const nonce = Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64');
  // Never add 'unsafe-inline', 'self' in connect-src, the API, or port 443. Safari's engine reads a plain wss: or port 443 as "any https address too".
  const policy = `default-src 'none'; script-src 'self' 'nonce-${nonce}' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src https://validator.nymtech.net wss://*:9001; style-src 'self' 'nonce-${nonce}'; font-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
  // Next.js finds the nonce in this request header. Passing only this one drops every header the visitor sent, their address included, before the page is made.
  const response = NextResponse.next({ request: { headers: new Headers({ 'content-security-policy': policy }) } });
  response.headers.set('content-security-policy', policy);
  return response;
}
