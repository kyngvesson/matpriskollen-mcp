#!/usr/bin/env node
// Command-line store finder.
// Usage: npm run find-stores -- <postcode> [name filter]
//        npm run find-stores -- <lat> <lon> [name filter]
import { findStores, geocodePostalCode } from './api.js';

const args = process.argv.slice(2);
const usage = 'Usage: npm run find-stores -- <postcode> [name filter]\n       npm run find-stores -- <lat> <lon> [name filter]';

async function main() {
  let point: { lat: number; lon: number };
  let filter: string | undefined;

  if (args.length >= 2 && args[0].includes('.') && !Number.isNaN(Number(args[0])) && !Number.isNaN(Number(args[1]))) {
    point = { lat: Number(args[0]), lon: Number(args[1]) };
    filter = args[2];
  } else if (args[0]) {
    // Allow "116 46" passed as two arguments.
    const joined = /^\d{3}$/.test(args[0]) && /^\d{2}$/.test(args[1] ?? '');
    point = await geocodePostalCode(joined ? args[0] + args[1] : args[0]);
    filter = joined ? args[2] : args[1];
  } else {
    console.error(usage);
    process.exit(1);
  }

  const stores = await findStores(point.lat, point.lon, 60);
  const shown = filter ? stores.filter(s => s.name.toLowerCase().includes(filter!.toLowerCase())) : stores;
  for (const s of shown) {
    console.log(`${s.dist.padStart(6)} km  ${s.name.padEnd(40)} ${s.key}  (${s.offerCount} offers)`);
  }
  if (shown.length === 0) console.log('No stores found.');
}

main().catch(error => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
