#!/usr/bin/env node

import { readFile } from 'fs/promises';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { scrapeOffers } from './scraper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

async function checkCategories() {
  // Load stores
  const configPath = join(__dirname, '..', 'config.json');
  const configData = await readFile(configPath, 'utf-8');
  const stores = JSON.parse(configData);
  
  console.log('Fetching categories and offers...\n');
  
  const { offers, categories } = await scrapeOffers(stores);
  
  console.log(`Found ${categories.length} total categories:\n`);
  categories.forEach((cat: any) => {
    console.log(`  - ${cat.name} (slug: ${cat.slug})`);
  });
  
  console.log(`\n\nNote: Currently fetching only first 10 categories`);
  console.log(`\nOffers by category:\n`);
  
  const byCategory = new Map<string, number>();
  for (const offer of offers) {
    byCategory.set(offer.category, (byCategory.get(offer.category) || 0) + 1);
  }
  
  for (const [category, count] of byCategory.entries()) {
    console.log(`  ${category}: ${count} offers`);
  }
}

checkCategories().catch(console.error);
