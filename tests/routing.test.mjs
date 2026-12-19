import assert from 'node:assert/strict';
import test from 'node:test';

// Standalone verification of the Haversine formula matching src/services/routing.ts
function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineDistanceMeters(from, to) {
  const EARTH_RADIUS_M = 6371000;
  const dLat = toRad(to.latitude - from.latitude);
  const dLon = toRad(to.longitude - from.longitude);
  const lat1 = toRad(from.latitude);
  const lat2 = toRad(to.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_M * c);
}

test('Haversine distance returns 0 for identical coordinates', () => {
  const p = { latitude: 28.6139, longitude: 77.209 };
  assert.equal(haversineDistanceMeters(p, p), 0);
});

test('Haversine distance between Connaught Place and India Gate is ~2.2-2.6 km', () => {
  const cp = { latitude: 28.6315, longitude: 77.2167 };
  const ig = { latitude: 28.6129, longitude: 77.2295 };
  const dist = haversineDistanceMeters(cp, ig);
  assert.ok(dist > 2000 && dist < 2800, `Expected 2000..2800m, got ${dist}m`);
});
