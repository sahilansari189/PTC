import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function logoSource() {
  const logo = await readFile(join(process.cwd(), "app", "ptclogo.png"));
  return "data:image/png;base64," + logo.toString("base64");
}
