import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
// Execute our presentation templates without a browser, network, or user data.
// Visitors still receive the interactive app; crawlers also receive meaningful HTML.
// The same core runs in admin/ when staff publish products, so both paths write identical HTML.
const require=createRequire(import.meta.url);
const {pagesFor,renderApp,inject}=require('./prerender-core.js');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const run=(scripts,globals)=>{const context=vm.createContext({...globals,URL,Date,console});for(const code of scripts)vm.runInContext(code,context)};
const icons=fs.readFileSync(path.join(root,'shared','product-icons.js'),'utf8');
for(const region of ['tw','cn']){
 const dist=path.join(root,region);
 const sources={
  app:fs.readFileSync(path.join(dist,'app.js'),'utf8'),
  siteConfig:fs.readFileSync(path.join(dist,'site-config.js'),'utf8'),
  catalog:fs.readFileSync(path.join(dist,'catalog.js'),'utf8'),
  icons
 };
 const pages=pagesFor(region);
 for(const name of pages){
  const {html}=renderApp(sources,name,run);
  const filename=path.join(dist,name+'.html');
  fs.writeFileSync(filename,inject(fs.readFileSync(filename,'utf8'),html,filename));
 }
 console.log(region+': '+pages.length+' pages prerendered');
}
