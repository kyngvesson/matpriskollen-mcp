#!/usr/bin/env node

import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { scrapeOffers } from './scraper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function checkStores() {
  // Load stores
  const configPath = join(__dirname, '..', 'config.json');
  const configData = await readFile(configPath, 'utf-8');
  const stores = JSON.parse(configData);
  
  console.log('Configured stores:');
  stores.forEach((s: any) => console.log(`  - ${s.name} (storeId: ${s.storeId})`));
  
  // Fetch offers
  console.log('\nFetching offers from website...');
  const { offers } = await scrapeOffers(stores);
  
  console.log(`\nTotal offers scraped: ${offers.length}`);
  
  // Group by store chain and name
  const byStore = new Map<string, number>();
  for (const offer of offers) {
    const key = offer.storeName;
    byStore.set(key, (byStore.get(key) || 0) + 1);
  }
  
  console.log('\nOffers found by store:');
  for (const [store, count] of byStore.entries()) {
    console.log(`  - ${store}: ${count} offers`);
  }
  
  console.log('\nStore IDs being used in cookie:');
  console.log(`  ${stores.map((s: any) => s.storeId).join(', ')}`);
  
  console.log('\nNote: All stores in config should show offers.');
  console.log('If a store is missing:');
  console.log('  1. The store might not have any offers this week');
  console.log('  2. The storeId or butikId might be incorrect');
  console.log('\nTo verify store IDs and butikIds:');
  console.log('  1. Visit https://web.matpriskollen.se/');
  console.log('  2. Select ONLY one store at a time');
  console.log('  3. Check the _SelectedStores cookie for storeId');
  console.log('  4. Check the page source for butikId in add_to_cart links');
  console.log('  5. Update config.json with correct IDs');
}

checkStores().catch(console.error);
