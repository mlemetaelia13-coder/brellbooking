import { describe, expect, test } from "@jest/globals";

const apiBase = process.env.BRELLBOOK_E2E_URL?.replace(/\/$/, "");
const enabled = Boolean(apiBase);

describe("Brell Spa Preview booking concurrency", () => {
  (enabled ? test : test.skip)("allows one of 20 simultaneous holds for the same therapist and slot", async () => {
    const base = apiBase!.endsWith("/api") ? apiBase! : apiBase! + "/api";
    const businessResponse = await fetch(base + "/public/businesses/brell-spa");
    expect(businessResponse.status).toBe(200);
    const business = await businessResponse.json() as {
      locations: { id: string }[];
      services: { id: string }[];
      staff: { id: string }[];
    };
    expect(business.locations.length).toBeGreaterThan(0);
    expect(business.services.length).toBeGreaterThan(0);
    expect(business.staff.length).toBeGreaterThan(0);

    const locationId = business.locations[0].id;
    const serviceItemId = business.services[0].id;
    const staffProfileId = business.staff[0].id;

    let selected: { date: string; startAt: string } | undefined;
    for (let offset = 1; offset <= 14 && !selected; offset += 1) {
      const date = new Date(Date.now() + offset * 86_400_000);
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Dar_es_Salaam",
        year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(date);
      const get = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
      const day = get("year") + "-" + get("month") + "-" + get("day");
      const query = new URLSearchParams({ locationId, serviceItemId, staffProfileId, date: day });
      const response = await fetch(base + "/public/businesses/brell-spa/availability?" + query.toString());
      if (!response.ok) continue;
      const data = await response.json() as { slots: { startAt: string }[] };
      if (data.slots.length) selected = { date: day, startAt: data.slots[0].startAt };
    }
    expect(selected).toBeDefined();

    const attempts = await Promise.all(Array.from({ length: 20 }, () =>
      fetch(base + "/public/businesses/brell-spa/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locationId, serviceItemId, staffProfileId, startAt: selected!.startAt }),
      }),
    ));
    const success = attempts.filter((response) => response.status === 201);
    const conflicts = attempts.filter((response) => response.status === 409);
    expect(success).toHaveLength(1);
    expect(conflicts).toHaveLength(19);
  });
});