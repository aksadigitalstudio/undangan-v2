import "server-only";
import { isAksaAdmin } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export class ConciergeError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
export async function conciergeActor() {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) throw new ConciergeError("Silakan masuk terlebih dahulu.", 401);
  const db = createAdminClient();
  const owner = isAksaAdmin(user.email);
  if (owner) return { user, db, owner: true, staff: true };
  const { data: member, error } = await db.from("concierge_members").select("user_id").eq("user_id", user.id).eq("active", true).maybeSingle();
  if (error) throw new ConciergeError("RSVP Concierge belum siap. Terapkan migrasi 20261209_rsvp_concierge.sql dan konfigurasi server.", 503);
  return { user, db, owner: false, staff: Boolean(member) };
}
export type ConciergeActor = Awaited<ReturnType<typeof conciergeActor>>;
export function requireConciergeOwner(actor: ConciergeActor) {
  if (!actor.owner) throw new ConciergeError("Hanya Owner AKSA yang dapat mengelola akses admin.", 403);
}
export async function scopedConciergeEvent(actor: ConciergeActor, id: number, client = false) {
  const { data: event, error } = await actor.db.from("invitations")
    .select("id,user_id,slug,groom_name,bride_name,wedding_date,status,sections").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!event) throw new ConciergeError("Acara tidak ditemukan.", 404);
  if (client) {
    if (event.user_id !== actor.user.id) throw new ConciergeError("Anda bukan pemilik acara ini.", 403);
  } else if (!actor.owner) {
    if (!actor.staff) throw new ConciergeError("Akses admin diperlukan.", 403);
    const { data: assignment, error: assignmentError } = await actor.db.from("concierge_assignments")
      .select("user_id").eq("invitation_id", id).eq("user_id", actor.user.id).eq("active", true).maybeSingle();
    if (assignmentError) throw assignmentError;
    if (!assignment) throw new ConciergeError("Acara ini belum ditugaskan kepada Anda.", 403);
  }
  return event;
}
export async function conciergeService(actor: ConciergeActor, id: number, requireActive = false) {
  const { data: service, error } = await actor.db.from("concierge_services").select("*").eq("invitation_id", id).maybeSingle();
  if (error) throw error;
  if (requireActive && (!service?.enabled || !service.consent_at || service.ends_at && new Date(service.ends_at).getTime() <= Date.now())) throw new ConciergeError("Persetujuan client dan layanan yang masih aktif diperlukan.", 409);
  return service;
}
export async function allConciergeGuests(actor: ConciergeActor, id: number) {
  const guests = [];
  for (let offset = 0; offset < 100000; offset += 1000) {
    const { data, error } = await actor.db.from("guests").select("id,guest_name,phone,max_guest,rsvp_status,confirmed_guest,share_code,concierge_opt_in_at,concierge_opt_in_note,concierge_do_not_contact")
      .eq("invitation_id", id).order("id").range(offset, offset + 999);
    if (error) throw error;
    guests.push(...(data ?? []));
    if (!data || data.length < 1000) return guests;
  }
  throw new ConciergeError("Daftar terlalu besar untuk workspace ini.", 413);
}
export async function conciergeAudit(actor: ConciergeActor, id: number | null, action: string, details: Record<string, unknown> = {}) {
  const { error } = await actor.db.from("concierge_audit").insert({ invitation_id: id, actor_id: actor.user.id, action, details });
  if (error) throw error;
}
export function validateConciergeRequest(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) throw new ConciergeError("Origin permintaan tidak valid.", 403);
}
export function positiveId(value: unknown) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ConciergeError("ID tidak valid.");
  return id;
}

export function whatsappConfiguration() {
  const templates = {
    formal: process.env.AKSA_WA_TEMPLATE_FORMAL,
    warm: process.env.AKSA_WA_TEMPLATE_WARM,
    reminder: process.env.AKSA_WA_TEMPLATE_REMINDER,
  };
  const ready = Boolean(process.env.AKSA_WA_ENABLE_SEND === "true" && process.env.AKSA_WA_ACCESS_TOKEN && process.env.AKSA_WA_PHONE_NUMBER_ID &&
    /^v\d+\.\d+$/.test(process.env.AKSA_WA_API_VERSION ?? "") &&
    process.env.AKSA_WA_APP_SECRET && process.env.AKSA_WA_VERIFY_TOKEN &&
    Object.values(templates).every(Boolean));
  return { ready, templates };
}
