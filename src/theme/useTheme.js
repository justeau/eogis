import { useCallback, useEffect, useState } from 'react';

const KEY = 'eogis.theme';

function current() {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

/** Light/dark theme. Initial value is applied by public/theme-init.js before first paint. */
export function useTheme() {
  const [theme, setTheme] = useState(current);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(KEY, next);
      } catch {}
      return next;
    });
  }, []);

  return { theme, isDark: theme === 'dark', toggleTheme };
}
