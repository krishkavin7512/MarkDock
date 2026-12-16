import { useEffect, useState } from 'react'
import { Loader2 } from 'lucide-react'
import type { Box, ScriptPage } from '@shared/types'

/** A stored page image, with an optional highlight around where a mark was read. */
export function PageView({ testId, page, box, onOpen }: { testId: string; page: ScriptPage; box?: Box; onOpen?: () => void }): React.JSX.Element {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let live = true, made: string | null = null
    void window.markdock.readFile(testId, page.file).then((bytes) => {
      made = URL.createObjectURL(new Blob([bytes.slice()], { type: 'image/jpeg' }))
      if (live) setUrl(made); else URL.revokeObjectURL(made)
    })
    return () => { live = false; if (made) URL.revokeObjectURL(made) }
  }, [testId, page.file])
  if (!url) return <div className="empty" style={{ minHeight: 200 }}><Loader2 size={22} className="spin" /></div>
  const pad = 14
  return (
    <div className="pageview" onClick={onOpen} style={{ cursor: onOpen ? 'zoom-in' : undefined }}>
      <img src={url} alt="" />
      {box && (
        <span className="hl" style={{
          left: `${((box.x - pad) / page.width) * 100}%`, top: `${((box.y - pad) / page.height) * 100}%`,
          width: `${((box.w + pad * 2) / page.width) * 100}%`, height: `${((box.h + pad * 2) / page.height) * 100}%`
        }} />
      )}
    </div>
  )
}
