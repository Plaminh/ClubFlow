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

export async function listMyApplications(req, res) {
  const items = await applicationService.listMyApplications(req.user.id, req.validated.query);
  res.status(HTTP_STATUS.OK).json({ items });
}
