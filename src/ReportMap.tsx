import React from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Coord, Report } from './data';
import { Sign } from './Sign';
import { Icon } from './icons';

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
      toolbarEnabled={false}
    >
      {reports.map(r => (
        <Marker key={r.id + (selectedId === r.id ? 's' : '')} coordinate={r.coord} onPress={() => onSelect?.(r.id)} tracksViewChanges={false} anchor={{ x: .5, y: .5 }}>
          <Sign r={r} selected={selectedId === r.id} />
        </Marker>
      ))}
      {pick && (
        <Marker coordinate={pick} draggable onDragEnd={e => onPick?.(e.nativeEvent.coordinate)} anchor={{ x: .5, y: 1 }}>
          <View style={s.pick}><Icon name="pin" size={30} color="#ffc400" width={2.2} /></View>
        </Marker>
      )}
    </MapView>
  );
}

const s = StyleSheet.create({
  pick: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#17181a', alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff' },
});
