const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(file, mocks = {}) {
  const filename = path.join(root, file);
  const module = { exports: {} };
  const js = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2021, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const resolve = id => {
    if (Object.hasOwn(mocks, id)) return mocks[id];
    if (id.startsWith('@/')) return load(`${id.slice(2)}.ts`, mocks);
    if (id.startsWith('.')) return load(path.relative(root, path.resolve(path.dirname(filename), `${id}.ts`)), mocks);
    return require(id);
  };
  new Function('require', 'module', 'exports', js)(resolve, module, module.exports);
  return module.exports;
}
const core = load('lib/concierge.ts');
const importer = load('lib/conciergeImport.ts');
const excel = load('lib/conciergeExcel.ts');
const guest = { id: 1, guest_name: 'Ibu Maya', phone: '081234567890', max_guest: 2, rsvp_status: 'pending', confirmed_guest: 0, share_code: '802e050751', concierge_opt_in_at: '2026-12-09', concierge_do_not_contact: false };

test('phone normalization handles Indonesian/international formats and rejects invalid input', () => {
  assert.equal(core.normalizeConciergePhone('0812-3456-7890'), '6281234567890');
  assert.equal(core.normalizeConciergePhone('+62 812 3456 7890'), '6281234567890');
  assert.equal(core.normalizeConciergePhone('+81 90 1234 5678'), '819012345678');
  for (const invalid of ['', '123', '08abc123456789', '1e12', null]) assert.equal(core.normalizeConciergePhone(invalid), null);
});
test('follow-up eligibility excludes answered, opted-out and unconsented guests', () => {
  assert.equal(core.eligibleForFollowUp(guest), true);
  for (const override of [{ rsvp_status:'attending' }, { rsvp_status:'declined' }, { concierge_do_not_contact:true }, { concierge_opt_in_at:null }, { phone:null }, { share_code:'' }]) {
    assert.equal(core.eligibleForFollowUp({ ...guest, ...override }), false);
  }
});
test('three templates identify AKSA, include personal URL, and offer opt-out', () => {
  const messages = core.conciergeTemplates.map(t => core.buildConciergeMessage(t.id, 'Ibu Maya', 'Arga & Nara', '18 April 2027', 'https://aksa.test/acara/i/802e050751'));
  assert.equal(new Set(messages).size, 3);
  for (const message of messages) { assert.match(message, /AKSA Digital Studio/); assert.match(message, /Ibu Maya/); assert.match(message, /\/i\/802e050751/); assert.match(message, /BERHENTI/); }
  assert.throws(() => core.conciergeLink('https://aksa.test','../x','bad'));
});
test('Excel import normalizes/deduplicates phone numbers and enforces party capacity', () => {
  const rows = [
    { 'Nama Tamu':'Maya','Nomor HP':'081234567890','Maksimal Kehadiran':'2' },
    { 'Nama Tamu':'Maya duplicate','Nomor HP':'+6281234567890','Maksimal Kehadiran':'4' },
    { 'Nama Tamu':'Bima','Nomor HP':'081398765432','Maksimal Kehadiran':'11' },
    { 'Nama Tamu':'Existing','Nomor HP':'+6285798765432','Maksimal Kehadiran':'1' },
    { 'Nama Tamu':'Blank count','Nomor HP':'081111223344','Maksimal Kehadiran':'' },
  ];
  const result = importer.prepareConciergeImport(rows, [{phone:'085798765432'}]);
  assert.deepEqual(result.rows, [{ guestName:'Maya',phone:'6281234567890',maxGuest:2 }]);
  assert.equal(result.issues.length, 4);
  assert.throws(() => importer.prepareConciergeImport(Array(501).fill({}), []));
});
test('Excel exports preserve phone zero prefixes and formula-like names as inline strings', () => {
  const { unzipSync, strFromU8 } = require('fflate');
  const files = unzipSync(excel.conciergeWorkbook([['Nama Tamu','Nomor WhatsApp'],['=1+1','081234567890'],['A & <B>','+6281234567890']]));
  const worksheet = strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(worksheet,/t="inlineStr"/); assert.match(worksheet,/>081234567890</);
  assert.match(worksheet,/A &amp; &lt;B&gt;/); assert.doesNotMatch(worksheet,/<f>/);
});
test('summary separates invitations from people and excludes declined party sizes', () => {
  assert.deepEqual(core.attendanceSummary([guest,{...guest,id:2,rsvp_status:'attending',confirmed_guest:4},{...guest,id:3,rsvp_status:'declined',confirmed_guest:2}]), { invitations:3, attending:1, pending:1, declined:1, people:4 });
});
test('server scope rejects client cross-event access and unassigned operator', async () => {
  const server = load('lib/conciergeServer.ts', { 'server-only':{}, '@/lib/admin':{}, '@/lib/supabase/admin':{}, '@/lib/supabase/server':{} });
  const query = result => { const q = {select:()=>q,eq:()=>q,maybeSingle:async()=>result}; return q; };
  const event = {id:9,user_id:'client-a'};
  const actor = { owner:false,staff:true,user:{id:'operator-b'},db:{from:table=>query({data:table==='invitations'?event:null,error:null})} };
  await assert.rejects(server.scopedConciergeEvent(actor,9), /belum ditugaskan/);
  await assert.rejects(server.scopedConciergeEvent(actor,9,true), /bukan pemilik/);
  assert.equal(await server.scopedConciergeEvent({...actor,owner:true},9),event);
  assert.throws(()=>server.requireConciergeOwner(actor), /Hanya Owner/);
  assert.throws(()=>server.validateConciergeRequest(new Request('https://aksa.test/api/concierge',{headers:{origin:'https://other.test'}})), /Origin/);
});
test('WhatsApp webhook rejects forged signature before database access', async () => {
  const previous = process.env.AKSA_WA_APP_SECRET;process.env.AKSA_WA_APP_SECRET='test-secret';
  try {
    const webhook = load('app/api/concierge/webhook/route.ts',{'@/lib/supabase/admin':{createAdminClient(){throw new Error('Database must not be reached')}}});
    const response=await webhook.POST(new Request('https://aksa.test/api/concierge/webhook',{method:'POST',body:'{}',headers:{'x-hub-signature-256':'sha256=forged'}}));
    assert.equal(response.status,403);
  } finally { if(previous===undefined)delete process.env.AKSA_WA_APP_SECRET;else process.env.AKSA_WA_APP_SECRET=previous; }
});

