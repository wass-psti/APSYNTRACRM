// Owned-buffer ABI used by browser and local Workerd only.
function readExtracted(instance, bytes, read) {
  const {memory,allocate,release,extract_json}=instance.exports;
  const ptr=allocate(bytes.length);
  let outputPtr=0, outputLen=0;
  try {
    new Uint8Array(memory.buffer,ptr,bytes.length).set(bytes);
    const packed=extract_json(ptr,bytes.length);
    outputPtr=Number(packed&0xffffffffn);
    outputLen=Number(packed>>32n);
    return read(new Uint8Array(memory.buffer,outputPtr,outputLen));
  } finally {
    if(outputPtr)release(outputPtr,outputLen);
    release(ptr,bytes.length);
  }
}

// Browser callers retain the existing JSON-string contract. Workers can send
// UTF-8 bytes directly, avoiding decode/re-encode and owning the copy before
// the finally block releases the WASM allocation.
export function extract(instance, bytes) {
  return readExtracted(instance, bytes, output=>new TextDecoder().decode(output));
}
export function extractBytes(instance, bytes) {
  return readExtracted(instance, bytes, output=>output.slice());
}
