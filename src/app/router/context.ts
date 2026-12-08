import { createContext } from 'react';
import type { RouteLocation, RouteName } from '@/core/types/navigation';

export interface RouterContextValue {
  location: RouteLocation;
  navigate: (name: RouteName, params?: Record<string, string>) => void;
  back: () => void;
}

export const RouterContext = createContext<RouterContextValue | null>(null);
