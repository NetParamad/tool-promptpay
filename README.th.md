[EN](README.md) | [TH](README.th.md)

<h1 align="center">tool-promptpay</h1>

<p align="center">
  PromptPay QR — ไลบรารี payload แบบ zero dependency สำหรับสร้างและอ่าน Thai QR Payment
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tool-promptpay"><strong>npmjs.com/package/tool-promptpay</strong></a>
</p>

<p align="center">
  ใช้ PHP อยู่? ดู <a href="https://github.com/NetParamad/tool-promptpay-php"><strong>tool-promptpay-php</strong></a>
</p>

<p align="center">
  <a href="#ภาพรวม">ภาพรวม</a> ·
  <a href="#ฟีเจอร์">ฟีเจอร์</a> ·
  <a href="#ติดตั้ง">ติดตั้ง</a> ·
  <a href="#การใช้งาน">การใช้งาน</a> ·
  <a href="#api">API</a> ·
  <a href="#เทคโนโลยีที่ใช้">เทคโนโลยี</a> ·
  <a href="#โครงสร้างโปรเจกต์">โครงสร้าง</a> ·
  <a href="#การพัฒนา">การพัฒนา</a> ·
  <a href="#ข้อควรระวัง">ข้อควรระวัง</a>
</p>

---

## ภาพรวม

`tool-promptpay` สร้างและอ่าน PromptPay QR payload — string แบบ EMVCo TLV ที่อยู่เบื้องหลัง Thai QR Payment โดย**ไม่ได้วาดรูป QR** ให้นำ payload ไปต่อกับไลบรารี QR ตัวไหนก็ได้

