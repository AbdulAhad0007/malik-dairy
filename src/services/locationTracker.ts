import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { haversineDistanceMeters } from './routing';

export const DELIVERY_GPS_TASK = 'MALIK_DAIRY_DELIVERY_GPS_TASK';
const QUEUE_KEY = 'malik_dairy_offline_gps_queue';
const ACTIVE_META_KEY = 'malik_dairy_active_tracking_meta';

interface TrackingMeta {
  partnerId: string;
  assignmentId: string;
}

interface QueuedPoint {
  partner_id: string;
  assignment_id: string;
  latitude: number;
  longitude: number;
  accuracy_m: number | null;
  speed_mps: number | null;
  heading: number | null;
  recorded_at: string;
}

let lastUploadedCoords: { latitude: number; longitude: number } | null = null;

async function flushQueue() {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  if (!raw) return;
  const queue: QueuedPoint[] = JSON.parse(raw);
  if (queue.length === 0) return;

  const { error } = await supabase.from('delivery_locations').insert(queue);
  if (!error) {
    const latest = queue[queue.length - 1];
    await supabase
      .from('delivery_partners')
      .update({
        current_latitude: latest.latitude,
        current_longitude: latest.longitude,
        last_location_at: latest.recorded_at,
      })
      .eq('id', latest.partner_id);
    await AsyncStorage.removeItem(QUEUE_KEY);
  }
}

TaskManager.defineTask(DELIVERY_GPS_TASK, async ({ data, error }) => {
  if (error || !data) return;
  const { locations } = data as { locations: Location.LocationObject[] };
  if (!locations || locations.length === 0) return;

  const metaRaw = await AsyncStorage.getItem(ACTIVE_META_KEY);
  if (!metaRaw) return;
  const meta: TrackingMeta = JSON.parse(metaRaw);

  const loc = locations[locations.length - 1];
  const current = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };

  // Avoid redundant uploads when partner has not moved >= 15m
  if (lastUploadedCoords && haversineDistanceMeters(lastUploadedCoords, current) < 15) {
    return;
  }

  const point: QueuedPoint = {
    partner_id: meta.partnerId,
    assignment_id: meta.assignmentId,
    latitude: current.latitude,
    longitude: current.longitude,
    accuracy_m: loc.coords.accuracy ?? null,
    speed_mps: loc.coords.speed ?? null,
    heading: loc.coords.heading ?? null,
    recorded_at: new Date(loc.timestamp || Date.now()).toISOString(),
  };

  try {
    await flushQueue();
    const { error: insertErr } = await supabase.from('delivery_locations').insert(point);
    if (insertErr) throw insertErr;

    await supabase
      .from('delivery_partners')
      .update({
        current_latitude: point.latitude,
        current_longitude: point.longitude,
        last_location_at: point.recorded_at,
      })
      .eq('id', meta.partnerId);

    lastUploadedCoords = current;
  } catch {
    // Queue locally when offline
    const existingRaw = await AsyncStorage.getItem(QUEUE_KEY);
    const existing: QueuedPoint[] = existingRaw ? JSON.parse(existingRaw) : [];
    existing.push(point);
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(existing.slice(-200)));
  }
});

export async function startDeliveryLocationTracking(
  partnerId: string,
  assignmentId: string
): Promise<{ started: boolean; error?: string }> {
  const fg = await Location.requestForegroundPermissionsAsync();
  if (fg.status !== 'granted') {
    return { started: false, error: 'Foreground location permission is required for delivery tracking.' };
  }

  const bg = await Location.requestBackgroundPermissionsAsync();
  if (bg.status !== 'granted') {
    return {
      started: false,
      error: 'Background location permission is required so tracking continues when the app is minimized.',
    };
  }

  const servicesEnabled = await Location.hasServicesEnabledAsync();
  if (!servicesEnabled) {
    return { started: false, error: 'GPS is disabled on this device. Please enable Location Services.' };
  }

  await AsyncStorage.setItem(ACTIVE_META_KEY, JSON.stringify({ partnerId, assignmentId }));

  const alreadyStarted = await Location.hasStartedLocationUpdatesAsync(DELIVERY_GPS_TASK);
  if (!alreadyStarted) {
    await Location.startLocationUpdatesAsync(DELIVERY_GPS_TASK, {
      accuracy: Location.Accuracy.Balanced,
      timeInterval: 8000,
      distanceInterval: 15,
      foregroundService: {
        notificationTitle: 'Malik Dairy Delivery Active',
        notificationBody: 'Sharing live delivery location with customer and dairy admin.',
        notificationColor: '#1B4332',
      },
      pausesUpdatesAutomatically: false,
    });
  }

  return { started: true };
}

export async function stopDeliveryLocationTracking(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_META_KEY);
  lastUploadedCoords = null;
  const started = await Location.hasStartedLocationUpdatesAsync(DELIVERY_GPS_TASK);
  if (started) {
    await Location.stopLocationUpdatesAsync(DELIVERY_GPS_TASK);
  }
  await flushQueue().catch(() => {});
}
