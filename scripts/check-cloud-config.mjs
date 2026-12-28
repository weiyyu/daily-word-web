import { validateCloudConfig } from '../src/cloud-api.mjs';

const url = process.env.VITE_SUPABASE_URL?.trim();
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();
const config = validateCloudConfig(url, key);
if (!config || config.url.includes('YOUR_') || key.includes('YOUR_')) {
  throw Error('Please set the new Daily Word Supabase URL and publishable key before publishing.');
}
console.log(`Cloud target checked: ${new URL(config.url).hostname}`);
