import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform } from 'react-native';
import * as Updates from 'expo-updates';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

type AppUpdatesContextValue = {
  isSupported: boolean;
  isChecking: boolean;
  isDownloading: boolean;
  isAvailable: boolean;
  isReadyToRestart: boolean;
  isDismissed: boolean;
  statusMessage: string | null;
  error: string | null;
  updateLabel: string | null;
  checkForUpdates: (manual?: boolean) => Promise<void>;
  approveUpdate: () => Promise<void>;
  dismissNotice: () => void;
};

const AppUpdatesContext = createContext<AppUpdatesContextValue | null>(null);

function formatUpdateLabel(manifest: Record<string, unknown> | undefined): string | null {
  if (!manifest) return null;
  const id = typeof manifest.id === 'string' ? manifest.id.slice(0, 8) : null;
  const createdAt = typeof manifest.createdAt === 'string' ? manifest.createdAt : null;
  if (createdAt) {
    const parsed = new Date(createdAt);
    if (!Number.isNaN(parsed.getTime())) {
      return id ? `${id} · ${parsed.toLocaleDateString()}` : parsed.toLocaleDateString();
    }
  }
  return id;
}

export function AppUpdatesProvider({ children }: PropsWithChildren) {
  const isSupported = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;
  const { isUpdateAvailable, isUpdatePending, availableUpdate } = Updates.useUpdates();

  const [manualAvailable, setManualAvailable] = useState(false);
  const [manualReadyToRestart, setManualReadyToRestart] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [dismissedForKey, setDismissedForKey] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [manualUpdateLabel, setManualUpdateLabel] = useState<string | null>(null);

  const lastCheckedAt = useRef(0);
  const checkInFlight = useRef<Promise<void> | null>(null);

  const isAvailable = isUpdateAvailable || manualAvailable;
  const isReadyToRestart = isUpdatePending || manualReadyToRestart;
  const updateLabel =
    manualUpdateLabel ??
    formatUpdateLabel(availableUpdate?.manifest as Record<string, unknown> | undefined);
  const updateKey = updateLabel ?? (isAvailable ? 'available' : null);
  const isDismissed = updateKey !== null && dismissedForKey === updateKey;

  const checkForUpdates = useCallback(
    async (manual = false) => {
      if (!isSupported) {
        if (manual) {
          setStatusMessage(
            Platform.OS === 'web'
              ? 'Over-the-air updates apply on installed iOS and Android builds.'
              : 'Over-the-air updates are enabled in EAS release builds.',
          );
        }
        return;
      }

      const now = Date.now();
      if (!manual && now - lastCheckedAt.current < CHECK_INTERVAL_MS) {
        return;
      }
      if (checkInFlight.current) {
        return checkInFlight.current;
      }

      const task = (async () => {
        await Promise.resolve();
        setIsChecking(true);
        setError(null);
        if (manual) setStatusMessage('Checking for updates…');
        try {
          lastCheckedAt.current = Date.now();
          const result = await Updates.checkForUpdateAsync();
          if (result.isAvailable) {
            setManualAvailable(true);
            setDismissedForKey(null);
            setStatusMessage(null);
            const label = formatUpdateLabel(
              result.manifest as Record<string, unknown> | undefined,
            );
            if (label) setManualUpdateLabel(label);
          } else if (manual) {
            setStatusMessage('You are already on the latest version.');
          }
        } catch (caught) {
          if (manual) {
            setError(caught instanceof Error ? caught.message : 'Could not check for updates.');
            setStatusMessage(null);
          }
        } finally {
          setIsChecking(false);
          checkInFlight.current = null;
        }
      })();

      checkInFlight.current = task;
      return task;
    },
    [isSupported],
  );

  useEffect(() => {
    if (!isSupported) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) return checkForUpdates(false);
    });

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkForUpdates(false);
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, [checkForUpdates, isSupported]);

  const approveUpdate = useCallback(async () => {
    if (!isSupported) return;
    setError(null);
    setStatusMessage(null);

    try {
      if (!isUpdatePending && !manualReadyToRestart) {
        setIsDownloading(true);
        const fetchResult = await Updates.fetchUpdateAsync();
        if (!fetchResult.isNew && !isUpdatePending) {
          setManualAvailable(false);
          setStatusMessage('You are already on the latest version.');
          return;
        }
        setManualReadyToRestart(true);
      }
      await Updates.reloadAsync();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not install the update.');
    } finally {
      setIsDownloading(false);
    }
  }, [isSupported, isUpdatePending, manualReadyToRestart]);

  const dismissNotice = useCallback(() => {
    setDismissedForKey(updateKey);
  }, [updateKey]);

  const value = useMemo<AppUpdatesContextValue>(
    () => ({
      isSupported,
      isChecking,
      isDownloading,
      isAvailable,
      isReadyToRestart,
      isDismissed,
      statusMessage,
      error,
      updateLabel,
      checkForUpdates,
      approveUpdate,
      dismissNotice,
    }),
    [
      isSupported,
      isChecking,
      isDownloading,
      isAvailable,
      isReadyToRestart,
      isDismissed,
      statusMessage,
      error,
      updateLabel,
      checkForUpdates,
      approveUpdate,
      dismissNotice,
    ],
  );

  return <AppUpdatesContext.Provider value={value}>{children}</AppUpdatesContext.Provider>;
}

export function useAppUpdates(): AppUpdatesContextValue {
  const context = useContext(AppUpdatesContext);
  if (!context) {
    throw new Error('useAppUpdates must be used within AppUpdatesProvider.');
  }
  return context;
}
