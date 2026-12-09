import { homeScreen } from './screens/home';
import { practiceScreen } from './screens/practice';
import { toViewsScreen } from './screens/toViews';
import { toPieceScreen } from './screens/toPiece';
import type { Navigator, Screen } from './screens/screen';

export function startApp(root: HTMLElement): void {
  let current: Screen | null = null;
  const show = (make: (nav: Navigator) => Screen) => {
    current?.dispose();
    current = make(nav);
    root.replaceChildren(current.element);
    window.scrollTo(0, 0);
  };
  const nav: Navigator = {
    goHome: () => show(homeScreen),
    goPractice: () => show(practiceScreen),
    goDrawViews: (piece, title) => show((n) => toViewsScreen(n, piece, title)),
    goBuildFromViews: (piece, title) => show((n) => toPieceScreen(n, piece, title)),
  };
  nav.goHome();
}
