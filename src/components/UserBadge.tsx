import type { User } from 'firebase/auth'
import ClassEmblem from './ClassEmblem'
import { useHero } from '../lib/hero'

/**
 * Ícone do utilizador com o emblema da classe.
 * Sem foto: o próprio emblema é o ícone. Com foto: a foto num medalhão e o emblema preso por baixo.
 * Sem classe ainda: a inicial num medalhão, como antes.
 */
export default function UserBadge({ user, size = 34 }: { user: Pick<User, 'photoURL' | 'displayName' | 'email'>; size?: number }) {
  const hero = useHero()
  const c = hero?.heroClass
  const initial = (user.displayName || user.email || '?')[0].toUpperCase()
  const level = hero?.classLevel.level ?? 1

  if (c && !user.photoURL)
    return (
      <span className="user-badge emblem-only" style={{ width: size, height: size * 1.26 }}>
        <ClassEmblem genres={c.genres} level={level} size={size} title={`${c.name}, nível ${level}`} />
      </span>
    )

  return (
    <span className="user-badge" style={{ width: size, height: size }}>
      <span className="medallion" style={{ fontSize: size * 0.46 }}>
        {user.photoURL ? <img src={user.photoURL} alt="" /> : initial}
      </span>
      {c && (
        <span className="badge-emblem">
          <ClassEmblem genres={c.genres} level={level} size={Math.round(size * 0.5)} title={`${c.name}, nível ${level}`} />
        </span>
      )}
    </span>
  )
}
