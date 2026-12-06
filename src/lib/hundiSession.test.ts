import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateSessionTrays,
  applyCoinReassignment,
  applyThresholdStatus,
  buildSessionCsv,
  confirmCoinReview,
  removeCoinDetection,
} from './hundiSession';
import { classifyInrCoins } from './inrClassifier';
import type { HundiSession, RawInrDetection, TrayRecord } from './hundiTypes';

function sampleRaw(id: number, r: number, bimetallicDelta = 2): RawInrDetection {
  return {
    id,
    bbox: [100, 100, r * 2, r * 2],
    cx: 100 + r,
    cy: 100 + r,
    radiusPx: r,
    diameterPx: r * 2,
    areaPx: Math.round(Math.PI * r * r),
    circularity: 0.95,
    radialHarmonic12: 0.001,
    isDodecagonal: false,
    tarnishIndex: 0.35,
    meanRgb: { r: 170, g: 170, b: 170 },
    meanHsv: { h: 40, s: 12, v: 67 },
    coreHsv: { h: 40, s: 10, v: 68 },
    ringHsv: { h: 40, s: bimetallicDelta > 15 ? 40 : 10, v: 66 },
    bimetallicDelta,
  };
}

test('applyCoinReassignment, confirmCoinReview, and removeCoinDetection update review state', () => {
  const { coins } = classifyInrCoins([sampleRaw(1, 67.5, 34), sampleRaw(2, 53.5, 2)], 0.95);
  const reassigned = applyCoinReassignment(coins, 2, '5');
  assert.equal(reassigned[1].denomination, '5');
  assert.equal(reassigned[1].reviewStatus, 'human_verified');
  assert.ok(reassigned[1].originalDenomination);

  const confirmed = confirmCoinReview(reassigned, 1);
  assert.equal(confirmed[0].reviewStatus, 'human_verified');

  const thresholded = applyThresholdStatus(confirmed, 0.99);
  assert.equal(thresholded[0].reviewStatus, 'human_verified');

  const trimmed = removeCoinDetection(confirmed, 1);
  assert.equal(trimmed.length, 1);
  assert.equal(trimmed[0].id, 2);
});

test('aggregateSessionTrays and buildSessionCsv produce exact INR totals and audit rows', () => {
  const trays: TrayRecord[] = [
    {
      id: 't1',
      trayNumber: 1,
      timestamp: '2026-12-06T08:10:00Z',
      sourceName: 'Modern Steel Hundi Tray',
      totalCoins: 3,
      totalValue: 35,
      totalValueFormatted: '₹35.00',
      correctedCount: 1,
      breakdown: [
        {
          denomination: '20',
          label: '20 Rupees',
          shortLabel: '₹20',
          unitValue: 20,
          count: 1,
          subtotal: 20,
          subtotalFormatted: '₹20.00',
          valueSharePct: 57.1,
        },
        {
          denomination: '10',
          label: '10 Rupees',
          shortLabel: '₹10',
          unitValue: 10,
          count: 1,
          subtotal: 10,
          subtotalFormatted: '₹10.00',
          valueSharePct: 28.6,
        },
        {
          denomination: '5',
          label: '5 Rupees',
          shortLabel: '₹5',
          unitValue: 5,
          count: 1,
          subtotal: 5,
          subtotalFormatted: '₹5.00',
          valueSharePct: 14.3,
        },
      ],
    },
    {
      id: 't2',
      trayNumber: 2,
      timestamp: '2026-12-06T08:15:00Z',
      sourceName: 'Tarnished Tray',
      totalCoins: 2,
      totalValue: 10.5,
      totalValueFormatted: '₹10.50',
      correctedCount: 0,
      breakdown: [
        {
          denomination: '10',
          label: '10 Rupees',
          shortLabel: '₹10',
          unitValue: 10,
          count: 1,
          subtotal: 10,
          subtotalFormatted: '₹10.00',
          valueSharePct: 95.2,
        },
        {
          denomination: '0.50',
          label: '50 Paise',
          shortLabel: '50p',
          unitValue: 0.5,
          count: 1,
          subtotal: 0.5,
          subtotalFormatted: '₹0.50',
          valueSharePct: 4.8,
        },
      ],
    },
  ];

  const totals = aggregateSessionTrays(trays);
  assert.equal(totals.trayCount, 2);
  assert.equal(totals.totalCoins, 5);
  assert.equal(totals.totalValue, 45.5);
  assert.equal(totals.totalValueFormatted, '₹45.50');
  assert.equal(totals.totalCorrected, 1);

  const session: HundiSession = {
    sessionId: 'SES-101',
    templeName: 'Sri Kapaleeshwarar Temple Trust',
    hundiId: 'HUNDI-04',
    counterName: 'R. Sundar',
    verifierName: 'K. Meenakshi',
    startedAt: '2026-12-06T08:00:00Z',
    trays,
    auditTrail: [
      {
        id: 'ev1',
        timestamp: '2026-12-06T08:10:00Z',
        trayNumber: 1,
        action: 'tray_committed',
        details: 'Committed Tray #1 (3 coins · ₹35.00)',
      },
    ],
  };

  const csv = buildSessionCsv(session);
  assert.ok(csv.includes('Sri Kapaleeshwarar Temple Trust'));
  assert.ok(csv.includes('₹45.50'));
  assert.ok(csv.includes('Committed Tray #1'));
});
