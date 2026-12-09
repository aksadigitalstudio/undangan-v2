"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ClipboardList, KeyRound, LayoutDashboard, LogOut, MailPlus } from "lucide-react";
import { supabase } from "@/lib/supabase";
import AksaBrand from "@/components/AksaBrand";

const mobileNavigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/dashboard/invitations", label: "Invitations", icon: MailPlus },
  { href: "/dashboard/account", label: "Account", icon: KeyRound },
  { href: "/dashboard/concierge-services", label: "Bantuan RSVP", icon: ClipboardList },
  { href: "/dashboard/orders", label: "Order briefs", icon: ClipboardList },
];

export default function Navbar({ showOrders = false, showConcierge = false }: { showOrders?: boolean; showConcierge?: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [email, setEmail] = useState("Admin");
  const visibleNavigation = showOrders ? mobileNavigation : mobileNavigation.filter((item) => item.href !== "/dashboard/orders");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user?.email) setEmail(data.user.email);
    });
  }, []);

  async function handleSignOut() {
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <nav className="sticky top-0 z-40 border-b border-[#182235]/10 bg-white/95 backdrop-blur-xl">
      <div className="flex h-16 items-center justify-between px-4 sm:px-6">
        <Link href="/dashboard" className="lg:hidden" aria-label="AKSA dashboard"><AksaBrand /></Link>
        <p className="hidden text-sm font-medium text-[#687184] lg:block">Your invitation workspace</p>

        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <span className="hidden max-w-48 truncate text-sm font-medium text-[#687184] sm:block">{email}</span>
          <button
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-[#182235]/12 px-3 py-2 text-xs font-bold text-[#182235] transition hover:bg-[#f8f5ef] sm:px-4 sm:text-sm"
          >
            <LogOut size={15} /> <span className="hidden sm:inline">Sign out</span>
          </button>
          <AksaBrand monogramOnly className="h-9 w-9 overflow-hidden rounded-full border border-[#182235]/10 bg-[#fcfaf7] p-1" />
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto border-t border-[#182235]/8 px-4 py-2.5 lg:hidden">
        {showConcierge && <Link href="/concierge" className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#182235] px-3.5 py-2 text-xs font-bold text-white"><ClipboardList size={14}/>RSVP Concierge</Link>}
        {visibleNavigation.map(({ href, label, icon: Icon, exact }) => {
          const active = exact ? pathname === href : pathname.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-xs font-bold transition ${active ? "bg-[#182235] text-white" : "bg-[#f4f5f8] text-[#657087]"}`}
            >
              <Icon size={14} /> {label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
