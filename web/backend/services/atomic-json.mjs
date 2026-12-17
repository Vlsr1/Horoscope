import { randomUUID } from "node:crypto";
import { mkdir, open, rename, unlink } from "node:fs/promises";
import { dirname } from "node:path";

export async function writeJsonAtomically(file, value, canCommit = () => true) {
  const contents = JSON.stringify(value) + "\n";
  await mkdir(dirname(file), { recursive: true });

  const temporary = file + "." + randomUUID() + ".tmp";
  const handle = await open(temporary, "wx");
  try {
    try {
      await handle.writeFile(contents);
      await handle.sync();
    } finally {
      await handle.close();
    }
    if (!canCommit()) {
      await unlink(temporary);
      return false;
    }
    await rename(temporary, file);
    return true;
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}
