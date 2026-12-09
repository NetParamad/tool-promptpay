import { describe, expect, it } from 'vitest'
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
    expect(() => generate({ id: '0812345678', amount: 1e21 })).toThrow(/ขีดจำกัด/)
    expect(() => generate({ id: '0812345678', amount: '1' + '0'.repeat(21) })).toThrow(
      /ขีดจำกัด/,
    )
    expect(() => generate({ id: '0812345678', amount: '1' + '0'.repeat(400) })).toThrow(
      /ขีดจำกัด/,
    )
    expect(parse(generate({ id: '0812345678', amount: 9999999999.99 })).valid).toBe(true)
  })

  it('ไม่แปลงยอดเงิน string ใหญ่เป็น exponential หรือ Infinity', () => {
    expect(() => generate({ id: '0812345678', amount: '9'.repeat(22) })).toThrow(/ขีดจำกัด/)
    expect(() => generate({ id: '0812345678', amount: '1,000,000,000,000.00' })).toThrow(
      /ขีดจำกัด/,
    )
  })

  it('ปฏิเสธ ref1/ref2 ที่ไม่ใช่ ASCII', () => {
    expect(() =>
      generate({ billerId: '1234567890123', ref1: 'ทดสอบ' }),
    ).toThrow(/ASCII/)
    expect(() =>
      generate({ billerId: '1234567890123', ref1: 'INV001', ref2: 'อ้างอิง' }),
    ).toThrow(/ASCII/)
  })

  it('ปฏิเสธ id/billerId ที่มีตัวอักษรปน', () => {
    expect(() => generate({ id: 'abc0812345678xyz' })).toThrow(/PromptPay ID/)
    expect(() =>
      generate({ billerId: 'ABC1234567890123XYZ', ref1: 'INV001' }),
    ).toThrow(/Biller ID/)
  })

  it('throw RangeError แม้ผู้ใช้ JS ส่ง type ผิด', () => {
    expect(() => generate(null as never)).toThrow(RangeError)
    expect(() => generate({ id: 812345678 as never })).toThrow(RangeError)
    expect(() => generate({ id: '0812345678', amount: null as never })).toThrow(RangeError)
    expect(() =>
      generate({ id: '0812345678', merchantName: 123 as never }),
    ).toThrow(RangeError)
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

  it('ปฏิเสธ tag 54 ที่มียอดเกินขีดจำกัด', () => {
    const payload = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '12'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
        ['54', '9999999999999'],
        ['58', 'TH'],
      ]),
    )

    const qr = parse(payload)
    expect(qr.valid).toBe(false)
    expect(qr.amount).toBeUndefined()
    expect(qr.errors.join()).toMatch(/tag 54/)
  })

  it('ตรวจ tag 01 และ tag 58 ที่ขาดหรือผิด', () => {
    const missingCountry = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
      ]),
    )
    expect(parse(missingCountry).errors.join()).toMatch(/tag 58/)

    const badPoi = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '99'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
        ['58', 'TH'],
      ]),
    )
    expect(parse(badPoi).errors.join()).toMatch(/tag 01/)
  })

  it('ตรวจความยาว tag 59/60 และ nested tag ซ้ำ', () => {
    const longName = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        ['29', encodeTlv([['00', 'A000000677010111'], ['01', '0066812345678']])],
        ['53', '764'],
        ['58', 'TH'],
        ['59', 'X'.repeat(40)],
      ]),
    )
    expect(parse(longName).errors.join()).toMatch(/tag 59/)

    const dupNested = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        [
          '29',
          encodeTlv([
            ['00', 'A000000677010111'],
            ['01', '0066812345678'],
            ['01', '0066812345679'],
          ]),
        ],
        ['53', '764'],
        ['58', 'TH'],
      ]),
    )
    expect(parse(dupNested).errors.join()).toMatch(/sub-tag 01 ซ้ำ/)
  })

  it('ตรวจ ref1/ref2 ที่ไม่ใช่ ASCII จาก payload ภายนอก', () => {
    const payload = withCrc(
      encodeTlv([
        ['00', '01'],
        ['01', '11'],
        [
          '30',
          encodeTlv([
            ['00', 'A000000677010112'],
            ['01', '1234567890123'],
            ['02', 'ทดสอบ'],
          ]),
        ],
        ['53', '764'],
        ['58', 'TH'],
      ]),
    )

    const qr = parse(payload)
    expect(qr.valid).toBe(false)
    expect(qr.errors.join()).toMatch(/ref1/)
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

  it('withCrc ไม่ตัดข้อมูลที่ลงท้ายด้วย 6304 + hex', () => {
    const payload = generate({ id: '0812345678', city: 'BKK6304ABCD' })
    const qr = parse(payload)

    expect(qr.valid).toBe(true)
    expect(qr.city).toBe('BKK6304ABCD')
    expect(withCrc(payload)).toBe(payload)
  })

  it('withCrc แทนที่ CRC เดิมได้', () => {
    const payload = generate({ id: '0812345678', amount: 300 })
    const body = payload.slice(0, -8)

    expect(withCrc(body)).toBe(payload)
  })
})

describe('golden payload', () => {
  it('payload ของ mobile + amount ตรงกับค่าที่ล็อกไว้', () => {
    expect(generate({ id: '0812345678', amount: 300 })).toBe(
      '00020101021229370016A0000006770101110113006681234567853037645406300.005802TH6304B12B',
    )
  })
})
