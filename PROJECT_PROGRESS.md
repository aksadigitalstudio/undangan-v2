# Wedding Invitation SaaS

## Tech Stack

- Next.js
- React
- Tailwind CSS v4
- Supabase
- TypeScript

---

# STATUS PROJECT

## Foundation

✅ Phase 1 — Setup Project  
✅ Phase 2 — Dashboard Layout  
✅ Phase 3 — Sidebar  
✅ Phase 4 — Navbar  
✅ Phase 5 — Supabase Connection  
✅ Phase 6 — Invitation CRUD  
✅ Phase 7 — Guest CRUD  
✅ Phase 8 — Dashboard Improvement  

---

## Invitation Experience

✅ Phase 15 — Theme Engine (MVP)  
✅ Phase 16 — Dynamic Prewedding Background  
✅ Phase 17 — Gallery Upgrade  
- Masonry  
- Lightbox  
- Lazy Load  

✅ Phase 18 — RSVP Experience  
✅ Phase 19 — Gift Experience  
✅ Phase 20 — Music Experience  
✅ Phase 21 — Mobile Polish  
✅ Phase 22 — Desktop Polish  
✅ Phase 23 — Performance Optimization  
✅ Phase 24 — Admin Dashboard Improvement  

✅ Phase 30 — AKSA Event Pass & QR Guest Check-in
- QR pass unik per tamu, terpisah dari tautan RSVP
- QR tersedia pada undangan personal dan dapat diunduh dari dashboard tamu
- Halaman QR Check-in untuk petugas dengan kamera dan input manual
- Kehadiran, jumlah orang tiba, waktu, dan petugas tersimpan langsung di database
- Migration: `supabase/migrations/20260916_guest_checkin.sql`

✅ Phase 31 — WhatsApp Guest Share Templates
- Pilihan gaya pesan per undangan: AKSA Signature, Warm & Intimate, Indonesian Elegant, Modern Premium, dan Formal Family
- Pilihan disimpan pada `invitations.sections.whatsapp_share_template`
- Preview tersedia di dashboard tamu
- Tombol WhatsApp dan Copy message memakai pesan personal dengan nama tamu serta tautan RSVP unik

✅ Phase 32 — Luxury WhatsApp Link Preview
- Metadata Open Graph dinamis untuk setiap undangan yang sudah Published
- Kartu WhatsApp menampilkan foto hero, nama pasangan, tanggal, dan identitas AKSA Digital Studio
- Gambar preview PNG dihasilkan dinamis tanpa menambah aset gambar baru ke repository
- Cache kartu dipisahkan per tautan personal tamu agar WhatsApp tidak memakai preview lama

✅ Phase 33 — Multi-Occasion Template Catalogue
- Koleksi templates dikelompokkan menjadi Wedding, Engagement, Birthday, dan Event
- Wedding mempertahankan 17 demo live yang sudah tersedia
- Ditambahkan 10 arah tema Engagement, 10 Birthday, dan 10 Event tanpa aset gambar baru
- Setiap arah tema baru mengarah ke order brief dengan jenis acara dan preferensi template sudah terisi
- Order brief kini dapat menyimpan semua preferensi tema baru untuk diteruskan ke WhatsApp dan dashboard admin

✅ Phase 34 — Multi-Occasion Live Template Demos
- Template018 — Petal & Promise: live demo Engagement dengan cover, countdown, host story, agenda, visual notes, RSVP, dan QR check-in proposition
- Template019 — Tiny Star: live demo Birthday dengan pengalaman halaman lengkap yang disesuaikan untuk perayaan keluarga
- Template020 — Studio Session: live demo Event dengan pengalaman halaman lengkap untuk gathering komunitas atau brand
- Ketiga visual hero dibuat sebagai aset ringan orisinal dan dipakai ulang di seluruh halaman demo
- Global wedding decor tidak diterapkan ke Template018–020 agar tiap koleksi mempertahankan karakter visualnya

---

# Phase 25 — Multi Template System

✅ 25.1 Folder Structure  
✅ 25.2 Template Types  
✅ 25.3 Template Registry  
✅ 25.4 Template Renderer  
✅ 25.5 Dashboard Template Picker  
✅ 25.6 Save Template  
✅ 25.7 Dynamic Routing  

## Notes

- Halaman publik `app/[slug]` dan preview `app/preview/[slug]` memakai `TemplateRenderer`.
- Template dipilih melalui dashboard dan disimpan ke kolom `template_id`.
- Template001 lama tidak digunakan lagi dan akan dibangun ulang sebagai template baru pada phase terpisah.

---

# Phase 26 — Template 002: Javanese / Sekar Sogan

## Completed

