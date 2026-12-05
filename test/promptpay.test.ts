import { describe, expect, it } from 'vitest'
import { parse as parseWithPromptparse } from 'promptparse'
import { create, crc16, encodeTlv, generate, parse, validate, withCrc } from '../src/index.js'

describe('generate', () => {
  it('สร้าง QR แบบระบุยอดและอ่านกลับได้', () => {
    const payload = generate({ id: '0812345678', amount: 300 })

    expect(payload.startsWith('000201')).toBe(true)
    expect(payload).toMatch(/6304[0-9A-F]{4}$/)

    const qr = parse(payload)
    expect(qr.valid).toBe(true)
    expect(qr.errors).toEqual([])
    expect(qr.type).toBe('promptpay')
    expect(qr.isDynamic).toBe(true)
    expect(qr.amount).toBe(300)
    expect(qr.currency).toBe('764')
    expect(qr.receiver.mobile).toBe('0066812345678')
  })

  it('สร้าง QR แบบให้ผู้จ่ายกรอกยอดเอง', () => {
    const qr = parse(generate({ id: '0812345678' }))

    expect(qr.valid).toBe(true)
    expect(qr.isDynamic).toBe(false)
    expect(qr.amount).toBeUndefined()
  })

  it('รับเบอร์มือถือได้หลายรูปแบบและได้ payload เดียวกัน', () => {
    const expected = generate({ id: '0812345678' })

    expect(generate({ id: '081-234-5678' })).toBe(expected)
    expect(generate({ id: '+66 81 234 5678' })).toBe(expected)
    expect(generate({ id: '66812345678' })).toBe(expected)
    expect(generate({ id: '0066812345678' })).toBe(expected)
  })

  it('รองรับเลขบัตรประชาชน 13 หลัก', () => {
    const qr = parse(generate({ id: '1234567890123', amount: '10' }))

    expect(qr.valid).toBe(true)
    expect(qr.receiver.nationalId).toBe('1234567890123')
  })

  it('รองรับ e-Wallet 15 หลัก', () => {
    const qr = parse(generate({ id: '123456789012345' }))

    expect(qr.valid).toBe(true)
    expect(qr.receiver.ewalletId).toBe('123456789012345')
  })

  it('สร้าง Bill Payment พร้อม ref1 และ ref2', () => {
    const qr = parse(
      generate({
        billerId: '1234567890123',
        ref1: 'INV001',
        ref2: 'CUSTOMER01',
        amount: 1250.5,
      }),
    )

    expect(qr.valid).toBe(true)
    expect(qr.type).toBe('bill-payment')
    expect(qr.receiver.billerId).toBe('1234567890123')
    expect(qr.ref1).toBe('INV001')
    expect(qr.ref2).toBe('CUSTOMER01')
    expect(qr.amount).toBe(1250.5)
  })

  it('รับจำนวนเงินเป็น string พร้อม comma', () => {
    const qr = parse(generate({ id: '0812345678', amount: '1,250.5' }))

    expect(qr.valid).toBe(true)
    expect(qr.amount).toBe(1250.5)
  })

  it('ปฏิเสธ comma ที่จัดกลุ่มผิด', () => {
    for (const amount of ['1,2,3', '12,34.5', '1 000', '1,000,00', ',1000', '1,00']) {
      expect(() => generate({ id: '0812345678', amount })).toThrow(/จำนวนเงิน/)
    }
  })

  it('เก็บ merchantName และ city', () => {
    const qr = parse(
      generate({ id: '0812345678', merchantName: 'Test Shop', city: 'Bangkok' }),
    )

    expect(qr.valid).toBe(true)
    expect(qr.merchantName).toBe('Test Shop')
    expect(qr.city).toBe('Bangkok')
  })

  it('ปฏิเสธ merchantName ที่ไม่ใช่ ASCII', () => {
    expect(() =>
      generate({ id: '0812345678', merchantName: 'ร้านทดสอบ' }),
    ).toThrow(/ASCII/)
  })

  it('ปฏิเสธจำนวนเงินที่ยาวเกิน tag 54', () => {
    expect(() => generate({ id: '0812345678', amount: 1e12 })).toThrow(/ขีดจำกัด/)
    expect(() => generate({ id: '0812345678', amount: '99999999999.99' })).toThrow(
      /ขีดจำกัด/,
    )
    expect(parse(generate({ id: '0812345678', amount: 9999999999.99 })).valid).toBe(true)
  })

  it('ปฏิเสธ input ที่ไม่ถูกต้อง', () => {
    expect(() => generate({ id: '123' })).toThrow(/PromptPay ID/)
    expect(() => generate({ id: '0812345678', amount: 0 })).toThrow(/จำนวนเงิน/)
    expect(() => generate({ id: '0812345678', amount: -5 })).toThrow(/จำนวนเงิน/)
    expect(() => generate({ id: '0812345678', amount: 'abc' })).toThrow(/จำนวนเงิน/)
    expect(() => generate({ id: '0812345678', amount: '10.999' })).toThrow(/จำนวนเงิน/)
    expect(() =>
      generate({ billerId: '123', ref1: 'INV001' }),
    ).toThrow(/Biller ID/)
    expect(() => generate({ billerId: '1234567890123', ref1: '' })).toThrow(/ref1/)
  })

  it('create ยังใช้ได้และให้ผลเหมือน generate', () => {
    expect(create({ id: '0812345678', amount: 1 })).toBe(
      generate({ id: '0812345678', amount: 1 }),
    )
  })
})

