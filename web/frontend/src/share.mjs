import { signs } from "./signs.mjs";

// A link to one sign replaces the whole query, so tracking parameters never travel with it.
export function shareUrl(href, { sign } = {}) {
  let url;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (sign !== undefined) {
    if (!signs.some(({ id }) => id === sign)) {
      return url.href;
    }
    url.search = "";
    url.searchParams.set("sign", sign);
  }
  return url.href;
}
