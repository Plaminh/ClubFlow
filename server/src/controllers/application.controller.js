import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as applicationService from '../services/application.service.js';

export async function createApplication(req, res) {
  const application = await applicationService.createApplication(
    req.user.id,
    req.validated.body,
    req.file,
  );
  res.status(HTTP_STATUS.CREATED).json(application);
}
