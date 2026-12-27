"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Building2, ChevronDown, CircleUserRound, Layers3, LogOut, Plus, ShieldCheck } from "lucide-react";
import { BrandMark } from "../brand-mark";
import { ThemeToggle } from "../theme-toggle";
import { authGet, authPost } from "../../lib/auth-api";

type Workspace = {
  organization: { id: string; name: string; slug: string; type: "BUSINESS" | "AGENCY" };
  role?: string;
  accessMode: "DIRECT" | "AGENCY";
  delegatedPermissions?: string[];
  agencyOrganization?: { id: string; name: string };
};
type WorkspaceList = { personal: { id: string; name: string }; organizations: Workspace[]; agencyManagedClients: Workspace[] };

export function WorkspaceView() {
  const router = useRouter();
  const [data, setData] = useState<WorkspaceList | null>(null);
  const [selected, setSelected] = useState("personal");
  const [expanded, setExpanded] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [type, setType] = useState<"BUSINESS" | "AGENCY">("BUSINESS");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const result = await authGet<WorkspaceList>("organizations/mine");
      setData(result);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Unable to load your workspaces.";
      if (/authentication is required|session is no longer active|unauthorized/i.test(message)) {
        router.replace("/login");
        return;
      }
      setError(message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  async function activate(id: string | null) {
    setError("");
    try {
      await authPost("organizations/active", { organizationId: id });
      setSelected(id || "personal");
      setExpanded(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to switch workspace.");
    }
  }

  async function createWorkspace(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    try {
      const created = await authPost<{ id: string }>("organizations", { name, slug, type });
      await load();
      await activate(created.id);
      setShowCreate(false);
      setName("");
      setSlug("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create workspace.");
    }
  }

  async function signOut() {
    try { await authPost("auth/logout", {}); } catch { /* local navigation still ends this browser session */ }
    router.replace("/login");
  }

  const all = [...(data?.organizations || []), ...(data?.agencyManagedClients || [])];
  const active = all.find((item) => item.organization.id === selected);

  return (
    <main className="min-h-screen bg-canvas px-4 py-6 text-text-primary sm:px-6">
      <header className="mx-auto flex max-w-6xl items-center justify-between">
        <BrandMark />
        <div className="flex items-center gap-3"><ThemeToggle /><button onClick={signOut} className="inline-flex h-10 items-center gap-2 rounded-xl border border-border px-3 text-xs font-semibold text-text-secondary hover:text-text-primary"><LogOut size={15} /> Sign out</button></div>
      </header>
      <section className="mx-auto max-w-3xl pt-14">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-ocean">Workspace switcher</p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Where would you like to work?</h1>
        <p className="mt-2 text-sm text-text-secondary">Switch between your personal customer space, businesses and agency-managed clients.</p>

        <div className="bb-glass mt-7 overflow-hidden rounded-2xl">
          <button type="button" onClick={() => setExpanded((value) => !value)} className="flex min-h-[74px] w-full items-center gap-3 px-5 text-left">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-ocean/10 text-brand-ocean"><Layers3 size={20} /></span>
            <span className="min-w-0 flex-1"><span className="block text-sm font-bold">{selected === "personal" ? "Personal" : active?.organization.name || "Selected workspace"}</span><span className="mt-1 block text-xs text-text-secondary">{selected === "personal" ? "Customer account" : active?.accessMode === "AGENCY" ? "Agency-managed client" : active?.role || "Workspace"}</span></span>
            <ChevronDown size={18} className={`text-muted transition ${expanded ? "rotate-180" : ""}`} />
          </button>
          {expanded ? (
            <div className="border-t border-border p-3">
              <button type="button" onClick={() => void activate(null)} className={`flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ${selected === "personal" ? "bg-brand-ocean/10" : "hover:bg-surface-secondary"}`}>
                <CircleUserRound size={19} className="text-brand-ocean" /><span className="flex-1"><strong className="block text-sm">Personal</strong><span className="text-xs text-text-secondary">Customer bookings and saved places</span></span>
                {selected === "personal" ? <ShieldCheck size={17} className="text-brand-ocean" /> : null}
              </button>
              {all.map((item) => (
                <button key={item.organization.id} type="button" onClick={() => void activate(item.organization.id)} className={`mt-1 flex min-h-14 w-full items-center gap-3 rounded-xl px-3 text-left ${selected === item.organization.id ? "bg-brand-ocean/10" : "hover:bg-surface-secondary"}`}>
                  <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-surface-secondary text-brand-ocean"><Building2 size={18} /></span>
                  <span className="min-w-0 flex-1"><strong className="block truncate text-sm">{item.organization.name}</strong><span className="text-xs text-text-secondary">{item.organization.type} · {item.accessMode === "AGENCY" ? `Managed by ${item.agencyOrganization?.name || "agency"}` : item.role}</span></span>
                  {selected === item.organization.id ? <ShieldCheck size={17} className="text-brand-ocean" /> : null}
                </button>
              ))}
              {!loading && all.length === 0 ? <p className="px-3 py-4 text-xs text-text-secondary">No business or agency workspaces yet.</p> : null}
            </div>
          ) : null}
        </div>

        {selected === "personal" ? (
          <button type="button" onClick={() => router.push("/workspace/bookings")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white">
            <CircleUserRound size={16} /> View my bookings
          </button>
        ) : null}
        {active?.organization.type === "BUSINESS" ? (
          <button type="button" onClick={() => router.push("/workspace/business")} className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white">
            <Building2 size={16} /> Manage business
          </button>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="button" onClick={() => setShowCreate((value) => !value)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-brand-ocean px-4 text-sm font-bold text-white"><Plus size={16} /> Create workspace</button>
          <button type="button" onClick={() => void load()} className="min-h-11 rounded-xl border border-border px-4 text-sm font-semibold text-text-secondary hover:text-text-primary">Refresh list</button>
        </div>
        {showCreate ? (
          <form onSubmit={createWorkspace} className="bb-glass mt-4 grid gap-3 rounded-2xl p-5 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-bold">Workspace name<input required value={name} onChange={(event) => setName(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm font-normal outline-none" placeholder="Serengeti Horizon" /></label>
            <label className="space-y-1 text-xs font-bold">Booking URL slug<input required pattern="[a-z0-9][a-z0-9-]{2,79}" value={slug} onChange={(event) => setSlug(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""))} className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm font-normal outline-none" placeholder="serengeti-horizon" /></label>
            <label className="space-y-1 text-xs font-bold sm:col-span-2">Workspace type<select value={type} onChange={(event) => setType(event.target.value as "BUSINESS" | "AGENCY")} className="h-10 w-full rounded-lg border border-border bg-surface px-3 text-sm font-normal"><option value="BUSINESS">Business</option><option value="AGENCY">Agency</option></select></label>
            <button className="min-h-10 rounded-lg bg-brand-ocean px-4 text-sm font-bold text-white sm:col-span-2">Create and switch</button>
          </form>
        ) : null}
        {loading ? <p className="mt-5 text-xs text-text-secondary">Loading your workspaces…</p> : null}
        {error ? <p role="alert" className="mt-5 rounded-xl border border-red-300/70 bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
      </section>
    </main>
  );
}
