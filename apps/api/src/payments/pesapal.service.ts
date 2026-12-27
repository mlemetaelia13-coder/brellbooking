import { ConflictException, Inject, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { BookingsService } from "../bookings/bookings.service.js";

type PesapalToken = { token: string; expiryDate?: string; status?: string };
type PesapalOrder = { order_tracking_id?: string; merchant_reference?: string; redirect_url?: string; status?: string; error?: unknown };
type PesapalStatus = { status_code?: number; payment_method?: string; confirmation_code?: string; payment_account?: string; payment_status_description?: string; amount?: number; currency?: string; merchant_reference?: string; status?: string };

@Injectable()
export class PesapalService {
  private token: string | null = null;
  private tokenExpiresAt = 0;
  constructor(
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(BookingsService) private readonly bookings: BookingsService,
  ) {}

  private baseUrl(): string {
    return (this.config.get<string>("PESAPAL_BASE_URL") || "https://cybqa.pesapal.com/pesapalv3").replace(/\/$/, "");
  }

  private async getToken(): Promise<string> {
    if (this.token && Date.now() < this.tokenExpiresAt) return this.token;
    const key = this.config.get<string>("PESAPAL_CONSUMER_KEY");
    const secret = this.config.get<string>("PESAPAL_CONSUMER_SECRET");
    if (!key || !secret) throw new ServiceUnavailableException("Pesapal Preview credentials are not configured.");
    const response = await fetch(this.baseUrl() + "/api/Auth/RequestToken", {
      method: "POST", headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ consumer_key: key, consumer_secret: secret }),
    });
    if (!response.ok) throw new ServiceUnavailableException("Pesapal authentication failed.");
    const result = await response.json() as PesapalToken;
    if (!result.token) throw new ServiceUnavailableException("Pesapal did not return an access token.");
    this.token = result.token;
    this.tokenExpiresAt = Date.now() + 4 * 60_000;
    return result.token;
  }

  async registerIpn(url?: string) {
    const callback = url || this.config.get<string>("PESAPAL_IPN_URL");
    if (!callback) throw new ServiceUnavailableException("Set PESAPAL_IPN_URL to a public Preview webhook URL before registering.");
    const token = await this.getToken();
    const response = await fetch(this.baseUrl() + "/api/URLSetup/RegisterIPN", {
      method: "POST", headers: { Authorization: "Bearer " + token, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ url: callback, ipn_notification_type: "GET" }),
    });
    if (!response.ok) throw new ServiceUnavailableException("Pesapal IPN registration failed.");
    return response.json();
  }

  async initiate(bookingId: string, callbackUrl?: string) {
    const ipnId = this.config.get<string>("PESAPAL_IPN_ID");
    if (!ipnId) throw new ServiceUnavailableException("Register a Pesapal IPN URL and set PESAPAL_IPN_ID in the Preview API environment first.");
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { serviceItem: true, location: true, organization: { include: { businessProfile: true, policy: true } } },
    });
    if (!booking) throw new ConflictException("Booking was not found.");
    if (booking.status !== "PENDING_PAYMENT" || !booking.customerEmail || !booking.customerName || !booking.customerPhone) throw new ConflictException("Complete customer details before starting payment.");
    if (booking.holdExpiresAt && booking.holdExpiresAt <= new Date()) throw new ConflictException("The booking hold expired before payment started.");
    const percentage = booking.organization.policy?.depositPercentage ?? 100;
    const amount = booking.organization.policy?.depositRequired ? Number(booking.amount) * percentage / 100 : Number(booking.amount);
    const currency = booking.currency.trim();
    if (!["TZS", "USD"].includes(currency)) throw new ConflictException("Pesapal checkout currently accepts TZS or USD for BrellBook bookings.");

    const merchantReference = booking.bookingReference + "-" + Date.now().toString(36).toUpperCase();
    const transaction = await this.prisma.paymentTransaction.create({
      data: { bookingId, merchantReference, amount: amount.toFixed(2), currency, status: "INITIATED" },
    });
    const token = await this.getToken();
    const names = booking.customerName.trim().split(/\s+/);
    const orderPayload = {
      id: merchantReference, currency, amount,
      description: booking.serviceItem.name + " — " + (booking.organization.businessProfile?.displayName || "BrellBook"),
      callback_url: callbackUrl || this.config.get<string>("WEB_APP_URL") + "/booking/complete",
      notification_id: ipnId,
      billing_address: {
        email_address: booking.customerEmail, phone_number: booking.customerPhone,
        country_code: booking.location.countryCode, first_name: names[0], last_name: names.slice(1).join(" ") || names[0],
      },
    };
    const response = await fetch(this.baseUrl() + "/api/Transactions/SubmitOrderRequest", {
      method: "POST", headers: { Authorization: "Bearer " + token, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify(orderPayload),
    });
    const result = await response.json() as PesapalOrder;
    if (!response.ok || !result.order_tracking_id || !result.redirect_url) {
      await this.prisma.paymentTransaction.update({ where: { id: transaction.id }, data: { status: "FAILED", rawStatus: result as Prisma.InputJsonValue } });
      throw new ServiceUnavailableException("Pesapal could not create the checkout order.");
    }
    await this.prisma.paymentTransaction.update({
      where: { id: transaction.id },
      data: { status: "PENDING", pesapalTrackingId: result.order_tracking_id, rawStatus: result as Prisma.InputJsonValue },
    });
    return { bookingReference: booking.bookingReference, merchantReference, trackingId: result.order_tracking_id, redirectUrl: result.redirect_url, amount, currency };
  }

  async handleIpn(trackingId: string, merchantReference: string) {
    const payment = await this.prisma.paymentTransaction.findUnique({ where: { merchantReference }, include: { booking: true } });
    if (!payment || !payment.pesapalTrackingId || payment.pesapalTrackingId !== trackingId) throw new ConflictException("Pesapal notification did not match a known payment.");
    const token = await this.getToken();
    const response = await fetch(this.baseUrl() + "/api/Transactions/GetTransactionStatus?orderTrackingId=" + encodeURIComponent(trackingId), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    });
    if (!response.ok) throw new ServiceUnavailableException("Unable to verify the Pesapal transaction status.");
    const status = await response.json() as PesapalStatus;
    if (status.merchant_reference && status.merchant_reference !== payment.merchantReference) throw new ConflictException("Pesapal merchant reference does not match the payment record.");
    if (status.amount !== undefined && Math.abs(status.amount - Number(payment.amount)) > 0.01) throw new ConflictException("Pesapal payment amount does not match the expected amount.");
    if (status.currency && status.currency.trim() !== payment.currency.trim()) throw new ConflictException("Pesapal payment currency does not match the expected currency.");
    if (payment.status === "COMPLETED") {
      const paymentStatus = payment.booking.status === "NEEDS_MANUAL_RESOLUTION"
        ? "MANUAL_REVIEW"
        : payment.booking.status === "PENDING_APPROVAL"
          ? "PENDING_APPROVAL"
          : "COMPLETED";
      return {
        orderNotificationType: "IPNCHANGE",
        orderTrackingId: trackingId,
        orderMerchantReference: merchantReference,
        status: 200,
        paymentStatus,
        bookingStatus: payment.booking.status,
        bookingReference: payment.booking.bookingReference,
      };
    }
    if (status.status_code === 1) {
      const completion = await this.bookings.markPaymentCompleted(payment.bookingId, payment.id, status as Record<string, unknown>);
      const paymentStatus = completion?.needsManualResolution
        ? "MANUAL_REVIEW"
        : completion?.bookingStatus === "PENDING_APPROVAL"
          ? "PENDING_APPROVAL"
          : "COMPLETED";
      return {
        orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId,
        orderMerchantReference: merchantReference, status: 200, paymentStatus,
        bookingStatus: completion?.bookingStatus ?? payment.booking.status,
        bookingReference: completion?.bookingReference ?? payment.booking.bookingReference,
      };
    } else if (status.status_code && status.status_code > 1) {
      await this.prisma.paymentTransaction.update({ where: { id: payment.id }, data: { status: "FAILED", rawStatus: status as Prisma.InputJsonValue } });
      return { orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, orderMerchantReference: merchantReference, status: 200, paymentStatus: "FAILED", bookingReference: payment.booking.bookingReference };
    } else {
      await this.prisma.paymentTransaction.update({ where: { id: payment.id }, data: { status: "PENDING", rawStatus: status as Prisma.InputJsonValue } });
    }
    return { orderNotificationType: "IPNCHANGE", orderTrackingId: trackingId, orderMerchantReference: merchantReference, status: 200, paymentStatus: "PENDING", bookingReference: payment.booking.bookingReference };
  }

  async getTransactionStatus(trackingId: string) {
    const token = await this.getToken();
    const response = await fetch(this.baseUrl() + "/api/Transactions/GetTransactionStatus?orderTrackingId=" + encodeURIComponent(trackingId), {
      headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    });
    if (!response.ok) throw new ServiceUnavailableException("Unable to verify the Pesapal transaction status.");
    return response.json();
  }
}