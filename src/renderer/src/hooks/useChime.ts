import { useEffect, useRef } from 'react'
import { ChimePlayer } from '../lib/chime'

/** Starts the synthesized chime while any reminder is ringing and stops at zero. */
export function useChime(hasRinging: boolean, chimeEnabled: boolean): void {
  const playerRef = useRef<ChimePlayer | null>(null)

  useEffect(() => {
    if (!chimeEnabled) return
    if (!playerRef.current) playerRef.current = new ChimePlayer()
    const player = playerRef.current
    if (hasRinging) player.start()
    else player.stop()
    return () => {
      player.stop()
    }
  }, [hasRinging, chimeEnabled])

  useEffect(() => {
    return () => {
      playerRef.current?.stop()
    }
  }, [])
}
