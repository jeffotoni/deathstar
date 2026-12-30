let prepared: { url: string; bytes: Promise<ArrayBuffer> } | undefined;

/** Fetch during boot, without creating or unlocking an AudioContext. */
export function preloadMenuMusic(url: string): Promise<ArrayBuffer> {
  if (prepared?.url === url) return prepared.bytes;
  const bytes = fetch(url).then(response => {
    if (!response.ok) throw new Error(`Menu music HTTP ${response.status}`);
    return response.arrayBuffer();
  });
  prepared = { url, bytes };
  void bytes.catch(() => { if (prepared?.bytes === bytes) prepared = undefined; });
  return bytes;
}

/** One decoded original loop on AudioManager's existing music bus.
 * No context, timer, DOM listener or render loop is owned by this controller. */
export class MenuMusic {
  private buffer?: AudioBuffer;
  private loading?: Promise<AudioBuffer>;
  private context?: AudioContext;
  private source?: AudioBufferSourceNode;
  private gain?: GainNode;
  private pending = false;
  private generation = 0;
  private failure = '';
  private outgoing?: { source: AudioBufferSourceNode; gain: GainNode };

  constructor(private readonly load = async (context: AudioContext, url: string) => {
    // decodeAudioData transfers its input; retain prepared bytes for recovery.
    return context.decodeAudioData((await preloadMenuMusic(url)).slice(0));
  }) {}

  get state() { return this.failure ? `error: ${this.failure}` : this.source ? 'playing' : this.pending ? 'loading' : 'stopped'; }

  async play(context: AudioContext, bus: AudioNode, url: string): Promise<void> {
    if (this.context === context && (this.source || this.pending)) return;
    this.stop(0);
    this.context = context;
    const generation = ++this.generation;
    this.pending = true;
    try {
      this.loading ??= this.load(context, url);
      const buffer = this.buffer ??= await this.loading;
      if (generation !== this.generation || context.state === 'closed') return;
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer; source.loop = true;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(.7, context.currentTime + .7);
      source.connect(gain); gain.connect(bus);
      source.onended = () => {
        source.disconnect(); gain.disconnect();
        if (this.source === source) { this.source = undefined; this.gain = undefined; }
        if (this.outgoing?.source === source) this.outgoing = undefined;
      };
      this.source = source; this.gain = gain; this.failure = '';
      source.start();
    } catch (error) {
      this.loading = undefined;
      this.failure = error instanceof Error ? error.message : 'Menu music unavailable';
      console.error('[MenuMusic]', this.failure);
    } finally { if (generation === this.generation) this.pending = false; }
  }

  stop(fade = .6) {
    ++this.generation; this.pending = false;
    // A new menu activation/recovery cannot overlap an outgoing instance.
    if (this.outgoing) {
      this.outgoing.source.onended = null;
      try { this.outgoing.source.stop(); } catch { /* Already stopped. */ }
      this.outgoing.source.disconnect(); this.outgoing.gain.disconnect(); this.outgoing = undefined;
    }
    const source = this.source, gain = this.gain, context = this.context;
    this.source = undefined; this.gain = undefined;
    if (!source || !gain || !context) return;
    if (fade > 0 && context.state === 'running') {
      gain.gain.cancelAndHoldAtTime(context.currentTime);
      gain.gain.linearRampToValueAtTime(0, context.currentTime + fade);
      source.stop(context.currentTime + fade);
      this.outgoing = { source, gain };
    } else {
      source.onended = null;
      try { source.stop(); } catch { /* Already stopped. */ }
      source.disconnect(); gain.disconnect();
    }
  }
}
