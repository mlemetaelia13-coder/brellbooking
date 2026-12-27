import { describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";

const apiBase = process.env.BRELLBOOK_E2E_URL?.replace(/\/$/, "");
const enabled = Boolean(apiBase);

describe("Booking HTTP idempotency", () => {
  (enabled ? test : test.skip)("returns the original hold response for duplicate Idempotency-Key retries", async () => {
    const base = apiBase.endsWith("/api") ? apiBase : apiBase + "/api";
    const business = await (await fetch(base + "/public/businesses/brell-spa")).json();
    const locationId = business.locations[0].id;
    const serviceItemId = business.services[0].id;
    const staffProfileId = business.staff[0]?.id;
    let startAt = null;

    for (let offset = 1; offset <= 21 && !startAt; offset += 1) {
      const day = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" })
        .format(new Date(Date.now() + offset * 86_400_000));
      const params = new URLSearchParams({ locationId, serviceItemId, date: day });
      if (staffProfileId) params.set("staffProfileId", staffProfileId);
      const availability = await (await fetch(base + "/public/businesses/brell-spa/availability?" + params)).json();
      if (availability.slots?.length) startAt = availability.slots[0].startAt;
    }
    expect(startAt).not.toBeNull();
    const key = "idempotency-" + randomUUID();
    const body = JSON.stringify({ locationId, serviceItemId, ...(staffProfileId ? { staffProfileId } : {}), startAt });
    const send = () => fetch(base + "/public/businesses/brell-spa/bookings/hold", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body,
    });
    const [first, second] = await Promise.all([send(), send()]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(await first.json()).toEqual(await second.json());
  }, 60_000);
});
