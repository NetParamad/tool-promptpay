[EN](README.md) | [TH](README.th.md)

<h1 align="center">tool-promptpay</h1>

<p align="center">
  PromptPay QR — a zero-dependency payload library for building and reading Thai QR Payment payloads.
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/tool-promptpay"><strong>npmjs.com/package/tool-promptpay</strong></a>
</p>

<p align="center">
  Using PHP? See <a href="https://github.com/NetParamad/tool-promptpay-php"><strong>tool-promptpay-php</strong></a>.
</p>

<p align="center">
  <a href="#overview">Overview</a> ·
  <a href="#features">Features</a> ·
  <a href="#install">Install</a> ·
  <a href="#usage">Usage</a> ·
  <a href="#api">API</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#project-structure">Structure</a> ·
  <a href="#development">Development</a> ·
  <a href="#caveats">Caveats</a>
</p>

---

## Overview

`tool-promptpay` builds and reads PromptPay QR payloads — the EMVCo TLV string behind a Thai QR Payment code. It does **not** render the QR image; pass the payload to any QR library.

The package is zero-dependency at runtime, written in strict TypeScript, and ships both ESM and CJS with their own type declarations. It runs in Node.js 18+, Bun, Deno, and browsers via any bundler. The same payload contract is also available for PHP in [tool-promptpay-php](https://github.com/NetParamad/tool-promptpay-php), and both implementations are verified against [shared conformance vectors](conformance/vectors.json).

```ts
import { generate } from 'tool-promptpay'

const payload = generate({ id: '0812345678', amount: 300 })
// '00020101021229370016A0000006770101110113006681234567853037645406300.005802TH6304B12B'
```

- Author: Paramad Choocherdrattana (NetParamad)
- GitHub: <https://github.com/NetParamad/tool-promptpay>
- npm: <https://www.npmjs.com/package/tool-promptpay>

## Features

- **Build PromptPay AnyID QRs** — mobile number, national ID / tax ID (13 digits), or e-Wallet ID (15 digits), auto-detected from one `id` field.
- **Bill Payment QRs** — tag 30 with Biller ID, `ref1`, optional `ref2`, and amount.
- **Fixed or open amount** — pass `amount` for a dynamic QR; omit it and the payer enters the amount.
- **Flexible amount input** — `number` or `string`, including `'1,250.50'` from a form or JSON.
- **Parse any payload** — TLV tags, CRC, currency, receiver, refs, merchant name and city, plus raw `get(tag)` access.
- **Validate only** — `validate()` returns `{ valid, errors }` without building the full object.
- **CRC-16/CCITT-FALSE helpers** — `crc16`, `verifyCrc`, and `withCrc` for payloads you assemble yourself.
- **Safe defaults** — invalid input throws `RangeError`; `parse()` never throws.
- **Spec checks** — verifies top-level structure, duplicate tags, CRC, currency, point-of-initiation/country tags, tag 29/30 exclusivity, receiver format, tag 54 length, and ASCII merchant/reference fields.
- **Regression-locked output** — a golden test pins the generated payload string, so an accidental format change fails CI.

## Install

```bash
npm install tool-promptpay
```

Requires Node.js 18+ when used outside a bundler.

## Usage

### Build a PromptPay QR

```ts
import { generate } from 'tool-promptpay'

// QR with a fixed amount
const payload = generate({ id: '0812345678', amount: 300 })

// QR where the payer enters the amount
const openAmount = generate({ id: '0812345678' })

// amount also accepts a string
generate({ id: '0812345678', amount: '1,250.50' })
```

`id` is auto-detected:

| Type | Examples |
| --- | --- |
| Mobile number | `0812345678`, `081-234-5678`, `+66812345678`, `66812345678` |
| National ID / Tax ID (13 digits) | `1234567890123` |
| e-Wallet ID (15 digits) | `123456789012345` |

### Turn the payload into a QR image

Rendering is intentionally not part of this package — pick the QR library that fits your platform. Always render the string returned by `generate()`; never hand-build the payload.

| Environment | Renderer |
| --- | --- |
| Node.js / Bun / Deno / browser | [`qrcode`](https://www.npmjs.com/package/qrcode) → `toDataURL()` / `toString()` |
| React | [`qrcode.react`](https://www.npmjs.com/package/qrcode.react) → `<QRCodeSVG />` |
| Vue / Svelte / vanilla | `qrcode` + `<img src={dataUrl}>` |
| Terminal | `qrcode` → `toString({ type: 'terminal' })` |
| React Native | [`react-native-qrcode-svg`](https://www.npmjs.com/package/react-native-qrcode-svg) |

Node.js, Bun, Deno, and the browser:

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

### Parse a QR payload

```ts
import { parse } from 'tool-promptpay'

const qr = parse(payload)

qr.valid                 // true
qr.type                  // 'promptpay' | 'bill-payment' | 'unknown'
qr.amount                // 300
qr.receiver.mobile       // '0066812345678'
qr.get('54')             // '300.00' — raw tag access
```

`parse()` never throws. A broken payload returns `valid: false` with Thai error messages.

### Validate only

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
  ref1: 'INV001',            // up to 20 characters, ASCII only
  ref2: 'CUSTOMER01',        // optional, ASCII only
  amount: 1250.5,
})
```

## API

### `generate(input): string`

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
  ref1: string               // up to 20 characters, ASCII only
  ref2?: string              // up to 20 characters, ASCII only
  amount?: number | string
  merchantName?: string
  city?: string
}
```

Invalid input throws `RangeError` with a Thai message, for example `เบอร์มือถือไม่ถูกต้อง: "123"`.

`create()` is kept as a deprecated alias of `generate()`.

### `parse(payload): ParsedQr`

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

### `validate(payload): { valid: boolean; errors: string[] }`

A shortcut when you only need the result, not the full object.

### Error contract

| Call | Contract |
| --- | --- |
| `generate(input)` | Throws `RangeError` for invalid domain input (Thai message). |
| `parse(payload)` / `validate(payload)` | Never throw for a string payload; failures are reported as `valid: false` plus `errors: string[]`. |
| `encodeTag()` / `encodeTlv()` | Throw `TlvError` when a tag id or declared length is invalid. |

Error messages are human-readable Thai. Do not branch on message text — catch `RangeError` / `TlvError`, or check `valid` and `errors`.

String amounts also accept properly grouped commas: `'1,250.50'` and `'1250.50'` are valid; `'1,2,3'`, `'12,34.5'`, and spaces inside the number are rejected.

### Low-level helpers

| Export | Purpose |
| --- | --- |
| `crc16(value)` | CRC-16/CCITT-FALSE as 4 uppercase hex characters |
| `verifyCrc(payload)` | Check the trailing `6304` CRC tag |
| `withCrc(payload)` | Append or replace the CRC tag |
| `encodeTag(id, value)` | Encode one TLV tag |
| `encodeTlv(tags)` | Encode a list of `[id, value]` pairs |
| `parseTlv(payload)` | Split a payload into top-level tags |
| `toTagMap(tags)` | Turn a tag list into an `id → value` map |

## Tech stack

| Area | Choice |
| --- | --- |
| Language | TypeScript (strict) |
| Runtime deps | None |
| Build | [tsup](https://tsup.egoist.dev) — ESM + CJS + `.d.ts` / `.d.cts` |
| Tests | [Vitest](https://vitest.dev) |
| Standard | EMVCo Merchant-Presented QR + Thai QR Payment |

## Project structure

```
src/
  index.ts          public exports
  promptpay.ts      generate / parse / validate, AnyID and Bill Payment
  tlv.ts            TLV encode/decode, TlvError
  crc.ts            CRC-16/CCITT-FALSE helpers
test/
  promptpay.test.ts round-trips, edge cases, golden payload
  conformance.test.ts language-neutral vectors shared with the PHP package
conformance/
  vectors.json      single source of truth for the shared payload contract
README.md           English documentation
README.th.md        Thai documentation
tsup.config.ts      dual ESM/CJS build
tsconfig.json       strict TypeScript config
```

## Development

Requirements: **Node.js >= 18** and **npm** (`package-lock.json` is committed).

```bash
git clone https://github.com/NetParamad/tool-promptpay.git
cd tool-promptpay
npm install
npm test
```

### Scripts

| Command | Description |
| --- | --- |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Build `dist/` with tsup |
| `npm run prepublishOnly` | Typecheck, test, and build before publish |

## Caveats

- `merchantName` / `city` / `ref1` / `ref2` must be ASCII — EMVCo defines these tags as `ans`, so Thai text is rejected rather than emitted as a QR that scanners misread.
- Maximum amount is `9,999,999,999.99` baht (tag 54 is limited to 13 characters).
- Data from `parse()` comes **from the QR**, not from a payment confirmation — verify with the bank or payment provider.
- The library does not call bank APIs, store data, or require any key.
- A valid CRC does not make a QR business-valid; verify the amount and receiver on the server before paying.

## License

MIT (see [LICENSE](LICENSE)).
