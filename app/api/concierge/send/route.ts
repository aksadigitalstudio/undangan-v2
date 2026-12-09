import { NextResponse } from "next/server";
import { conciergeActor, conciergeAudit, ConciergeError, conciergeService, positiveId, scopedConciergeEvent, validateConciergeRequest, whatsappConfiguration } from "@/lib/conciergeServer";
import { eligibleForFollowUp, normalizeConciergePhone, type ConciergeGuest, type ConciergeTemplate } from "@/lib/concierge";
export const runtime="nodejs";
export const maxDuration=60;
export async function POST(request:Request){
  try {
    validateConciergeRequest(request);
    const actor=await conciergeActor();
    const body=await request.json();
    const id=positiveId(body.invitationId);
    const event=await scopedConciergeEvent(actor,id);
    await conciergeService(actor,id,true);
    const config=whatsappConfiguration();
    if(!config.ready)throw new ConciergeError("WhatsApp API belum diaktifkan. Gunakan pengiriman manual sampai koneksi dan template resmi siap.",409);
    if(event.status!=="Published")throw new ConciergeError("Undangan belum dipublikasikan.");
    if(!Array.isArray(body.deliveryIds)||body.deliveryIds.length<1||body.deliveryIds.length>10||body.deliveryIds.some((v:unknown)=>typeof v!=="string"||!/^[0-9a-f-]{36}$/i.test(v)))throw new ConciergeError("Pilih 1–10 pesan dari antrean.");
    let sent=0,skipped=0,failed=0;
    const started=Date.now();
    for(const deliveryId of new Set<string>(body.deliveryIds)){
      if(Date.now()-started>42000)break;
      // Compare-and-swap makes concurrent clicks/operators claim each message
      // once. Unknown network outcomes are not retried automatically.
      const {data:d,error:claimError}=await actor.db.from("concierge_deliveries").update({status:"sending",updated_at:new Date().toISOString()})
        .eq("id",deliveryId).eq("invitation_id",id).eq("status","prepared").select("*").maybeSingle();
      if(claimError)throw claimError;
      if(!d){skipped++;continue;}
      let accepted=false;
      try {
        await scopedConciergeEvent(actor,id);
        await conciergeService(actor,id,true);
        const {data:g,error:guestError}=await actor.db.from("guests").select("*").eq("id",d.guest_id).eq("invitation_id",id).single();
        if(guestError||!g||!eligibleForFollowUp(g as ConciergeGuest)||normalizeConciergePhone(g.phone)!==d.phone) {
          const {error}=await actor.db.from("concierge_deliveries").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",d.id).eq("status","sending");
          if(error)throw error;
          skipped++;continue;
        }
        if(!Array.isArray(d.template_variables)||d.template_variables.length!==4||d.template_variables.some((v:unknown)=>typeof v!=="string"))throw new ConciergeError("Parameter template perlu diperiksa.");
        const response=await fetch(`https://graph.facebook.com/${process.env.AKSA_WA_API_VERSION}/${process.env.AKSA_WA_PHONE_NUMBER_ID}/messages`,{
          method:"POST",headers:{Authorization:`Bearer ${process.env.AKSA_WA_ACCESS_TOKEN}`,"Content-Type":"application/json"},signal:AbortSignal.timeout(8000),
          body:JSON.stringify({messaging_product:"whatsapp",to:d.phone,type:"template",biz_opaque_callback_data:d.id,
            template:{name:config.templates[d.template_id as ConciergeTemplate],language:{code:process.env.AKSA_WA_TEMPLATE_LANGUAGE??"id"},
              components:[{type:"body",parameters:d.template_variables.map((text:string)=>({type:"text",text}))}]}}),
        });
        const payload=await response.json();
        const messageId=payload.messages?.[0]?.id;
        accepted=response.ok&&Boolean(messageId);
        const {error}=await actor.db.from("concierge_deliveries").update({status:accepted?"sent":response.ok?"uncertain":"failed",provider_message_id:messageId??null,updated_at:new Date().toISOString()})
          .eq("id",d.id).eq("status","sending");
        if(error)throw error;
        if(accepted)sent++;else failed++;
        await conciergeAudit(actor,id,"api_send",{delivery_id:d.id,accepted,provider_error_code:payload.error?.code??null});
      } catch(error) {
        await actor.db.from("concierge_deliveries").update({status:"uncertain",updated_at:new Date().toISOString()}).eq("id",d.id).eq("status","sending");
        console.error("Concierge send requires review",d.id,error instanceof Error?error.name:"failure");
        failed++;
        // Stop the batch on ambiguous outcomes; operator must review before
        // any additional sends. Never auto-resend the uncertain message.
        break;
      }
    }
    return NextResponse.json({message:`${sent} pesan diterima API, ${skipped} dilewati, ${failed} perlu diperiksa. Antrean tersisa belum dikirim.`},{headers:{"Cache-Control":"no-store"}});
  } catch(error){
    if(error instanceof ConciergeError)return NextResponse.json({message:error.message},{status:error.status});
    console.error("Concierge send failed",error);
    return NextResponse.json({message:"Pengiriman belum dapat diproses. Muat ulang dan periksa riwayat sebelum mencoba lagi."},{status:503});
  }
}
