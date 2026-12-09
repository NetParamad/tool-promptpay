import { verifyCrc, withCrc } from './crc.js'
import { encodeTag, encodeTlv, parseTlv, toTagMap, TlvError, type TlvTag } from './tlv.js'

const PROMPTPAY_AID = 'A000000677010111'
const BILL_PAYMENT_AID = 'A000000677010112'

/** Thai QR Payment: tag 54 ยาวได้ไม่เกิน 13 ตัวอักษร → 9,999,999,999.99 บาท */
const MAX_AMOUNT = 9_999_999_999.99
const MAX_AMOUNT_TEXT = '9,999,999,999.99'

/** จำนวนเงินเป็นบาท: รับ number หรือ string ที่มี comma ได้ เช่น `"1,250.50"` */
export type AmountInput = number | string

export type PromptPayInput = {
  /** เบอร์มือถือ, เลขบัตรประชาชน, เลขผู้เสียภาษี หรือ e-Wallet ID */
  id: string
  amount?: AmountInput
  merchantName?: string
  city?: string
}

export type BillPaymentInput = {
  /** Biller ID 13–15 หลัก */
  billerId: string
  /** เลขอ้างอิง 1 (ไม่เกิน 20 ตัวอักษร, ASCII เท่านั้น) */
  ref1: string
  /** เลขอ้างอิง 2 (ไม่เกิน 20 ตัวอักษร, ASCII เท่านั้น) */
  ref2?: string
  amount?: AmountInput
  merchantName?: string
  city?: string
}

export type CreateInput = PromptPayInput | BillPaymentInput

export type Receiver = {
  mobile?: string
  nationalId?: string
  ewalletId?: string
  billerId?: string
}

export type ParsedQr = {
  raw: string
  valid: boolean
  errors: string[]
  type: 'promptpay' | 'bill-payment' | 'unknown'
  isDynamic: boolean
  amount?: number
  currency?: string
  receiver: Receiver
  ref1?: string
  ref2?: string
  merchantName?: string
  city?: string
  tags: TlvTag[]
  /** อ่านค่าจาก tag id โดยตรง เช่น `get('29')` */
  get(id: string): string | undefined
}

export type ValidationResult = {
  valid: boolean
  errors: string[]
}

/** ลบ separator ที่อนุญาตในเลขบัญชีเท่านั้น — ตัวอักษรอื่นจะทำให้ validation fail */
const ID_SEPARATOR = /[\s\-()+.]/g

function stripIdSeparators(input: string): string {
  return input.replace(ID_SEPARATOR, '')
}

function normalizeMobile(raw: string): string {
  const digits = stripIdSeparators(raw)

  if (/^0066\d{9}$/.test(digits)) return digits
  if (/^66\d{9}$/.test(digits)) return `00${digits}`
  if (/^0\d{9}$/.test(digits)) return `0066${digits.slice(1)}`

  throw new RangeError(
    `เบอร์มือถือไม่ถูกต้อง: "${raw}" (ต้องเป็น 10 หลัก ขึ้นต้นด้วย 0 หรือ +66 ตามด้วย 9 หลัก)`,
  )
}

function assertString(label: string, value: unknown): asserts value is string {
  if (typeof value !== 'string') {
    throw new RangeError(`${label} ต้องเป็น string`)
  }
}

/**
 * กัน `toFixed(2)` คืน exponential (`1e+21`) หรือ `Infinity` เมื่อยอดใหญ่เกิน
 * ซึ่งเดิมหลุดผ่าน `assertAmountLength()` เพราะความยาวสั้น
 */
function assertFormattedAmount(formatted: string, original: string): string {
  if (!/^\d+\.\d{2}$/.test(formatted)) {
    throw new RangeError(
      `จำนวนเงินเกินขีดจำกัดของ QR (สูงสุด ${MAX_AMOUNT_TEXT} บาท): ${original}`,
    )
  }

  return formatted
}

function formatAmount(amount: AmountInput): string {
  if (typeof amount !== 'number' && typeof amount !== 'string') {
    throw new RangeError(`จำนวนเงินไม่ถูกต้อง: ${String(amount)}`)
  }

  if (typeof amount === 'number') {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new RangeError(`จำนวนเงินไม่ถูกต้อง: ${amount} (ต้องมากกว่า 0)`)
    }

    const formatted = assertFormattedAmount(amount.toFixed(2), String(amount))
    if (Math.abs(Number(formatted) - amount) > 1e-9) {
      throw new RangeError(`จำนวนเงินมีทศนิยมเกิน 2 ตำแหน่ง: ${amount}`)
    }
    if (Number(formatted) <= 0) {
      throw new RangeError(`จำนวนเงินต้องมากกว่า 0: ${amount}`)
    }

    return assertAmountLength(formatted, String(amount))
  }

  const trimmed = amount.trim()
  const plain = /^\d+(\.\d{1,2})?$/.test(trimmed)
  const grouped = /^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(trimmed)
  if (!plain && !grouped) {
    throw new RangeError(
      `จำนวนเงินไม่ถูกต้อง: "${amount}" (ต้องเป็นตัวเลขมากกว่า 0, คั่นหลักพันด้วย comma เป็นกลุ่มละ 3 หลัก, ทศนิยมไม่เกิน 2 ตำแหน่ง)`,
    )
  }

  const value = Number(trimmed.replace(/,/g, ''))
  if (value <= 0) {
    throw new RangeError(`จำนวนเงินไม่ถูกต้อง: "${amount}" (ต้องมากกว่า 0)`)
  }

  return assertAmountLength(assertFormattedAmount(value.toFixed(2), amount), amount)
}

/** EMVCo tag 54 รับได้ไม่เกิน 13 ตัวอักษร เช่น `9999999999.99` */
function assertAmountLength(formatted: string, original: string): string {
  if (formatted.length > 13) {
    throw new RangeError(`จำนวนเงินเกินขีดจำกัดของ QR (สูงสุด ${MAX_AMOUNT_TEXT} บาท): ${original}`)
  }

  return formatted
}

/** EMVCo tag 59/60 เป็น `ans` (ASCII) เท่านั้น */
function assertAscii(label: string, value: string): void {
  if (!/^[\x20-\x7E]+$/.test(value)) {
    throw new RangeError(`${label} ต้องเป็นภาษาอังกฤษ/ASCII เท่านั้น: "${value}"`)
  }
}

function assertMaxLength(label: string, value: string, max: number): void {
  if (value.length > max) {
    throw new RangeError(`${label} ยาวเกิน ${max} ตัวอักษร`)
  }
}

function assertRequired(label: string, value: string): void {
  if (value.length === 0) {
    throw new RangeError(`${label} ห้ามว่าง`)
  }
}

function anyIdField(id: string): { tag: string; value: string } {
  assertString('id', id)
  const digits = stripIdSeparators(id)

  if (/^(0\d{9}|66\d{9}|0066\d{9})$/.test(digits)) {
    return { tag: '01', value: normalizeMobile(digits) }
  }
  if (/^\d{13}$/.test(digits)) {
    return { tag: '02', value: digits }
  }
  if (/^\d{15}$/.test(digits)) {
    return { tag: '03', value: digits }
  }

  throw new RangeError(
    `PromptPay ID ไม่ถูกต้อง: "${id}" (รองรับเบอร์มือถือ, เลข 13 หลัก, หรือ e-Wallet 15 หลัก)`,
  )
}

