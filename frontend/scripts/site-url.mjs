const DEFAULT_FALLBACK_URL = 'https://india-air-quality-api.vercel.app';

export function resolveSiteUrl(env = {}, fileEnv = {}) {
  const explicit = env.SITE_URL || fileEnv.SITE_URL;
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL;
  const cleanVercel = vercel && !vercel.endsWith('-frontend.vercel.app') ? vercel : null;
  const raw = explicit || (cleanVercel ? `https://${cleanVercel}` : DEFAULT_FALLBACK_URL);
  if (!raw) return null;
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(`SITE_URL is not a valid URL: ${raw}`);
  }
  if (url.protocol !== 'https:') throw new Error(`SITE_URL must be https: ${raw}`);
  if (url.pathname !== '/' || url.search || url.hash) {
    throw new Error(`SITE_URL must be an origin with no path: ${raw}`);
  }
  return url.origin;
}
