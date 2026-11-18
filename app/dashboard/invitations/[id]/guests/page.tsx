"use client";

import Link from "next/link";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { supabase } from "@/lib/supabase";
import GuestCheckInQr from "@/components/check-in/GuestCheckInQr";
import { prepareGuestImport } from "@/lib/guestImport";
import { readGuestSpreadsheet } from "@/lib/xlsxGuestRows";
import { getDisplayName } from "@/lib/displayNames";
import {
  buildWhatsAppRsvpFollowUpMessage,
  buildWhatsAppShareMessage,
  isRsvpFollowUpTemplateId,
  isShareTemplateId,
  rsvpFollowUpTemplates,
  shareMessageTemplates,
  type RsvpFollowUpTemplateId,
  type ShareTemplateId,
} from "@/lib/shareMessageTemplates";

type Props = {
  params: Promise<{
    id: string;
  }>;
};

interface Guest {
  id: number;
  guest_name: string;
  phone: string | null;
  address: string |null;
  max_guest: number;
  slug: string;
  rsvp_token: string;
  share_code: string;
  check_in_token: string | null;
  checked_in_at: string | null;
  checked_in_guest_count: number | null;

  rsvp_status: "pending" | "attending" | "declined";
  confirmed_guest: number;
  message: string | null;
  responded_at: string | null;
}

type InvitationDetails = {
  slug: string;
  groom_name: string | null;
  bride_name: string | null;
  wedding_date: string | null;
  updated_at: string | null;
  sections: Record<string, unknown> | null;
};

