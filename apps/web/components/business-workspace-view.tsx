"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft, Bell, Building2, CalendarClock, Check, CircleDollarSign, Clock3, MapPin,
  Plus, RefreshCw, Save, Settings2, ShieldCheck, Users, Warehouse,
} from "lucide-react";
import { BrandMark } from "./brand-mark";
import { ThemeToggle } from "./theme-toggle";
import { authGet, authPost } from "../lib/auth-api";

type Profile = {
  displayName: string; legalName?: string | null; description?: string | null; category?: string | null;
  email?: string | null; phone?: string | null; website?: string | null; logoUrl?: string | null;
  coverImageUrl?: string | null; countryCode: string; defaultCurrency: string; timezone: string;
};
type Location = {
  id: string; name: string; slug: string; city?: string | null; addressLine1?: string | null;
  currency: string; isPrimary: boolean; isActive: boolean;
};
type Service = { id: string; name: string; durationMinutes: number; price: string; currency: string; locationId?: string | null; location?: { name: string } | null };
type Staff = { id: string; name: string; title?: string | null; email?: string | null; locationId?: string | null; location?: { name: string } | null };
type Resource = { id: string; name: string; type: string; capacity: number; locationId?: string | null; location?: { name: string } | null };
type Policy = {
  cancellationWindowHours: number; minimumAdvanceHours: number; maximumAdvanceDays: number;
  allowReschedule: boolean; requireApproval: boolean; depositRequired: boolean;
  depositPercentage: number; cancellationTerms?: string | null;
};
type Hour = { dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean };

