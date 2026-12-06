import React from 'react';
import { StyleSheet, View } from 'react-native';
import { CATEGORIES, Report, signColor } from './data';
import { Icon } from './icons';

/** Penanda berbentuk rambu peringatan (belah ketupat). */
export function Sign({ r, selected, size = 30 }: { r: Report; selected?: boolean; size?: number }) {
  const c = selected ? { bg: '#17181a', fg: '#ffc400' } : signColor(r);
  return (
    <View style={{ width: size * 1.45, height: size * 1.45, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[s.dia, { width: size, height: size, backgroundColor: c.bg, borderColor: selected ? '#ffc400' : '#17181a' }]} />
      <View style={{ zIndex: 2 }}><Icon name={CATEGORIES[r.category].icon} size={size * .55} color={c.fg} width={2.4} /></View>
    </View>
  );
}

const s = StyleSheet.create({
  dia: { position: 'absolute', transform: [{ rotate: '45deg' }], borderWidth: 2.5, borderRadius: 4 },
});
