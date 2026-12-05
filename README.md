# tool-promptpay

[ไทย](#ภาษาไทย) · [English](#english)

สร้างและอ่าน PromptPay QR แบบง่าย — zero dependency, TypeScript ใช้ได้ทั้ง Node.js, Bun, Deno และ browser

`tool-promptpay` รับผิดชอบแค่ **payload ของ QR** (string ตามมาตรฐาน EMVCo/Thai QR Payment) ไม่ได้วาดรูป QR ให้ — เอา payload ไปต่อกับไลบรารี QR ตัวไหนก็ได้

```ts
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })
// '00020101021229370016A0000006770101110113006681234567853037645406300.005802TH6304B12B'
```

## ภาษาไทย

### ทำอะไรได้บ้าง

| ฟีเจอร์ | ใช้เมื่อ |
| --- | --- |
| `generate()` | สร้าง PromptPay QR (AnyID หรือ Bill Payment) พร้อม CRC |
| `parse()` | อ่าน payload เป็น object พร้อมบอกว่าถูกต้องไหม |
| `validate()` | เช็คอย่างเดียว เอา `valid` + `errors` |
| `crc16()` / `verifyCrc()` / `withCrc()` | ใช้ CRC ระดับล่าง ถ้าต้องประกอบ payload เอง |

### ติดตั้ง

```bash
npm install tool-promptpay
```

### เริ่มใช้ใน 30 วินาที

#### 1. สร้าง PromptPay QR

```ts
import { generate } from 'tool-promptpay'

// QR แบบระบุยอด
const payload = generate({ id: '0812345678', amount: 300 })

// QR แบบให้ผู้จ่ายกรอกยอดเอง
const openAmount = generate({ id: '0812345678' })

// รับ amount เป็น string จากฟอร์มหรือ JSON ก็ได้
generate({ id: '0812345678', amount: '1,250.50' })
```

`id` ใส่อะไรได้บ้าง — ระบบเดาชนิดให้เอง:

| ชนิด | ตัวอย่าง |
| --- | --- |
| เบอร์มือถือ | `0812345678`, `081-234-5678`, `+66812345678`, `66812345678` |
| เลขบัตรประชาชน / เลขผู้เสียภาษี 13 หลัก | `1234567890123` |
| e-Wallet 15 หลัก | `123456789012345` |

#### 2. เอา payload ไปสร้างรูป QR

```bash
npm install qrcode
```

```ts
import QRCode from 'qrcode'
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })

const dataUrl = await QRCode.toDataURL(payload, { width: 300 })
// เอา dataUrl ไปใส่ <img src={dataUrl} />
```

#### 3. อ่าน QR กลับมาเป็น object

```ts
import { parse } from 'tool-promptpay'

const qr = parse(payload)

qr.valid                 // true
qr.type                  // 'promptpay' | 'bill-payment' | 'unknown'
qr.amount                // 300
qr.receiver.mobile       // '0066812345678'
qr.get('54')             // '300.00' — อ่าน tag ดิบ
```

`parse()` **ไม่ throw** — payload เสียจะได้ `valid: false` พร้อม `errors` เป็นภาษาไทย

#### 4. ตรวจอย่างเดียว

```ts
import { validate } from 'tool-promptpay'

const { valid, errors } = validate(payload)

if (!valid) {
  console.error(errors) // ['tag 63: CRC ไม่ถูกต้อง']
}
```

### Bill Payment

```ts
import { generate } from 'tool-promptpay'

const payload = generate({
  billerId: '1234567890123', // 13–15 หลัก
  ref1: 'INV001',            // ไม่เกิน 20 ตัวอักษร
  ref2: 'CUSTOMER01',        // ไม่บังคับ
  amount: 1250.5,
})
```

### API

#### `generate(input): string`

สร้าง payload พร้อม tag `63` CRC

```ts
type PromptPayInput = {
  id: string                 // เบอร์มือถือ / 13 หลัก / 15 หลัก
  amount?: number | string   // บาท, ทศนิยมไม่เกิน 2 ตำแหน่ง
  merchantName?: string      // ไม่เกิน 25 ตัวอักษร, ASCII เท่านั้น
  city?: string              // ไม่เกิน 15 ตัวอักษร, ASCII เท่านั้น
}

type BillPaymentInput = {
  billerId: string           // 13–15 หลัก
  ref1: string               // ไม่เกิน 20 ตัวอักษร
  ref2?: string
  amount?: number | string
  merchantName?: string
  city?: string
}
```

input ผิดจะ **throw `RangeError`** พร้อมข้อความภาษาไทย เช่น `เบอร์มือถือไม่ถูกต้อง: "123"`

`create()` ยังมีอยู่เพื่อความเข้ากันได้ แต่มีสถานะ deprecated — ใช้ `generate()` แทน

#### `parse(payload): ParsedQr`

```ts
type ParsedQr = {
  raw: string
  valid: boolean
  errors: string[]
  type: 'promptpay' | 'bill-payment' | 'unknown'
  isDynamic: boolean              // true = ระบุยอดแล้ว
  amount?: number
  currency?: string               // '764' = THB
  receiver: { mobile?; nationalId?; ewalletId?; billerId? }
  ref1?: string
  ref2?: string
  merchantName?: string
  city?: string
  tags: Array<{ id: string; length: number; value: string }>
  get(id: string): string | undefined
}
```

`parse()` ตรวจให้: โครงสร้าง TLV, CRC, สกุลเงิน, มี tag `29` หรือ `30` อย่างใดอย่างหนึ่ง, รูปแบบบัญชีผู้รับ

#### `validate(payload): { valid: boolean; errors: string[] }`

ทางลัดเมื่อสนใจแค่ผลตรวจ ไม่ต้องได้ object เต็ม

### ข้อควรรู้

- `merchantName` / `city` ต้องเป็น ASCII (EMVCo กำหนด tag 59/60 เป็น `ans`) — ชื่อภาษาไทยจะถูกปฏิเสธเพื่อไม่ให้ได้ QR ที่เครื่องอ่านตีความผิด
- จำนวนเงินสูงสุด `9,999,999,999.99` บาท (tag 54 ยาวได้ไม่เกิน 13 ตัวอักษร)
- ค่าที่ได้จาก `parse()` เป็น **ข้อมูลจาก QR** ไม่ใช่หลักฐานการชำระเงิน — ต้องยืนยันกับธนาคาร/ผู้ให้บริการอีกครั้ง
- ไลบรารีนี้ไม่เรียก API ธนาคาร ไม่เก็บข้อมูล และไม่ต้องใช้ key ใด ๆ
- ตรวจ CRC แล้วยังไม่แปลว่า QR ถูกต้องตามธุรกิจ (เช่น ยอดเงินหรือบัญชีผู้รับอาจไม่ใช่ที่คาด) — ควรตรวจฝั่งเซิร์ฟเวอร์ก่อนจ่ายเงิน

## English

A zero-dependency TypeScript library that builds and reads PromptPay / Thai QR Payment payloads (EMVCo TLV + CRC-16).

`tool-promptpay` only produces the **QR payload** (a string following the EMVCo / Thai QR Payment standard). It does not render the QR image — pass the payload to any QR library.

```ts
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })
// '00020101021229370016A0000006770101110113006681234567853037645406300.005802TH6304B12B'
```

### Features

| Feature | Use it for |
| --- | --- |
| `generate()` | Build a PromptPay QR (AnyID or Bill Payment) with CRC |
| `parse()` | Read a payload into an object and see whether it is valid |
| `validate()` | Check only — get `valid` + `errors` |
| `crc16()` / `verifyCrc()` / `withCrc()` | Low-level CRC helpers when you assemble a payload yourself |

### Install

```bash
npm install tool-promptpay
```

### Quick start

#### 1. Build a PromptPay QR

```ts
import { generate } from 'tool-promptpay'

// QR with a fixed amount
const payload = generate({ id: '0812345678', amount: 300 })

// QR where the payer enters the amount
const openAmount = generate({ id: '0812345678' })

// amount also accepts a string from a form or JSON
generate({ id: '0812345678', amount: '1,250.50' })
```

`id` is auto-detected:

| Type | Examples |
| --- | --- |
| Mobile number | `0812345678`, `081-234-5678`, `+66812345678`, `66812345678` |
| National ID / Tax ID (13 digits) | `1234567890123` |
| e-Wallet ID (15 digits) | `123456789012345` |

#### 2. Turn the payload into a QR image

```bash
npm install qrcode
```

```ts
import QRCode from 'qrcode'
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })

const dataUrl = await QRCode.toDataURL(payload, { width: 300 })
// use dataUrl as <img src={dataUrl} />
```

#### 3. Read a QR back into an object

```ts
import { parse } from 'tool-promptpay'

const qr = parse(payload)

qr.valid                 // true
qr.type                  // 'promptpay' | 'bill-payment' | 'unknown'
qr.amount                // 300
qr.receiver.mobile       // '0066812345678'
qr.get('54')             // '300.00' — read a raw tag
```

`parse()` **never throws** — a broken payload returns `valid: false` with `errors` (messages are in Thai).

#### 4. Validate only

```ts
import { validate } from 'tool-promptpay'

const { valid, errors } = validate(payload)

if (!valid) {
  console.error(errors) // ['tag 63: CRC ไม่ถูกต้อง']
}
```

### Bill Payment

```ts
import { generate } from 'tool-promptpay'

const payload = generate({
  billerId: '1234567890123', // 13–15 digits
  ref1: 'INV001',            // up to 20 characters
  ref2: 'CUSTOMER01',        // optional
  amount: 1250.5,
})
```

### API

#### `generate(input): string`

Builds a payload and appends the `63` CRC tag.

```ts
type PromptPayInput = {
  id: string                 // mobile number / 13 digits / 15 digits
  amount?: number | string   // baht, at most 2 decimal places
  merchantName?: string      // up to 25 characters, ASCII only
  city?: string              // up to 15 characters, ASCII only
}

type BillPaymentInput = {
  billerId: string           // 13–15 digits
  ref1: string               // up to 20 characters
  ref2?: string
  amount?: number | string
  merchantName?: string
  city?: string
}
```

Invalid input **throws `RangeError`** with a Thai message, for example `เบอร์มือถือไม่ถูกต้อง: "123"`.

`create()` is kept for compatibility but is deprecated — use `generate()` instead.

#### `parse(payload): ParsedQr`

```ts
type ParsedQr = {
  raw: string
  valid: boolean
  errors: string[]
  type: 'promptpay' | 'bill-payment' | 'unknown'
  isDynamic: boolean              // true when the amount is fixed
  amount?: number
  currency?: string               // '764' = THB
  receiver: { mobile?; nationalId?; ewalletId?; billerId? }
  ref1?: string
  ref2?: string
  merchantName?: string
  city?: string
  tags: Array<{ id: string; length: number; value: string }>
  get(id: string): string | undefined
}
```

`parse()` checks TLV structure, CRC, currency, the presence of tag `29` or `30`, and the receiver account format.

#### `validate(payload): { valid: boolean; errors: string[] }`

A shortcut when you only care about the result, not the full object.

### Caveats

- `merchantName` / `city` must be ASCII (EMVCo defines tags 59/60 as `ans`) — Thai text is rejected so you never ship a QR that scanners misread.
- Maximum amount is `9,999,999,999.99` baht (tag 54 is limited to 13 characters).
- Data from `parse()` comes **from the QR**, not from a payment confirmation — verify it with the bank or payment provider.
- The library does not call bank APIs, store data, or require any key.
- A valid CRC does not make a QR business-valid (the amount or receiver may not be what you expect) — verify on the server before paying.

### Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

## License

MIT