ตัวแพ็กเกจไม่มี dependency ตอน runtime เขียนด้วย TypeScript แบบ strict และส่งออกทั้ง ESM กับ CJS พร้อม type declaration แยกกัน ใช้ได้บน Node.js 18+, Bun, Deno และ browser ผ่าน bundler ใดก็ได้ สัญญา payload เดียวกันมีให้ใช้สำหรับ PHP ใน [tool-promptpay-php](https://github.com/NetParamad/tool-promptpay-php) และทั้งสองภาษาถูกตรวจด้วย [conformance vectors ชุดเดียวกัน](conformance/vectors.json)

```ts
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })
// '00020101021229370016A0000006770101110113006681234567853037645406300.005802TH6304B12B'
```

- เจ้าของผลงาน: Paramad Choocherdrattana (NetParamad)
- GitHub: <https://github.com/NetParamad/tool-promptpay>
- npm: <https://www.npmjs.com/package/tool-promptpay>

## ฟีเจอร์

- **สร้าง PromptPay AnyID QR** — เบอร์มือถือ เลขบัตรประชาชน/เลขผู้เสียภาษี 13 หลัก หรือ e-Wallet 15 หลัก เดาชนิดให้จากฟิลด์ `id` เดียว
- **Bill Payment QR** — tag 30 พร้อม Biller ID, `ref1`, `ref2` (ไม่บังคับ) และจำนวนเงิน
- **ระบุยอดหรือให้ผู้จ่ายกรอกเอง** — ใส่ `amount` เพื่อสร้าง dynamic QR หรือไม่ใส่เพื่อให้ผู้จ่ายกรอกยอด
- **รับจำนวนเงินได้หลายแบบ** — `number` หรือ `string` รวมถึง `'1,250.50'` จากฟอร์มหรือ JSON
- **อ่าน payload ได้ทุกแบบ** — TLV tags, CRC, สกุลเงิน บัญชีผู้รับ refs ชื่อร้านและเมือง พร้อม `get(tag)` สำหรับอ่าน tag ดิบ
- **ตรวจอย่างเดียว** — `validate()` คืน `{ valid, errors }` โดยไม่ต้องสร้าง object เต็ม
- **helper CRC-16/CCITT-FALSE** — `crc16`, `verifyCrc` และ `withCrc` สำหรับ payload ที่ประกอบเอง
- **ค่าเริ่มต้นที่ปลอดภัย** — input ผิด throw `RangeError` ส่วน `parse()` ไม่ throw เลย
- **ตรวจตามมาตรฐาน** — โครงสร้าง top-level, tag ซ้ำ, CRC, สกุลเงิน, tag 01/58, tag 29/30 ซ้ำกัน, รูปแบบบัญชีผู้รับ, ความยาว tag 54 และ merchant/reference field ที่ต้องเป็น ASCII
- **ล็อก output ด้วย golden test** — มีเทสต์ปัก payload ที่ generate ออกมา ถ้ารูปแบบเปลี่ยนโดยไม่ตั้งใจ CI จะ fail

## ติดตั้ง

```bash
npm install tool-promptpay
```

ต้องใช้ Node.js 18+ เมื่อใช้งานนอก bundler

## การใช้งาน

### สร้าง PromptPay QR

```ts
import { generate } from 'tool-promptpay'

// QR แบบระบุยอด
const payload = generate({ id: '0812345678', amount: 300 })

// QR แบบให้ผู้จ่ายกรอกยอดเอง
const openAmount = generate({ id: '0812345678' })

// amount รับเป็น string ได้ด้วย
generate({ id: '0812345678', amount: '1,250.50' })
```

`id` ใส่ได้หลายแบบ — ระบบเดาชนิดให้เอง:

| ชนิด | ตัวอย่าง |
| --- | --- |
| เบอร์มือถือ | `0812345678`, `081-234-5678`, `+66812345678`, `66812345678` |
| เลขบัตรประชาชน / เลขผู้เสียภาษี 13 หลัก | `1234567890123` |
| e-Wallet 15 หลัก | `123456789012345` |

### เอา payload ไปสร้างรูป QR

การวาดรูป QR ไม่อยู่ในแพ็กเกจนี้โดยตั้งใจ — เลือกไลบรารีที่ตรงกับแพลตฟอร์มของคุณ และต้องเอา string จาก `generate()` ไปวาดเท่านั้น ห้ามประกอบ payload เอง

| สภาพแวดล้อม | ตัววาด QR |
| --- | --- |
| Node.js / Bun / Deno / browser | [`qrcode`](https://www.npmjs.com/package/qrcode) → `toDataURL()` / `toString()` |
| React | [`qrcode.react`](https://www.npmjs.com/package/qrcode.react) → `<QRCodeSVG />` |
| Vue / Svelte / vanilla | `qrcode` + `<img src={dataUrl}>` |
| Terminal | `qrcode` → `toString({ type: 'terminal' })` |
| React Native | [`react-native-qrcode-svg`](https://www.npmjs.com/package/react-native-qrcode-svg) |

Node.js, Bun, Deno และ browser:

```bash
npm install qrcode
```

```ts
import QRCode from 'qrcode'
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })

const dataUrl = await QRCode.toDataURL(payload, { width: 300 }) // <img src={dataUrl} />
const svg = await QRCode.toString(payload, { type: 'svg' })
```

React:

```bash
npm install qrcode.react
```

```tsx
import { QRCodeSVG } from 'qrcode.react'
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })

export function PaymentQr() {
  return <QRCodeSVG value={payload} size={300} />
}
```

Terminal:

```ts
import QRCode from 'qrcode'

console.log(await QRCode.toString(payload, { type: 'terminal' }))
```

### อ่าน QR payload

```ts
import { parse } from 'tool-promptpay'

const qr = parse(payload)

qr.valid                 // true
qr.type                  // 'promptpay' | 'bill-payment' | 'unknown'
qr.amount                // 300
qr.receiver.mobile       // '0066812345678'
qr.get('54')             // '300.00' — อ่าน tag ดิบ
```

`parse()` ไม่ throw เลย payload เสียจะได้ `valid: false` พร้อม error ภาษาไทย

### ตรวจอย่างเดียว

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
  ref1: 'INV001',            // ไม่เกิน 20 ตัวอักษร, ASCII เท่านั้น
  ref2: 'CUSTOMER01',        // ไม่บังคับ, ASCII เท่านั้น
  amount: 1250.5,
})
```

## API

### `generate(input): string`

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
  ref1: string               // ไม่เกิน 20 ตัวอักษร, ASCII เท่านั้น
  ref2?: string              // ไม่เกิน 20 ตัวอักษร, ASCII เท่านั้น
  amount?: number | string
  merchantName?: string
  city?: string
}
```

input ผิดจะ throw `RangeError` พร้อมข้อความภาษาไทย เช่น `เบอร์มือถือไม่ถูกต้อง: "123"`

`create()` ยังมีอยู่เป็น alias ที่ deprecated ของ `generate()`

### `parse(payload): ParsedQr`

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

### `validate(payload): { valid: boolean; errors: string[] }`

ทางลัดเมื่อสนใจแค่ผลตรวจ ไม่ต้องได้ object เต็ม

### สัญญาของ error

| การเรียก | สัญญา |
| --- | --- |
| `generate(input)` | throw `RangeError` เมื่อ input ไม่ถูกต้องตามโดเมน (ข้อความภาษาไทย) |
| `parse(payload)` / `validate(payload)` | ไม่ throw สำหรับ payload ที่เป็น string ความล้มเหลวรายงานผ่าน `valid: false` และ `errors: string[]` |
| `encodeTag()` / `encodeTlv()` | throw `TlvError` เมื่อ tag id หรือ declared length ไม่ถูกต้อง |

ข้อความ error เป็นภาษาไทยสำหรับมนุษย์ ห้าม branch ตามข้อความ — ให้ catch `RangeError` / `TlvError` หรือตรวจ `valid` กับ `errors` แทน

จำนวนเงินแบบ string รับ comma ที่จัดกลุ่มถูกต้อง: `'1,250.50'` และ `'1250.50'` ใช้ได้ ส่วน `'1,2,3'`, `'12,34.5'` และการมีช่องว่างในตัวเลขจะถูกปฏิเสธ

### Helper ระดับล่าง

| Export | หน้าที่ |
| --- | --- |
| `crc16(value)` | CRC-16/CCITT-FALSE เป็น hex ตัวใหญ่ 4 ตัว |
| `verifyCrc(payload)` | ตรวจ CRC tag `6304` ท้าย payload |
| `withCrc(payload)` | เพิ่มหรือแทนที่ CRC tag |
| `encodeTag(id, value)` | encode TLV หนึ่ง tag |
| `encodeTlv(tags)` | encode รายการ `[id, value]` |
| `parseTlv(payload)` | แยก payload เป็น tag ระดับบน |
| `toTagMap(tags)` | แปลง tag list เป็น map `id → value` |

## เทคโนโลยีที่ใช้

| ส่วน | ที่เลือกใช้ |
| --- | --- |
| ภาษา | TypeScript (strict) |
| Runtime dependency | ไม่มี |
| Build | [tsup](https://tsup.egoist.dev) — ESM + CJS + `.d.ts` / `.d.cts` |
| เทสต์ | [Vitest](https://vitest.dev) |
| มาตรฐาน | EMVCo Merchant-Presented QR + Thai QR Payment |

## โครงสร้างโปรเจกต์

```
src/
  index.ts          export สาธารณะ
  promptpay.ts      generate / parse / validate, AnyID และ Bill Payment
  tlv.ts            encode/decode TLV, TlvError
  crc.ts            helper CRC-16/CCITT-FALSE
test/
  promptpay.test.ts round-trip, edge case, golden payload
  conformance.test.ts shared language-neutral vectors
conformance/
  vectors.json      แหล่งข้อมูลกลางของสัญญา payload ที่ใช้ร่วมกับแพ็กเกจ PHP
README.md           เอกสารภาษาอังกฤษ
README.th.md        เอกสารภาษาไทย
tsup.config.ts      build ESM/CJS
tsconfig.json       config TypeScript แบบ strict
```

## การพัฒนา

ต้องมี **Node.js >= 18** และ **npm** (`package-lock.json` ถูก commit ไว้)

```bash
git clone https://github.com/NetParamad/tool-promptpay.git
cd tool-promptpay
npm install
npm test
```

### สคริปต์

| คำสั่ง | หน้าที่ |
| --- | --- |
| `npm test` | รันชุดเทสต์ Vitest |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | build `dist/` ด้วย tsup |
| `npm run prepublishOnly` | typecheck, test และ build ก่อน publish |

## ข้อควรระวัง

- `merchantName` / `city` / `ref1` / `ref2` ต้องเป็น ASCII — EMVCo กำหนด tag เหล่านี้เป็น `ans` ข้อความภาษาไทยจึงถูกปฏิเสธ ไม่ปล่อย QR ที่เครื่องอ่านตีความผิดออกไป
- จำนวนเงินสูงสุด `9,999,999,999.99` บาท (tag 54 ยาวได้ไม่เกิน 13 ตัวอักษร)
- ค่าที่ได้จาก `parse()` เป็น **ข้อมูลจาก QR** ไม่ใช่หลักฐานการชำระเงิน — ต้องยืนยันกับธนาคารหรือผู้ให้บริการ
- ไลบรารีนี้ไม่เรียก API ธนาคาร ไม่เก็บข้อมูล และไม่ต้องใช้ key ใด ๆ
- ตรวจ CRC ผ่านแล้วยังไม่แปลว่า QR ถูกต้องตามธุรกิจ ควรตรวจยอดเงินและบัญชีผู้รับฝั่งเซิร์ฟเวอร์ก่อนจ่ายเงิน

## สัญญาอนุญาต

MIT (ดู [LICENSE](LICENSE))
