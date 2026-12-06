import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { CATEGORIES, Coord, Report } from './data';

export type MapProps = {
  reports: Report[];
  center: Coord;
  zoom?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  pick?: Coord | null;
  onPick?: (c: Coord) => void;
  me?: Coord | null;
  style?: object;
};

const delta = (z = 13) => 0.02 * Math.pow(2, 13 - z);

export default function ReportMap({ reports, center, zoom = 13, selectedId, onSelect, pick, onPick, me, style }: MapProps) {
  const ref = React.useRef<MapView>(null);
  React.useEffect(() => {
    ref.current?.animateToRegion({ ...center, latitudeDelta: delta(zoom), longitudeDelta: delta(zoom) }, 400);
  }, [center.latitude, center.longitude, zoom]);
  return (
    <MapView
      ref={ref}
      style={[StyleSheet.absoluteFill, style]}
      initialRegion={{ ...center, latitudeDelta: delta(zoom), longitudeDelta: delta(zoom) }}
      onPress={onPick ? e => onPick(e.nativeEvent.coordinate) : undefined}
      showsUserLocation={!!me}
    >
      {reports.map(r => (
        <Marker key={r.id} coordinate={r.coord} onPress={() => onSelect?.(r.id)} tracksViewChanges={false}>
          <View style={[s.pin, { backgroundColor: CATEGORIES[r.category].color }, selectedId === r.id && s.sel]}>
            <Text style={s.icon}>{CATEGORIES[r.category].icon}</Text>
          </View>
        </Marker>
      ))}
      {pick && (
        <Marker coordinate={pick} draggable onDragEnd={e => onPick?.(e.nativeEvent.coordinate)}>
          <View style={[s.pin, s.pick]}><Text style={s.icon}>📍</Text></View>
        </Marker>
      )}
    </MapView>
  );
}

const s = StyleSheet.create({
  pin: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  sel: { transform: [{ scale: 1.25 }], borderColor: '#111827' },
  pick: { backgroundColor: '#111827' },
  icon: { fontSize: 16 },
});
