interface Props {
  value: number | null
  onChange: (v: number | null) => void
  disabled?: boolean
}

/** Rating de 1 a 10 (mostrado como 5 estrelas com meias estrelas). */
export default function RatingInput({ value, onChange, disabled }: Props) {
  return (
    <div className="rating" role="radiogroup" aria-label="O teu rating">
      {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} de 10`}
          title={`${n}/10`}
          disabled={disabled}
          className={`half ${n % 2 ? 'left' : 'right'} ${value != null && n <= value ? 'on' : ''}`}
          onClick={() => onChange(value === n ? null : n)}
        />
      ))}
      <span className="rating-value">{value != null ? `${value}/10` : 'Sem rating'}</span>
    </div>
  )
}
