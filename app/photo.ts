import sharp from "sharp";
import { maxBytes } from "./media";
export async function optimize(input: Buffer, side: number) {
  if (input.length > maxBytes) throw Error("size");
  const reader = sharp(input, { limitInputPixels: 36000000 });
  const info = await reader.metadata();
  if (!["png", "jpeg", "webp"].includes(info.format) || (info.pages ?? 1) > 1)
    throw Error("format");
  const output = await reader
    .rotate()
    .resize(side, side, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 85 })
    .toBuffer();
  if (output.length > maxBytes) throw Error("size");
  return output;
}