module.exports={load,guest};

test('API sending claims once and a repeated request does not resend', async () => {
  const originalFetch=global.fetch;
  let state='prepared',networkCalls=0;
  const delivery={id:'11111111-1111-4111-8111-111111111111',guest_id:1,phone:'6281234567890',template_id:'formal',template_variables:['Ibu Maya','Arga & Nara','18 April 2027','https://aksa.test/event/i/802e050751']};
  const db={from(table){
    let update={},conditions={};
    const q={update(value){update=value;return q},eq(k,v){conditions[k]=v;return q},select(){return q},
      async maybeSingle(){if(table==='concierge_deliveries'&&conditions.status!==state)return {data:null,error:null};state=update.status??state;return {data:delivery,error:null}},
      async single(){return {data:guest,error:null}},
      then(resolve){if(conditions.status===state)state=update.status??state;return Promise.resolve({error:null}).then(resolve)},
    };return q;
  }};
  class ErrorWithStatus extends Error{constructor(message,status=400){super(message);this.status=status;}}
  const server={conciergeActor:async()=>({user:{id:'operator'},db}),scopedConciergeEvent:async()=>({id:9,status:'Published'}),conciergeService:async()=>({enabled:true}),positiveId:Number,
    validateConciergeRequest(){},whatsappConfiguration:()=>({ready:true,templates:{formal:'approved_formal'}}),conciergeAudit:async()=>{},ConciergeError:ErrorWithStatus};
  const send=load('app/api/concierge/send/route.ts',{'@/lib/conciergeServer':server});
  global.fetch=async(url,options)=>{networkCalls++;const data=JSON.parse(options.body);assert.equal(data.type,'template');assert.equal(data.template.name,'approved_formal');assert.equal(data.template.components[0].parameters.length,4);assert.equal(data.to,'6281234567890');return {ok:true,json:async()=>({messages:[{id:'test-message-id'}]})};};
  const request=()=>new Request('https://aksa.test/api/concierge/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({invitationId:9,deliveryIds:[delivery.id]})});
  try {
    assert.equal((await send.POST(request())).status,200);
    assert.equal(state,'sent');
    assert.equal((await send.POST(request())).status,200);
    assert.equal(networkCalls,1);
  }finally{global.fetch=originalFetch;}
});
