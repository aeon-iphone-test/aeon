                                                      
                                                
import {MAX_TRADE_TRUST_BYTES, tradeTrustEngine} from './trade-trust.mjs';
                                                      
import {requireValid} from './validation.mjs';

export const PACKED_V11_MAGIC = 'AEON-V11-SLASH-RLE-1\n';
export const MAX_PACKED_V11_BYTES = MAX_TRADE_TRUST_BYTES;

/** Measure UTF-8 without first allocating a second byte buffer. */
export function checkpointByteLength(text        , start        , end        , limit        )         {
  let bytes = 0;
  requireValid(end - start <= limit, 'Checkpoint byte limit exceeded.');
  for (let index = start; index < end; index++) {
    const unit = text.charCodeAt(index);
    if (unit <= 0x7f) bytes++;
    else if (unit <= 0x7ff) bytes += 2;
    else if (unit >= 0xd800 && unit <= 0xdbff) {
      const low = text.charCodeAt(++index);
      requireValid(index < end && low >= 0xdc00 && low <= 0xdfff, 'Checkpoint is not valid UTF-8 text.');
      bytes += 4;
    } else {
      requireValid(unit < 0xdc00 || unit > 0xdfff, 'Checkpoint is not valid UTF-8 text.');
      bytes += 3;
    }
    requireValid(bytes <= limit, 'Checkpoint byte limit exceeded.');
  }
  return bytes;
}

function encodedToken(value        )         {
  return value === '~' ? '~~' : '~' + value.length.toString(36) + ';';
}

/** Wrap exact, validated V11 JSON. The original save format stays authoritative. */
export function packV11Checkpoint(raw        , progression             , rivals            )         {
  requireValid(typeof raw === 'string', 'Expected V11 checkpoint text.');
  const size = checkpointByteLength(raw, 0, raw.length, MAX_TRADE_TRUST_BYTES);
  const prefix = PACKED_V11_MAGIC + size + '\n';
  const runs = /\\{4,}|~/g;
  let packedSize = size + prefix.length;
  for (const match of raw.matchAll(runs)) {
    const token = match[0];
    packedSize += encodedToken(token).length - token.length;
  }
  requireValid(packedSize <= MAX_PACKED_V11_BYTES, 'Packed checkpoint byte limit exceeded.');
  tradeTrustEngine.resume(raw, progression, rivals);
  return prefix + raw.replace(runs, encodedToken);
}

function expansionCount(token        )         {
  const digits = token.slice(1, -1);
  const count = Number.parseInt(digits, 36);
  requireValid(count >= 4 && count.toString(36) === digits, 'Invalid packed backslash count.');
  return count;
}

/** Verify the entire packed grammar and expansion size before generating output. */
function checkBody(text        , start        , expected        )       {
  const tokens = /~(?:~|[0-9a-z]{1,5};)|\\{4}|~/g;
  tokens.lastIndex = start;
  let cursor = start;
  let lastRunEnd = -1;
  let bytes = 0;
  for (let match = tokens.exec(text); match; match = tokens.exec(text)) {
    const token = match[0];
    requireValid(token !== '~' && token[0] !== '\\', 'Invalid or noncanonical packed token.');
    bytes += checkpointByteLength(text, cursor, match.index, expected - bytes);
    cursor = tokens.lastIndex;
    if (token === '~~') {
      bytes++;
    } else {
      requireValid(match.index !== lastRunEnd && text[match.index - 1] !== '\\' && text[cursor] !== '\\',
        'Noncanonical split backslash run.');
      bytes += expansionCount(token);
      lastRunEnd = cursor;
    }
    requireValid(bytes <= expected, 'Packed checkpoint exceeds its declared size.');
  }
  bytes += checkpointByteLength(text, cursor, text.length, expected - bytes);
  requireValid(bytes === expected, 'Packed checkpoint size does not match.');
}

/** Recover the exact V11 text and the port produced by its existing validator. */
export function unpackV11Checkpoint(text        , progression             , rivals            ) 
                                                  {
  requireValid(typeof text === 'string' && text.startsWith(PACKED_V11_MAGIC), 'Unsupported packed checkpoint format.');
  checkpointByteLength(text, 0, text.length, MAX_PACKED_V11_BYTES);
  const separator = text.indexOf('\n', PACKED_V11_MAGIC.length);
  requireValid(separator > PACKED_V11_MAGIC.length && separator - PACKED_V11_MAGIC.length <= 8,
    'Invalid packed checkpoint header.');
  const digits = text.slice(PACKED_V11_MAGIC.length, separator);
  requireValid(/^[1-9][0-9]*$/.test(digits), 'Invalid packed checkpoint size.');
  const expected = Number(digits);
  requireValid(expected <= MAX_TRADE_TRUST_BYTES, 'Expanded checkpoint byte limit exceeded.');
  const start = separator + 1;
  checkBody(text, start, expected);
  const raw = text.slice(start).replace(/~~|~[0-9a-z]{1,5};/g,
    token => token === '~~' ? '~' : '\\'.repeat(expansionCount(token)));
  const port = tradeTrustEngine.resume(raw, progression, rivals);
  return Object.freeze({raw, port});
}