function buildPromptPay(input: PromptPayInput): string {
  const field = anyIdField(input.id)

  const tags: Array<[string, string]> = [
    ['00', '01'],
    ['01', input.amount === undefined ? '11' : '12'],
    ['29', encodeTlv([['00', PROMPTPAY_AID], [field.tag, field.value]])],
    ['53', '764'],
  ]

  if (input.amount !== undefined) tags.push(['54', formatAmount(input.amount)])
  tags.push(['58', 'TH'])
  if (input.merchantName) {
    assertString('merchantName', input.merchantName)
    assertMaxLength('merchantName', input.merchantName, 25)
    assertAscii('merchantName', input.merchantName)
    tags.push(['59', input.merchantName])
  }
  if (input.city) {
    assertString('city', input.city)
    assertMaxLength('city', input.city, 15)
    assertAscii('city', input.city)
    tags.push(['60', input.city])
  }

  return withCrc(encodeTlv(tags))
}

function buildBillPayment(input: BillPaymentInput): string {
  assertString('billerId', input.billerId)
  assertString('ref1', input.ref1)
  const billerId = stripIdSeparators(input.billerId)

  if (!/^\d{13,15}$/.test(billerId)) {
    throw new RangeError(`Biller ID ไม่ถูกต้อง: "${input.billerId}" (ต้องเป็น 13–15 หลัก)`)
  }

  assertRequired('ref1', input.ref1)
  assertMaxLength('ref1', input.ref1, 20)
  assertAscii('ref1', input.ref1)
  if (input.ref2) {
    assertString('ref2', input.ref2)
    assertMaxLength('ref2', input.ref2, 20)
    assertAscii('ref2', input.ref2)
  }

  const tags: Array<[string, string]> = [
    ['00', '01'],
    ['01', input.amount === undefined ? '11' : '12'],
    [
      '30',
      encodeTlv([
        ['00', BILL_PAYMENT_AID],
        ['01', billerId],
        ['02', input.ref1],
        ...(input.ref2 ? ([['03', input.ref2]] as Array<[string, string]>) : []),
      ]),
    ],
    ['53', '764'],
  ]

  if (input.amount !== undefined) tags.push(['54', formatAmount(input.amount)])
  tags.push(['58', 'TH'])
  if (input.merchantName) {
    assertMaxLength('merchantName', input.merchantName, 25)
    assertAscii('merchantName', input.merchantName)
    tags.push(['59', input.merchantName])
  }
  if (input.city) {
    assertMaxLength('city', input.city, 15)
    assertAscii('city', input.city)
    tags.push(['60', input.city])
  }

  return withCrc(encodeTlv(tags))
}

/**
 * สร้าง PromptPay QR payload พร้อม CRC
 *
 * - ส่ง `id` = เบอร์มือถือ / เลข 13 หลัก / e-Wallet 15 หลัก → PromptPay AnyID
 * - ส่ง `billerId` + `ref1` → Bill Payment
 *
 * @example
 * generate({ id: '0812345678', amount: 300 }) // QR แบบระบุยอด
 * generate({ id: '0812345678' }) // QR แบบให้ผู้จ่ายกรอกยอดเอง
 * generate({ billerId: '1234567890123', ref1: 'INV001' }) // Bill Payment
 */
export function generate(input: CreateInput): string {
  if (!input || typeof input !== 'object') {
    throw new RangeError('input ต้องเป็น object')
  }
  if ('billerId' in input) {
    return buildBillPayment(input)
  }
  return buildPromptPay(input)
}

/** @deprecated ใช้ {@link generate} แทน */
export const create = generate

