export const conciergeTemplates = [
  { id: "formal", label: "Formal", hint: "Sopan dan profesional" },
  { id: "warm", label: "Hangat", hint: "Akrab dan personal" },
  { id: "reminder", label: "Pengingat RSVP", hint: "Konfirmasi yang belum terisi" },
] as const;
export type ConciergeTemplate = typeof conciergeTemplates[number]["id"];
export type ConciergeGuest = {
  id: number; guest_name: string; phone: string | null; max_guest: number;
  rsvp_status: "pending" | "attending" | "declined"; confirmed_guest: number;
  share_code: string; concierge_opt_in_at: string | null;
  concierge_opt_in_note: string | null; concierge_do_not_contact: boolean;
};
export type ConciergeEvent = {
  id: number; user_id: string; slug: string; groom_name: string; bride_name: string;
  wedding_date: string | null; status: string; sections: Record<string, unknown> | null;
};
export type ConciergeService = {
  invitation_id: number; enabled: boolean; consent_at: string | null;
  consent_by: string | null; consent_version: string | null;
  ends_at: string | null;
};
export type ConciergeDelivery = {
  id: string; invitation_id: number; guest_id: number; guest_name: string; phone: string;
  template_id: ConciergeTemplate; message: string;
  status: "prepared" | "opened" | "sent_manual" | "sending" | "sent" | "delivered" | "read" | "failed" | "cancelled" | "uncertain";
  created_at: string; updated_at: string; provider_message_id: string | null;
};

export function normalizeConciergePhone(value: unknown): string | null {
  if (typeof value !== "string" || !/^[+\d\s().-]+$/.test(value.trim())) return null;
  let phone = value.replace(/[\s().-]/g, "");
  if (phone.startsWith("+")) phone = phone.slice(1);
  if (phone.startsWith("08")) phone = `62${phone.slice(1)}`;
  if (!/^[1-9]\d{7,14}$/.test(phone)) return null;
  return phone;
}

export function isConciergeTemplate(value: unknown): value is ConciergeTemplate {
  return conciergeTemplates.some(t => t.id === value);
}

export function conciergeLink(origin: string, slug: string, code: string) {
  if (!/^[a-z0-9-]+$/i.test(slug) || !/^[a-z0-9]{10}$/i.test(code)) throw new Error("Link personal tamu belum tersedia.");
  return `${origin.replace(/\/$/, "")}/${slug}/i/${code}`;
}

export function buildConciergeMessage(template: ConciergeTemplate, guestName: string, couple: string, date: string, link: string) {
  const greeting = template === "formal" ? `Yth. ${guestName},` : `Halo ${guestName},`;
  const intro = `Kami tim AKSA Digital Studio yang membantu ${couple} mengonfirmasi kehadiran tamu untuk acara pada ${date}.`;
  const request = template === "warm"
    ? "Kami berharap Anda dapat hadir di hari bahagia mereka. Boleh bantu mengisi konfirmasi beserta jumlah orang yang hadir melalui tautan berikut?"
    : template === "reminder"
      ? "Kami ingin mengingatkan pengisian RSVP Anda. Jika belum sempat, mohon konfirmasi kehadiran dan jumlah orang melalui tautan berikut:"
      : "Mohon kesediaan Bapak/Ibu untuk mengonfirmasi kehadiran beserta jumlah orang yang hadir melalui tautan berikut:";
  return `${greeting}\n\n${intro}\n\n${request}\n${link}\n\nTerima kasih. Jika tidak berkenan menerima pengingat, silakan balas BERHENTI.`;
}

export function attendanceSummary(guests: ConciergeGuest[]) {
  return {
    invitations: guests.length,
    attending: guests.filter(g => g.rsvp_status === "attending").length,
    pending: guests.filter(g => g.rsvp_status === "pending").length,
    declined: guests.filter(g => g.rsvp_status === "declined").length,
    people: guests.reduce((sum, g) => sum + (g.rsvp_status === "attending" ? Number(g.confirmed_guest) || 0 : 0), 0),
  };
}

export function eligibleForFollowUp(guest: ConciergeGuest) {
  return guest.rsvp_status === "pending" && !guest.concierge_do_not_contact &&
    Boolean(guest.concierge_opt_in_at && normalizeConciergePhone(guest.phone) && guest.share_code);
}

export const deliveryLabels: Record<ConciergeDelivery["status"], string> = {
  prepared: "Siap ditinjau", opened: "WhatsApp dibuka", sent_manual: "Dikirim (laporan admin)",
  sending: "Sedang dikirim", sent: "Diterima API", delivered: "Tersampaikan", read: "Dibaca",
  failed: "Gagal", cancelled: "Dibatalkan", uncertain: "Perlu cek pengiriman",
};
