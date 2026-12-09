import { NextResponse } from "next/server";
import { getDisplayName } from "@/lib/displayNames";
import { buildConciergeMessage, conciergeLink, eligibleForFollowUp, isConciergeTemplate, normalizeConciergePhone, type ConciergeGuest } from "@/lib/concierge";
import { allConciergeGuests, conciergeActor, conciergeAudit, ConciergeError, conciergeService, positiveId, requireConciergeOwner, scopedConciergeEvent, validateConciergeRequest, whatsappConfiguration } from "@/lib/conciergeServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function json(data: unknown, status = 200) { return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } }); }
function failure(error: unknown) {
  if (error instanceof ConciergeError) return json({ message: error.message }, error.status);
  console.error("Concierge operation failed", error);
  return json({ message: "Layanan belum dapat memproses permintaan. Periksa migrasi Concierge dan konfigurasi Supabase server." }, 503);
}
export async function GET(request: Request) {
  try {
    const actor = await conciergeActor();
    const url = new URL(request.url);
    const client = url.searchParams.get("view") === "client";
    if (!client && !actor.staff) throw new ConciergeError("Akses admin diperlukan.", 403);
    const eventId = url.searchParams.get("event");
    if (eventId) {
      const id = positiveId(eventId);
      const event = await scopedConciergeEvent(actor, id, client);
      const service = await conciergeService(actor, id);
      if (client) return json({ event, service });
      const canReadGuests = actor.owner || Boolean(service?.consent_at && service.enabled && (!service.ends_at || new Date(service.ends_at).getTime() > Date.now()));
      const guests = canReadGuests ? await allConciergeGuests(actor, id) : [];
      const { data: deliveries, error } = canReadGuests
        ? await actor.db.from("concierge_deliveries").select("*").eq("invitation_id", id).order("created_at", { ascending: false }).limit(1000)
        : { data: [], error: null };
      if (error) throw error;
      const { data: audit, error: auditError } = canReadGuests ? await actor.db.from("concierge_audit")
        .select("id,action,actor_id,details,created_at").eq("invitation_id", id).order("created_at", { ascending: false }).limit(100) : { data: [], error: null };
      if (auditError) throw auditError;
      const { data: inbox, error: inboxError } = canReadGuests ? await actor.db.from("concierge_inbox").select("*").eq("invitation_id", id).order("created_at", { ascending: false }).limit(100) : { data: [], error: null };
      if (inboxError) throw inboxError;
      const { data: unassigned, error: unassignedError } = actor.owner ? await actor.db.from("concierge_inbox").select("*").is("invitation_id", null).order("created_at", { ascending: false }).limit(100) : { data: [], error: null };
      if (unassignedError) throw unassignedError;
      return json({ event, service, guests, deliveries, audit, inbox, unassigned });
    }
    let query = actor.db.from("invitations").select("id,user_id,slug,groom_name,bride_name,wedding_date,status,sections").order("created_at", { ascending: false });
    if (client) query = query.eq("user_id", actor.user.id);
    else if (!actor.owner) {
      const { data: assignments, error } = await actor.db.from("concierge_assignments").select("invitation_id").eq("user_id", actor.user.id).eq("active", true);
      if (error) throw error;
      query = query.in("id", (assignments ?? []).map(a => a.invitation_id));
    }
    const { data: events, error } = await query.limit(1000);
    if (error) throw error;
    const ids = (events ?? []).map(e => e.id);
    const { data: services, error: serviceError } = ids.length
      ? await actor.db.from("concierge_services").select("*").in("invitation_id", ids)
      : { data: [], error: null };
    if (serviceError) throw serviceError;
    let members = [], assignments = [];
    if (actor.owner && !client) {
      const m = await actor.db.from("concierge_members").select("*").order("created_at");
      const a = await actor.db.from("concierge_assignments").select("*");
      if (m.error || a.error) throw m.error || a.error;
      members = m.data ?? []; assignments = a.data ?? [];
    }
    return json({ owner: actor.owner, userId: actor.user.id, events, services, members, assignments, whatsappReady: whatsappConfiguration().ready });
  } catch (error) { return failure(error); }
}

export async function POST(request: Request) {
  try {
    validateConciergeRequest(request);
    const actor = await conciergeActor();
    const body = await request.json();
    const action = body.action;
    if (action === "member") {
      requireConciergeOwner(actor);
      const email = String(body.email ?? "").trim().toLowerCase();
      const name = String(body.name ?? "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || name.length < 2 || name.length > 100) throw new ConciergeError("Isi email akun dan nama admin yang valid.");
      let target = null;
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await actor.db.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) throw error;
        target = data.users.find(u => u.email?.toLowerCase() === email);
        if (target || data.users.length < 1000) break;
      }
      if (!target?.email_confirmed_at) throw new ConciergeError("Admin harus memiliki akun AKSA dengan email terverifikasi terlebih dahulu.");
      const { error } = await actor.db.from("concierge_members").upsert({ user_id: target.id, email, display_name: name, active: body.active === true, created_by: actor.user.id });
      if (error) throw error;
      await conciergeAudit(actor, null, "member_updated", { user_id: target.id, active: body.active === true });
      return json({ message: "Akses admin diperbarui." });
    }
    const id = positiveId(body.invitationId);
    const event = await scopedConciergeEvent(actor, id, action === "consent");
    if (action === "consent") {
      const approved = body.approved === true;
      const { error } = await actor.db.from("concierge_services").upsert({ invitation_id: id, enabled: false,
        consent_at: approved ? new Date().toISOString() : null, consent_by: approved ? actor.user.id : null,
        consent_version: approved ? "2026-12-09" : null, updated_at: new Date().toISOString() });
      if (error) throw error;
      await conciergeAudit(actor, id, approved ? "client_consented" : "client_revoked");
      return json({ message: approved ? "Persetujuan tercatat. AKSA akan mengaktifkan layanan setelah kesepakatan jasa." : "Persetujuan dicabut dan layanan dihentikan." });
    }
    if (action === "activate") {
      requireConciergeOwner(actor);
      const service = await conciergeService(actor, id);
      if (!service?.consent_at && body.enabled) throw new ConciergeError("Client harus menyetujui layanan melalui akunnya sendiri.");
      const day = String(body.endDate ?? "");
      let endsAt = service?.ends_at ?? null;
      if (body.enabled) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) !== day) throw new ConciergeError("Isi tanggal akhir layanan yang valid.");
        endsAt = new Date(`${day}T23:59:59+07:00`).toISOString();
        if (new Date(endsAt).getTime() <= Date.now()) throw new ConciergeError("Periode layanan harus berakhir di masa mendatang.");
      }
      const { error } = await actor.db.from("concierge_services").update({ enabled: body.enabled === true, ends_at: endsAt, updated_at: new Date().toISOString() }).eq("invitation_id", id);
      if (error) throw error;
      await conciergeAudit(actor, id, "service_updated", { enabled: body.enabled === true, ends_at: endsAt });
      return json({ message: "Status layanan diperbarui." });
    }
    if (action === "assign") {
      requireConciergeOwner(actor);
      const { error } = await actor.db.from("concierge_assignments").upsert({ invitation_id: id, user_id: body.userId, active: body.active === true, assigned_by: actor.user.id });
      if (error) throw error;
      await conciergeAudit(actor, id, "assignment_updated", { user_id: body.userId, active: body.active === true });
      return json({ message: "Penugasan diperbarui." });
    }
    await conciergeService(actor, id, true);
    const guests = await allConciergeGuests(actor, id) as ConciergeGuest[];
    if (action === "import") {
      if (!Array.isArray(body.rows) || body.rows.length < 1 || body.rows.length > 500) throw new ConciergeError("Impor 1–500 tamu per file.");
      const rows = body.rows.map((row: Record<string, unknown>) => {
        const name = String(row.guestName ?? "").trim();
        const phone = normalizeConciergePhone(row.phone);
        const max = Number(row.maxGuest);
        if (name.length < 1 || name.length > 160 || !phone || !Number.isInteger(max) || max < 1 || max > 10) throw new ConciergeError("Nama, nomor WhatsApp, dan jumlah 1–10 wajib valid.");
        return { guest_name: name, phone, max_guest: max };
      });
      const { data, error } = await actor.db.rpc("concierge_import_guests", { p_invitation_id: id, p_actor_id: actor.user.id, p_rows: rows });
      if (error) throw error;
      return json({ message: `${data} tamu diimpor. Nomor duplikat dilewati.` });
    }
    if (action === "prepare") {
      if (event.status !== "Published") throw new ConciergeError("Publikasikan undangan sebelum menyiapkan pesan.");
      if (!isConciergeTemplate(body.templateId)) throw new ConciergeError("Pilih satu dari tiga template.");
      if (!Array.isArray(body.guestIds) || body.guestIds.length < 1 || body.guestIds.length > 100) throw new ConciergeError("Pilih 1–100 tamu per pengiriman.");
      const selected = [...new Set(body.guestIds.map(positiveId))] as number[];
      const targets = selected.map(guestId => guests.find(g => g.id === guestId));
      if (targets.some(g => !g || !eligibleForFollowUp(g))) throw new ConciergeError("Sebagian tamu sudah menjawab, belum mengizinkan kontak, atau nomor/link tidak valid. Muat ulang daftar.", 409);
      if (new Set(targets.map(g => normalizeConciergePhone(g!.phone))).size !== targets.length) throw new ConciergeError("Ada nomor WhatsApp yang sama pada beberapa tamu terpilih. Pilih satu penerima untuk nomor tersebut.");
      const couple = `${getDisplayName(event, event.sections, "groom")} & ${getDisplayName(event, event.sections, "bride")}`;
      const date = event.wedding_date ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(`${event.wedding_date}T12:00:00`)) : "tanggal yang tercantum di undangan";
      const origin = process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin;
      const rows = targets.map(g => {
        const link = conciergeLink(origin, event.slug, g!.share_code);
        return { guest_id: g!.id, guest_name: g!.guest_name, phone: normalizeConciergePhone(g!.phone), template_id: body.templateId,
          template_variables: [g!.guest_name, couple, date, link],
          message: buildConciergeMessage(body.templateId, g!.guest_name, couple, date, link) };
      });
      const { error } = await actor.db.rpc("concierge_prepare_deliveries", { p_invitation_id: id, p_actor_id: actor.user.id, p_rows: rows });
      if (error) throw new ConciergeError("Antrean belum dibuat: mungkin ada tamu yang sudah diproses atau status berubah. Muat ulang daftar.", 409);
      return json({ message: "Antrean pesan siap. Tinjau setiap pesan di tab Pengiriman." });
    }
    if (action === "delivery") {
      const { data: delivery, error } = await actor.db.from("concierge_deliveries").select("*").eq("id", body.deliveryId).eq("invitation_id", id).single();
      if (error || !delivery) throw new ConciergeError("Pesan tidak ditemukan.", 404);
      const guest = guests.find(g => g.id === delivery.guest_id);
      const next = body.status;
      const allowed = (next === "opened" && ["prepared", "opened"].includes(delivery.status)) ||
        (next === "sent_manual" && delivery.status === "opened") || (next === "cancelled" && ["prepared", "opened"].includes(delivery.status));
      if (!allowed) throw new ConciergeError("Perubahan status pesan tidak valid.", 409);
      if (["opened", "sent_manual"].includes(next) && delivery.status === "opened" && delivery.opened_by !== actor.user.id) throw new ConciergeError("Pesan ini sedang ditangani admin lain. Koordinasikan sebelum mengirim.", 409);
      if (next !== "cancelled" && (!guest || !eligibleForFollowUp(guest) || normalizeConciergePhone(guest.phone) !== delivery.phone)) throw new ConciergeError("Tamu ini sudah menjawab, nomornya berubah, atau tidak boleh dihubungi.", 409);
      const { data: changed, error: updateError } = await actor.db.from("concierge_deliveries").update({ status: next, ...(next === "opened" ? { opened_by: actor.user.id } : {}), updated_at: new Date().toISOString() })
        .eq("id", delivery.id).eq("status", delivery.status).select("id").maybeSingle();
      if (updateError) throw updateError;
      if (!changed) throw new ConciergeError("Pesan telah diproses admin lain. Muat ulang.", 409);
      await conciergeAudit(actor, id, "delivery_updated", { delivery_id: delivery.id, status: next });
      return json({ message: "Status pengiriman diperbarui.", messageText: delivery.message, phone: delivery.phone });
    }
    const guest = guests.find(g => g.id === positiveId(body.guestId));
    if (!guest) throw new ConciergeError("Tamu tidak ditemukan.", 404);
    if (action === "associate") {
      requireConciergeOwner(actor);
      const { data: inbox, error } = await actor.db.from("concierge_inbox").select("*").eq("provider_message_id", body.messageId).is("invitation_id", null).maybeSingle();
      if (error) throw error;
      if (!inbox || normalizeConciergePhone(guest.phone) !== inbox.phone) throw new ConciergeError("Nomor pesan harus cocok dengan tamu acara ini.");
      const { error: updateError } = await actor.db.from("concierge_inbox").update({ invitation_id: id, guest_id: guest.id }).eq("provider_message_id", inbox.provider_message_id).is("invitation_id", null);
      if (updateError) throw updateError;
      await conciergeAudit(actor, id, "inbox_associated", { message_id: inbox.provider_message_id, guest_id: guest.id });
      return json({ message: "Balasan dihubungkan ke acara ini. Tinjau lalu catat jawaban tamu." });
    }
    if (action === "contact") {
      const note = String(body.note ?? "").trim();
      if (body.allowed && (note.length < 5 || note.length > 500)) throw new ConciergeError("Catat sumber/tanggal persetujuan tamu (5–500 karakter).");
      const { error } = await actor.db.from("guests").update({ concierge_do_not_contact: body.allowed !== true,
        concierge_opt_in_at: body.allowed === true ? new Date().toISOString() : null,
        concierge_opt_in_note: body.allowed === true ? note : null }).eq("id", guest.id).eq("invitation_id", id);
      if (error) throw error;
      if (!body.allowed) {
        const { error: cancelError } = await actor.db.from("concierge_deliveries").update({ status: "cancelled", updated_at: new Date().toISOString() })
          .eq("guest_id", guest.id).in("status", ["prepared", "opened"]);
        if (cancelError) throw cancelError;
      }
      await conciergeAudit(actor, id, "contact_permission", { guest_id: guest.id, allowed: body.allowed === true, note });
      return json({ message: "Izin kontak tamu diperbarui." });
    }
    if (action === "attendance") {
      const { error } = await actor.db.rpc("concierge_record_attendance", {
        p_invitation_id: id, p_guest_id: guest.id, p_actor_id: actor.user.id,
        p_status: body.status, p_count: body.count, p_note: String(body.note ?? "").trim(),
      });
      if (error) throw new ConciergeError("Konfirmasi gagal. Isi status hadir/berhalangan, jumlah sesuai kapasitas, dan catatan sumber balasan.");
      return json({ message: "Kehadiran dicatat dan disinkronkan dengan undangan client." });
    }
    throw new ConciergeError("Aksi tidak dikenal.");
  } catch (error) { return failure(error); }
}