function readMerchantAccount(
  map: Map<string, string>,
): { receiver: Receiver; ref1?: string; ref2?: string; errors: string[] } {
  const receiver: Receiver = {}
  const errors: string[] = []

  const subTags = (id: string): TlvTag[] | undefined => {
    const value = map.get(id)
    return value === undefined ? undefined : parseTlv(value)
  }

  const checkDuplicates = (prefix: string, tags: TlvTag[]): void => {
    const seen = new Set<string>()
    for (const tag of tags) {
      if (seen.has(tag.id)) errors.push(`${prefix}: พบ sub-tag ${tag.id} ซ้ำ`)
      seen.add(tag.id)
    }
  }

  const anyTags = subTags('29')
  if (anyTags) {
    checkDuplicates('tag 29', anyTags)
    const anyId = toTagMap(anyTags)
    const aid = anyId.get('00')
    if (aid !== PROMPTPAY_AID) {
      errors.push(`tag 29: ไม่รู้จัก AID "${aid ?? ''}"`)
    }
    receiver.mobile = anyId.get('01')
    receiver.nationalId = anyId.get('02')
    receiver.ewalletId = anyId.get('03')

    if (!receiver.mobile && !receiver.nationalId && !receiver.ewalletId) {
      errors.push('tag 29: ไม่พบข้อมูลบัญชีผู้รับ')
    }
    if (receiver.mobile && !/^0066\d{9}$/.test(receiver.mobile)) {
      errors.push(`tag 29: เบอร์มือถือไม่ถูกต้อง "${receiver.mobile}"`)
    }
    if (receiver.nationalId && !/^\d{13}$/.test(receiver.nationalId)) {
      errors.push(`tag 29: เลข 13 หลักไม่ถูกต้อง "${receiver.nationalId}"`)
    }
    if (receiver.ewalletId && !/^\d{15}$/.test(receiver.ewalletId)) {
      errors.push(`tag 29: e-Wallet ID ไม่ถูกต้อง "${receiver.ewalletId}"`)
    }
  }

  const billTags = subTags('30')
  let ref1: string | undefined
  let ref2: string | undefined
  if (billTags) {
    checkDuplicates('tag 30', billTags)
    const billPayment = toTagMap(billTags)
    const aid = billPayment.get('00')
    if (aid !== BILL_PAYMENT_AID) {
      errors.push(`tag 30: ไม่รู้จัก AID "${aid ?? ''}"`)
    }
    receiver.billerId = billPayment.get('01')
    ref1 = billPayment.get('02')
    ref2 = billPayment.get('03')

    if (!receiver.billerId || !/^\d{13,15}$/.test(receiver.billerId)) {
      errors.push('tag 30: Biller ID ไม่ถูกต้อง')
    }
    if (!ref1) {
      errors.push('tag 30: ไม่พบ ref1')
    } else {
      if (ref1.length > 20) errors.push('tag 30: ref1 ยาวเกิน 20 ตัวอักษร')
      if (!/^[\x20-\x7E]+$/.test(ref1)) {
        errors.push(`tag 30: ref1 ต้องเป็นภาษาอังกฤษ/ASCII เท่านั้น "${ref1}"`)
      }
    }
    if (ref2) {
      if (ref2.length > 20) errors.push('tag 30: ref2 ยาวเกิน 20 ตัวอักษร')
      if (!/^[\x20-\x7E]+$/.test(ref2)) {
        errors.push(`tag 30: ref2 ต้องเป็นภาษาอังกฤษ/ASCII เท่านั้น "${ref2}"`)
      }
    }
  }

  return { receiver, ref1, ref2, errors }
}

/**
 * อ่าน PromptPay QR payload เป็น object
 *
 * ไม่ throw — payload เสียจะได้ `valid: false` พร้อม `errors`
 */
