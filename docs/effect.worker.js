import { decompress } from "./vendor/fzstd/index.js";
import { frameSize, sceneLut, sceneCosmetics } from "./effect-package.js?v=900";

self.onmessage = ({ data: { data, lens } }) => {
  try {
    const output = new Uint8Array(frameSize(data));
    decompress(data, output);
    let result;
    try {
      result = sceneLut(output, lens);
    } catch (error) {
      if (lens) throw error;
      self.postMessage({ cosmetics: sceneCosmetics(output) });
      return;
    }
    const transfer = [result.bytes.buffer];
    if (!lens) {
      try {
        const contact = sceneLut(output, true).bytes;
        if (contact.length <= 3 * 1024 ** 2) {
          result.contact = contact;
          transfer.push(contact.buffer);
        }
      } catch {
        // A usable colour stage is independent of an optional lens.
      }
    }
    self.postMessage(result, transfer);
  } catch {
    self.postMessage(null);
  }
};
