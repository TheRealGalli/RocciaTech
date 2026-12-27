import { unpack } from './prepare'
import type { Form } from './flight'
self.onmessage = ({ data }: MessageEvent<{ name: Form; bytes: ArrayBuffer }>) => {
  const source = unpack(data.name, new Uint16Array(data.bytes))
  self.postMessage(source, { transfer: [source.rows.buffer] })
}
