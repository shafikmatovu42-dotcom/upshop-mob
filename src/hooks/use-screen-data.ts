import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';

export function useScreenData<T>(load: () => Promise<T>, initialValue: T, reloadKey?: unknown) {
  const [data, setData] = useState(initialValue);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await load());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load saved data.');
    } finally {
      setLoading(false);
    }
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setLoading(true);
      setError(null);
      void load()
        .then((result) => {
          if (active) setData(result);
        })
        .catch((caught: unknown) => {
          if (active) {
            setError(caught instanceof Error ? caught.message : 'Could not load saved data.');
          }
        })
        .finally(() => {
          if (active) setLoading(false);
        });

      return () => {
        active = false;
      };
    // The key intentionally reloads focused screens after a catalogue sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [load, reloadKey]),
  );

  return { data, setData, loading, error, refresh };
}
