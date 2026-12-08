'use strict';
// The same interface reads the local server or an exported snapshot.
let dashboardRoutes = null;
async function dashboardAPI(endpoint) {
  const snapshot = document.querySelector('meta[name="dashboard-mode"]')?.content === 'static';
  let target = endpoint;
  if (snapshot) {
    const url = new URL(endpoint, location.origin);
    if (!dashboardRoutes || url.pathname !== '/api/curve') {
      const response = await fetch(new URL('data/manifest.json', document.baseURI), {cache:'no-store'});
      if (!response.ok) throw Error('Não foi possível ler a publicação.');
      dashboardRoutes = await response.json();
    }
    target = url.pathname === '/api/runs' ? dashboardRoutes.runs
      : url.pathname === '/api/datasets' ? dashboardRoutes.datasets
      : dashboardRoutes.curves[url.searchParams.get('run_id')]?.[url.searchParams.get('split')];
    if (!target) throw Error('Curva indisponível nesta publicação.');
    target = new URL(target, document.baseURI);
  }
  const response = await fetch(target, {cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Não foi possível ler os artefatos.');
  return data;
}