describe('parse', () => {
  it('อ่านค่า tag ด้วย get()', () => {
    const qr = parse(generate({ id: '0812345678', amount: 50 }))

    expect(qr.get('00')).toBe('01')
    expect(qr.get('53')).toBe('764')
    expect(qr.get('54')).toBe('50.00')
    expect(qr.get('99')).toBeUndefined()
  })

  it('ไม่ throw เมื่อ payload เสีย แต่คืน valid: false', () => {
    const qr = parse('not-a-qr')

    expect(qr.valid).toBe(false)
    expect(qr.errors.length).toBeGreaterThan(0)
    expect(qr.type).toBe('unknown')
  })

  it('ตรวจ CRC ผิด', () => {
    const payload = generate({ id: '0812345678' })
    const broken = payload.slice(0, -1) + (payload.endsWith('0') ? '1' : '0')

    const qr = parse(broken)
    expect(qr.valid).toBe(false)
    expect(qr.errors).toContain('tag 63: CRC ไม่ถูกต้อง')
  })

  it('ตรวจ payload ที่ไม่ใช่ PromptPay', () => {
    const payload = '00020101021153037645802TH6304ABCD'
    const qr = parse(payload)

    expect(qr.valid).toBe(false)
    expect(qr.type).toBe('unknown')
  })

  it('ตรวจ tag ซ้ำ', () => {
    const payload = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
        ['58', 'TH'],
        ['58', 'TH'],
      ]),
    )

    expect(parse(payload).errors).toContain('tag 58: พบ tag ซ้ำ')
  })

  it('ตรวจ merchantName ที่ไม่ใช่ ASCII จาก payload ภายนอก', () => {
    const payload = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
        ['58', 'TH'],
        ['59', 'ร้านทดสอบ'],
      ]),
    )

    expect(parse(payload).valid).toBe(false)
    expect(parse(payload).errors.join()).toMatch(/tag 59/)
  })
})

describe('validate', () => {
  it('คืน valid: true สำหรับ payload ที่ถูกต้อง', () => {
    expect(validate(generate({ id: '0812345678' }))).toEqual({ valid: true, errors: [] })
  })

  it('คืน errors สำหรับ payload ที่ผิด', () => {
    const result = validate('garbage')

    expect(result.valid).toBe(false)
    expect(result.errors.length).toBeGreaterThan(0)
  })
})

describe('crc', () => {
  it('คำนวณ CRC-16/CCITT-FALSE ตรงตามมาตรฐาน', () => {
    expect(crc16('123456789')).toBe('29B1')
  })
})

describe('interop กับ promptparse', () => {
  it('payload ที่สร้างขึ้นอ่านได้ด้วย promptparse', () => {
    const payload = generate({ id: '0812345678', amount: 99.5 })
    const other = parseWithPromptparse(payload)
    if (!other) throw new Error('promptparse อ่าน payload ไม่ได้')

    expect(other.getTagValue('00')).toBe('01')
    expect(other.getTagValue('53')).toBe('764')
    expect(other.getTagValue('54')).toBe('99.50')
    expect(other.getTagValue('63')).toMatch(/^[0-9A-F]{4}$/)
  })
})
