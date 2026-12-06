import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyDetectedCoins, classifyMetallicColor, rgbToHsv } from './classifier';
import type { RawCoinDetection } from './types';

function makeDetection(
  id: number,
  radiusPx: number,
  rgb: { r: number; g: number; b: number },
  opts?: { coreRgb?: { r: number; g: number; b: number }; ringRgb?: { r: number; g: number; b: number }; bimetallicDelta?: number }
): RawCoinDetection {
  const meanHsv = rgbToHsv(rgb);
  const coreHsv = rgbToHsv(opts?.coreRgb ?? rgb);
  const ringHsv = rgbToHsv(opts?.ringRgb ?? rgb);
  const diameterPx = radiusPx * 2;
  return {
    id,
    cx: id * 120,
    cy: 200,
    radiusPx,
    diameterPx,
    areaPx: Math.round(Math.PI * radiusPx * radiusPx),
    circularity: 0.96,
    aspectRatio: 1.0,
    meanRgb: rgb,
    meanHsv,
    coreHsv,
    ringHsv,
    bimetallicDelta: opts?.bimetallicDelta ?? 0,
  };
}

test('classifyMetallicColor distinguishes silver, copper, brass, and bimetallic', () => {
  const silverHsv = rgbToHsv({ r: 192, g: 194, b: 196 });
  assert.equal(classifyMetallicColor(silverHsv, silverHsv, silverHsv, 2), 'silver');

  const copperHsv = rgbToHsv({ r: 176, g: 102, b: 64 });
  assert.equal(classifyMetallicColor(copperHsv, copperHsv, copperHsv, 3), 'copper');

  const brassHsv = rgbToHsv({ r: 210, g: 175, b: 82 });
  assert.equal(classifyMetallicColor(brassHsv, brassHsv, brassHsv, 4), 'brass');

  const silverCore = rgbToHsv({ r: 195, g: 197, b: 198 });
  const goldRing = rgbToHsv({ r: 212, g: 174, b: 85 });
  assert.equal(classifyMetallicColor(goldRing, silverCore, goldRing, 24), 'bimetallic');
});

test('classifyDetectedCoins accurately identifies USD tray (Quarter, Dime, Nickel, Penny)', () => {
  // Assume 5 px/mm -> diameters: Quarter=121.3, Nickel=106.05, Penny=95.25, Dime=89.55
  const detections = [
    makeDetection(1, 60.65, { r: 190, g: 190, b: 192 }), // Quarter
    makeDetection(2, 44.78, { r: 185, g: 185, b: 188 }), // Dime
    makeDetection(3, 53.03, { r: 188, g: 189, b: 190 }), // Nickel
    makeDetection(4, 47.63, { r: 175, g: 98, b: 58 }), // Penny
  ];

  const { coins, calibrationMode } = classifyDetectedCoins(detections, { currency: 'USD' });
  assert.equal(calibrationMode, 'auto');
  assert.deepEqual(
    coins.map((c) => c.code),
    ['USD_25C', 'USD_10C', 'USD_5C', 'USD_1C']
  );
  const total = coins.reduce((acc, c) => acc + c.unitValue, 0);
  assert.equal(Number(total.toFixed(2)), 0.41);
});

test('classifyDetectedCoins identifies EUR bimetallic, brass, and copper coins', () => {
  // 4 px/mm: 2EUR=103, 50c=97, 1EUR=93, 20c=89, 5c=85
  const detections = [
    makeDetection(
      1,
      51.5,
      { r: 195, g: 185, b: 155 },
      { coreRgb: { r: 210, g: 175, b: 85 }, ringRgb: { r: 196, g: 198, b: 200 }, bimetallicDelta: 22 }
    ), // 2 Euro
    makeDetection(2, 48.5, { r: 214, g: 178, b: 80 }), // 50 Cent
    makeDetection(
      3,
      46.5,
      { r: 198, g: 184, b: 150 },
      { coreRgb: { r: 194, g: 196, b: 198 }, ringRgb: { r: 214, g: 176, b: 82 }, bimetallicDelta: 24 }
    ), // 1 Euro
    makeDetection(4, 42.5, { r: 172, g: 96, b: 56 }), // 5 Cent
  ];

  const { coins } = classifyDetectedCoins(detections, { currency: 'EUR' });
  assert.deepEqual(
    coins.map((c) => c.code),
    ['EUR_200C', 'EUR_50C', 'EUR_100C', 'EUR_5C']
  );
});

test('classifyDetectedCoins supports explicit reference coin override', () => {
  const detections = [
    makeDetection(1, 50, { r: 192, g: 192, b: 192 }),
    makeDetection(2, 37, { r: 192, g: 192, b: 192 }),
  ];

  const { coins, calibrationMode } = classifyDetectedCoins(detections, {
    currency: 'USD',
    referenceCode: 'USD_25C',
  });
  assert.equal(calibrationMode, 'reference');
  assert.equal(coins[0].code, 'USD_25C');
  assert.equal(coins[1].code, 'USD_10C');
});
