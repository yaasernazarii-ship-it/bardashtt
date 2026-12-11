export const dynamic = 'force-dynamic';

export default function robots() {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/dashboard/', '/profile', '/panel', '/cafe/admin', '/palette-preview'],
      },
      {
        userAgent: ['OAI-SearchBot', 'GPTBot', 'ChatGPT-User', 'PerplexityBot', 'Google-Extended', 'Bingbot'],
        allow: '/',
        disallow: ['/api/', '/dashboard/', '/profile', '/panel', '/cafe/admin', '/palette-preview'],
      },
    ],
    sitemap: [
      'https://www.bardashtt.com/sitemap.xml',
      'https://www.bardashtt.com/image-sitemap.xml',
      'https://www.bardashtt.com/cafe/sitemap.xml',
    ],
    host: 'www.bardashtt.com',
  };
}
