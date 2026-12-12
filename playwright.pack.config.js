// Office pack (e2e/officePack.pack.js): npm run office-pack
import base from './playwright.config.js';

export default { ...base, testMatch: '**/*.pack.js', workers: 1 };
