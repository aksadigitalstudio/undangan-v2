import { createHmac,timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
export const runtime="nodejs";
export const maxDuration=60;
export async function GET(request:Request){
  const query=new URL(request.url).searchParams;
  if(process.env.AKSA_WA_VERIFY_TOKEN&&query.get("hub.mode")==="subscribe"&&query.get("hub.verify_token")===process.env.AKSA_WA_VERIFY_TOKEN)
    return new Response(query.get("hub.challenge")??"",{headers:{"Content-Type":"text/plain"}});
  return new Response("Forbidden",{status:403});
}
type WebhookStatus={id:string;status:string;recipient_id?:string;biz_opaque_callback_data?:string};
type WebhookMessage={id:string;from?:string;type:string;text?:{body?:string};button?:{text?:string};context?:{id?:string}};
type WebhookValue={metadata?:{phone_number_id?:string};statuses?:WebhookStatus[];messages?:WebhookMessage[]};
export async function POST(request:Request){
  const secret=process.env.AKSA_WA_APP_SECRET;
  if(!secret)return new Response("Not configured",{status:503});
  const raw=await request.text();
  const signature=request.headers.get("x-hub-signature-256")??"";
  const expected=`sha256=${createHmac("sha256",secret).update(raw).digest("hex")}`;
  if(!/^sha256=[0-9a-f]{64}$/.test(signature)||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return new Response("Forbidden",{status:403});
  try{
    const body=JSON.parse(raw) as {entry?:{changes?:{value?:WebhookValue}[]}[]};
    const db=createAdminClient();
    for(const entry of body.entry??[])for(const change of entry.changes??[]){
      const value=change.value;
      if(!value||value.metadata?.phone_number_id!==process.env.AKSA_WA_PHONE_NUMBER_ID)continue;
      for(const s of value.statuses??[]){
        if(!["sent","delivered","read","failed"].includes(s.status))continue;
        let query=db.from("concierge_deliveries").select("id,status,phone");
        query=s.biz_opaque_callback_data&&/^[0-9a-f-]{36}$/i.test(s.biz_opaque_callback_data)
          ?query.eq("id",s.biz_opaque_callback_data):query.eq("provider_message_id",s.id);
        const {data:d,error}=await query.maybeSingle();if(error)throw error;
        if(!d||s.recipient_id&&s.recipient_id!==d.phone)continue;
        const rank:Record<string,number>={sending:0,uncertain:0,sent:1,delivered:2,read:3,failed:1};
        if(!(d.status in rank)||rank[s.status]<rank[d.status]||s.status==="failed"&&["delivered","read"].includes(d.status))continue;
        const {error:updateError}=await db.from("concierge_deliveries").update({status:s.status,provider_message_id:s.id,updated_at:new Date().toISOString()}).eq("id",d.id).eq("status",d.status);
        if(updateError)throw updateError;
      }
      for(const m of value.messages??[]){
        const text=m.text?.body??m.button?.text??`[Pesan ${m.type}; periksa di WhatsApp]`;
        const phone=m.from??"";
        if(!/^[1-9]\d{7,14}$/.test(phone))continue;
        // Only a reply explicitly tied to an outbound message can be attached
        // to an event. A phone may belong to guests across multiple clients.
        const {data:parent,error:parentError}=m.context?.id
          ?await db.from("concierge_deliveries").select("guest_id,invitation_id,phone").eq("provider_message_id",m.context.id).eq("phone",phone).maybeSingle()
          :{data:null,error:null};
        if(parentError)throw parentError;
        const {error:inboxError}=await db.from("concierge_inbox").upsert({provider_message_id:m.id,phone,message:text.slice(0,4000),invitation_id:parent?.invitation_id??null,guest_id:parent?.guest_id??null},{onConflict:"provider_message_id",ignoreDuplicates:true});
        if(inboxError)throw inboxError;
        if(/^(berhenti|stop|unsubscribe)$/i.test(text.trim())){
          // Match normalized variants of existing phone numbers as well.
          const {error:stopError}=await db.rpc("concierge_stop_contact",{p_phone:phone});
          if(stopError)throw stopError;
        }
      }
    }
    return NextResponse.json({received:true});
  }catch(error){console.error("Concierge webhook failed",error instanceof Error?error.name:"database failure");return new Response("Retry later",{status:503});}
}
