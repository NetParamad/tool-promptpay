import { parseTlv } from './tlv.js'

/** CRC-16/CCITT-FALSE — the variant EMVCo QR uses. */
export function crc16(input: string): string {
  let crc = 0xffff

  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8
    for (let bit = 0; bit < 8; bit++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
    }
  }

  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const CRC_TAG = '6304'

/** True when the payload ends with a valid `63 04` CRC tag. */
export function verifyCrc(payload: string): boolean {
  if (payload.length < 8) return false
  if (!payload.slice(-8).startsWith(CRC_TAG)) return false

  const provided = payload.slice(-4).toUpperCase()
  return crc16(payload.slice(0, -4)) === provided
}

/**
 * Strip a trailing `63 04` CRC tag by structure, never by raw regex:
 * a tag value ending in `6304XXXX` is data, not a CRC tag.
 */
function stripTrailingCrc(payload: string): string {
  try {
    const tags = parseTlv(payload)
    const last = tags[tags.length - 1]
    if (last?.id === '63' && last.length === 4) {
      return payload.slice(0, payload.length - (4 + last.length))
    }
  } catch {
    // Not a well-formed TLV payload — leave it untouched.
  }

  return payload
}

/** Append (or replace) the `63 04` CRC tag. */
export function withCrc(payload: string): string {
  const body = stripTrailingCrc(payload)
  return body + CRC_TAG + crc16(body + CRC_TAG)
}
