/*
 * Leitor de ZIP mínimo, sem dependências: usa o DecompressionStream do browser
 * (Chrome, Edge, Firefox e Safari recentes). Chega para os ZIP de exportação do Letterboxd e do Trakt.
 */

const u16 = (b: DataView, o: number) => b.getUint16(o, true)
const u32 = (b: DataView, o: number) => b.getUint32(o, true)

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Devolve { caminho: conteúdo em texto } para cada ficheiro do ZIP. */
export async function unzipText(buf: ArrayBuffer): Promise<Record<string, string>> {
  const v = new DataView(buf)
  const bytes = new Uint8Array(buf)
  // Fim do diretório central: procura a assinatura a partir do fim (pode haver comentário).
  let eocd = -1
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 65557); i--)
    if (u32(v, i) === 0x06054b50) {
      eocd = i
      break
    }
  if (eocd < 0) throw new Error('O ficheiro não parece ser um ZIP válido.')
  const count = u16(v, eocd + 10)
  let p = u32(v, eocd + 16)
  const dec = new TextDecoder()
  const out: Record<string, string> = {}
  for (let n = 0; n < count; n++) {
    if (u32(v, p) !== 0x02014b50) break
    const method = u16(v, p + 10)
    const size = u32(v, p + 20)
    const nameLen = u16(v, p + 28)
    const extraLen = u16(v, p + 30)
    const commentLen = u16(v, p + 32)
    const local = u32(v, p + 42)
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen))
    p += 46 + nameLen + extraLen + commentLen
    if (name.endsWith('/')) continue
    const start = local + 30 + u16(v, local + 26) + u16(v, local + 28)
    const raw = bytes.subarray(start, start + size)
    if (method === 0) out[name] = dec.decode(raw)
    else if (method === 8) out[name] = dec.decode(await inflate(raw))
  }
  return out
}
