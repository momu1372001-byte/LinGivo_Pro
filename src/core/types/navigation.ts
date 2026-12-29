export type RouteName =
  | 'home'
  | 'learning'
  | 'lessons'
  | 'vocabulary'
  | 'stories'
  | 'dialogues'
  | 'speaking'
  | 'listening'
  | 'pronunciation'
  | 'review'
  | 'practice'
  | 'progress'
  | 'achievements'
  | 'rewards'
  | 'profile'
  | 'account'
  | 'tutor'
  | 'settings'
  | 'premium';

export interface RouteDefinition {
  name: RouteName;
  path: string;
  isTab: boolean;
  isModal: boolean;
}

export interface RouteLocation {
  name: RouteName;
  params: Record<string, string>;
}
