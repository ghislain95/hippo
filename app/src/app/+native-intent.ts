import { initialPath } from '@/features/navigation/initialPath';

export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string {
  return initial ? initialPath(path) : path;
}
