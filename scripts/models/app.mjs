import { createServer } from 'vite';

export async function fromTheApp(...files) {
  const vite = await createServer({ configFile: false, server: { middlewareMode: true, ws: false, watch: null }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
  try {
    if (vite.environments.client.depsOptimizer) throw new Error('This Vite would leave its own package cache where the app keeps its own, and a copy of the app started next would answer 504 (Outdated Optimize Dep). Name nothing in optimizeDeps, and add no plugin that does');
    const loaded = [];
    for (const file of ['/src/store.ts', ...files]) loaded.push(await vite.ssrLoadModule(file));
    globalThis.document ??= { activeElement: null };
    return loaded.slice(1);
  } finally { await vite.close(); }
}
