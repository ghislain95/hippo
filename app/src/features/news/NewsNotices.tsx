import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AccessibilityInfo } from 'react-native';

/** Long enough to read a long name; nothing waits for it. */
const SHOWN_MS = 4_000;

export type NewsNotice = {
  text: string;
  /** Something was done, or nothing was. */
  done: boolean;
};

const NoticeContext = createContext<NewsNotice | null>(null);
const TellContext = createContext<(notice: NewsNotice) => void>(() => undefined);

/**
 * What the watch says in passing (news-sources design D11): a source added, a gesture to do again.
 * Above the tabs and the sheets: a sheet that closes says it on the screen below it.
 */
export function NewsNotices({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<NewsNotice | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const tell = useCallback((told: NewsNotice) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(null), SHOWN_MS);
    setNotice(told);
    AccessibilityInfo.announceForAccessibility(told.text);
  }, []);

  return (
    <TellContext.Provider value={tell}>
      <NoticeContext.Provider value={notice}>{children}</NoticeContext.Provider>
    </TellContext.Provider>
  );
}

export const useNewsNotice = (): NewsNotice | null => useContext(NoticeContext);
export const useTellNews = (): ((notice: NewsNotice) => void) => useContext(TellContext);
