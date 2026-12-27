-- Attach verified customer reviews to their completed bookings and reviewer accounts.
ALTER TABLE "customer_reviews"
  ADD COLUMN "booking_id" UUID,
  ADD COLUMN "customer_user_id" UUID;

ALTER TABLE "customer_reviews"
  ADD CONSTRAINT "customer_reviews_booking_id_fkey"
    FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD CONSTRAINT "customer_reviews_customer_user_id_fkey"
    FOREIGN KEY ("customer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "customer_reviews_booking_id_key" ON "customer_reviews"("booking_id");
CREATE INDEX "customer_reviews_customer_user_id_idx" ON "customer_reviews"("customer_user_id");
