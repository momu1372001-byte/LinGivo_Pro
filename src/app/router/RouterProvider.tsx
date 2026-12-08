import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { defaultRoute, routes } from './routes';
import { RouterContext } from './context';
import type { RouteLocation, RouteName } from '@/core/types/navigation';

interface RouterProviderProps {
  children: ReactNode;
}

export function RouterProvider({ children }: RouterProviderProps) {
  const [stack, setStack] = useState<RouteLocation[]>([
    { name: defaultRoute.name, params: {} },
  ]);

  const navigate = useCallback((name: RouteName, params: Record<string, string> = {}) => {
    setStack((prev) => {
      const target = routes.find((r) => r.name === name);
      if (target?.isModal) {
        return [...prev, { name, params }];
      }
      return [...prev.slice(-1), { name, params }];
    });
  }, []);

  const back = useCallback(() => {
    setStack((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  }, []);

  const value = useMemo(
    () => ({ location: stack[stack.length - 1], navigate, back }),
    [stack, navigate, back]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}
