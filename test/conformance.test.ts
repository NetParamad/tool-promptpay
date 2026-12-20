import { describe, expect, it } from 'vitest'
import vectors from '../conformance/vectors.json'
import {
  crc16,
  generate,
  parse,
  validate,
  withCrc,
  type CreateInput,
  type ParsedQr,
} from '../src/index.js'

function callGenerate(input: unknown): string {
  return generate(input as CreateInput)
}

function normalizeQr(qr: ParsedQr) {
  return {
    valid: qr.valid,
    type: qr.type,
    isDynamic: qr.isDynamic,
    amount: qr.amount === undefined ? null : qr.amount.toFixed(2),
    currency: qr.currency ?? null,
    receiver: {
      mobile: qr.receiver.mobile ?? null,
      nationalId: qr.receiver.nationalId ?? null,
      ewalletId: qr.receiver.ewalletId ?? null,
      billerId: qr.receiver.billerId ?? null,
    },
    ref1: qr.ref1 ?? null,
    ref2: qr.ref2 ?? null,
    merchantName: qr.merchantName ?? null,
    city: qr.city ?? null,
    tags: qr.tags.map((tag) => ({ id: tag.id, length: tag.length, value: tag.value })),
    errors: qr.errors,
  }
}

describe('shared conformance vectors', () => {
  for (const vector of vectors.crc16) {
    it(`crc16 — ${vector.name}`, () => {
      expect(crc16(vector.input)).toBe(vector.expected)
    })
  }

  for (const vector of vectors.withCrc) {
    it(`withCrc — ${vector.name}`, () => {
      expect(withCrc(vector.input)).toBe(vector.expected)
    })
  }

  for (const vector of vectors.generate) {
    it(`generate — ${vector.name}`, () => {
      expect(callGenerate(vector.input)).toBe(vector.expected)
    })
  }

  for (const vector of vectors.generateErrors) {
    it(`generate error — ${vector.name}`, () => {
      let thrown: unknown
      try {
        callGenerate(vector.input)
      } catch (error) {
        thrown = error
      }

      expect(thrown).toBeInstanceOf(RangeError)
      expect((thrown as Error).message).toContain(vector.errorContains)
    })
  }

  for (const vector of vectors.parse) {
    it(`parse — ${vector.name}`, () => {
      const qr = parse(vector.payload)

      expect(qr.raw).toBe(vector.payload)
      expect(normalizeQr(qr)).toEqual(vector.expected)
    })
  }

  for (const vector of vectors.validate) {
    it(`validate — ${vector.name}`, () => {
      expect(validate(vector.payload)).toEqual(vector.expected)
    })
  }
})
