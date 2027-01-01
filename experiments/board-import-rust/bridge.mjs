// Owned-buffer ABI used by browser and local Workerd only.
export function extract(instance, bytes) {
  const {memory,allocate,release,extract_json}=instance.exports;
  const ptr=allocate(bytes.length);
  let outputPtr=0, outputLen=0;
  try {
    new Uint8Array(memory.buffer,ptr,bytes.length).set(bytes);
    const packed=extract_json(ptr,bytes.length);
    outputPtr=Number(packed&0xffffffffn);
    outputLen=Number(packed>>32n);
    return new TextDecoder().decode(new Uint8Array(memory.buffer,outputPtr,outputLen));
  } finally {
    if(outputPtr)release(outputPtr,outputLen);
    release(ptr,bytes.length);
  }
}
