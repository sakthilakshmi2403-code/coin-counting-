import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyNonMaxSuppression,
  classifyInrCoins,
  computeBboxIou,
  summarizeInrCoins,
} from './inrClassifier';
import { formatINR } from './inrSpecs';
import type { RawInrDetection } from './hundiTypes';

function makeRaw(
  id: number,
  radiusPx: number,
  opts?: {
    bimetallicDelta?: number;
    coreS?: number;
    ringS?: number;
    meanH?: number;
    meanS?: number;
    isDodecagonal?: boolean;
    tarnishIndex?: number;
  }
): RawInrDetection {
  const d = radiusPx * 2;
  return {
    id,
    bbox: [id * 150 - radiusPx, 200 - radiusPx, d, d],
    cx: id * 150,
    cy: 200,
    radiusPx,
    diameterPx: d,
    areaPx: Math.round(Math.PI * radiusPx * radiusPx),
    circularity: opts?.isDodecagonal ? 0.87 : 0.94,
    radialHarmonic12: opts?.isDodecagonal ? 0.042 : 0.008,
    isDodecagonal: Boolean(opts?.isDodecagonal),
    tarnishIndex: opts?.tarnishIndex ?? 0.1,
    meanRgb: { r: 185, g: 185, b: 180 },
    meanHsv: { h: opts?.meanH ?? 40, s: opts?.meanS ?? 12, v: 70 },
    coreHsv: { h: 40, s: opts?.coreS ?? 12, v: 72 },
    ringHsv: { h: 42, s: opts?.ringS ?? 12, v: 68 },
    bimetallicDelta: opts?.bimetallicDelta ?? 2,
  };
}

test('formatINR formats Indian lakh/crore grouping cleanly', () => {
  assert.equal(formatINR(124560.5), '₹1,24,560.50');
  assert.equal(formatINR(35), '₹35.00');
  assert.equal(formatINR(0.5), '₹0.50');
});

test('applyNonMaxSuppression suppresses overlapping duplicate coin detections', () => {
  const candidates = [
    { cx: 100, cy: 100, radiusPx: 50, bbox: [50, 50, 100, 100] as [number, number, number, number], score: 0.95 },
    { cx: 104, cy: 102, radiusPx: 48, bbox: [56, 54, 96, 96] as [number, number, number, number], score: 0.72 },
    { cx: 260, cy: 100, radiusPx: 42, bbox: [218, 58, 84, 84] as [number, number, number, number], score: 0.91 },
  ];
  assert.ok(computeBboxIou(candidates[0].bbox, candidates[1].bbox) > 0.8);
  const kept = applyNonMaxSuppression(candidates, 0.45);
  assert.equal(kept.length, 2);
});

test('classifyInrCoins distinguishes 12-edged ₹20 from circular ₹10, ₹5 brass, ₹2, ₹1, and 50p', () => {
  // 5 px/mm -> diameters: 20=135, 10=135, 5=115, 2=118, 1=107, 50p=95
  const detections = [
    makeRaw(1, 67.5, { bimetallicDelta: 34, coreS: 10, ringS: 46, isDodecagonal: true }), // ₹20
    makeRaw(2, 67.5, { bimetallicDelta: 32, coreS: 11, ringS: 44, isDodecagonal: false }), // ₹10
    makeRaw(3, 57.5, { meanH: 41, meanS: 42, coreS: 42, ringS: 42 }), // ₹5 brass
    makeRaw(4, 59.0, { meanH: 40, meanS: 8, coreS: 8, ringS: 8 }), // ₹2 steel
    makeRaw(5, 53.5, { meanH: 40, meanS: 7, coreS: 7, ringS: 7 }), // ₹1 steel
    makeRaw(6, 47.5, { meanH: 40, meanS: 7, coreS: 7, ringS: 7 }), // 50p steel
  ];

  const { coins } = classifyInrCoins(detections, 0.8);
  assert.deepEqual(
    coins.map((c) => c.denomination),
    ['20', '10', '5', '2', '1', '0.50']
  );

  const summary = summarizeInrCoins(coins, 0.8);
  assert.equal(summary.totalCoins, 6);
  assert.equal(summary.totalValue, 38.5);
  assert.equal(summary.totalValueFormatted, '₹38.50');
});

test('tarnished coins drop confidence below threshold and enter needs_review state', () => {
  const detections = [
    makeRaw(1, 67.5, { bimetallicDelta: 18, coreS: 12, ringS: 26, tarnishIndex: 0.72 }),
    makeRaw(2, 57.5, { meanH: 41, meanS: 42, coreS: 42, ringS: 42, tarnishIndex: 0.05 }),
  ];
  const { coins } = classifyInrCoins(detections, 0.82);
  assert.equal(coins[0].reviewStatus, 'needs_review');
  assert.equal(coins[1].reviewStatus, 'auto_verified');
  const summary = summarizeInrCoins(coins, 0.82);
  assert.equal(summary.lowConfidenceCount, 1);
});
