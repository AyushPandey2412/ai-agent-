import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { StorageAdapter, StoragePutInput } from "./storage.interface.js";

export class LocalStorageAdapter implements StorageAdapter {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = path.resolve(baseDir);
  }

  private resolveSafePath(key: string): string {
    if (!key || key.startsWith("/") || key.includes("\0")) {
      throw new Error("Invalid storage key");
    }
    const targetPath = path.resolve(this.baseDir, key);
    if (!targetPath.startsWith(`${this.baseDir}${path.sep}`)) {
      throw new Error("Storage key escapes base directory");
    }
    return targetPath;
  }

  async putObject(input: StoragePutInput): Promise<void> {
    const filePath = this.resolveSafePath(input.key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.data);
  }

  async getObject(key: string): Promise<Buffer> {
    const filePath = this.resolveSafePath(key);
    return readFile(filePath);
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await rm(filePath, { force: true });
  }
}
