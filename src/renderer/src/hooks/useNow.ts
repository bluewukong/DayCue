import { useEffect, useState } from 'react'

/** Local clock ticker for countdown/preview rendering (4 Hz ceiling). */
export function useNow(intervalMs = 250): number {
  const [now, setNow] = useState<number>(() => Date.now())
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(id)
  }, [intervalMs])
  return now
}
