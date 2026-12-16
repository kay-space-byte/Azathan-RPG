export type PortalRoute =
  | { readonly area: 'institutional'; readonly page: 'home' | 'azathan' | 'acervo' }
  | {
      readonly area: 'player';
      readonly page: 'overview' | 'campaigns' | 'characters' | 'content' | 'profile' | 'foundry';
    };

export function parseHashRoute(rawHash: string): PortalRoute {
  const normalized = rawHash.replace(/^#/, '').replace(/\/+$/, '') || '/';

  switch (normalized) {
    case '/':
    case '/institucional':
      return { area: 'institutional', page: 'home' };
    case '/cenario/azathan':
      return { area: 'institutional', page: 'azathan' };
    case '/acervo':
      return { area: 'institutional', page: 'acervo' };
    case '/portal':
      return { area: 'player', page: 'overview' };
    case '/portal/campanhas':
      return { area: 'player', page: 'campaigns' };
    case '/portal/personagens':
      return { area: 'player', page: 'characters' };
    case '/portal/diarios':
      return { area: 'player', page: 'content' };
    case '/portal/perfil':
      return { area: 'player', page: 'profile' };
    case '/portal/foundry':
      return { area: 'player', page: 'foundry' };
    default:
      return normalized.startsWith('/portal')
        ? { area: 'player', page: 'overview' }
        : { area: 'institutional', page: 'home' };
  }
}

export function routeToHash(route: PortalRoute): string {
  if (route.area === 'institutional') {
    switch (route.page) {
      case 'home':
        return '#/';
      case 'azathan':
        return '#/cenario/azathan';
      case 'acervo':
        return '#/acervo';
    }
  }

  switch (route.page) {
    case 'overview':
      return '#/portal';
    case 'campaigns':
      return '#/portal/campanhas';
    case 'characters':
      return '#/portal/personagens';
    case 'content':
      return '#/portal/diarios';
    case 'profile':
      return '#/portal/perfil';
    case 'foundry':
      return '#/portal/foundry';
  }
}
