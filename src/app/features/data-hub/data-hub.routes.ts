import { Routes } from '@angular/router';
import { featureFlagGuard } from '../../core/feature-flags/feature-flag.guard';

/**
 * Data Hub (January release preview), behind the `data-hub` feature flag.
 *   home | data-products (→ :productId) | my-data | monitoring (pipelines | tables) | data-maturity
 *   requests: Feature requests, behind its own `feature-requests` flag
 */
export const DATA_HUB_ROUTES: Routes = [
  {
    path: '',
    canActivate: [featureFlagGuard('data-hub')],
    loadComponent: () => import('./data-hub-shell/data-hub-shell').then((m) => m.DataHubShell),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'home' },
      { path: 'home', title: 'Home · Data Hub', loadComponent: () => import('./home/home-page/home-page').then((m) => m.HomePage) },
      {
        path: 'data-products',
        title: 'Data Products · Data Hub',
        loadComponent: () => import('./data-products/products-page/products-page').then((m) => m.DataProductsPage),
      },
      {
        path: 'data-products/:productId',
        title: 'Data product · Data Hub',
        loadComponent: () => import('./data-products/product-detail-page/product-detail-page').then((m) => m.ProductDetailPage),
      },
      { path: 'my-data', title: 'My Data · Data Hub', loadComponent: () => import('./my-data/my-data-page/my-data-page').then((m) => m.MyDataPage) },
      {
        path: 'monitoring',
        loadComponent: () => import('./monitoring/monitoring-page/monitoring-page').then((m) => m.MonitoringPage),
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'pipelines' },
          {
            path: 'pipelines',
            title: 'Pipeline Monitor · Data Hub',
            loadComponent: () => import('./monitoring/pipeline-monitor-page/pipeline-monitor-page').then((m) => m.PipelineMonitorPage),
          },
          {
            path: 'tables',
            title: 'Data Table Monitor · Data Hub',
            loadComponent: () => import('./monitoring/table-monitor-page/table-monitor-page').then((m) => m.TableMonitorPage),
          },
        ],
      },
      {
        path: 'data-maturity',
        title: 'Data Maturity · Data Hub',
        loadComponent: () => import('./data-maturity/maturity-page/maturity-page').then((m) => m.MaturityPage),
      },
      {
        path: 'requests',
        title: 'Feature requests · Data Hub',
        canActivate: [featureFlagGuard('feature-requests', '/hub')],
        loadComponent: () => import('./feature-requests/feature-requests-page/feature-requests-page').then((m) => m.FeatureRequestsPage),
      },
      { path: '**', redirectTo: 'home' },
    ],
  },
];
