import { names } from '../testing/browsers.ts';
import { claimTests } from '../testing/claim.ts';

if (names.includes('chromium')) claimTests('chromium');
