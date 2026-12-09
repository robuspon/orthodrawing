/** Discreet, self-dismissing message shown over a container. */
export class Toast {
  private el: HTMLDivElement;
  private timer = 0;

  constructor(container: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'toast';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    container.append(this.el);
  }

  show(text: string, ms = 1800): void {
    this.el.textContent = text;
    this.el.classList.add('visible');
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.el.classList.remove('visible'), ms);
  }
}
