/**
 * Локал script-д `next/cache`-ийг энгийн функц болгоно: Next-ийн гадна
 * `unstable_cache` нь incrementalCache-гүй тул шиддэг бөгөөд
 * `isFeatureEnabled` бүх тугийг «хаалттай» гэж уншина. Зөвхөн preload-оор:
 *
 *   node --import ./scripts/stub-next-cache.mjs --import tsx scripts/x.ts
 */
import Module from "node:module";
import { fileURLToPath } from "node:url";

const self = fileURLToPath(import.meta.url);
const resolve = Module._resolveFilename;
Module._resolveFilename = function (request, ...rest) {
  if (request === "next/cache") return self;
  return resolve.call(this, request, ...rest);
};

export const unstable_cache = (fn) => fn;
export const revalidateTag = () => {};
export const revalidatePath = () => {};
export const unstable_noStore = () => {};
