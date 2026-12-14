import { NotificationSetting } from "@/types";

export const INITIAL_NOTIFICATION_SETTINGS: NotificationSetting[] = [
  {
    id: "ns-1",
    userId: "usr-1",
    notificationType: "LATE_PROJECT",
    isEnabled: true,
  },
  {
    id: "ns-2",
    userId: "usr-1",
    notificationType: "PENDING_APPROVAL",
    isEnabled: true,
  },
  {
    id: "ns-3",
    userId: "usr-1",
    notificationType: "NEW_TASK",
    isEnabled: true,
  },
  {
    id: "ns-4",
    userId: "usr-1",
    notificationType: "DEADLINE_REMINDER",
    isEnabled: true,
  },
];
