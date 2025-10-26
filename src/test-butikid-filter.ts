#!/usr/bin/env node

import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { scrapeOffers } from './scraper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function testButikIdFilter() {
  // Load stores
  const configPath = join(__dirname, '..', 'config.json');
  const configData = await readFile(configPath, 'utf-8');
  const stores = JSON.parse(configData);
  
  console.log('Testing butikId-based filtering...\n');
  
  // Fetch offers
  const { offers } = await scrapeOffers(stores);
  console.log(`Total offers: ${offers.length}\n`);
  
  // Test 1: Filter by ICA store ID (808)
  console.log('Test 1: Filtering by storeId "808" (ICA Nära Älvsjö)');
  const icaStore = stores.find((s: any) => s.storeId === '808');
  if (icaStore) {
    const icaOffers = offers.filter(o => o.butikId === icaStore.butikId);
    console.log(`  Found ${icaOffers.length} offers for ${icaStore.name}`);
    if (icaOffers.length > 0) {
      console.log('  ✅ SUCCESS! Sample offers:');
      icaOffers.slice(0, 3).forEach(o => {
        console.log(`    - ${o.productName} (${o.price} kr)`);
      });
    } else {
      console.log('  ❌ FAILED: No offers found');
    }
  }
  
  console.log();
  
  // Test 2: Filter by Lidl store ID (711)
  console.log('Test 2: Filtering by storeId "711" (Lidl Fruängen)');
  const lidlStore = stores.find((s: any) => s.storeId === '711');
  if (lidlStore) {
    const lidlOffers = offers.filter(o => o.butikId === lidlStore.butikId);
    console.log(`  Found ${lidlOffers.length} offers for ${lidlStore.name}`);
    if (lidlOffers.length > 0) {
      console.log('  ✅ SUCCESS! Sample offers:');
      lidlOffers.slice(0, 3).forEach(o => {
        console.log(`    - ${o.productName} (${o.price} kr)`);
      });
    } else {
      console.log('  ❌ FAILED: No offers found');
    }
  }
  
  console.log();
  
  // Test 3: Verify each offer has the correct butikId
  console.log('Test 3: Verifying all offers map to configured stores');
  const configuredButikIds = stores.map((s: any) => s.butikId);
  const unmappedOffers = offers.filter(o => !configuredButikIds.includes(o.butikId));
  if (unmappedOffers.length === 0) {
    console.log('  ✅ SUCCESS! All offers map to configured stores');
  } else {
    console.log(`  ❌ FAILED: ${unmappedOffers.length} offers don't map to any configured store`);
  }
  
  console.log();
  
  // Summary by store
  console.log('Summary - Offers by store:');
  for (const store of stores) {
    const count = offers.filter((o: any) => o.butikId === store.butikId).length;
    console.log(`  ${store.name}: ${count} offers`);
  }
}

testButikIdFilter().catch(console.error);
