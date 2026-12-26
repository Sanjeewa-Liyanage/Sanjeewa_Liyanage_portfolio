import { readPortfolio } from "@/lib/storage";
import { portfolioPages } from "@/lib/portfolio-pages";
import { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/site';

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { content } = await readPortfolio();
  return [
    {
      url: SITE_URL,
      changeFrequency: 'weekly',
      priority: 1,
      images: [`${SITE_URL}/sanjeewa_pro.png`],
    },
    ...portfolioPages(content).map(page => ({ url: SITE_URL + page.path })),
  ];
}
