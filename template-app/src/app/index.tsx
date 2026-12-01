import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';

import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { getErrorMessage } from '@/services/apiClient';
import { getApiStatus, type ApiStatus } from '@/services/statusService';

/** Tela inicial de exemplo: mostra se o app está nos mocks ou falando com a API. */
export default function Home() {
  const [status, setStatus] = useState<ApiStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getApiStatus()
      .then(setStatus)
      .catch((e: unknown) => setError(getErrorMessage(e)));
  }, []);

  return (
    <Screen
      title={Constants.expoConfig?.name ?? 'App'}
      subtitle="Tudo pronto. Troque esta tela."
      withTabBar={false}>
      <ThemedView type="backgroundElement" style={styles.card}>
        <ThemedText type="smallBold">Dados</ThemedText>
        {error ? (
          <ThemedText themeColor="danger">{error}</ThemedText>
        ) : status ? (
          <ThemedText>
            {status.source === 'mock' ? 'Mocks (sem EXPO_PUBLIC_API_URL)' : `API: ${status.status}`}
          </ThemedText>
        ) : (
          <ActivityIndicator />
        )}
      </ThemedView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { padding: Spacing.three, borderRadius: 12, gap: Spacing.one },
});
