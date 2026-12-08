export const brandColors = {
  green: '#00d68f',
  greenDark: '#00b57a',
  purple: '#8a55d9',
  purpleDark: '#6f3fc0',
  pink: '#e8369f',
  pinkDark: '#c92a86',
} as const;

export type BrandColor = keyof typeof brandColors;
