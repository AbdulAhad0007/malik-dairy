import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { ENV } from '../../config/env';
import { LatLng } from '../../services/routing';
import { Radius } from '../../theme/tokens';

export interface MapMarker {
  id: string;
  latitude: number;
  longitude: number;
  title: string;
  subtitle?: string;
  type: 'partner' | 'destination' | 'dairy' | 'unassigned';
}

interface LeafletMapProps {
  center: LatLng;
  markers: MapMarker[];
  routePolyline?: LatLng[];
  height?: number;
  onMarkerPress?: (markerId: string) => void;
}

export const LeafletMap: React.FC<LeafletMapProps> = ({
  center,
  markers,
  routePolyline = [],
  height = 300,
  onMarkerPress,
}) => {
  const html = useMemo(() => {
    const markerColor = (type: MapMarker['type']) => {
      switch (type) {
        case 'partner':
          return '#1B4332';
        case 'destination':
          return '#1D4ED8';
        case 'dairy':
          return '#B45309';
        case 'unassigned':
          return '#B91C1C';
      }
    };

    const markersJson = JSON.stringify(
      markers.map((m) => ({ ...m, color: markerColor(m.type) }))
    );
    const polyJson = JSON.stringify(routePolyline.map((p) => [p.latitude, p.longitude]));

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    const map = L.map('map').setView([${center.latitude}, ${center.longitude}], 13);
    L.tileLayer('${ENV.OSM_TILE_URL}', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const markers = ${markersJson};
    const bounds = [];

    markers.forEach(m => {
      const icon = L.divIcon({
        className: 'custom-pin',
        html: '<div style="background:' + m.color + ';width:16px;height:16px;border-radius:50%;border:2.5px solid #fff;box-shadow:0 2px 4px rgba(0,0,0,0.35);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10]
      });
      const marker = L.marker([m.latitude, m.longitude], { icon }).addTo(map);
      if (m.title) {
        marker.bindPopup('<b>' + m.title + '</b>' + (m.subtitle ? '<br/>' + m.subtitle : ''));
      }
      marker.on('click', () => {
        if (window.ReactNativeWebView) {
          window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'marker_press', id: m.id }));
        }
      });
      bounds.push([m.latitude, m.longitude]);
    });

    const polyCoords = ${polyJson};
    if (polyCoords.length > 1) {
      const line = L.polyline(polyCoords, { color: '#1B4332', weight: 4, opacity: 0.85 }).addTo(map);
      bounds.push(...polyCoords);
    }

    if (bounds.length > 1) {
      map.fitBounds(bounds, { padding: [30, 30] });
    }
  </script>
</body>
</html>`;
  }, [center.latitude, center.longitude, markers, routePolyline]);

  return (
    <View style={[styles.container, { height }]}>
      <WebView
        source={{ html }}
        style={styles.webview}
        javaScriptEnabled
        domStorageEnabled
        onMessage={(event) => {
          if (!onMarkerPress) return;
          try {
            const msg = JSON.parse(event.nativeEvent.data);
            if (msg.type === 'marker_press' && msg.id) {
              onMarkerPress(msg.id);
            }
          } catch {
            // ignore malformed bridge message
          }
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: Radius.md,
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
  },
});
