import { parseHash, type Route } from './routes';

class Router {
  route = $state<Route>(parseHash(typeof location === 'undefined' ? '' : location.hash));

  constructor() {
    if (typeof window === 'undefined') return;
    window.addEventListener('hashchange', () => {
      this.route = parseHash(location.hash);
      window.scrollTo({ top: 0 });
    });
  }

  go(path: string): void {
    const target = `#${path}`;
    if (location.hash === target) return;
    location.hash = path;
  }
}

export const router = new Router();