export default function GuestsPage({ params }: Props) {
const [invitationId, setInvitationId] = useState(0);
const [invitation, setInvitation] = useState<InvitationDetails | null>(null);
const [shareTemplateId, setShareTemplateId] = useState<ShareTemplateId>("aksa-signature");
const [isSavingShareTemplate, setIsSavingShareTemplate] = useState(false);
const [shareTemplateFeedback, setShareTemplateFeedback] = useState("");
const [rsvpFollowUpTemplateId, setRsvpFollowUpTemplateId] = useState<RsvpFollowUpTemplateId>("gentle-reminder");
const [isSavingFollowUpTemplate, setIsSavingFollowUpTemplate] = useState(false);
const [followUpTemplateFeedback, setFollowUpTemplateFeedback] = useState("");
const [messageMode, setMessageMode] = useState<"invitation" | "follow-up">("invitation");

function changeMessageMode(mode: "invitation" | "follow-up") {
  setMessageMode(mode);
  setCurrentPage(1);
}

const [guests, setGuests] = useState<Guest[]>([]);
const importInputRef = useRef<HTMLInputElement>(null);
const [isImporting, setIsImporting] = useState(false);
const [importFeedback, setImportFeedback] = useState<{
  tone: "success" | "error";
  message: string;
  issues: string[];
} | null>(null);

  const [showForm, setShowForm] = useState(false);

const [guestName, setGuestName] = useState("");
const [phone, setPhone] = useState("");

const [editingGuestId, setEditingGuestId] = useState<number | null>(null);

const [maxGuest, setMaxGuest] = useState(1);
const [searchKeyword, setSearchKeyword] = useState("");
const ITEMS_PER_PAGE = 10;

const [currentPage, setCurrentPage] = useState(1);  
useEffect(() => {
    async function init() {
      const { id } = await params;

      const invitationId = Number(id);

setInvitationId(invitationId);

const { data } = await supabase
  .from("invitations")
  .select("slug, groom_name, bride_name, wedding_date, updated_at, sections")
  .eq("id", invitationId)
  .single();

if (data) {
  const invitationData = data as InvitationDetails;
  setInvitation(invitationData);

  const savedTemplate = invitationData.sections?.whatsapp_share_template;
  if (isShareTemplateId(savedTemplate)) {
    setShareTemplateId(savedTemplate);
  }

  const savedFollowUpTemplate = invitationData.sections?.whatsapp_rsvp_follow_up_template;
  if (isRsvpFollowUpTemplateId(savedFollowUpTemplate)) {
    setRsvpFollowUpTemplateId(savedFollowUpTemplate);
  }
}

loadGuests(invitationId);
    }

    init();
  }, [params]);

async function loadGuests(id: number) {
  const { data } = await supabase
    .from("guests")
    .select("*")
    .eq("invitation_id", id)
    .order("created_at", {
      ascending: false,
    });

  setGuests(data ?? []);
}

function downloadGuestTemplate() {
  window.location.assign("/downloads/aksa-guest-import-template.xlsx");
}

async function importGuestFile(event: ChangeEvent<HTMLInputElement>) {
  const file = event.target.files?.[0];
  event.target.value = "";

  if (!file || isImporting) return;

  if (file.size > 5 * 1024 * 1024) {
    setImportFeedback({
      tone: "error",
      message: "Ukuran file maksimal 5 MB.",
      issues: [],
    });
    return;
  }

  if (!/\.xlsx$/i.test(file.name)) {
    setImportFeedback({
      tone: "error",
      message: "Gunakan file Excel .xlsx dari template AKSA.",
      issues: [],
    });
    return;
  }

  setIsImporting(true);
  setImportFeedback(null);

  try {
    const rows = await readGuestSpreadsheet(file);
    const result = prepareGuestImport(rows, guests);

    if (result.error) {
      setImportFeedback({ tone: "error", message: result.error, issues: [] });
      return;
    }

    const formattedIssues = result.issues.map((issue) => `Baris ${issue.rowNumber}: ${issue.message}`);
    if (!result.guests.length) {
      setImportFeedback({
        tone: "error",
        message: "Tidak ada tamu valid yang dapat diimpor.",
        issues: formattedIssues,
      });
      return;
    }

    const importId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    const records = result.guests.map((guest, index) => ({
      invitation_id: invitationId,
      guest_name: guest.guestName,
      phone: guest.phone,
      address: guest.address,
      max_guest: guest.maxGuest,
      slug: `${guest.guestName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "guest"}-${importId}-${index + 1}`,
    }));

    const { error } = await supabase.from("guests").insert(records);
    if (error) throw error;

    await loadGuests(invitationId);
    setCurrentPage(1);
    setImportFeedback({
      tone: "success",
      message: `${records.length} tamu berhasil ditambahkan.${formattedIssues.length ? ` ${formattedIssues.length} baris dilewati.` : ""}`,
      issues: formattedIssues,
    });
  } catch (error) {
    setImportFeedback({
      tone: "error",
      message: error instanceof Error ? error.message : "Impor gagal. Silakan coba lagi.",
      issues: [],
    });
  } finally {
    setIsImporting(false);
  }
}

  async function saveGuest() {
    if (!guestName.trim()) {
      alert("Nama tamu wajib diisi.");
      return;
    }

    if (!Number.isInteger(maxGuest) || maxGuest < 1 || maxGuest > 10) {
      alert("Jumlah tamu per undangan harus antara 1 sampai 10 orang.");
      return;
    }

    const slug = guestName
      .toLowerCase()
      .replace(/\s+/g, "-");

let error = null;

if (editingGuestId) {
  const result = await supabase
    .from("guests")
    .update({
      guest_name: guestName,
      phone,
      max_guest: maxGuest,
      slug,
    })
    .eq("id", editingGuestId);

  error = result.error;
} else {
  const result = await supabase
    .from("guests")
    .insert([
      {
        invitation_id: invitationId,
        guest_name: guestName,
        phone,
        max_guest: maxGuest,
        slug,
      },
    ]);

  error = result.error;
}

if (error) {
  alert(
    JSON.stringify(error, null, 2)
  );

  return;
}

alert(
  editingGuestId
    ? "Tamu berhasil diperbarui."
    : "Tamu berhasil ditambahkan."
);

setGuestName("");
setPhone("");

setMaxGuest(1);

setEditingGuestId(null);

setShowForm(false);

loadGuests(invitationId);
  }
function getInvitationLink(rsvpToken: string) {
  const guest = guests.find((item) => item.rsvp_token === rsvpToken);
  const code = guest?.share_code;

  if (!code || !invitation?.slug) return "";

  // A versioned, compact query gives social apps a new preview cache entry
  // whenever the invitation is edited, while the personal URL stays concise.
  const previewVersion = invitation.updated_at
    ? new Date(invitation.updated_at).getTime() + 1
    : 2;

  return `${window.location.origin}/${invitation.slug}/i/${code}?p=${previewVersion}`;
}

function getShareMessage(guest: Guest) {
  return buildWhatsAppShareMessage(shareTemplateId, {
    guestName: guest.guest_name,
    groomName: displayGroomName,
    brideName: displayBrideName,
    weddingDate: invitation?.wedding_date ?? null,
    invitationLink: getInvitationLink(guest.rsvp_token),
  });
}

async function copyShareMessage(guest: Guest) {
  await navigator.clipboard.writeText(getShareMessage(guest));
  alert("Pesan undangan berhasil disalin.");
}

async function copyInvitationLink(guest: Guest) {
  await navigator.clipboard.writeText(getInvitationLink(guest.rsvp_token));
  alert("Link undangan berhasil disalin.");
}

function openWhatsApp(guest: Guest) {
  window.open(
    `https://wa.me/?text=${encodeURIComponent(getShareMessage(guest))}`,
    "_blank"
  );
}

function getFollowUpMessage(guest: Guest) {
  return buildWhatsAppRsvpFollowUpMessage(rsvpFollowUpTemplateId, {
    guestName: guest.guest_name,
    groomName: displayGroomName,
    brideName: displayBrideName,
    weddingDate: invitation?.wedding_date ?? null,
    invitationLink: getInvitationLink(guest.rsvp_token),
  });
}

async function copyFollowUpMessage(guest: Guest) {
  if (guest.rsvp_status !== "pending") return;
  await navigator.clipboard.writeText(getFollowUpMessage(guest));
  alert("Pesan follow-up RSVP berhasil disalin.");
}

function openFollowUpWhatsApp(guest: Guest) {
  if (guest.rsvp_status !== "pending") return;
  window.open(
    `https://wa.me/?text=${encodeURIComponent(getFollowUpMessage(guest))}`,
    "_blank"
  );
}

async function chooseShareTemplate(templateId: ShareTemplateId) {
  changeMessageMode("invitation");
  setShareTemplateId(templateId);
  setShareTemplateFeedback("");

  if (!invitation || templateId === shareTemplateId) return;

  setIsSavingShareTemplate(true);
  const nextSections = {
    ...(invitation.sections ?? {}),
    whatsapp_share_template: templateId,
  };

  const { error } = await supabase
    .from("invitations")
    .update({ sections: nextSections })
    .eq("id", invitationId);

  setIsSavingShareTemplate(false);

  if (error) {
    setShareTemplateFeedback("Pilihan belum tersimpan. Coba lagi.");
    return;
  }

  setInvitation({ ...invitation, sections: nextSections });
  setShareTemplateFeedback("Gaya pesan tersimpan untuk undangan ini.");
}

async function chooseRsvpFollowUpTemplate(templateId: RsvpFollowUpTemplateId) {
  changeMessageMode("follow-up");
  setRsvpFollowUpTemplateId(templateId);
  setFollowUpTemplateFeedback("");

  if (!invitation || templateId === rsvpFollowUpTemplateId) return;

  setIsSavingFollowUpTemplate(true);
  const nextSections = {
    ...(invitation.sections ?? {}),
    whatsapp_rsvp_follow_up_template: templateId,
  };

  const { error } = await supabase
    .from("invitations")
    .update({ sections: nextSections })
    .eq("id", invitationId);

  setIsSavingFollowUpTemplate(false);

  if (error) {
    setFollowUpTemplateFeedback("Pilihan belum tersimpan. Coba lagi.");
    return;
  }

  setInvitation({ ...invitation, sections: nextSections });
  setFollowUpTemplateFeedback("Gaya follow-up tersimpan untuk undangan ini.");
}
function startEdit(guest: Guest) {
  setEditingGuestId(guest.id);

  setGuestName(guest.guest_name);
  setPhone(guest.phone ?? "");
  setMaxGuest(guest.max_guest);

  setShowForm(true);
}
async function updateRSVP(
  guestId: number,
  status: "pending" | "attending" | "declined"
) {
  const { error } = await supabase
    .from("guests")
    .update({
      rsvp_status: status,
    })
    .eq("id", guestId);

  if (error) {
    alert(error.message);
    return;
  }

  loadGuests(invitationId);
}

async function updateConfirmedGuest(guest: Guest, value: number) {
  const confirmedGuest = Math.min(10, guest.max_guest, Math.max(0, value));
  const { error } = await supabase
    .from("guests")
    .update({ confirmed_guest: confirmedGuest })
    .eq("id", guest.id);

  if (error) {
    alert(error.message);
    return;
  }

  loadGuests(invitationId);
}

const filteredGuests = guests.filter((guest) =>
  (messageMode === "invitation" || guest.rsvp_status === "pending") &&
  guest.guest_name
    .toLowerCase()
    .includes(searchKeyword.toLowerCase())
);
const totalPages = Math.max(
  1,
  Math.ceil(filteredGuests.length / ITEMS_PER_PAGE)
);

const startIndex = (currentPage - 1) * ITEMS_PER_PAGE;

const paginatedGuests = filteredGuests.slice(
  startIndex,
  startIndex + ITEMS_PER_PAGE
);
const totalInvitations = guests.length;

const onePersonInvitations = guests.filter(
  (guest) => guest.max_guest === 1
).length;

const twoPersonInvitations = guests.filter(
  (guest) => guest.max_guest === 2
).length;

const totalCapacity = guests.reduce(
  (total, guest) => total + guest.max_guest,
  0
);
const displayGroomName = invitation ? getDisplayName(invitation, invitation.sections, "groom") : "";
const displayBrideName = invitation ? getDisplayName(invitation, invitation.sections, "bride") : "";
const pendingRSVP = guests.filter(
  (guest) => guest.rsvp_status === "pending"
).length;
const attendingRSVP = guests.filter(
  (guest) => guest.rsvp_status === "attending"
).length;

const declinedRSVP = guests.filter(
  (guest) => guest.rsvp_status === "declined"
).length;

const respondedRSVP =
  attendingRSVP + declinedRSVP;

const confirmedGuests = guests.reduce(
  (total, guest) => total + guest.confirmed_guest,
  0
);
const checkedInInvitations = guests.filter((guest) => guest.checked_in_at).length;
const checkedInPeople = guests.reduce(
  (total, guest) => total + (guest.checked_in_at ? guest.checked_in_guest_count || 1 : 0),
  0
);
const hasSearch = searchKeyword.trim() !== "";
const previewMessage = invitation
  ? buildWhatsAppShareMessage(shareTemplateId, {
      guestName: guests[0]?.guest_name ?? "Dear Guest",
      groomName: displayGroomName,
      brideName: displayBrideName,
      weddingDate: invitation.wedding_date,
      invitationLink: `https://aksadigitalstudio.com/${invitation.slug}?to=personal-link`,
    })
  : "";
const followUpPreviewMessage = invitation
  ? buildWhatsAppRsvpFollowUpMessage(rsvpFollowUpTemplateId, {
      guestName: guests.find((guest) => guest.rsvp_status === "pending")?.guest_name ?? "Tamu Undangan",
      groomName: displayGroomName,
      brideName: displayBrideName,
      weddingDate: invitation.wedding_date,
      invitationLink: `https://aksadigitalstudio.com/${invitation.slug}?to=personal-link`,
    })
  : "";

async function deleteGuest(guest: Guest) {

  const confirmed = window.confirm(
    `Hapus tamu "${guest.guest_name}"?\n\nTindakan ini tidak dapat dibatalkan.`
  );

  if (!confirmed) {
    return;
  }

const { error } = await supabase
  .from("guests")
  .delete()
  .eq("id", guest.id);

  if (error) {
    alert(error.message);
    return;
  }

  alert("Tamu berhasil dihapus.");

  loadGuests(invitationId);
}
  return (
    <div className="space-y-8">

      <div className="flex justify-between items-center">

<h1 className="text-4xl font-bold text-black">
  Daftar Tamu
</h1>
<div className="flex flex-wrap items-center justify-end gap-2">
  <button
    type="button"
    onClick={downloadGuestTemplate}
    className="inline-flex items-center gap-2 rounded-lg border border-[#182235]/15 bg-white px-4 py-3 text-sm font-bold text-[#182235] transition hover:border-[#ef655a] hover:text-[#d95349]"
  >
    <Download size={16} /> Download Excel
  </button>
  <button
    type="button"
    onClick={() => importInputRef.current?.click()}
    disabled={isImporting}
    className="inline-flex items-center gap-2 rounded-lg bg-[#ef655a] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#d95349] disabled:cursor-wait disabled:opacity-70"
  >
    {isImporting ? <LoaderCircle size={16} className="animate-spin" /> : <Upload size={16} />}
    {isImporting ? "Mengimpor…" : "Import Excel"}
  </button>
  <Link href={`/dashboard/invitations/${invitationId}/check-in`} className="rounded-lg bg-[#182235] px-5 py-3 text-sm font-bold text-white transition hover:bg-[#2a3b5b]">QR Check-in</Link>
  <button
    onClick={() => {
      setEditingGuestId(null);
      setGuestName("");
      setPhone("");
      setMaxGuest(1);
      setShowForm(!showForm);
    }}
    className="bg-blue-600 text-white rounded-lg px-5 py-3"
  >
    + Tambah Tamu
  </button>
</div>

<input
  ref={importInputRef}
  type="file"
  accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  onChange={importGuestFile}
  className="hidden"
/>

      </div>
      <section className="rounded-2xl border border-[#dbe4ee] bg-[#f8fbff] p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#182235] text-white"><FileSpreadsheet size={20} /></span>
            <div>
              <p className="font-bold text-[#182235]">Tambah daftar tamu sekaligus</p>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600">Download template AKSA, isi satu tamu per baris, lalu upload. Kolom yang dipakai: Nama Tamu, Nomor WhatsApp, Jumlah Tamu, dan Alamat (opsional).</p>
            </div>
          </div>
          <button type="button" onClick={downloadGuestTemplate} className="shrink-0 text-sm font-bold text-[#d95349] hover:text-[#b8443b]">Ambil template →</button>
        </div>
        {importFeedback && (
          <div className={`mt-4 rounded-xl border px-4 py-3 text-sm ${importFeedback.tone === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-900" : "border-red-200 bg-red-50 text-red-900"}`}>
            <p className="font-semibold">{importFeedback.message}</p>
            {importFeedback.issues.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-5">{importFeedback.issues.slice(0, 8).map((issue) => <li key={issue}>{issue}</li>)}{importFeedback.issues.length > 8 && <li>dan {importFeedback.issues.length - 8} masalah lainnya.</li>}</ul>}
          </div>
        )}
      </section>
<div className="grid grid-cols-1 gap-4 md:grid-cols-4">

  <div className="rounded-xl bg-white p-5 shadow">
    <p className="text-sm text-gray-500">
      Total Undangan
    </p>

    <p className="mt-2 text-3xl font-bold text-black">
      {totalInvitations}
    </p>
  </div>

  <div className="rounded-xl bg-white p-5 shadow">
    <p className="text-sm text-gray-500">
      Undangan 1 Orang
    </p>

    <p className="mt-2 text-3xl font-bold text-blue-600">
      {onePersonInvitations}
    </p>
  </div>

  <div className="rounded-xl bg-white p-5 shadow">
    <p className="text-sm text-gray-500">
      Undangan 2 Orang
    </p>

    <p className="mt-2 text-3xl font-bold text-green-600">
      {twoPersonInvitations}
    </p>
  </div>

<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Total Kapasitas
  </p>

  <p className="mt-2 text-3xl font-bold text-purple-600">
    {totalCapacity}
  </p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">Sudah Check-in</p>
  <p className="mt-2 text-3xl font-bold text-emerald-600">{checkedInInvitations}</p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">Orang Tiba</p>
  <p className="mt-2 text-3xl font-bold text-violet-600">{checkedInPeople}</p>
</div>

<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Belum RSVP
  </p>

  <p className="mt-2 text-3xl font-bold text-yellow-500">
    {pendingRSVP}
  </p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Sudah RSVP
  </p>

  <p className="mt-2 text-3xl font-bold text-blue-600">
    {respondedRSVP}
  </p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Hadir
  </p>

  <p className="mt-2 text-3xl font-bold text-green-600">
    {attendingRSVP}
  </p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Tidak Hadir
  </p>

  <p className="mt-2 text-3xl font-bold text-red-600">
    {declinedRSVP}
  </p>
</div>
<div className="rounded-xl bg-white p-5 shadow">
  <p className="text-sm text-gray-500">
    Orang Akan Hadir
  </p>

  <p className="mt-2 text-3xl font-bold text-indigo-600">
    {confirmedGuests}
  </p>
</div>
</div>
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-bold text-[#182235]">Tujuan pengiriman pesan</h2>
        <div className="mt-4 flex flex-wrap gap-3" role="group" aria-label="Tujuan pengiriman pesan">
          <button type="button" aria-pressed={messageMode === "invitation"} onClick={() => changeMessageMode("invitation")} className={`rounded-xl border px-5 py-3 text-sm font-bold transition ${messageMode === "invitation" ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-blue-50"}`}>
            Kirim Undangan
          </button>
          <button type="button" aria-pressed={messageMode === "follow-up"} onClick={() => changeMessageMode("follow-up")} className={`rounded-xl border px-5 py-3 text-sm font-bold transition ${messageMode === "follow-up" ? "border-amber-600 bg-amber-600 text-white" : "border-slate-200 bg-white text-slate-700 hover:bg-amber-50"}`}>
            Follow-up RSVP ({pendingRSVP})
          </button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-600">{messageMode === "follow-up" ? "Pilih gaya pengingat di bawah, lalu gunakan Kirim Follow-up via WhatsApp pada baris tamu. Hanya tamu yang belum RSVP ditampilkan." : "Pilih gaya undangan di bawah, lalu gunakan Kirim Undangan via WhatsApp pada baris tamu."}</p>
      </section>
      {invitation && messageMode === "invitation" && (
        <section className="overflow-hidden rounded-2xl border border-[#f1d7cc] bg-[#fffaf7] shadow-sm">
          <div className="border-b border-[#f1d7cc] px-6 py-5">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-[#e65d51]">Guest sharing</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#182235]">Pilih gaya pesan WhatsApp</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Pesan ini dipakai pada tombol Salin Pesan Undangan dan Kirim Undangan via WhatsApp.</p>
              </div>
              <span className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#182235] shadow-sm">
                {isSavingShareTemplate ? "Menyimpan…" : shareTemplateFeedback || "Pilih satu gaya"}
              </span>
            </div>
          </div>

          <div className="grid gap-6 p-6 lg:grid-cols-[1fr_1.1fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {shareMessageTemplates.map((template) => {
                const selected = template.id === shareTemplateId;
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => chooseShareTemplate(template.id)}
                    disabled={isSavingShareTemplate}
                    className={`rounded-xl border p-4 text-left transition disabled:cursor-wait ${
                      selected
                        ? "border-[#e65d51] bg-[#182235] text-white shadow-md"
                        : "border-[#eadfd9] bg-white text-[#182235] hover:border-[#e65d51] hover:bg-[#fff5f1]"
                    }`}
                  >
                    <span className="block text-sm font-bold">{template.label}</span>
                    <span className={`mt-1 block text-xs ${selected ? "text-[#ffd4ca]" : "text-slate-500"}`}>{template.meta}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#182235] p-5 text-white shadow-inner">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#e9a99f]">Preview pesan</p>
              <p className="mt-2 text-sm leading-6 text-slate-300">Contoh dengan tamu pertama. Link final setiap tamu tetap unik dan aman.</p>
              <pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-white/10 p-4 font-sans text-sm leading-6 text-white">{previewMessage}</pre>
            </div>
          </div>
        </section>
      )}
      {invitation && messageMode === "follow-up" && (
        <section className="overflow-hidden rounded-2xl border border-amber-200 bg-[#fffdf8] shadow-sm">
          <div className="border-b border-amber-200 px-6 py-5">
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-amber-700">RSVP follow-up</p>
            <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl font-semibold text-[#182235]">Ingatkan tamu yang belum RSVP</h2>
                <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Pesan ini hanya digunakan pada tombol follow-up untuk tamu dengan status Belum RSVP. Pesan tidak dikirim otomatis.</p>
              </div>
              <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 shadow-sm">
                {isSavingFollowUpTemplate ? "Menyimpan…" : followUpTemplateFeedback || `${pendingRSVP} tamu belum RSVP`}
              </span>
            </div>
          </div>

          <div className="grid gap-6 p-6 lg:grid-cols-[1fr_1.1fr]">
            <div className="grid gap-3 sm:grid-cols-2">
              {rsvpFollowUpTemplates.map((template) => {
                const selected = template.id === rsvpFollowUpTemplateId;
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() => chooseRsvpFollowUpTemplate(template.id)}
                    disabled={isSavingFollowUpTemplate}
                    className={`rounded-xl border p-4 text-left transition disabled:cursor-wait ${
                      selected
                        ? "border-amber-500 bg-[#182235] text-white shadow-md"
                        : "border-amber-100 bg-white text-[#182235] hover:border-amber-400 hover:bg-amber-50"
                    }`}
                  >
                    <span className="block text-sm font-bold">{template.label}</span>
                    <span className={`mt-1 block text-xs ${selected ? "text-amber-200" : "text-slate-500"}`}>{template.meta}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-[#182235] p-5 text-white shadow-inner">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-200">Preview follow-up</p>
              <p className="mt-2 text-sm leading-6 text-slate-300">Contoh untuk tamu yang belum memberi konfirmasi. Tautan RSVP tiap tamu tetap unik dan aman.</p>
              <pre className="mt-4 max-h-72 overflow-auto whitespace-pre-wrap rounded-lg bg-white/10 p-4 font-sans text-sm leading-6 text-white">{followUpPreviewMessage}</pre>
            </div>
          </div>
        </section>
      )}
      {showForm && (

        <div className="bg-white rounded-xl shadow p-6 space-y-4">

<input
  value={guestName}
  onChange={(e) =>
    setGuestName(e.target.value)
  }
  placeholder="Nama Tamu"
  className="w-full border border-gray-300 rounded-lg p-3 bg-white text-black placeholder:text-gray-400"
/>
<input
  value={phone}
  onChange={(e) => {
    const value = e.target.value.replace(
      /[^0-9+]/g,
      ""
    );

    setPhone(value);
  }}
  placeholder="Nomor WA"
  className="w-full border border-gray-300 rounded-lg p-3 bg-white text-black placeholder:text-gray-400"
/>

<select
  value={maxGuest}
  onChange={(e) =>
    setMaxGuest(Number(e.target.value))
  }
  className="w-full border border-gray-300 rounded-lg p-3 bg-white text-black"
>
            <option value={1}>1 Orang</option>
            <option value={2}>2 Orang</option>
            <option value={3}>3 Orang</option>
            <option value={4}>4 Orang</option>
            <option value={5}>5 Orang</option>
            <option value={6}>6 Orang</option>
            <option value={7}>7 Orang</option>
            <option value={8}>8 Orang</option>
            <option value={9}>9 Orang</option>
            <option value={10}>10 Orang</option>
          </select>

<button
  onClick={saveGuest}
  className={`rounded-lg px-6 py-3 text-white ${
    editingGuestId
      ? "bg-amber-500 hover:bg-amber-600"
      : "bg-green-600 hover:bg-green-700"
  }`}
>
  {editingGuestId ? "Update" : "Simpan"}
</button>

        </div>

      )}

      <div className="bg-white rounded-xl shadow overflow-hidden">
<div className="bg-white rounded-xl shadow p-4">
  <input
    type="text"
    value={searchKeyword}
    onChange={(e) => setSearchKeyword(e.target.value)}
    placeholder="Cari nama tamu..."
    className="w-full rounded-lg border border-gray-300 p-3 bg-white text-black placeholder:text-gray-400"
  />
</div>
        <table className="w-full">

          <thead className="bg-gray-100">

            <tr>
<th className="w-16 p-4 text-center text-gray-700 font-semibold">
  No
</th>
<th className="p-4 text-left text-gray-700 font-semibold">                
  Nama
</th>

<th className="p-4 text-left text-gray-700 font-semibold">                
  Maks Hadir
</th>

<th className="p-4 text-left text-gray-700 font-semibold">
  Link Undangan
</th>
<th className="p-4 text-left text-gray-700 font-semibold">
  RSVP
</th>

<th className="p-4 text-left text-gray-700 font-semibold">
  Akan Hadir
</th>

<th className="p-4 text-left text-gray-700 font-semibold">
  {messageMode === "follow-up" ? "Aksi Follow-up RSVP" : "Aksi Undangan"}
</th>

            </tr>

          </thead>

          <tbody>

            {paginatedGuests.length === 0 ? (

              <tr>

<td
colSpan={7}
  className="text-center p-8 text-gray-600"
>
  {hasSearch
    ? "Tamu tidak ditemukan."
    : messageMode === "follow-up" ? "Tidak ada tamu yang belum RSVP." : "Belum ada tamu."}
</td>

              </tr>

            ) : (

paginatedGuests.map((guest, index) => (

<tr
  key={guest.id}
className="border-t"
>
<td className="p-4 text-center font-medium text-gray-600">
{startIndex + index + 1}
</td>
<td className="p-4 text-black">
  {guest.guest_name}
</td>

<td className="p-4">
  <span
    className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-medium ${
      guest.max_guest === 1
        ? "bg-blue-100 text-blue-700"
        : "bg-green-100 text-green-700"
    }`}
  >
    {guest.max_guest}{" "}
    {guest.max_guest === 1 ? "Orang" : "Orang"}
  </span>
</td>

<td className="p-4">
  <span className="text-sm text-gray-700 break-all">
    {getInvitationLink(guest.rsvp_token).replace(window.location.origin, "")}
  </span>
</td>
<td className="p-4">
<select
  value={guest.rsvp_status}
onChange={(e) =>
  updateRSVP(
    guest.id,
    e.target.value as
      | "pending"
      | "attending"
      | "declined"
  )
}
  className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black"
>
    <option value="pending">
      Belum RSVP
    </option>

    <option value="attending">
      Hadir
    </option>

    <option value="declined">
      Tidak Hadir
    </option>
  </select>
</td>
<td className="p-4">
<select
  value={guest.confirmed_guest}
  onChange={(event) => void updateConfirmedGuest(guest, Number(event.target.value))}
    disabled={guest.rsvp_status !== "attending"}
    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-black disabled:bg-gray-100 disabled:text-gray-400"
  >
    <option value={0}>0</option>
    {Array.from({ length: Math.min(guest.max_guest, 10) }, (_, index) => index + 1).map((count) => (
      <option key={count} value={count}>{count}</option>
    ))}
  </select>
</td>
<td className="p-4">
  <div className="flex flex-wrap gap-2">
    {messageMode === "invitation" && (
      <>
    <button
      onClick={() => copyShareMessage(guest)}
      className="rounded-lg bg-blue-600 px-3 py-2 text-sm text-white hover:bg-blue-700"
    >
      Salin Pesan Undangan
    </button>
    <button
      onClick={() => copyInvitationLink(guest)}
      className="rounded-lg bg-sky-600 px-3 py-2 text-sm font-semibold text-white hover:bg-sky-700"
    >
      Copy link
    </button>

    <button
      onClick={() => openWhatsApp(guest)}
      className="rounded-lg bg-green-600 px-3 py-2 text-sm text-white hover:bg-green-700"
    >
      Kirim Undangan via WhatsApp
    </button>
      </>
    )}
    {messageMode === "follow-up" && guest.rsvp_status === "pending" && (
      <>
        <button
          onClick={() => copyFollowUpMessage(guest)}
          className="rounded-lg bg-amber-500 px-3 py-2 text-sm font-semibold text-white hover:bg-amber-600"
        >
          Salin Pesan Follow-up
        </button>
        <button
          onClick={() => openFollowUpWhatsApp(guest)}
          className="rounded-lg bg-[#1d7f50] px-3 py-2 text-sm font-semibold text-white hover:bg-[#176540]"
        >
          Kirim Follow-up via WhatsApp
        </button>
      </>
    )}
    <GuestCheckInQr invitationId={invitationId} guestName={guest.guest_name} token={guest.check_in_token} triggerLabel="QR" triggerClassName="rounded-lg bg-[#182235] px-3 py-2 text-sm text-white hover:bg-[#2a3b5b]" />
<button
  onClick={() => startEdit(guest)}
  className="rounded-lg bg-amber-500 px-3 py-2 text-sm text-white hover:bg-amber-600"
>
  Edit
</button>
<button
  onClick={() => deleteGuest(guest)}
  className="rounded-lg bg-red-600 px-3 py-2 text-sm text-white hover:bg-red-700"
>
  Hapus
</button>
  </div>
</td>

                </tr>

              ))

            )}

          </tbody>

        </table>
<div className="flex items-center justify-between border-t px-6 py-4">

  <button
    onClick={() =>
      setCurrentPage((page) => Math.max(1, page - 1))
    }
    disabled={currentPage === 1}
className="rounded-lg border border-gray-200 px-5 py-2 text-gray-600 transition hover:bg-gray-50 disabled:border-gray-100 disabled:bg-gray-50 disabled:text-gray-300"
  >
    ← Previous
  </button>

<span className="text-sm font-medium text-gray-500">
  Page {currentPage} / {totalPages}
</span>

  <button
    onClick={() =>
      setCurrentPage((page) =>
        Math.min(totalPages, page + 1)
      )
    }
    disabled={currentPage === totalPages}
className="rounded-lg border border-gray-200 px-5 py-2 text-gray-600 transition hover:bg-gray-50 disabled:border-gray-100 disabled:bg-gray-50 disabled:text-gray-300"
  >
    Next →
  </button>

</div>
      </div>

    </div>
  );
}