✅ Cover  
✅ Hero dan Countdown  
✅ Couple  
✅ Story  
✅ Event  
✅ Gallery dan Lightbox  
✅ RSVP dan Guestbook  
✅ Gift dan QRIS  
✅ Footer  
✅ Background Sekar Sogan  
✅ Ornamen dekoratif dan ambient petal motion  
✅ Ornamen mempelai bergerak opsional  
✅ Upload ornamen mempelai pria dan wanita di dashboard  
✅ Kolom database `groom_cutout` dan `bride_cutout`  
✅ Template002 aktif di Dashboard Template Picker  
✅ Preview dan halaman publik menggunakan Template002  
✅ Live Streaming dengan desain khusus Sekar Sogan  
✅ Toggle `live_stream`, judul siaran, dan tautan streaming  
✅ Dukungan embed YouTube  
✅ Live Streaming tampil di halaman publik setelah Event dan sebelum Gallery  
✅ Lokalisasi Bahasa Indonesia untuk Cover, Countdown, RSVP, dan Guestbook  

## Remaining QA

✅ Final visual QA desktop  
✅ Final visual QA mobile  
✅ Periksa konsistensi Preview dan halaman publik  
⬜ Validasi aset PNG transparan ornamen mempelai    

---

# Phase 27 — Template 003: Sundanese / Puspa Priangan

## Completed

✅ Template003 terdaftar pada Template Registry  
✅ Template003 aktif pada Dashboard Template Picker  
✅ Save Template003 ke `template_id`  
✅ Cover  
✅ Hero dan Countdown  
✅ Couple  
✅ Story  
✅ Event  
✅ Live Streaming  
✅ Gallery horizontal dan Lightbox  
✅ RSVP dan Guestbook  
✅ Gift dan QRIS  
✅ Footer  
✅ Background kanvas Puspa Priangan  
✅ Ornamen flora Priangan  
✅ Layout Event Akad kiri dan Resepsi kanan  
✅ Ornamen RSVP dan Gift  
✅ Motion ornamen RSVP dan Gift  
✅ Footer ramping dengan warna krem–sage  
✅ Toggle, judul, tautan, dan embed YouTube untuk Live Streaming  

## Remaining QA

✅ Final visual polish Couple  
✅ Final visual QA mobile  
✅ Final visual QA desktop  
✅ Periksa semua teks tetap terbaca di atas ornamen  
✅ Periksa konsistensi Preview dan halaman publik  
⬜ Uji seluruh toggle section, termasuk Live Streaming  

---

# Phase 28 — Template 004: Chinese Imperial

## Completed

✅ Template004 terdaftar dan dapat dipilih di dashboard  
✅ Cover Chinese Imperial  
✅ Hero dengan foto prewedding dan countdown  
✅ Imperial Blessing: ayat Alkitab dan inisial mempelai  
✅ Couple dengan foto mempelai mandiri dan motion zoom  
✅ Story bergaya timeline bergeser  
✅ Event Holy Matrimony dan Wedding Reception  
✅ Gallery master preview dan thumbnail horizontal  
✅ RSVP dan Guestbook  
✅ Gift dengan tab Bank Account, QRIS, dan Delivery Address  
✅ Footer ringkas  
✅ Bahasa Inggris untuk Cover, Hero, Couple, Story, dan Event  
✅ Motion kelopak bunga merah di Story  
✅ Motion ornamen pada Event  
✅ Live Streaming dengan desain khusus Chinese Imperial  
✅ DecorLayer global dinonaktifkan untuk Template004 agar ornamen tidak muncul di RSVP  
✅ Live Streaming diperbarui dengan frame imperial merah–emas, gerbang dekoratif, dan fallback tautan serasi  

---

# Phase 29 — Cross-Template QA & Production Ready

## Completed

✅ Uji RSVP, QRIS, Maps, dan musik  
✅ `npm run build` berhasil  
✅ Build berhasil setelah lokalisasi Bahasa Indonesia Template002    
✅ Live Streaming Template002 terverifikasi tampil di halaman publik  
✅ Preview dan halaman publik sudah memakai data section yang sama  
✅ Konsistensi Preview dan halaman publik Template002–004 diverifikasi  
✅ Validasi data kosong Template002–004; Gift Template002 dan Template003 tersembunyi bila semua data Gift kosong  
✅ Background CSS utama Template003 dan Template004 dikonversi ke WebP  
✅ Optimasi Next Image diaktifkan untuk AVIF/WebP dan gambar Supabase Template002–004  

## Remaining

✅ Final visual QA Template002 di desktop dan mobile  
✅ Final visual QA Template003 di desktop dan mobile  
✅ Final visual QA Template004 di desktop dan mobile    
✅ Audit aset gambar besar selesai; aset prioritas Template002–004 telah diidentifikasi  
✅ Optimasi ukuran gambar dan loading  
✅ Hapus `console.log` pengembangan  
✅ Bereskan warning ESLint yang tidak digunakan  
✅ Validasi data kosong pada seluruh template aktif  
⚠️ Audit Supabase kode selesai; RLS live belum dapat diverifikasi dari lingkungan ini karena koneksi TLS ke endpoint gagal  
✅ Implementasi Auth SSR, guard dashboard/preview, token RSVP, guestbook RPC, validasi upload, dan migration RLS/Storage selesai di kode  
✅ Pricing placeholder disembunyikan dari dashboard, route, dan sitemap untuk launch awal  
✅ Robots dan template environment deployment disiapkan untuk route admin yang tidak diindeks  
⬜ Terapkan migration Supabase, backfill owner undangan lama, dan verifikasi policy live sebelum deployment preview  
⬜ Publish / deployment production  

