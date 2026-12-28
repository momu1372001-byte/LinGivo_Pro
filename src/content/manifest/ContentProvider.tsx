/** React binding for the JSON content engine. */
import { useEffect, useState } from 'react';
import { createContext, useContext, type ReactNode } from 'react';
import { loadContent, type LoadResult, type RemoteContentConfig } from '@/content/manifest/loader';
import type { UnitNode } from '@/content/manifest/registry';
import { unitsByLevel } from '@/content/manifest/registry';

interface ContentContextValue {
  status: 'loading' | 'ready' | 'error';
  units: UnitNode[];
  unitsGroupedByLevel: Record<string, UnitNode[]>;
  result: LoadResult | null;
}
const ContentContext = createContext<ContentContextValue | null>(null);

interface ContentProviderProps {
  children: ReactNode;
  remote?: RemoteContentConfig;
}
export function ContentProvider({ children, remote }: ContentProviderProps) {
  const remoteKey = remote?.baseUrl ?? '';
  const [state, setState] = useState<ContentContextValue>({
    status: 'loading', units: [], unitsGroupedByLevel: {}, result: null,
  });

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setState((previous) => ({
      ...previous,
      status: 'loading',
    }));
    loadContent({ remote, signal: controller.signal })
      .then((result) => {
        if (!active) return;
        setState({
          status: 'ready',
          units: result.registry.units,
          unitsGroupedByLevel: unitsByLevel(result.registry),
          result,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState((previous) => ({ ...previous, status: 'error', result: null }));
        console.error('content loading failed', error);
      });
    return () => {
      active = false;
      controller.abort();
    };
    // Config identity is intentionally represented by the stable source URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remoteKey]);

  return <ContentContext.Provider value={state}>{children}</ContentContext.Provider>;
}
export function useContent(): ContentContextValue {
  const context = useContext(ContentContext);
  if (!context) throw new Error('useContent must be used within ContentProvider');
  return context;
}
