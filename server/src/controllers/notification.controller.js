import { HTTP_STATUS } from '../constants/httpStatus.js';
import * as notificationService from '../services/notification.service.js';

// docs/api/06-results-notifications.md (T049): HTTP only; the service scopes every query by the
// verified token's account (req.user.id), never by a request field.
export async function listMine(req, res) {
  res
    .status(HTTP_STATUS.OK)
    .json(await notificationService.listMyNotifications(req.user.id, req.validated.query));
}

export async function markAllRead(req, res) {
  await notificationService.markMyNotificationsRead(req.user.id);
  res.status(HTTP_STATUS.NO_CONTENT).end();
}
