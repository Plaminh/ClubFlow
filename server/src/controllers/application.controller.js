import path from 'node:path';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as applicationService from '../services/application.service.js';

// T046: cv_file_name comes from the upload and is untrusted. The header keeps an ASCII
// fallback with quotes, backslashes and control characters removed; a non-ASCII name is also
// sent RFC 5987 encoded, so CR/LF can never inject another header.
function asciiFileName(value) {
  const base = path.win32.basename(String(value ?? ''));
  const cleaned = Array.from(base)
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code < 127 && character !== '"' && character !== '\\';
    })
    .join('')
    .trim();
  return (cleaned || 'cv.pdf').slice(0, 255);
}

function inlineDisposition(value) {
  const fallback = asciiFileName(value);
  const original = Array.from(String(value ?? ''))
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .slice(0, 255);
  if (!original || original === fallback) return `inline; filename="${fallback}"`;
  const hasNonAscii = Array.from(original).some((character) => character.charCodeAt(0) > 126);
  if (!hasNonAscii) return `inline; filename="${fallback}"`;
  const encoded = encodeURIComponent(original)
    .replaceAll("'", '%27')
    .replaceAll('(', '%28')
    .replaceAll(')', '%29')
    .replaceAll('*', '%2A');
  return `inline; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export async function createApplication(req, res) {
  const application = await applicationService.createApplication(
    req.user.id,
    req.validated.body,
    req.file,
  );
  res.status(HTTP_STATUS.CREATED).json(application);
}

export async function listMyApplications(req, res) {
  const items = await applicationService.listMyApplications(req.user.id, req.validated.query);
  res.status(HTTP_STATUS.OK).json({ items });
}

// docs/api/03-review-files.md (C5 CV): the service decides whether the caller may read the
// application and whether its file is inside UPLOAD_DIR; this handler only sets safe headers.
export async function downloadApplicationCv(req, res, next) {
  const cv = await applicationService.getApplicationCv(
    req.validated.params.applicationId,
    req.user,
  );
  res.set({
    'Content-Type': 'application/pdf',
    'X-Content-Type-Options': 'nosniff',
    'Content-Disposition': inlineDisposition(cv.fileName),
    // A CV belongs to one caller; do not let a shared cache store it.
    'Cache-Control': 'private, no-store',
  });
  res.sendFile(cv.filePath, { dotfiles: 'deny' }, (error) => {
    if (!error) return;
    if (res.headersSent) return res.end();
    return next(applicationService.applicationNotFound());
  });
}