const emptyProfile: Profile = {
  displayName: "", countryCode: "TZ", defaultCurrency: "TZS", timezone: "Africa/Dar_es_Salaam",
};
const defaultPolicy: Policy = {
  cancellationWindowHours: 24, minimumAdvanceHours: 1, maximumAdvanceDays: 90,
  allowReschedule: true, requireApproval: false, depositRequired: false,
  depositPercentage: 0, cancellationTerms: "",
};
const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export function BusinessWorkspaceView() {
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [locations, setLocations] = useState<Location[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [staff, setStaff] = useState<Staff[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [policy, setPolicy] = useState<Policy>(defaultPolicy);
  const [hours, setHours] = useState<Hour[]>(days.map((_, dayOfWeek) => ({
    dayOfWeek: (dayOfWeek + 1) % 7, opensAt: "09:00", closesAt: "17:00", isClosed: dayOfWeek === 6,
  })));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [locationFilter, setLocationFilter] = useState("all");
  const [branchForm, setBranchForm] = useState({ name: "", slug: "", city: "", addressLine1: "", currency: "TZS", isPrimary: false });
  const [serviceForm, setServiceForm] = useState({ name: "", durationMinutes: "30", price: "", currency: "TZS", locationId: "" });
  const [staffForm, setStaffForm] = useState({ name: "", title: "", email: "", locationId: "" });
  const [resourceForm, setResourceForm] = useState({ name: "", type: "ROOM", capacity: "1", locationId: "" });

  async function load() {
    setLoading(true);
    setError("");
    const requests = await Promise.allSettled([
      authGet<Profile | null>("business/profile"),
      authGet<Location[]>("business/locations"),
      authGet<Service[]>("business/services"),
      authGet<Staff[]>("business/staff"),
      authGet<Resource[]>("business/resources"),
      authGet<Policy | null>("business/policy"),
    ]);
    const firstError = requests.find((item) => item.status === "rejected");
    if (firstError?.status === "rejected") {
      const message = firstError.reason instanceof Error ? firstError.reason.message : "Unable to load business workspace.";
      setError(message);
    }
    if (requests[0].status === "fulfilled" && requests[0].value) {
      setProfile({ ...emptyProfile, ...requests[0].value });
    }
    if (requests[1].status === "fulfilled") setLocations(Array.isArray(requests[1].value) ? requests[1].value : []);
    if (requests[2].status === "fulfilled") setServices(Array.isArray(requests[2].value) ? requests[2].value : []);
    if (requests[3].status === "fulfilled") setStaff(Array.isArray(requests[3].value) ? requests[3].value : []);
    if (requests[4].status === "fulfilled") setResources(Array.isArray(requests[4].value) ? requests[4].value : []);
    if (requests[5].status === "fulfilled" && requests[5].value) setPolicy({ ...defaultPolicy, ...requests[5].value });
    setLoading(false);
  }

  useEffect(() => { void load(); }, []);

  const visibleServices = useMemo(() => locationFilter === "all"
    ? services
    : services.filter((item) => !item.locationId || item.locationId === locationFilter), [services, locationFilter]);
  const visibleStaff = useMemo(() => locationFilter === "all"
    ? staff
    : staff.filter((item) => !item.locationId || item.locationId === locationFilter), [staff, locationFilter]);
  const visibleResources = useMemo(() => locationFilter === "all"
    ? resources
    : resources.filter((item) => !item.locationId || item.locationId === locationFilter), [resources, locationFilter]);

  async function submit<T>(path: string, body: Record<string, unknown>, success: string, done?: (value: T) => void) {
    setSaving(true); setError(""); setNotice("");
    try {
      const result = await authPost<T>(path, body);
      done?.(result);
      setNotice(success);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to save. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  async function saveProfile(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit<Profile>("business/profile", profile as unknown as Record<string, unknown>, "Business profile saved.", setProfile);
  }

  async function createBranch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit<Location>("business/locations", branchForm, "Branch added.", (item) => {
      setLocations((previous) => [...previous, item]);
      setBranchForm({ name: "", slug: "", city: "", addressLine1: "", currency: "TZS", isPrimary: false });
    });
  }

  async function createService(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit<Service>("business/services", {
      ...serviceForm, durationMinutes: Number(serviceForm.durationMinutes),
      locationId: serviceForm.locationId || undefined,
    }, "Service created.", (item) => {
      setServices((previous) => [...previous, item]);
      setServiceForm({ name: "", durationMinutes: "30", price: "", currency: profile.defaultCurrency || "TZS", locationId: "" });
    });
  }

  async function createStaff(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit<Staff>("business/staff", { ...staffForm, locationId: staffForm.locationId || undefined }, "Team member added.", (item) => {
      setStaff((previous) => [...previous, item]);
      setStaffForm({ name: "", title: "", email: "", locationId: "" });
    });
  }

  async function createResource(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submit<Resource>("business/resources", {
      ...resourceForm, capacity: Number(resourceForm.capacity), locationId: resourceForm.locationId || undefined,
    }, "Resource added.", (item) => {
      setResources((previous) => [...previous, item]);
      setResourceForm({ name: "", type: "ROOM", capacity: "1", locationId: "" });
    });
  }

  async function loadHours(locationId: string) {
    setError("");
    try {
      const rows = await authGet<Hour[]>("business/working-hours/" + locationId);
      if (Array.isArray(rows) && rows.length === 7) setHours(rows);
      else setHours(days.map((_, index) => ({
        dayOfWeek: (index + 1) % 7, opensAt: "09:00", closesAt: "17:00", isClosed: index === 6,
      })));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load opening hours.");
    }
  }

  async function saveHours(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locationFilter === "all") {
      setError("Choose a branch before saving opening hours.");
      return;
    }
    await submit<Hour[]>("business/working-hours", {
      locationId: locationFilter, hours,
    }, "Opening hours saved.");
  }

  const tabs = [
    ["overview", "Overview", Building2],
    ["profile", "Business profile", ShieldCheck],
    ["branches", "Branches", MapPin],
    ["services", "Services", CircleDollarSign],
    ["team", "Team", Users],
    ["resources", "Resources", Warehouse],
    ["hours", "Opening hours", Clock3],
    ["policies", "Policies", Settings2],
  ] as const;

  return (
    <main className="min-h-screen bg-canvas px-4 py-5 text-text-primary sm:px-6">
      <header className="mx-auto flex max-w-7xl items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => router.push("/workspace")} aria-label="Back to workspaces" className="grid h-9 w-9 place-items-center rounded-xl border border-border"><ArrowLeft size={16} /></button>
          <BrandMark />
          <span className="hidden rounded-full bg-brand-ocean/10 px-3 py-1 text-[10px] font-bold text-brand-ocean sm:inline">BUSINESS WORKSPACE</span>
        </div>
        <div className="flex items-center gap-2"><Link href="/workspace/business/notifications" className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-xs font-bold"><Bell size={14}/>Notifications</Link><Link href="/workspace/business/availability" className="inline-flex h-9 items-center rounded-xl border border-border px-3 text-xs font-bold">Availability</Link><Link href="/workspace/business/bookings" className="inline-flex h-9 items-center gap-2 rounded-xl bg-brand-ocean px-3 text-xs font-bold text-white"><CalendarClock size={15}/>Bookings</Link><ThemeToggle /><button onClick={() => void load()} className="grid h-9 w-9 place-items-center rounded-xl border border-border" aria-label="Refresh"><RefreshCw size={15} /></button></div>
      </header>

      <section className="mx-auto max-w-7xl pt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-ocean">Manage your business</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">{profile.displayName || "Business workspace"}</h1>
            <p className="mt-1 text-sm text-text-secondary">Profile, branches, services, team, resources and booking rules.</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-text-secondary">Branch
            <select value={locationFilter} onChange={(event) => { setLocationFilter(event.target.value); if (event.target.value !== "all") void loadHours(event.target.value); }} className="h-10 min-w-40 rounded-xl border border-border bg-surface px-3 text-xs text-text-primary">
              <option value="all">All branches</option>
              {locations.map((location) => <option key={location.id} value={location.id}>{location.name}</option>)}
            </select>
          </label>
        </div>

        <nav className="mt-7 flex gap-2 overflow-x-auto border-b border-border pb-3">
          {tabs.map(([id, label, Icon]) => <button key={id} onClick={() => setTab(id)} className={"inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold " + (tab === id ? "bg-brand-ocean text-white" : "text-text-secondary hover:bg-surface-secondary")}>
            <Icon size={15} />{label}
          </button>)}
        </nav>

        {error ? <p role="alert" className="mt-4 rounded-xl border border-red-300/70 bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
        {notice ? <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-brand-ocean/10 px-4 py-3 text-xs font-semibold text-brand-ocean"><Check size={15} />{notice}</p> : null}
        {loading ? <div className="py-16 text-center text-sm text-text-secondary">Loading business workspace…</div> : (
          <div className="mt-6">
            {tab === "overview" ? (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[["Branches", locations.length, MapPin], ["Services", visibleServices.length, CircleDollarSign], ["Team members", visibleStaff.length, Users], ["Resources", visibleResources.length, Warehouse]].map(([label, value, Icon]) => {
                  const Glyph = Icon as typeof Building2;
                  return <article key={String(label)} className="rounded-2xl border border-border bg-surface p-5"><div className="flex items-center justify-between text-text-secondary"><span className="text-xs font-semibold">{String(label)}</span><Glyph size={18} /></div><p className="mt-4 text-3xl font-extrabold">{String(value)}</p></article>;
                })}
                <article className="rounded-2xl border border-border bg-surface p-5 sm:col-span-2 xl:col-span-4">
                  <h2 className="text-sm font-extrabold">Workspace setup</h2>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {[
                      ["Business profile", Boolean(profile.displayName)],
                      ["At least one branch", locations.length > 0],
                      ["At least one service", services.length > 0],
                      ["Team added", staff.length > 0],
                    ].map(([label, complete]) => <div key={String(label)} className="flex items-center gap-2 text-xs"><span className={"grid h-6 w-6 place-items-center rounded-full " + (complete ? "bg-brand-ocean text-white" : "bg-surface-secondary text-text-secondary")}>{complete ? <Check size={13} /> : <Clock3 size={13} />}</span>{String(label)}</div>)}
                  </div>
                </article>
              </div>
            ) : null}

            {tab === "profile" ? <form onSubmit={saveProfile} className="grid max-w-3xl gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2">
              <h2 className="text-base font-extrabold sm:col-span-2">Business identity</h2>
              {([
                ["displayName", "Public business name", true],
                ["legalName", "Legal name", false],
                ["category", "Category", false],
                ["email", "Business email", false],
                ["phone", "Phone", false],
                ["website", "Website", false],
                ["countryCode", "Country code", true],
                ["defaultCurrency", "Default currency", true],
                ["timezone", "Timezone", true],
                ["logoUrl", "Logo image URL", false],
                ["coverImageUrl", "Cover image URL", false],
              ] as const).map(([key, label, required]) => <label key={key} className="space-y-1 text-xs font-bold">{label}
                <input required={required} value={String(profile[key] ?? "")} onChange={(event) => setProfile((value) => ({ ...value, [key]: event.target.value }))} className="h-10 w-full rounded-lg border border-border bg-canvas px-3 text-sm font-normal" />
              </label>)}
              <label className="space-y-1 text-xs font-bold sm:col-span-2">Description<textarea value={profile.description ?? ""} onChange={(event) => setProfile((value) => ({ ...value, description: event.target.value }))} rows={4} className="w-full rounded-lg border border-border bg-canvas p-3 text-sm font-normal" /></label>
              <label className="space-y-1 text-xs font-bold sm:col-span-2">Upload a logo (JPEG, PNG or WebP · max 5 MB)
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={async (event) => {
                  const input = event.currentTarget;
                  const file = input.files?.[0];
                  if (!file) return;
                  setSaving(true); setError(""); setNotice("");
                  try {
                    const signed = await authPost<{ uploadUrl: string; objectKey: string; headers: Record<string, string> }>("business/uploads/presign", {
                      contentType: file.type, sizeBytes: file.size, purpose: "logo",
                    });
                    const uploaded = await fetch(signed.uploadUrl, { method: "PUT", headers: signed.headers, body: file });
                    if (!uploaded.ok) throw new Error("R2 upload failed. Check the bucket CORS policy for this app origin.");
                    const verified = await authPost<{ publicUrl: string }>("business/uploads/confirm", { objectKey: signed.objectKey });
                    setProfile((value) => ({ ...value, logoUrl: verified.publicUrl }));
                    setNotice("Logo uploaded and verified. Save the profile to publish it.");
                  } catch (cause) {
                    setError(cause instanceof Error ? cause.message : "Unable to upload the logo.");
                  } finally {
                    setSaving(false);
                    input.value = "";
                  }
                }} className="block w-full rounded-lg border border-border bg-canvas p-3 text-xs font-normal" />
              </label>
              <button disabled={saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white sm:col-span-2"><Save size={15} />{saving ? "Saving…" : "Save profile"}</button>
            </form> : null}

            {tab === "branches" ? <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-3">{locations.map((location) => <article key={location.id} className="rounded-2xl border border-border bg-surface p-4">
                <div className="flex items-start justify-between"><div><h3 className="text-sm font-extrabold">{location.name}</h3><p className="mt-1 text-xs text-text-secondary">{[location.addressLine1, location.city].filter(Boolean).join(" · ") || location.slug}</p></div>{location.isPrimary ? <span className="rounded-full bg-brand-ocean/10 px-2 py-1 text-[10px] font-bold text-brand-ocean">Primary</span> : null}</div>
                <p className="mt-3 text-xs font-semibold text-text-secondary">{location.currency} · {location.isActive ? "Active" : "Inactive"}</p>
              </article>)}
              {!locations.length ? <p className="rounded-xl border border-dashed border-border p-6 text-sm text-text-secondary">Add your first branch to get started.</p> : null}</div>
              <form onSubmit={createBranch} className="grid content-start gap-3 rounded-2xl border border-border bg-surface p-5">
                <h2 className="text-sm font-extrabold">Add a branch</h2>
                <input required placeholder="Branch name" value={branchForm.name} onChange={(event) => setBranchForm((item) => ({ ...item, name: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <input required placeholder="booking-url-slug" value={branchForm.slug} onChange={(event) => setBranchForm((item) => ({ ...item, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <input placeholder="City" value={branchForm.city} onChange={(event) => setBranchForm((item) => ({ ...item, city: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <input placeholder="Street address" value={branchForm.addressLine1} onChange={(event) => setBranchForm((item) => ({ ...item, addressLine1: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <select value={branchForm.currency} onChange={(event) => setBranchForm((item) => ({ ...item, currency: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option>TZS</option><option>USD</option><option>KES</option><option>UGX</option><option>EUR</option></select>
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={branchForm.isPrimary} onChange={(event) => setBranchForm((item) => ({ ...item, isPrimary: event.target.checked }))} /> Set as primary branch</label>
                <button disabled={saving} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white"><Plus size={15} /> Add branch</button>
              </form>
            </div> : null}

            {tab === "services" ? <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-3">{visibleServices.map((service) => <article key={service.id} className="rounded-2xl border border-border bg-surface p-4"><div className="flex items-start justify-between gap-3"><div><h3 className="text-sm font-extrabold">{service.name}</h3><p className="mt-1 text-xs text-text-secondary">{service.durationMinutes} min · {service.location?.name || "All branches"}</p></div><strong className="text-sm">{service.currency} {Number(service.price).toLocaleString()}</strong></div></article>)}</div>
              <form onSubmit={createService} className="grid content-start gap-3 rounded-2xl border border-border bg-surface p-5">
                <h2 className="text-sm font-extrabold">Add a service</h2>
                <input required placeholder="Service name" value={serviceForm.name} onChange={(event) => setServiceForm((item) => ({ ...item, name: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <div className="grid grid-cols-2 gap-2"><input required type="number" min="5" max="1440" value={serviceForm.durationMinutes} onChange={(event) => setServiceForm((item) => ({ ...item, durationMinutes: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" placeholder="Minutes" /><input required type="number" min="0" step="0.01" value={serviceForm.price} onChange={(event) => setServiceForm((item) => ({ ...item, price: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" placeholder="Price" /></div>
                <select value={serviceForm.currency} onChange={(event) => setServiceForm((item) => ({ ...item, currency: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option>TZS</option><option>USD</option><option>KES</option><option>UGX</option><option>EUR</option></select>
                <select value={serviceForm.locationId} onChange={(event) => setServiceForm((item) => ({ ...item, locationId: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option value="">Available at all branches</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <button disabled={saving} className="min-h-10 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white">Add service</button>
              </form>
            </div> : null}

            {tab === "team" ? <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-3">{visibleStaff.map((person) => <article key={person.id} className="rounded-2xl border border-border bg-surface p-4"><h3 className="text-sm font-extrabold">{person.name}</h3><p className="mt-1 text-xs text-text-secondary">{person.title || "Team member"} · {person.location?.name || "All branches"}</p><p className="mt-1 text-xs text-text-secondary">{person.email || "No email added"}</p></article>)}</div>
              <form onSubmit={createStaff} className="grid content-start gap-3 rounded-2xl border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Add a team member</h2>
                <input required placeholder="Full name" value={staffForm.name} onChange={(event) => setStaffForm((item) => ({ ...item, name: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <input placeholder="Role / title" value={staffForm.title} onChange={(event) => setStaffForm((item) => ({ ...item, title: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <input type="email" placeholder="Email" value={staffForm.email} onChange={(event) => setStaffForm((item) => ({ ...item, email: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <select value={staffForm.locationId} onChange={(event) => setStaffForm((item) => ({ ...item, locationId: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option value="">All branches</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <button disabled={saving} className="min-h-10 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white">Add team member</button>
              </form>
            </div> : null}

            {tab === "resources" ? <div className="grid gap-5 lg:grid-cols-[1fr_1fr]">
              <div className="space-y-3">{visibleResources.map((resource) => <article key={resource.id} className="rounded-2xl border border-border bg-surface p-4"><h3 className="text-sm font-extrabold">{resource.name}</h3><p className="mt-1 text-xs text-text-secondary">{resource.type} · Capacity {resource.capacity}</p></article>)}</div>
              <form onSubmit={createResource} className="grid content-start gap-3 rounded-2xl border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Add a resource</h2>
                <input required placeholder="Resource name" value={resourceForm.name} onChange={(event) => setResourceForm((item) => ({ ...item, name: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <select value={resourceForm.type} onChange={(event) => setResourceForm((item) => ({ ...item, type: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option value="ROOM">Room</option><option value="VEHICLE">Vehicle</option><option value="EQUIPMENT">Equipment</option><option value="TABLE">Table</option><option value="GENERAL">Other</option></select>
                <input type="number" min="1" max="500" value={resourceForm.capacity} onChange={(event) => setResourceForm((item) => ({ ...item, capacity: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm" />
                <select value={resourceForm.locationId} onChange={(event) => setResourceForm((item) => ({ ...item, locationId: event.target.value }))} className="h-10 rounded-lg border border-border bg-canvas px-3 text-sm"><option value="">All branches</option>{locations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
                <button disabled={saving} className="min-h-10 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white">Add resource</button>
              </form>
            </div> : null}

            {tab === "hours" ? <form onSubmit={saveHours} className="max-w-3xl rounded-2xl border border-border bg-surface p-5">
              <div className="mb-4 flex items-center justify-between gap-3"><h2 className="text-sm font-extrabold">Weekly opening hours</h2><span className="text-xs text-text-secondary">{locations.find((item) => item.id === locationFilter)?.name || "Select one branch"}</span></div>
              <div className="space-y-2">{hours.map((hour) => <div key={hour.dayOfWeek} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2 border-b border-border py-2">
                <span className="text-xs font-semibold">{days[(hour.dayOfWeek + 6) % 7]}</span>
                <input type="time" disabled={hour.isClosed} value={hour.opensAt} onChange={(event) => setHours((prev) => prev.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, opensAt: event.target.value } : item))} className="h-9 rounded-lg border border-border bg-canvas px-2 text-xs" />
                <input type="time" disabled={hour.isClosed} value={hour.closesAt} onChange={(event) => setHours((prev) => prev.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, closesAt: event.target.value } : item))} className="h-9 rounded-lg border border-border bg-canvas px-2 text-xs" />
                <label className="flex items-center gap-1 text-[10px] text-text-secondary"><input type="checkbox" checked={hour.isClosed} onChange={(event) => setHours((prev) => prev.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, isClosed: event.target.checked } : item))} /> Closed</label>
              </div>)}</div>
              <button disabled={saving || locationFilter === "all"} className="mt-5 inline-flex min-h-10 items-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white disabled:opacity-40"><CalendarClock size={15} /> Save opening hours</button>
            </form> : null}

            {tab === "policies" ? <form onSubmit={(event) => { event.preventDefault(); if (policy.depositRequired && (!Number.isInteger(policy.depositPercentage) || policy.depositPercentage < 1 || policy.depositPercentage > 100)) { setNotice(""); setError("Set the deposit percentage between 1 and 100 before enabling deposits."); return; } void submit<Policy>("business/policy", { cancellationWindowHours: Number(policy.cancellationWindowHours), minimumAdvanceHours: Number(policy.minimumAdvanceHours), maximumAdvanceDays: Number(policy.maximumAdvanceDays), allowReschedule: Boolean(policy.allowReschedule), requireApproval: Boolean(policy.requireApproval), depositRequired: Boolean(policy.depositRequired), depositPercentage: Number(policy.depositPercentage), cancellationTerms: policy.cancellationTerms ?? "" }, "Booking policies saved.", setPolicy); }} className="grid max-w-3xl gap-4 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-2">
              <h2 className="text-base font-extrabold sm:col-span-2">Booking and cancellation rules</h2>
              {([
                ["cancellationWindowHours", "Cancellation notice (hours)"],
                ["minimumAdvanceHours", "Minimum advance (hours)"],
                ["maximumAdvanceDays", "Maximum advance booking (days)"],
                ["depositPercentage", "Deposit percentage"],
              ] as const).map(([key, label]) => <label key={key} className="space-y-1 text-xs font-bold">{label}<input type="number" value={policy[key]} min={0} max={key === "depositPercentage" ? 100 : undefined} step={1} onChange={(event) => setPolicy((item) => ({ ...item, [key]: Number(event.target.value) }))} className="h-10 w-full rounded-lg border border-border bg-canvas px-3 text-sm font-normal" /></label>)}
              {([
                ["allowReschedule", "Allow rescheduling"],
                ["requireApproval", "Require booking approval"],
                ["depositRequired", "Require deposit"],
              ] as const).map(([key, label]) => <label key={key} className="flex items-center gap-2 text-xs font-semibold"><input type="checkbox" checked={policy[key]} onChange={(event) => setPolicy((item) => ({ ...item, [key]: event.target.checked }))} />{label}</label>)}
              <label className="space-y-1 text-xs font-bold sm:col-span-2">Cancellation terms<textarea rows={4} value={policy.cancellationTerms ?? ""} onChange={(event) => setPolicy((item) => ({ ...item, cancellationTerms: event.target.value }))} className="w-full rounded-lg border border-border bg-canvas p-3 text-sm font-normal" /></label>
              <button disabled={saving} className="min-h-11 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white sm:col-span-2"><Save size={15} className="mr-2 inline" />Save booking policies</button>
            </form> : null}
          </div>
        )}
      </section>
    </main>
  );
}
