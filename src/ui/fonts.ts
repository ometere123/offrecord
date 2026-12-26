// Served from our own address. A font from another site would tell that site someone opened the page.
import localFont from 'next/font/local';
const serif = localFont({ src: '../../node_modules/@fontsource-variable/source-serif-4/files/source-serif-4-latin-opsz-normal.woff2', weight: '200 900', variable: '--serif', fallback: ['Georgia', 'serif'] });
const sans = localFont({ src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', weight: '100 900', variable: '--sans', fallback: ['system-ui', 'sans-serif'] });
const mono = localFont({ src: '../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', weight: '500', variable: '--mono', fallback: ['ui-monospace', 'monospace'] });
export const fonts = `${serif.variable} ${sans.variable} ${mono.variable}`;
