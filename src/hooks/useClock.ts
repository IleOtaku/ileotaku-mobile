import { useEffect, useState } from 'react';
/** One clock value per render, refreshed by an external timer. */
export function useClock(interval = 15000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}
