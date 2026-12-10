import test from 'node:test';
import assert from 'node:assert/strict';
import { publishDaily } from '../server/daily.js';

function fakeStore() {
  const docs = new Map<string, any>();
  let queue = Promise.resolve();
  const ref = (id: string) => ({ id, get: async () => snap(id) });
  const snap = (id: string) => ({ exists: docs.has(id), data: () => docs.get(id) });
  return {
    docs,
    collection: (name: string) => ({ doc: (id: string) => ref(`${name}/${id}`) }),
    runTransaction: async (fn: any) => {
      const execute = async () => fn({
        get: async (r: any) => snap(r.id),
        set: (r: any, data: any) => docs.set(r.id, data),
        create: (r: any, data: any) => { if (docs.has(r.id)) throw Error('exists'); docs.set(r.id, data); },
        delete: (r: any) => docs.delete(r.id),
      });
      const result = queue.then(execute);
      queue = result.then(() => undefined, () => undefined);
      return result;
    },
  };
}

test('daily publisher generates three categories concurrently and does not republish', async () => {
  const store = fakeStore();
  let calls = 0;
  let release!: () => void;
  const allStarted = new Promise<void>(resolve => { release = resolve; });
  const generate = async (topic: string) => {
    calls++;
    if (calls === 3) release();
    await allStarted;
    return { title: topic, description: '', intro: '', sections: [{ id: 's', heading: '', body: '본문' }], closing: '', faq: [], tags: [] };
  };
  const deps = { store: store as any, images: [], generate };
  const date = new Date('2026-12-10T23:00:00Z');
  const result = await publishDaily('owner', date, deps);
  assert.equal(calls, 3);
  assert.ok(result.every(item => item.status === 'fulfilled'));
  assert.equal([...store.docs.keys()].filter(key => key.startsWith('publishedContents/')).length, 3);
  await publishDaily('owner', date, deps);
  assert.equal(calls, 3);
});