export function parse(payload: string): ParsedQr {
  const base = {
    raw: payload,
    receiver: {} as Receiver,
    tags: [] as TlvTag[],
    get(id: string) {
      return toTagMap(base.tags).get(id)
    },
  }

  let tags: TlvTag[]
  try {
    tags = parseTlv(payload)
  } catch (error) {
    const message = error instanceof TlvError ? error.message : String(error)
    return {
      ...base,
      valid: false,
      errors: [`โครงสร้าง tag เสีย: ${message}`],
      type: 'unknown',
      isDynamic: false,
    }
  }

  const map = toTagMap(tags)
  base.tags = tags

  const errors: string[] = []
  if (map.get('00') !== '01') errors.push('tag 00: payload format ต้องเป็น "01"')

  const seen = new Set<string>()
  for (const tag of tags) {
    if (seen.has(tag.id)) errors.push(`tag ${tag.id}: พบ tag ซ้ำ`)
    seen.add(tag.id)
  }

  if (!verifyCrc(payload)) errors.push('tag 63: CRC ไม่ถูกต้อง')

  if (map.get('53') !== '764') errors.push('tag 53: currency ต้องเป็น "764" (THB)')

  const poi = map.get('01')
  if (poi !== '11' && poi !== '12') {
    errors.push(`tag 01: ต้องเป็น "11" (static) หรือ "12" (dynamic) (พบ "${poi ?? ''}")`)
  }
  const country = map.get('58')
  if (country !== 'TH') {
    errors.push(`tag 58: country ต้องเป็น "TH" (พบ "${country ?? ''}")`)
  }

  if (!map.has('29') && !map.has('30')) {
    errors.push('ไม่พบ tag 29 (PromptPay) หรือ tag 30 (Bill Payment)')
  }
  if (map.has('29') && map.has('30')) {
    errors.push('พบทั้ง tag 29 และ tag 30 พร้อมกันไม่ได้')
  }

  const rawAmount = map.get('54')
  let amount: number | undefined
  if (rawAmount !== undefined) {
    amount = Number(rawAmount)
    if (!/^\d+(\.\d{1,2})?$/.test(rawAmount) || amount <= 0) {
      errors.push(`tag 54: จำนวนเงินไม่ถูกต้อง "${rawAmount}"`)
      amount = undefined
    } else if (rawAmount.length > 13) {
      errors.push(`tag 54: จำนวนเงินยาวเกิน 13 ตัวอักษร "${rawAmount}"`)
      amount = undefined
    } else if (amount > MAX_AMOUNT) {
      errors.push(
        `tag 54: จำนวนเงินเกินขีดจำกัด (สูงสุด ${MAX_AMOUNT_TEXT} บาท) "${rawAmount}"`,
      )
      amount = undefined
    }
  }

  const merchantName = map.get('59')
  const city = map.get('60')
  if (merchantName !== undefined) {
    if (merchantName.length > 25) {
      errors.push(`tag 59: merchantName ยาวเกิน 25 ตัวอักษร "${merchantName}"`)
    }
    if (!/^[\x20-\x7E]+$/.test(merchantName)) {
      errors.push(`tag 59: merchantName ต้องเป็นภาษาอังกฤษ/ASCII เท่านั้น "${merchantName}"`)
    }
  }
  if (city !== undefined) {
    if (city.length > 15) {
      errors.push(`tag 60: city ยาวเกิน 15 ตัวอักษร "${city}"`)
    }
    if (!/^[\x20-\x7E]+$/.test(city)) {
      errors.push(`tag 60: city ต้องเป็นภาษาอังกฤษ/ASCII เท่านั้น "${city}"`)
    }
  }

  let merchantErrors: string[] = []
  let ref1: string | undefined
  let ref2: string | undefined
  try {
    const merchant = readMerchantAccount(map)
    base.receiver = merchant.receiver
    ref1 = merchant.ref1
    ref2 = merchant.ref2
    merchantErrors = merchant.errors
  } catch (error) {
    merchantErrors = [
      `merchant account เสีย: ${error instanceof Error ? error.message : String(error)}`,
    ]
  }
  errors.push(...merchantErrors)

  const type = map.has('29') ? 'promptpay' : map.has('30') ? 'bill-payment' : 'unknown'

  return {
    ...base,
    valid: errors.length === 0,
    errors,
    type,
    isDynamic: map.get('01') === '12',
    amount,
    currency: map.get('53'),
    ref1,
    ref2,
    merchantName,
    city,
  }
}

/** ตรวจ payload อย่างเดียว ไม่ต้องสร้าง object เต็ม */
export function validate(payload: string): ValidationResult {
  const { valid, errors } = parse(payload)
  return { valid, errors }
}
