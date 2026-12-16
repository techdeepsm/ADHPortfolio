import { Text, View } from 'react-native';
import { useTheme } from './theme.js';

export function Logo({ size = 36 }) {
  const c = useTheme();
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: c.brandInk, fontWeight: '900', fontSize: size * 0.34, letterSpacing: -0.5 }}>ADH</Text>
    </View>
  );
}
