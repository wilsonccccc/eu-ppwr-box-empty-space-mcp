import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { runPpwrActor } from '../src/main.mjs';
import { handleMcpJsonRpc } from '../src/mcpServer.mjs';
import { createPpeBilling } from '../src/ppeBilling.mjs';

test('flags >50% empty space, bubble-wrap misclassification & optimizes into <50% EU carton', async () => {
  const tmpStorage = fs.mkdtempSync(path.resolve('.tmp-test-ppwr-'));
  try {
    const out = await runPpwrActor({
      storageDir: tmpStorage,
      input: {
        mode: 'batch_all',
        shipments: [
          {
            sku: 'SKU-MUG-01',
            prodLmm: 180,
            prodWmm: 120,
            prodHmm: 80,
            boxId: 'CARTON-LARGE',
            boxLmm: 350,
            boxWmm: 250,
            boxHmm: 160,
            voidFillCountsAsProduct: true,
          },
        ],
        candidateBoxes: [
          { boxId: 'EU-S1', innerLmm: 220, innerWmm: 150, innerHmm: 100 },
          { boxId: 'EU-L1', innerLmm: 400, innerWmm: 300, innerHmm: 200 },
        ],
      },
    });
    const r = out.results[0];
    assert.equal(r.verdict, 'BLOCK');
    assert.equal(r.over50PctVoidCount, 1);
    assert.ok(r.avgVoidRatioPct > 85);
    const rules = r.findings.map((f) => f.rule);
    assert.ok(rules.includes('PPWR_ART24_OVER_50PCT_VOID_RATIO'));
    assert.ok(rules.includes('PPWR_ART24_VOIDFILL_CLASSIFICATION_ERROR'));
    assert.equal(r.recommendedCartons[0].recommendedBoxId, 'EU-S1');
    assert.ok(r.recommendedCartons[0].optimizedVoidRatioPct < 50);
    assert.equal(r.recommendedCartons[0].meets50PctTarget, true);
    assert.ok(r.totalVolumeSavedCm3 > 10000);

    const passOut = await runPpwrActor({
      storageDir: tmpStorage,
      input: {
        mode: 'ppwr-void-ratio-audit',
        shipments: [
          { sku: 'SKU-CLEAN', prodLmm: 200, prodWmm: 140, prodHmm: 85, boxId: 'EU-S1', boxLmm: 220, boxWmm: 150, boxHmm: 100 },
        ],
      },
    });
    assert.equal(passOut.results[0].verdict, 'PASS');
    assert.equal(passOut.results[0].over50PctVoidCount, 0);
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
});

test('PPE Actor.charge() & eventChargeLimitReached halts batch cleanly', async () => {
  const events = [];
  const mockSdk = {
    async init() {},
    async pushData() {},
    async setValue() {},
    async exit() {},
    async charge({ eventName, count }) {
      events.push(eventName);
      if (eventName === 'box-fleet-optimizer') return { eventChargeLimitReached: true, chargedCount: 1 };
      return { eventChargeLimitReached: false, chargedCount: count };
    },
  };
  const tmpStorage = fs.mkdtempSync(path.resolve('.tmp-test-ppwr-ppe-'));
  try {
    const out = await runPpwrActor({
      storageDir: tmpStorage,
      actorSdk: mockSdk,
      input: {
        mode: 'batch_all',
        shipments: [{ sku: 'A', prodLmm: 100, prodWmm: 100, prodHmm: 100, boxId: 'B', boxLmm: 120, boxWmm: 120, boxHmm: 120 }],
      },
    });
    assert.deepEqual(events, ['actor-start', 'ppwr-void-ratio-audit', 'box-fleet-optimizer']);
    assert.equal(out.ppeSummary.haltedByChargeLimit, true);
    assert.equal(out.ppeSummary.totalEstimatedUsd, 0.0085);
  } finally {
    fs.rmSync(tmpStorage, { recursive: true, force: true });
  }
});

test('MCP JSON-RPC lists & bills Actor #9 PPWR tools accurately', async () => {
  const billed = [];
  const billing = createPpeBilling({
    actorSdk: {
      async charge({ eventName, count }) {
        billed.push(eventName);
        return { eventChargeLimitReached: false, chargedCount: count };
      },
    },
  });
  const listRes = await handleMcpJsonRpc({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { ppeBilling: billing });
  assert.deepEqual(listRes.result.tools.map((t) => t.name), ['ppwr-void-ratio-audit', 'box-fleet-optimizer']);
  const callRes = await handleMcpJsonRpc({
    jsonrpc: '2.0',
    id: 2,
    method: 'tools/call',
    params: {
      name: 'box-fleet-optimizer',
      arguments: {
        shipments: [{ sku: 'BOXED', prodLmm: 80, prodWmm: 120, prodHmm: 180 }],
      },
    },
  }, { ppeBilling: billing });
  const parsed = JSON.parse(callRes.result.content[0].text);
  assert.equal(parsed.recommendedCartons[0].recommendedBoxId, 'EU-S-1');
  assert.deepEqual(billed, ['box-fleet-optimizer']);
});
