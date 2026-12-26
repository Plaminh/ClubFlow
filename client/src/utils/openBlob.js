// How long a blob URL opened in a new tab stays valid. The new tab loads the URL only after
// window.open returns, so revoking it at once leaves that tab on ERR_FILE_NOT_FOUND.
export const BLOB_URL_LIFETIME_MS = 60_000;

/** Opens a downloaded file (for example a protected CV) in a new tab. */
export function openBlobInNewTab(blob) {
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank', 'noopener,noreferrer');
  window.setTimeout(() => URL.revokeObjectURL(url), BLOB_URL_LIFETIME_MS);
}
