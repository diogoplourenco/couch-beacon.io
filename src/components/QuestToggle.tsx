import { useEffect } from 'react'
import { useAuth } from '../lib/auth'
import { questParts, useSavedQuests } from '../lib/quests'
import type { MediaSummary } from '../lib/tmdb'
import { IconCheck, IconPlus } from './Icons'

/** Junta (ou tira) uma Quest da Biblioteca. O conteúdo da Quest nunca se edita: só se acompanha. */
export default function QuestToggle({ questKey, name, art, items }: { questKey: string; name: string; art: string | null; items: MediaSummary[] | null }) {
  const { user } = useAuth()
  const { has, add, remove, refresh, ready } = useSavedQuests()
  const saved = has(questKey)
  const parts = items ? questParts(items) : null

  useEffect(() => {
    if (ready && saved && parts?.length) refresh(questKey, parts)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, saved, questKey, items])

  if (!user) return null
  return (
    <button
      className={`btn ${saved ? 'active' : 'primary'}`}
      disabled={!ready || !parts?.length}
      title={saved ? 'Tirar da Biblioteca' : undefined}
      onClick={() => (saved ? remove(questKey) : parts && add({ key: questKey, name, art, parts }))}
    >
      {saved ? <><IconCheck width={18} height={18} /> Na Biblioteca</> : <><IconPlus width={18} height={18} /> Aceitar Quest</>}
    </button>
  )
}
