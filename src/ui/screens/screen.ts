import type { Piece } from '../../core/piece';

export interface Screen {
  readonly element: HTMLElement;
  dispose(): void;
}

export interface Navigator {
  goHome(): void;
  goPractice(): void;
  goDrawViews(piece: Piece, title: string): void;
  goBuildFromViews(piece: Piece, title: string): void;
}
