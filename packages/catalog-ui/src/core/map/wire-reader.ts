// A reader of the protobuf wire format: varints, fixed-width numbers and length-delimited fields,
// which is all a feed's decoder needs. Every read is checked against the end of its message, so
// bytes that are not a message fail with a RangeError instead of reading on.

const text = new TextDecoder()

/** The reader of one message: the bytes from its start to its end, and where it has read to. */
export class WireReader {
  pos: number

  constructor(
    private readonly bytes: Uint8Array,
    private readonly view: DataView,
    start: number,
    private readonly end: number,
  ) {
    this.pos = start
  }

  static of(bytes: Uint8Array) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    return new WireReader(bytes, view, 0, bytes.length)
  }

  get more() {
    return this.pos < this.end
  }

  private take(length: number) {
    const start = this.pos
    if (length < 0 || start + length > this.end) {
      throw new RangeError('The message ends inside a field.')
    }
    this.pos += length
    return start
  }

  /** A varint as a number; 64-bit values keep the 53 bits a number holds, which a second of a timestamp never exceeds. */
  varint() {
    let value = 0
    for (let shift = 0; shift < 70; shift += 7) {
      const byte = this.bytes[this.take(1)]!
      value += (byte & 0x7f) * 2 ** shift
      if ((byte & 0x80) === 0) return value
    }
    throw new RangeError('A varint is longer than ten bytes.')
  }

  /** The field number and wire type that start a field. */
  tag() {
    const tag = this.varint()
    return { field: Math.floor(tag / 8), wire: tag % 8 }
  }

  float() {
    return this.view.getFloat32(this.take(4), true)
  }

  string() {
    const length = this.varint()
    const start = this.take(length)
    return text.decode(this.bytes.subarray(start, start + length))
  }

  /** The message that is the next field's value, read to its end. */
  message() {
    const length = this.varint()
    const start = this.take(length)
    return new WireReader(this.bytes, this.view, start, start + length)
  }

  /** Passes a field of wire type 0 (varint), 1 (64 bits), 2 (delimited) or 5 (32 bits). */
  skip(wire: number) {
    if (wire === 0) this.varint()
    else if (wire === 1) this.take(8)
    else if (wire === 2) this.take(this.varint())
    else if (wire === 5) this.take(4)
    else throw new RangeError(`Wire type ${wire} is not one of a feed's.`)
  }
}
