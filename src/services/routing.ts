import { ENV } from '../config/env';

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface RouteEtaResult {
  straightLineMeters: number;
  roadDistanceMeters: number | null;
  etaSeconds: number;
  etaRangeSeconds: [number, number] | null;
  routeCoordinates: LatLng[];
  provider: 'osrm' | 'haversine_fallback';
  trafficAware: false;
  updatedAt: string;
}

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Calculates straight-line distance in meters using the Haversine formula.
 * Note: Straight-line distance is NOT road distance or travel time.
 */
export function haversineDistanceMeters(from: LatLng, to: LatLng): number {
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

/**
 * Requests road route and travel duration from OSRM.
 * Falls back to Haversine-based estimated range if OSRM is unreachable.
 * OSRM public profiles do not include live traffic data (`trafficAware: false`).
 */
export async function calculateRouteAndEta(from: LatLng, to: LatLng): Promise<RouteEtaResult> {
  const straightLineMeters = haversineDistanceMeters(from, to);
  const nowIso = new Date().toISOString();

  try {
    const url = `${ENV.OSRM_BASE_URL}/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const json = await res.json();
      const route = json?.routes?.[0];
      if (route && Array.isArray(route.geometry?.coordinates)) {
        const coords: LatLng[] = route.geometry.coordinates.map(([lng, lat]: [number, number]) => ({
          latitude: lat,
          longitude: lng,
        }));
        const etaSec = Math.max(60, Math.round(route.duration));
        return {
          straightLineMeters,
          roadDistanceMeters: Math.round(route.distance),
          etaSeconds: etaSec,
          etaRangeSeconds: [Math.round(etaSec * 0.9), Math.round(etaSec * 1.25)],
          routeCoordinates: coords,
          provider: 'osrm',
          trafficAware: false,
          updatedAt: nowIso,
        };
      }
    }
  } catch {
    // Fall through to honest Haversine fallback
  }

  // Fallback: assume 22 km/h urban two-wheeler average with uncertainty range
  const avgSpeedMps = 22000 / 3600;
  const approxRoadMeters = Math.round(straightLineMeters * 1.3);
  const baseEta = Math.max(120, Math.round(approxRoadMeters / avgSpeedMps));

  return {
    straightLineMeters,
    roadDistanceMeters: null,
    etaSeconds: baseEta,
    etaRangeSeconds: [Math.round(baseEta * 0.8), Math.round(baseEta * 1.4)],
    routeCoordinates: [from, to],
    provider: 'haversine_fallback',
    trafficAware: false,
    updatedAt: nowIso,
  };
}

export function formatDistance(meters: number | null): string {
  if (meters === null || meters === undefined) return '—';
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

export function formatEta(seconds: number | null, range?: [number, number] | null): string {
  if (!seconds) return '—';
  if (range) {
    const minM = Math.max(1, Math.round(range[0] / 60));
    const maxM = Math.max(minM + 1, Math.round(range[1] / 60));
    return `${minM}–${maxM} min`;
  }
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}
