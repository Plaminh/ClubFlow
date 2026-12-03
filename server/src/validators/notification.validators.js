import { z } from 'zod';

// docs/api/06-results-notifications.md (T049): the only documented query parameter. The value
// arrives as the string "true" or "false"; an invalid value is INVALID_QUERY via validate().
export const notificationListQuery = z.object({
  unreadOnly: z.enum(['true', 'false']).optional(),
});
