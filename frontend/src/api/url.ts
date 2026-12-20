const configuredOrigin = import.meta.env.VITE_QUEUELESS_API_ORIGIN?.trim();
let apiOrigin = "";
if (configuredOrigin) {
  const url = new URL(configuredOrigin);
  if (url.protocol !== "https:" || url.origin !== configuredOrigin) {
    throw new Error("VITE_QUEUELESS_API_ORIGIN must be an HTTPS origin without a trailing slash.");
  }
  apiOrigin = url.origin;
}

export const apiUrl = (path: string) => apiOrigin + path;
