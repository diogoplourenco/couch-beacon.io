import { useEffect, useState } from 'react'
import { IconPlay } from './Icons'

export default function Trailer({ youtubeKey, title }: { youtubeKey: string; title: string }) {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [open])

  return (
    <>
      <button className="btn ghost" onClick={() => setOpen(true)}>
        <IconPlay width={16} height={16} /> Ver trailer
      </button>
      {open && (
        <div className="modal" role="dialog" aria-label={`Trailer de ${title}`} onClick={() => setOpen(false)}>
          <div className="modal-video" onClick={(e) => e.stopPropagation()}>
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${youtubeKey}?autoplay=1&rel=0`}
              title={`Trailer de ${title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
          <button className="modal-close" onClick={() => setOpen(false)} aria-label="Fechar">×</button>
        </div>
      )}
    </>
  )
}
