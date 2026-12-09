import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { HoyScreen } from '../screens/HoyScreen';
import { RouteScreen } from '../screens/RouteScreen';
import { AdhocReportScreen } from '../screens/AdhocReportScreen';
import { useAuth } from '../context/AuthContext';
import { useRouteCtx } from '../context/RouteContext';
import { puedeSuelto, vistaInicial } from './hoyState';
import { colors, fonts } from '../theme';

export type HoyStackParamList = {
  HoyInicio: undefined;
  Ruta: undefined;
  Suelto: undefined;
};

const Stack = createNativeStackNavigator<HoyStackParamList>();

export function HoyStack() {
  const { user } = useAuth();
  const { sessionActive, sessionEnded } = useRouteCtx();
  const vista = vistaInicial({
    suelto: puedeSuelto(user),
    jornada: sessionActive ? 'ACTIVE' : sessionEnded ? 'ENDED' : 'NONE',
  });

  // Solo con el selector detras se muestra la flecha de regreso a Hoy; si el stack
  // arranca en la ruta no hay nada a donde volver. La cabecera nativa nunca se
  // dibuja sobre el selector ni sobre una pantalla sin historial.
  return (
    <Stack.Navigator
      initialRouteName={vista === 'ruta' ? 'Ruta' : 'HoyInicio'}
      screenOptions={({ navigation }) => ({
        headerShown: navigation.canGoBack(),
        headerTitle: '',
        headerBackTitle: 'Hoy',
        headerTintColor: colors.accent,
        headerStyle: { backgroundColor: colors.bgSurface },
        headerShadowVisible: false,
        headerBackTitleStyle: { ...fonts.semibold },
      })}
    >
      <Stack.Screen name="HoyInicio" component={HoyScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Ruta" component={RouteScreen} />
      <Stack.Screen name="Suelto" component={AdhocReportScreen} />
    </Stack.Navigator>
  );
}