---

# DATABASE NOTES

Kolom yang digunakan oleh sistem template:

- `template_id`
- `groom_cutout`
- `bride_cutout`
- `live_stream_title`
- `live_stream_url`

Section yang digunakan:

- `live_stream`

---

# DEVELOPMENT RULES

- Seluruh UI Template002 hanya diubah di folder `components/templates/template-002`.
- Seluruh UI Template003 hanya diubah di folder `components/templates/template-003`.
- Seluruh UI Template004 hanya diubah di folder `components/templates/template-004`.
- Template001 ditunda dan tidak diubah sampai phase rebuild dimulai.
- `PROJECT_PROGRESS.md` diperbarui setiap bagian besar selesai.
- Hindari refactor besar saat sedang melakukan visual QA.

---

# ACTIVE NOTES

- Template001: Ditunda untuk rebuild total sebagai template baru.
- Template002: Javanese / Sekar Sogan.
- Template003: Sundanese / Puspa Priangan.
- Template004: Chinese Imperial.
- Final visual QA desktop dan mobile Template002–004 telah selesai.
- Validasi data kosong Template002–004 telah selesai; Gift kini aman untuk data pembayaran yang belum diisi.
- Warning ESLint telah diselesaikan; production build berhasil tanpa warning.
- Auth SSR serta guard dashboard/preview telah diimplementasikan; RSVP publik memakai token acak dan RPC terbatas.
- Migration RLS dan Storage siap di `supabase/migrations/20260823_auth_and_rls.sql`, tetapi belum diterapkan ke project Supabase live.
- Pricing ditunda; menu dan route placeholder disembunyikan untuk launch awal.
- Fokus berikutnya adalah menjalankan migration, backfill ownership, lalu menguji policy live sebelum deployment preview.


## 2026-09-20 — Multi-occasion demo 404 fix
- Root cause: public preview guard checked wedding-only templateCatalog, rejecting live occasion templates 018–020.
- Preview now validates allTemplateCatalog with live status; brief-only and unknown IDs remain 404.
- Added optimized WebP heroes and updated gallery/demo/component references. Existing PNG URLs also work through the legacy middleware rewrite.
- Validation: production build passed (existing unused-variable warning in template-013); local production HTTP checks passed for templates 017–020, invalid/brief-only 404s, and all six WebP/legacy PNG asset URLs.

## 2026-09-23 — Digital Invitation price update
- Digital Invitation price is Rp299.000 across landing page, pricing, order brief, and the server-side payment catalogue.
- Removed the previous Rp250.000 crossed-out launch price so the offer remains clear and accurate.
- The Vercel variable `AKSA_PRICE_DIGITAL_INVITATION_IDR` must be set to `299000` before production checkout uses the updated amount.

## 2026-09-23 — Guest list Excel import
- Dashboard Guests now offers an AKSA `.xlsx` template download and bulk guest import for up to 500 rows at a time.
- Import validates names and guest capacity, keeps WhatsApp numbers as text, skips duplicate guests, and reports skipped rows clearly.
- Imported guests use the existing protected guest insert flow, so each receives the normal RSVP token and QR check-in token from Supabase.

## 2026-12-09 — RSVP Concierge admin service
- Implemented private responsive `/concierge` workspace with Owner/operator event assignments, revocable client approval and service end date, three AKSA follow-up templates, Excel import preview and export, personalized review queue, manual WhatsApp handoff, and audited attendance recording into existing guest RSVP data.
- Added client approval screen `/dashboard/concierge-services` and staff/client navigation. Existing public invitations and guest links are preserved.
- Added six RLS-enabled private tables and service-role-only write functions in `supabase/migrations/20261209_rsvp_concierge.sql`. Migration tested in isolated PostgreSQL and applied to the production `aksa-undangan` project on 2026-12-09 with user approval.
- Added optional official WhatsApp API batch sending and signed status/reply webhook. Sending stays disabled until credentials, approved templates, webhook configuration and explicit server-side enable flag are set. No real messages sent during implementation.
- Logic, UI workflow and isolated SQL tests cover event isolation, client consent, capacity, normalized-phone dedupe, duplicate send prevention, template review and opt-out. Production account/real WhatsApp end-to-end checks remain pending configuration.
- Setup and operational limitations: `RSVP_CONCIERGE_SETUP.md`.
- Verification: TypeScript, nine logic/API tests, UI recipient-review workflow, and isolated PostgreSQL migration/security tests pass. Desktop and 390px mobile code renders inspected using fictional fixture data.
- Production schema verification: 6 Concierge tables, 6 with RLS enabled, 0 browser table grants, 0 browser execution grants for helper functions, 4 server helpers, 3 guest contact columns and 2 duplicate-prevention indexes. No public-schema table has RLS disabled. No guest messages sent or test data inserted in production.
- Full production build remains unverified locally: both original and isolated-copy builds hit Windows sandbox EPERM writing generated `.next` directories. No success claim for production build or real WhatsApp API sending; commit/push, Vercel deployment and WhatsApp account configuration still required.
