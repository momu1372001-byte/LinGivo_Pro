import type { RouteDefinition } from '@/core/types/navigation';

export const routes: RouteDefinition[] = [
  { name: 'home', path: '/', isTab: true, isModal: false },
  { name: 'learning', path: '/learning', isTab: true, isModal: false },
  { name: 'lessons', path: '/lessons', isTab: true, isModal: false },
  { name: 'vocabulary', path: '/vocabulary', isTab: true, isModal: false },
  { name: 'stories', path: '/stories', isTab: true, isModal: false },
  { name: 'dialogues', path: '/dialogues', isTab: true, isModal: false },
  { name: 'speaking', path: '/speaking', isTab: true, isModal: false },
  { name: 'listening', path: '/listening', isTab: true, isModal: false },
  { name: 'pronunciation', path: '/pronunciation', isTab: true, isModal: false },
  { name: 'review', path: '/review', isTab: true, isModal: false },
  { name: 'practice', path: '/practice', isTab: true, isModal: false },
  { name: 'progress', path: '/progress', isTab: true, isModal: false },
  { name: 'achievements', path: '/achievements', isTab: true, isModal: false },
  { name: 'rewards', path: '/rewards', isTab: true, isModal: false },
  { name: 'profile', path: '/profile', isTab: true, isModal: false },
  { name: 'account', path: '/account', isTab: true, isModal: false },
  { name: 'tutor', path: '/tutor', isTab: true, isModal: false },
  { name: 'settings', path: '/settings', isTab: true, isModal: false },
  { name: 'premium', path: '/premium', isTab: false, isModal: true },
];

export const defaultRoute: RouteDefinition = routes[0];
