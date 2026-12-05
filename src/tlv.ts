export type TlvTag = {
  /** Two-digit tag id, e.g. `"29"`. */
  id: string
  /** Declared value length. */
  length: number
  /** Raw value. */
  value: string
}

export class TlvError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TlvError'
  }
}

/**
 * Split an EMVCo payload into its top-level tags.
 * Throws {@link TlvError} when the structure is malformed.
 */
export function parseTlv(input: string): TlvTag[] {
  const tags: TlvTag[] = []
  let cursor = 0

  while (cursor < input.length) {
    if (input.length - cursor < 4) {
      throw new TlvError(`Incomplete tag header at position ${cursor}`)
    }

    const id = input.slice(cursor, cursor + 2)
    if (!/^\d{2}$/.test(id)) {
      throw new TlvError(`Invalid tag id "${id}" at position ${cursor}`)
    }

    const length = Number(input.slice(cursor + 2, cursor + 4))
    if (!Number.isInteger(length)) {
      throw new TlvError(`Invalid length for tag "${id}" at position ${cursor}`)
    }

    const start = cursor + 4
    const end = start + length
    if (end > input.length) {
      throw new TlvError(
        `Tag "${id}" declares ${length} chars but only ${input.length - start} remain`,
      )
    }

    tags.push({ id, length, value: input.slice(start, end) })
    cursor = end
  }

  return tags
}

/** Encode one tag: `id + 2-digit length + value`. */
export function encodeTag(id: string, value: string): string {
  if (!/^\d{2}$/.test(id)) {
    throw new TlvError(`Tag id must be two digits, got "${id}"`)
  }
  if (value.length > 99) {
    throw new TlvError(`Value for tag "${id}" is longer than 99 chars`)
  }

  return id + String(value.length).padStart(2, '0') + value
}

/** Encode a list of `[id, value]` pairs in order. */
export function encodeTlv(tags: Array<[string, string]>): string {
  return tags.map(([id, value]) => encodeTag(id, value)).join('')
}

/** Turn a tag list into a `id -> value` lookup for first-level tags. */
export function toTagMap(tags: TlvTag[]): Map<string, string> {
  return new Map(tags.map((tag) => [tag.id, tag.value]))
}
