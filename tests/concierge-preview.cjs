// Visual QA from the actual component + CSS using fictional fixture state.
// Generates review-only static HTML; does not add any demo to production routes.
const fs=require('node:fs');
const path=require('node:path');
const ReactDOM=require('react-dom/server');
const {harness}=require('./concierge-ui.cjs');
const output=path.resolve(process.argv[2]);
fs.mkdirSync(output,{recursive:true});
const h=harness();h.state[7]=[1,2];
const css=fs.readFileSync(path.join(__dirname,'../components/concierge/concierge.css'),'utf8');
const reset='*{box-sizing:border-box}body{margin:0}button,input,select,textarea{font:inherit;color:inherit}button{background:none;border:0;padding:0}p,h1,h2,h3{margin:0}a{color:inherit;text-decoration:none}input,select,textarea{border:0}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0)}';
const head='<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AKSA Concierge QA</title>';
fs.writeFileSync(path.join(output,'view.html'),'<!doctype html><html lang="id">'+head+'<style>'+reset+css+'</style>'+ReactDOM.renderToStaticMarkup(h.render())+'</html>');
for(const mobile of [false,true]){
  const style='body{margin:0;background:#dfe4eb;font:14px Arial;color:#182235}header{height:42px;padding:12px 20px;background:white}a{margin-right:25px;color:#182235}.frame{margin:15px auto;width:'+(mobile?'390':'1420')+'px;height:1400px;background:white;'+(mobile?'border:1px solid #abb5c4;border-radius:20px;overflow:hidden':'transform:scale(.7);transform-origin:top left;margin-left:15px')+'}iframe{width:100%;height:100%;border:0}';
  fs.writeFileSync(path.join(output,mobile?'mobile.html':'desktop.html'),'<!doctype html><html lang="id">'+head+'<style>'+style+'</style><header>QA • kode aplikasi / data contoh — <a href="desktop.html">Desktop</a><a href="mobile.html">Mobile</a></header><div class="frame"><iframe src="view.html"></iframe></div></html>');
}
console.log('Rendered desktop/mobile fixture previews to '+output);
