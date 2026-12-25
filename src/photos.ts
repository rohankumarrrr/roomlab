export const COPY_WIDTHS = [480, 800];
const FULL_WIDTH = 2000;

export const copyOf = (photo: string, width: number) => photo.replace('/reference/', `/reference/${width}/`);
export function widthsOf(photo: string): { path: string; width: number }[] {
  if (!/^\/reference\/[\w-]+\.jpg$/.test(photo)) return [];
  return [...COPY_WIDTHS.map(width => ({ path: copyOf(photo, width), width })), { path: photo, width: FULL_WIDTH }];
}
