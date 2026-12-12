import { useEffect, useState } from 'react';

/**
 * Phone layout: screens narrower than 768 px (Tailwind's `md` breakpoint; `max-md:` classes
 * style the same screens). Larger screens keep the computer layout unchanged.
 */
export const PHONE_QUERY = '(max-width: 767px)';

export const isPhone = () => typeof window !== 'undefined' && !!window.matchMedia?.(PHONE_QUERY).matches;

export function useIsPhone() {
  const [phone, setPhone] = useState(isPhone);
  useEffect(() => {
    const mq = window.matchMedia?.(PHONE_QUERY);
    if (!mq) return undefined;
    const on = () => setPhone(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return phone;
}
