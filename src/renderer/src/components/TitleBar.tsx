import type { JSX } from 'react'
import type { AppPlatform } from '../../../shared/types'
import { formatDateLabel } from '../../../shared/time'
import { BrandMark, MinusIcon, PinIcon, XIcon } from './icons'

export interface TitleBarProps {
  platform: AppPlatform
  now: number
  pinned: boolean
  onTogglePin: () => void
  onMinimize: () => void
  onHide: () => void
}

export function TitleBar({
  platform,
  now,
  pinned,
  onTogglePin,
  onMinimize,
  onHide
}: TitleBarProps): JSX.Element {
  const isMac = platform === 'darwin'
  return (
    <header className={`titlebar${isMac ? ' titlebar--mac' : ''}`} data-testid="titlebar">
      <div className="brand" aria-label="DayCue 日刻">
        <BrandMark size={26} />
        <span className="brand-name">DayCue</span>
        <span className="brand-cn">日刻</span>
      </div>
      <div className="titlebar-date" data-testid="titlebar-date">
        {formatDateLabel(now)}
      </div>
      <div className="titlebar-actions">
        <button
          type="button"
          className={`icon-button pin-button${pinned ? ' is-active' : ''}`}
          data-testid="pin-button"
          aria-label={pinned ? '取消置顶窗口' : '置顶窗口'}
          aria-pressed={pinned}
          title={pinned ? '取消置顶' : '置顶窗口'}
          onClick={onTogglePin}
        >
          <PinIcon size={17} />
        </button>
        {!isMac && (
          <>
            <button
              type="button"
              className="icon-button"
              data-testid="window-minimize"
              aria-label="最小化"
              title="最小化"
              onClick={onMinimize}
            >
              <MinusIcon size={17} />
            </button>
            <button
              type="button"
              className="icon-button close-button"
              data-testid="window-close"
              aria-label="关闭窗口"
              title="隐藏到托盘，提醒继续"
              onClick={onHide}
            >
              <XIcon size={17} />
            </button>
          </>
        )}
      </div>
    </header>
  )
}
