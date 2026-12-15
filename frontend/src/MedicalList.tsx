import { useState } from 'react'
import { Plus, X } from 'lucide-react'

type Props = {
  name: 'allergies' | 'conditions'
  label: string
  initial: string[] | null
  error?: string
}

export function MedicalList({ name, label, initial, error }: Props) {
  const [entries, setEntries] = useState(initial ?? [])
  const [draft, setDraft] = useState('')
  const [none, setNone] = useState(initial?.length === 0)

  function add() {
    if (!draft.trim() || entries.length >= 50) return
    setEntries([...entries, draft.trim()])
    setDraft('')
  }

  return (
    <div role="group" aria-label={label + ' entries'}>
      <label htmlFor={name}>{label}</label>
      <div className="entryRow">
        <input
          id={name}
          name={name}
          value={draft}
          maxLength={120}
          disabled={none || entries.length >= 50}
          placeholder={entries.length >= 50 ? '50 entries added' : 'One entry at a time'}
          aria-invalid={!!error}
          aria-describedby={error ? name + '-error' : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              add()
            }
          }}
        />
        <button
          type="button"
          aria-label={name === 'allergies' ? 'Add allergy' : 'Add condition'}
          disabled={!draft.trim()}
          onClick={add}
        >
          <Plus size={16} /> Add
        </button>
      </div>
      {entries.map((entry, index) => (
        <div className="entryRow savedEntry" key={index}>
          <input type="hidden" name={name + '_saved'} value={entry} />
          <span>{entry}</span>
          <button
            type="button"
            className="link"
            aria-label={'Remove ' + entry}
            onClick={() => setEntries(entries.filter((_, i) => i !== index))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      <label className="noneReported">
        <input
          type="checkbox"
          name={name + '_none'}
          checked={none}
          disabled={!!entries.length || !!draft.trim()}
          onChange={(event) => setNone(event.target.checked)}
        />
        None reported
      </label>
      {error && (
        <span className="fieldError" id={name + '-error'}>
          {error}
        </span>
      )}
    </div>
  )
}
