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

/** Append (or replace) the `63 04` CRC tag. */
export function withCrc(payload: string): string {
  const body = payload.replace(/6304[0-9A-Fa-f]{4}$/, '')
  return body + CRC_TAG + crc16(body + CRC_TAG)
}
