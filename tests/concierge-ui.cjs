const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const React=require('react');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function fixture(){
  const event={id:9,user_id:'client',slug:'arga-nara',groom_name:'Arga',bride_name:'Nara',wedding_date:'2027-04-18',status:'Published',sections:{}};
  const service={invitation_id:9,enabled:true,consent_at:'2026-12-09',consent_by:'client',ends_at:'2099-04-18T16:59:59Z'};
  const guests=[{id:1,guest_name:'Ibu Maya',phone:'6281234567890',max_guest:2,rsvp_status:'pending',confirmed_guest:0,share_code:'802e050751',concierge_opt_in_at:'2026-12-09',concierge_do_not_contact:false},
    {id:2,guest_name:'Bapak Aditya',phone:'6281398765432',max_guest:4,rsvp_status:'pending',confirmed_guest:0,share_code:'18945958f8',concierge_opt_in_at:'2026-12-09',concierge_do_not_contact:false},
    {id:3,guest_name:'Keluarga Sari',phone:'6285798765432',max_guest:5,rsvp_status:'attending',confirmed_guest:3,share_code:'a123456789',concierge_opt_in_at:null,concierge_do_not_contact:false},
    {id:4,guest_name:'Bapak Bima',phone:'6281198765432',max_guest:2,rsvp_status:'pending',confirmed_guest:0,share_code:'b123456789',concierge_opt_in_at:null,concierge_do_not_contact:false}];
  return {catalog:{owner:true,events:[event],services:[service],members:[],assignments:[],whatsappReady:false},detail:{event,service,guests,deliveries:[],inbox:[],unassigned:[],audit:[]}};
}
function harness(){
  const data=fixture();let state=[],index=0;state[0]=data.catalog;state[1]=9;state[2]=data.detail;state[10]=false;
  const hooks={...React,useEffect(){},useRef(){return {current:null}},useCallback(fn){return fn},useState(initial){const slot=index++;if(!(slot in state))state[slot]=initial;return [state[slot],value=>{state[slot]=typeof value==='function'?value(state[slot]):value}];}};
  const cache={};
  function load(file){
    if(cache[file])return cache[file];
    const module={exports:{}};
    const source=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    new Function('require','module','exports',source)(id=>{
      if(id==='react')return hooks;
      if(id==='next/link')return {default:({href,children,...props})=>React.createElement('a',{href,...props},children)};
      if(id.endsWith('.css'))return {};
      if(id.startsWith('@/'))return load(id.slice(2)+'.ts');
      if(id.startsWith('.'))return load(path.relative(root,path.resolve(path.dirname(path.join(root,file)),id+'.ts')));
      return require(id);
    },module,module.exports);
    cache[file]=module.exports;return module.exports;
  }
  const Component=load('components/concierge/ConciergeWorkspace.tsx').default;
  global.window={location:{origin:'https://aksa.test'},open(){return {opener:null,location:{replace(){}},close(){}}}};
  function render(){index=0;return Component()}
  return {render,state,data};
}
function nodes(tree,out=[]){if(Array.isArray(tree))for(const item of tree)nodes(item,out);else if(tree&&typeof tree==='object'){out.push(tree);nodes(tree.props?.children,out);}return out;}
function text(tree){if(Array.isArray(tree))return tree.map(text).join('');if(typeof tree==='string'||typeof tree==='number')return String(tree);return tree&&typeof tree==='object'?text(tree.props?.children):'';}
function button(tree,label){const item=nodes(tree).find(n=>n.type==='button'&&text(n)===label);assert.ok(item,'Missing '+label);return item;}
async function check(){
  const h=harness();let tree=h.render();
  assert.match(text(tree),/RSVP Concierge/);
  assert.ok(button(tree,'Tinjau penerima →').props.disabled);
  const checkbox=nodes(tree).find(n=>n.type==='input'&&n.props['aria-label']==='Pilih Ibu Maya');
  checkbox.props.onChange({target:{checked:true}});tree=h.render();
  assert.equal(button(tree,'Tinjau penerima →').props.disabled,false);
  assert.equal(nodes(tree).find(n=>n.type==='input'&&n.props['aria-label']==='Pilih Bapak Bima').props.disabled,true);
  button(tree,'Tinjau penerima →').props.onClick();tree=h.render();
  assert.ok(nodes(tree).some(n=>n.props?.role==='dialog'));
  assert.match(text(tree),/Ibu Maya · \+6281234567890 · maks. 2/);
  const calls=[];
  global.fetch=async(url,options)=>{
    if(options?.method==='POST'){calls.push(JSON.parse(options.body));return {ok:true,json:async()=>({message:'Prepared'})};}
    return {ok:true,json:async()=>url.includes('?event=')?h.data.detail:h.data.catalog};
  };
  await button(tree,'Setujui & buat antrean').props.onClick();
  assert.equal(calls[0].action,'prepare');assert.deepEqual(calls[0].guestIds,[1]);assert.equal(calls[0].templateId,'reminder');
  h.state[3]='guests';h.data.catalog.whatsappReady=false;h.state[0]=h.data.catalog;tree=h.render();
  assert.ok(!nodes(tree).some(n=>n.type==='button'&&text(n).startsWith('Kirim batch API')));
  h.state[2]={...h.data.detail,service:{...h.data.detail.service,enabled:false}};tree=h.render();
  assert.equal(nodes(tree).find(n=>n.type==='input'&&n.props['aria-label']==='Pilih Ibu Maya').props.disabled,true);
  console.log('PASS: UI requires recipient review, prepares only selected guests with correct template, blocks missing opt-in/inactive service, and hides unconfigured API sending.');
}
if(require.main===module){check().catch(e=>{console.error(e);process.exitCode=1});}
module.exports={harness,nodes,text,check};
