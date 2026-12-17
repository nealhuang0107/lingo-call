import type { Browser, BrowserContext, Page } from '@playwright/test';

export interface DemoPairOptions {
  baseURL?: string;
  viewportA?: { width: number; height: number };
  viewportB?: { width: number; height: number };
}

export interface DemoPair {
  contextA: BrowserContext;
  contextB: BrowserContext;
  pageA: Page;
  pageB: Page;
  gotoA: (url: string) => Promise<void>;
  gotoB: (url: string) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * Bridges shared Demo DB keys (`lingo-call:demo:db:*`) and `BroadcastChannel`
 * across two isolated Playwright BrowserContexts, while keeping each context's
 * auth session (`lingo-call:demo:session:*`) completely private.
 */
export async function createDemoPair(
  browser: Browser,
  options: DemoPairOptions = {},
): Promise<DemoPair> {
  const resolvedBaseURL = options.baseURL ?? 'http://127.0.0.1:4173/lingo-call/';
  const contextA = await browser.newContext({
    baseURL: resolvedBaseURL,
    permissions: ['camera', 'microphone'],
    viewport: options.viewportA ?? { width: 1280, height: 800 },
  });
  const contextB = await browser.newContext({
    baseURL: resolvedBaseURL,
    permissions: ['camera', 'microphone'],
    viewport: options.viewportB ?? { width: 1280, height: 800 },
  });

  const sharedDb: Record<string, string> = {};
  const contexts = [
    { id: 'A', ctx: contextA },
    { id: 'B', ctx: contextB },
  ];

  const attachContext = async (selfId: string, ctx: BrowserContext) => {
    await ctx.exposeFunction('__e2eRelayStorage', async (key: string, value: string | null) => {
      if (value === null) {
        delete sharedDb[key];
      } else {
        sharedDb[key] = value;
      }
      for (const other of contexts) {
        if (other.id === selfId) continue;
        for (const page of other.ctx.pages()) {
          if (page.isClosed()) continue;
          await page
            .evaluate(
              ({ k, v }) => {
                const fn = (
                  window as unknown as {
                    __e2eApplyStorage?: (key: string, val: string | null) => void;
                  }
                ).__e2eApplyStorage;
                fn?.(k, v);
              },
              { k: key, v: value },
            )
            .catch(() => {});
        }
      }
    });

    await ctx.exposeFunction(
      '__e2eRelayBroadcast',
      async (channelName: string, payload: unknown) => {
        for (const other of contexts) {
          if (other.id === selfId) continue;
          for (const page of other.ctx.pages()) {
            if (page.isClosed()) continue;
            await page
              .evaluate(
                ({ name, data }) => {
                  const fn = (
                    window as unknown as {
                      __e2eDeliverBroadcast?: (ch: string, d: unknown) => void;
                    }
                  ).__e2eDeliverBroadcast;
                  fn?.(name, data);
                },
                { name: channelName, data: payload },
              )
              .catch(() => {});
          }
        }
      },
    );

    await ctx.addInitScript(() => {
      const DB_PREFIX = 'lingo-call:demo:db:';
      let applyingRemote = false;

      const origSetItem = Storage.prototype.setItem;
      const origRemoveItem = Storage.prototype.removeItem;

      Storage.prototype.setItem = function (key: string, value: string) {
        origSetItem.call(this, key, value);
        if (!applyingRemote && this === window.localStorage && key.startsWith(DB_PREFIX)) {
          const relay = (
            window as unknown as {
              __e2eRelayStorage?: (k: string, v: string | null) => Promise<void>;
            }
          ).__e2eRelayStorage;
          relay?.(key, String(value));
        }
      };

      Storage.prototype.removeItem = function (key: string) {
        origRemoveItem.call(this, key);
        if (!applyingRemote && this === window.localStorage && key.startsWith(DB_PREFIX)) {
          const relay = (
            window as unknown as {
              __e2eRelayStorage?: (k: string, v: string | null) => Promise<void>;
            }
          ).__e2eRelayStorage;
          relay?.(key, null);
        }
      };

      (
        window as unknown as {
          __e2eApplyStorage: (k: string, v: string | null) => void;
        }
      ).__e2eApplyStorage = (k: string, v: string | null) => {
        applyingRemote = true;
        try {
          if (v === null) {
            origRemoveItem.call(window.localStorage, k);
          } else {
            origSetItem.call(window.localStorage, k, v);
          }
        } finally {
          applyingRemote = false;
        }
      };

      // Wrap BroadcastChannel so messages are relayed across Playwright BrowserContexts
      const NativeBC = window.BroadcastChannel;
      const channelRegistry = new Map<string, Set<BroadcastChannel>>();

      class BridgedBroadcastChannel extends NativeBC {
        constructor(name: string) {
          super(name);
          let set = channelRegistry.get(name);
          if (!set) {
            set = new Set();
            channelRegistry.set(name, set);
          }
          set.add(this);
        }

        override postMessage(message: unknown): void {
          super.postMessage(message);
          const relay = (
            window as unknown as {
              __e2eRelayBroadcast?: (ch: string, data: unknown) => Promise<void>;
            }
          ).__e2eRelayBroadcast;
          relay?.(this.name, message);
        }

        override close(): void {
          channelRegistry.get(this.name)?.delete(this);
          super.close();
        }
      }

      window.BroadcastChannel = BridgedBroadcastChannel as unknown as typeof BroadcastChannel;

      (
        window as unknown as {
          __e2eDeliverBroadcast: (name: string, data: unknown) => void;
        }
      ).__e2eDeliverBroadcast = (name: string, data: unknown) => {
        const set = channelRegistry.get(name);
        if (!set) return;
        for (const ch of set) {
          const evt = new MessageEvent('message', { data });
          ch.dispatchEvent(evt);
        }
      };
    });
  };

  await attachContext('A', contextA);
  await attachContext('B', contextB);

  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();
  pageA.on('pageerror', (err) => console.error('[pageA pageerror]', err));
  pageB.on('pageerror', (err) => console.error('[pageB pageerror]', err));

  const hydrateAndGoto = async (page: Page, url: string) => {
    const snapshot = { ...sharedDb };
    if (Object.keys(snapshot).length > 0) {
      await page.addInitScript((db: Record<string, string>) => {
        if (!window.localStorage.getItem('__e2e_hydrated')) {
          const apply = (
            window as unknown as {
              __e2eApplyStorage?: (k: string, v: string | null) => void;
            }
          ).__e2eApplyStorage;
          for (const [k, v] of Object.entries(db)) {
            if (apply) {
              apply(k, v);
            } else {
              window.localStorage.setItem(k, v);
            }
          }
          window.localStorage.setItem('__e2e_hydrated', '1');
        }
      }, snapshot);
    }
    await page.goto(url);
  };

  return {
    contextA,
    contextB,
    pageA,
    pageB,
    gotoA: (url: string) => hydrateAndGoto(pageA, url),
    gotoB: (url: string) => hydrateAndGoto(pageB, url),
    close: async () => {
      await contextA.close();
      await contextB.close();
    },
  };
}
