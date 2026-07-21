import { getStore } from '@netlify/blobs';
import fs from 'fs/promises';
import path from 'path';

const LOCAL_DATA_PATH = path.join(process.cwd(), 'data', 'portfolio.json');

// We use an environment variable to determine if we should use local FS or Blobs.
// Typically Netlify injects NETLIFY=true
const IS_NETLIFY = process.env.NETLIFY === 'true' || process.env.NETLIFY_BLOBS_CONTEXT;

export async function getPortfolioData() {
  if (IS_NETLIFY) {
    try {
      const store = getStore('portfolio-data');
      const data = await store.get('portfolio.json', { type: 'json' });
      if (data) return data;
      
      // If it doesn't exist in blobs yet, read from local file system as a fallback seed
      const localData = await fs.readFile(LOCAL_DATA_PATH, 'utf-8');
      const parsed = JSON.parse(localData);
      // Save it to blobs for future
      await store.setJSON('portfolio.json', parsed);
      return parsed;
    } catch (error) {
      console.error("Failed to read from Netlify Blobs:", error);
      // Fallback to local
    }
  }

  // Local development
  try {
    const data = await fs.readFile(LOCAL_DATA_PATH, 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.error("Failed to read local portfolio.json", error);
    return null;
  }
}

export async function updatePortfolioData(data: any) {
  if (IS_NETLIFY) {
    try {
      const store = getStore('portfolio-data');
      await store.setJSON('portfolio.json', data);
      return true;
    } catch (error) {
      console.error("Failed to write to Netlify Blobs:", error);
      return false;
    }
  }

  // Local development
  try {
    await fs.writeFile(LOCAL_DATA_PATH, JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (error) {
    console.error("Failed to write local portfolio.json", error);
    return false;
  }
}
