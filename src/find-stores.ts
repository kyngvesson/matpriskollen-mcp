#!/usr/bin/env node
// Usage: npm run find-stores -- <lat> <lon> [filter]
// Example: npm run find-stores -- 59.3143 18.0735 ica
import { findStores } from './scraper.js';

const [latArg, lonArg, filter] = process.argv.slice(2);
const lat = Number(latArg);
const lon = Number(lonArg);
if (!latArg || !lonArg || Number.isNaN(lat) || Number.isNaN(lon)) {
  console.error('Usage: npm run find-stores -- <lat> <lon> [name filter]');
  process.exit(1);
}

const stores = await findStores(lat, lon, 60);
for (const s of stores) {
  if (filter && !s.name.toLowerCase().includes(filter.toLowerCase())) continue;
  console.log(`${s.dist.padStart(6)} km  ${s.name.padEnd(40)} ${s.key}  (${s.offerCount} offers)`);
}
console.log('\nAdd to config.json as: { "name": "...", "storeKey": "<uuid>" }');
