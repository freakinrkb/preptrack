const paths = new Map([
  ['Overview', '/'],
  ['DSA library', '/dsa'],
  ['System design', '/system-design'],
  ['LLD case studies', '/lld'],
  ['LLD video library', '/videos'],
  ['Review queue', '/review-queue'],
  ['Bookmarks', '/bookmarks'],
  ['Insights', '/insights'],
  ['Catalog corrections', '/catalog-corrections'],
]);

export function workspacePage(url, role) {
  if (url.searchParams.get('review') === 'lectures') return 'LLD video library';
  const path = url.pathname.replace(/\/$/, '') || '/';
  for (const [page, route] of paths) {
    if (route === path && (page !== 'Catalog corrections' || role === 'ADMIN')) return page;
  }
  return 'Overview';
}

export function workspaceUrl(page, current) {
  const url = new URL(paths.get(page) || '/', current);
  if (current.searchParams.get('timing') === '1') url.searchParams.set('timing', '1');
  return url;
}
