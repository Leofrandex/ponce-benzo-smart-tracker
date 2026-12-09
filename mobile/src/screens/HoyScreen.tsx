import React, { useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useRouteCtx } from '../context/RouteContext';
import { puedeSuelto, tarjetaRuta, vistaInicial } from '../navigation/hoyState';
import { colors, radii, fonts } from '../theme';

export function HoyScreen() {
  const navigation = useNavigation<any>();
  const isFocused = useIsFocused();
  const { user } = useAuth();
  const { completedCount, totalCount, sessionActive, sessionEnded, sessionResolved, routeLoading } = useRouteCtx();

  const jornada = sessionActive ? 'ACTIVE' : sessionEnded ? 'ENDED' : 'NONE';
  const suelto = puedeSuelto(user);
  const vista = vistaInicial({ suelto, jornada, listo: sessionResolved });
  const ruta = routeLoading
    ? { habilitada: false, texto: 'Cargando…' }
    : tarjetaRuta({ totalParadas: totalCount, visitadas: completedCount, jornada });

  // La jornada se resuelve de forma asincrona al abrir la app: si resulta activa
  // (o el usuario no tiene reporte suelto) este selector no tiene nada que ofrecer.
  useEffect(() => {
    if (isFocused && vista === 'ruta') navigation.replace('Ruta');
  }, [isFocused, vista, navigation]);

  if (vista !== 'selector') return <SafeAreaView style={styles.safe} />;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>Hoy</Text>
        <Text style={styles.subtitle}>¿Qué vas a hacer?</Text>
      </View>

      <TouchableOpacity
        style={[styles.card, !ruta.habilitada && styles.cardOff]}
        onPress={() => navigation.navigate('Ruta')}
        disabled={!ruta.habilitada}
        activeOpacity={0.8}
      >
        <Ionicons name="map" size={26} color={ruta.habilitada ? colors.accent : colors.textMuted} />
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>Mi ruta</Text>
          <Text style={styles.cardSub}>{ruta.texto}</Text>
        </View>
        {ruta.habilitada && <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />}
      </TouchableOpacity>

      <TouchableOpacity style={styles.card} onPress={() => navigation.navigate('Suelto')} activeOpacity={0.8}>
        <Ionicons name="add-circle" size={26} color={colors.accent} />
        <View style={styles.cardText}>
          <Text style={styles.cardTitle}>Reporte suelto</Text>
          <Text style={styles.cardSub}>Elige cualquier sucursal</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
      </TouchableOpacity>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgBase, padding: 16 },
  header: { marginBottom: 20 },
  title: { fontSize: 20, color: colors.textPrimary, ...fonts.extrabold },
  subtitle: { fontSize: 13, color: colors.textMuted, marginTop: 4, ...fonts.medium },
  card: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: colors.bgSurface, borderRadius: radii.md,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: 16, paddingVertical: 18, marginBottom: 12,
  },
  cardOff: { opacity: 0.55 },
  cardText: { flex: 1 },
  cardTitle: { fontSize: 16, color: colors.textPrimary, ...fonts.semibold },
  cardSub: { fontSize: 13, color: colors.textMuted, marginTop: 2, ...fonts.medium },
});
