export function getAppRouteFromHash(hash: string): string {
  return hash.startsWith('#/') ? hash : '#/home';
}
