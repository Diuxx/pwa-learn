export const IDENTITY_APP_ID = 'learn';

export function identityOrigin(hostname) {
  return ['localhost', '127.0.0.1', '[::1]'].includes(hostname)
    ? 'http://localhost:3000'
    : 'https://auth.nicolabz.dev';
}
