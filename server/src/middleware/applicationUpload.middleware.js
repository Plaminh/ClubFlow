import multer from 'multer';
import { HTTP_STATUS } from '../constants/httpStatus.js';
import AppError from '../errors/AppError.js';

const MAX_CV_BYTES = 5 * 1024 * 1024;
const parser = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_CV_BYTES, files: 1 },
});

export function receiveApplicationCv(req, res, next) {
  parser.single('cv')(req, res, (error) => {
    if (!error) return next();
    if (error.code === 'LIMIT_FILE_SIZE') return next(error);
    return next(
      new AppError(HTTP_STATUS.BAD_REQUEST, 'VALIDATION_ERROR', 'Some fields are invalid.', {
        fieldErrors: { cv: 'Upload exactly one PDF file.' },
      }),
    );
  });
}
