import assert from 'node:assert/strict';
import { test } from 'node:test';
import { proto } from '@whiskeysockets/baileys';
import { buildSoundStickerWrapper, installSoundStickerEncoder, lengthField, SOUND_STICKER_BYTES } from '../src/sound-sticker.ts';

/** Lê um campo length-delimited no início do buffer. */
function readField(buffer: Uint8Array, offset = 0) {
  let pos = offset;
  const varint = () => {
    let value = 0;
    let shift = 0;
    for (;;) {
      const byte = buffer[pos++]!;
      value += (byte & 0x7f) * 2 ** shift;
      if (!(byte & 0x80)) return value;
      shift += 7;
    }
  };
  const tag = varint();
  const length = varint();
  return { field: tag >> 3, wire: tag & 7, body: buffer.subarray(pos, pos + length), end: pos + length };
}

test('lengthField usa varint de vários bytes', () => {
  const out = lengthField(134, Buffer.alloc(300));
  assert.deepEqual([...out.subarray(0, 4)], [0xb2, 0x08, 0xac, 0x02]);
  assert.equal(out.length, 4 + 300);
});

test('envelope 134 › 1 › 26 sticker com áudio no campo 26', () => {
  const sticker = { mimetype: 'image/webp', isAnimated: true, width: 512, height: 512, fileLength: 1234 };
  const audio = { mimetype: 'audio/ogg; codecs=opus', seconds: 3 };
  const wrapper = buildSoundStickerWrapper(sticker, audio);

  const futureProof = readField(wrapper);
  assert.equal(futureProof.field, 1);
  const stickerField = readField(futureProof.body);
  assert.equal(stickerField.field, 26);

  const decoded = proto.Message.StickerMessage.decode(stickerField.body);
  assert.equal(decoded.mimetype, 'image/webp');
  assert.equal(decoded.isAnimated, true);

  const stickerOnly = proto.Message.StickerMessage.encode(sticker).finish();
  const audioField = readField(stickerField.body, stickerOnly.length);
  assert.equal(audioField.field, 26);
  assert.equal(proto.Message.AudioMessage.decode(audioField.body).mimetype, 'audio/ogg; codecs=opus');
});

test('encoder troca o campo 26 pelo 134 só em mensagens marcadas', () => {
  installSoundStickerEncoder();
  const plain = proto.Message.encode({ stickerMessage: { mimetype: 'image/webp' } }).finish();
  assert.equal(readField(plain).field, 26);

  const marked = { stickerMessage: { mimetype: 'image/webp' }, [SOUND_STICKER_BYTES]: Buffer.from([1, 2, 3]) };
  const bytes = proto.Message.encode(marked).finish();
  const field = readField(bytes);
  assert.equal(field.field, 134);
  assert.deepEqual([...field.body], [1, 2, 3]);
  assert.equal(field.end, bytes.length);
});
