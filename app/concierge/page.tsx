import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import ConciergeWorkspace from "@/components/concierge/ConciergeWorkspace";
export default async function ConciergePage() {
  const session = await createClient();
  const { data: { user } } = await session.auth.getUser();
  if (!user) redirect("/login?next=/concierge");
  return <ConciergeWorkspace />;
}
