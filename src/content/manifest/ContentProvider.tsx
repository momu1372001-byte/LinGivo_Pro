/**
 * React binding for the content engine: loads content once on mount and
 * exposes the resolved registry plus loading/error state to the UI. The UI
 * reads units and lessons from here — never hardcoded lists.
 */

import { useEffect, useState } from 'react';
import { createContext, useContext, type ReactNode } from 'react';
import { loadContent, type LoadResult } from '@/content/manifest/loader';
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
  /** Optional remote content source configuration. */
  remote?: Parameters<typeof loadContent>[0]['remote'];
}

export function ContentProvider({ children, remote }: ContentProviderProps) {
  const [state, setState] = useState<ContentContextValue>({
    status: 'loading',
    units: [],
    unitsGroupedByLevel: {},
    result: null,
  });

  useEffect(() => {
    let cancelled = false;
    loadContent({ remote })
      .then((result) => {
        if (!cancelled) {
          setState({
            status: 'ready',
            units: result.registry.units,
            unitsGroupedByLevel: unitsByLevel(result.registry),
            result,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) setState((s) => ({ ...s, status: 'error', result: null }));
        console.error('content loading failed', err);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return <ContentContext.Provider value={state}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentContextValue {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used within ContentProvider');
  return ctx;
}
