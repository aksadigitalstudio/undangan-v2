import Navbar from "../../components/Navbar";
import Sidebar from "../../components/Sidebar";
import { isAksaAdmin } from "@/lib/admin";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const showOrders = isAksaAdmin(user?.email);
  let showConcierge = showOrders;
  if (user && !showConcierge) {
    try {
      const { data } = await createAdminClient().from("concierge_members").select("user_id").eq("user_id", user.id).eq("active", true).maybeSingle();
      showConcierge = Boolean(data);
    } catch { /* Optional module must not block the existing dashboard. */ }
  }

  return (
    <div className="flex min-h-screen bg-[#f4f5f8]">
      <Sidebar showOrders={showOrders} showConcierge={showConcierge} />

      <div className="min-w-0 flex-1">
        <Navbar showOrders={showOrders} showConcierge={showConcierge} />

        <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
