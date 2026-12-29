/** APP_URL wins. Without it, a Vercel deployment uses its own production domain. */
export function configuredUrl(): string | undefined {
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return process.env.APP_URL || (domain ? `https://${domain}` : undefined);
}
