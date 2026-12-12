/** Public facts about the site, shown on its pages. */

// AGPL-3.0 §13: users of the site must be able to get its source code.
export const SOURCE_URL = 'https://github.com/justeau/eogis';

// The host of this deployment, named in the legal notice. It belongs to each deployment, not to the code:
// it is read at build time from .env.production.local (not committed; see deploy/DEPLOYMENT.md).
export const HOST = {
  name: import.meta.env.VITE_HOST_NAME || '',
  details: import.meta.env.VITE_HOST_DETAILS || '',
};
