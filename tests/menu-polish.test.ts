import test from 'node:test';
import assert from 'node:assert/strict';
import { MENU_DEMO, discordInvite } from '../src/ui/MenuLobby';
import { MenuMusic, preloadMenuMusic } from '../src/audio/MenuMusic';

test('lobby identifies simulation and accepts only configured HTTPS Discord invitations', () => {
  assert.equal(MENU_DEMO.simulated, true); assert.equal(MENU_DEMO.onlineCount, 102);
  assert.equal(discordInvite(undefined), undefined);
  for (const url of ['javascript:alert(1)', 'http://discord.gg/demo', 'https://discord.gg.evil.test/demo', 'https://x@discord.gg/demo', 'https://discord.com/login', 'https://discord.gg/demo?redirect=evil']) assert.equal(discordInvite(url), undefined);
  assert.equal(discordInvite('https://discord.gg/demo'), 'https://discord.gg/demo');
  assert.equal(discordInvite('https://discord.com/invite/demo'), 'https://discord.com/invite/demo');
});

function audioStub() {
  const sources: any[] = [], gains: any[] = [];
  const ctx: any = { state: 'running', currentTime: 2,
    createBufferSource() { const s = { loop: false, onended: null, starts: 0, stops: [] as number[], disconnected: false, connect() {}, start() { this.starts++; }, stop(t=0) { this.stops.push(t); }, disconnect() { this.disconnected=true; } }; sources.push(s); return s; },
    createGain() { const g = { disconnected: false, gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, cancelAndHoldAtTime() {} }, connect() {}, disconnect() { this.disconnected=true; } };gains.push(g);return g; }
  }; return {ctx,sources,gains};
}
test('menu music ignores duplicate gestures, cancels stale loads and reuses the decoded buffer', async () => {
  let finish!: (v: AudioBuffer) => void, loads=0;
  const music = new MenuMusic(() => { loads++;return new Promise(resolve => {finish=resolve;}); });
  const a=audioStub(), bus={} as AudioNode;
  const pending=music.play(a.ctx,bus,'menu'); await music.play(a.ctx,bus,'menu');
  assert.equal(loads,1);music.stop();finish({} as AudioBuffer);await pending;
  assert.equal(a.sources.length,0,'late request cannot start after launch');
  await music.play(a.ctx,bus,'menu');await music.play(a.ctx,bus,'menu');
  assert.equal(a.sources.length,1);assert.equal(a.sources[0].starts,1);assert.equal(a.sources[0].loop,true);
  music.stop();assert.equal(a.sources[0].stops[0],2.6);
  await music.play(a.ctx,bus,'menu');assert.equal(a.sources[0].disconnected,true,'retiring loop removed before re-entry');
  assert.equal(loads,1);music.stop(0);music.stop(0);assert(a.sources.every(s=>s.disconnected));
});
test('menu context replacement cannot revive a source from the previous context', async () => {
  let finish!: (v: AudioBuffer)=>void;
  const music=new MenuMusic(()=>new Promise(resolve=>{finish=resolve;}));const a=audioStub(),b=audioStub(),bus={} as AudioNode;
  const old=music.play(a.ctx,bus,'menu');music.stop(0);const next=music.play(b.ctx,bus,'menu');finish({} as AudioBuffer);await Promise.all([old,next]);
  assert.equal(a.sources.length,0);assert.equal(b.sources.length,1);music.stop(0);assert(b.sources[0].disconnected);
});

test('menu bytes load before interaction and are reused for playback and context recovery', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0, decodes = 0;
  globalThis.fetch = async () => {
    requests++;
    return new Response(new Uint8Array([1, 2, 3]));
  };
  try {
    const url = 'https://local.test/preloaded-menu.mp3';
    const bytes = await preloadMenuMusic(url);
    assert.equal(await preloadMenuMusic(url), bytes);
    assert.equal(requests, 1);
    const music = new MenuMusic(), a = audioStub(), b = audioStub();
    for (const stub of [a, b]) stub.ctx.decodeAudioData = async (input: ArrayBuffer) => {
      decodes++;
      assert.notEqual(input, bytes, 'decoder cannot detach the cached preload');
      assert.equal(input.byteLength, 3);
      return {} as AudioBuffer;
    };
    assert.equal(a.sources.length, 0, 'preload creates no playing source');
    await music.play(a.ctx, {} as AudioNode, url);
    music.stop(0);
    await music.play(b.ctx, {} as AudioNode, url);
    assert.equal(requests, 1);
    assert.equal(decodes, 1, 'decoded buffer survives a context replacement');
    assert.equal(b.sources.length, 1);
    music.stop(0);
  } finally { globalThis.fetch = originalFetch; }
});
