import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { NotificationQueuesService } from "./notification-queues.service.js";
import { NotificationDispatcherService } from "./notification-dispatcher.service.js";
import { NotificationProcessor } from "./notification-processor.service.js";
import { NotificationsController, BusinessNotificationLogsController } from "./notifications.controller.js";
import { EmailChannelAdapter } from "./channels/email-channel.adapter.js";
import { SmsChannelAdapter } from "./channels/sms-channel.adapter.js";
import { WhatsAppChannelAdapter } from "./channels/whatsapp-channel.adapter.js";
import { PushChannelAdapter } from "./channels/push-channel.adapter.js";

@Module({
  imports: [PrismaModule, AuthModule, OrganizationsModule],
  controllers: [NotificationsController, BusinessNotificationLogsController],
  providers: [
    NotificationQueuesService,
    NotificationDispatcherService,
    NotificationProcessor,
    EmailChannelAdapter,
    SmsChannelAdapter,
    WhatsAppChannelAdapter,
    PushChannelAdapter,
  ],
  exports: [NotificationDispatcherService, NotificationQueuesService],
})
export class NotificationsModule {}
