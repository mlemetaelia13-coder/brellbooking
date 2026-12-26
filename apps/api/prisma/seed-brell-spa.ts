import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  const organization = await prisma.organization.findUnique({ where: { slug: "brell-spa" } });
  if (!organization) throw new Error("Brell Spa organization (slug: brell-spa) was not found.");
  const profile = await prisma.businessProfile.findUnique({ where: { organizationId: organization.id } });
  if (!profile) throw new Error("Brell Spa business profile was not found.");
  await prisma.businessProfile.update({ where: { organizationId: organization.id }, data: { isPublished: true } });

  const location = await prisma.businessLocation.findFirst({ where: { organizationId: organization.id, isActive: true }, orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }] });
  if (!location) throw new Error("Brell Spa needs an active branch before seeding availability.");

  const hoursCount = await prisma.workingHours.count({ where: { organizationId: organization.id, locationId: location.id, staffProfileId: null } });
  if (hoursCount === 0) {
    await prisma.workingHours.createMany({ data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      organizationId: organization.id, locationId: location.id, dayOfWeek,
      opensAt: "08:30", closesAt: "20:00", isClosed: dayOfWeek === 0,
    })) });
  }
  const breakCount = await prisma.breakPeriod.count({ where: { organizationId: organization.id, locationId: location.id } });
  if (breakCount === 0) {
    await prisma.breakPeriod.createMany({ data: [1,2,3,4,5,6].map((dayOfWeek) => ({
      organizationId: organization.id, locationId: location.id, dayOfWeek,
      startTime: "13:00", endTime: "14:00", label: "Lunch Break",
    })) });
  }

  const staffData = [{ name: "Neema M.", title: "Senior Therapist" }, { name: "Amina L.", title: "Therapist" }];
  for (const member of staffData) {
    const count = await prisma.staffProfile.count({ where: { organizationId: organization.id, isActive: true } });
    if (count >= 2) break;
    if (!(await prisma.staffProfile.findFirst({ where: { organizationId: organization.id, name: member.name } }))) {
      await prisma.staffProfile.create({ data: { organizationId: organization.id, locationId: location.id, ...member } });
    }
  }

  const services = [
    { name: "Aromatherapy Deep Tissue Massage", category: "Massage", durationMinutes: 60, price: "85000", usdPrice: "33" },
    { name: "Hydrating Botanical Facial", category: "Facial", durationMinutes: 45, price: "85000", usdPrice: "25" },
    { name: "Hot Stone Therapy", category: "Massage", durationMinutes: 75, price: "100000", usdPrice: "30" },
  ];
  for (const service of services) {
    const exists = await prisma.serviceItem.findFirst({ where: { organizationId: organization.id, name: service.name } });
    if (!exists) await prisma.serviceItem.create({ data: {
      organizationId: organization.id, locationId: location.id, ...service, currency: "TZS",
      bufferMinutes: 15, bufferAfterMinutes: 15, bufferBeforeMinutes: 0, minLeadTimeMinutes: 60, maxAdvanceDays: 60,
    } });
  }
  console.log("Brell Spa seed finished; existing profile, branch, catalogue and staff rows were preserved.");
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });