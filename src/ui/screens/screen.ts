export interface Screen {
  readonly element: HTMLElement;
  dispose(): void;
}

export interface Navigator {
  goHome(): void;
  goPractice(): void;
}
