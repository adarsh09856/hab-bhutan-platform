const CANONICAL_HAB_ORIGIN = 'https://hab.touratbhutan.info';

/**
 * Resolve the origin used in links sent by HAB emails. Production links always
 * use the public HTTPS site; local/preview environments can use their configured
 * origin without ever emitting the non-routable 0.0.0.0 bind address.
 */
export function getPublicAppOrigin(): string {
  if (process.env.NODE_ENV === 'production') return CANONICAL_HAB_ORIGIN;

  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) {
    try {
      const configured = new URL(configuredUrl);
      if (
        (configured.protocol === 'https:' || configured.protocol === 'http:') &&
        !configured.username &&
        !configured.password
      ) {
        if (configured.hostname === '0.0.0.0' || configured.hostname === '::') {
          configured.hostname = 'localhost';
        }
        return configured.origin;
      }
    } catch {
      // Fall through to the standard local Next.js origin.
    }
  }

  const port = Number(process.env.PORT);
  return `http://localhost:${Number.isInteger(port) && port > 0 && port <= 65535 ? port : 3000}`;
}
