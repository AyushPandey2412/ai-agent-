export interface StoragePutInput {
  key: string;
  data: Buffer;
  contentType: string;
}

/**
 * Vendor-neutral object storage abstraction.
 * Implementations must keep objects private and reject path-traversal keys.
 */
export interface StorageAdapter {
  putObject(input: StoragePutInput): Promise<void>;
  getObject(key: string): Promise<Buffer>;
  deleteObject(key: string): Promise<void>;
}
