import type { CallEngine, CallOptions } from "./callTypes";
export async function callPermission(_video = false): Promise<void> {
  throw Error("Calling is available in the Android and iOS apps.");
}
export function createCallEngine(_options: CallOptions): CallEngine {
  throw Error("Calling is available in the Android and iOS apps.");
}
