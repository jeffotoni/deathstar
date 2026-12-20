type FullscreenDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
};

type FullscreenElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void> | void;
};

export type FullscreenFailure = 'unsupported' | 'iframe' | 'denied' | 'error';

/** Keeps browser-specific fullscreen behavior out of the mission simulation. */
export class FullscreenManager {
  onChange: (active: boolean) => void = () => {};
  onFailure: (reason: FullscreenFailure) => void = () => {};

  private readonly document = window.document as FullscreenDocument;
  private readonly target = this.document.documentElement as FullscreenElement;

  constructor() {
    const changed = () => this.onChange(this.active);
    const failed = () => this.onFailure(this.isEmbedded ? 'iframe' : 'error');
    this.document.addEventListener('fullscreenchange', changed);
    this.document.addEventListener('webkitfullscreenchange', changed as EventListener);
    this.document.addEventListener('fullscreenerror', failed);
    this.document.addEventListener('webkitfullscreenerror', failed as EventListener);
  }

  get active() { return Boolean(this.document.fullscreenElement ?? this.document.webkitFullscreenElement); }
  get isEmbedded() { try { return window.top !== window.self; } catch { return true; } }
  get supported() { return typeof this.target.requestFullscreen === 'function' || typeof this.target.webkitRequestFullscreen === 'function'; }
  get standalone() { return window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as Navigator & { standalone?: boolean }).standalone); }

  async toggle() {
    if (this.active) return this.exit();
    if (!this.supported) {
      this.onFailure(this.isEmbedded ? 'iframe' : 'unsupported');
      return false;
    }
    try {
      if (this.target.requestFullscreen) await this.target.requestFullscreen({ navigationUI: 'hide' });
      else await this.target.webkitRequestFullscreen?.();
      this.onChange(this.active);
      return true;
    } catch (error) {
      this.onFailure(this.isEmbedded || (error instanceof DOMException && error.name === 'SecurityError') ? 'iframe' : 'denied');
      return false;
    }
  }

  async exit() {
    if (!this.active) return true;
    try {
      if (this.document.exitFullscreen) await this.document.exitFullscreen();
      else await this.document.webkitExitFullscreen?.();
      this.onChange(this.active);
      return true;
    } catch {
      this.onFailure('error');
      return false;
    }
  }
}
