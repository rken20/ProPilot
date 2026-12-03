import Link from "next/link";
import { staticPath } from "./paths";

/**
 * What the no-login demo adds to every page: a script that keeps the saved
 * pages working as a click-through, and a small bar saying it is a demo.
 *
 * The demo is the real app's pages saved as plain files (scripts/demo-export.ts),
 * so there is no server behind them. The script therefore:
 *  - opens every link as a saved page, including ones with "?…" (see paths.ts);
 *  - stops forms and buttons that would save, send or spend, and says so. The
 *    app's own calls get back { error: "This is a demo…" }, which each screen
 *    shows the way it shows any refusal; ones it makes by itself on load get the
 *    same answer without the note popping up;
 *  - answers the app's background page requests itself, so nothing is fetched twice.
 * Static text only; nothing typed by a visitor goes into it.
 */
export const DEMO_SCRIPT = `(function(){
var staticPath=${staticPath.toString()};
var SAVED="This is a demo. Nothing is saved or sent.";
var timer,pages=null,fetch0=window.fetch,touched=0;
addEventListener("pointerdown",function(){touched=Date.now()},true);addEventListener("keydown",function(){touched=Date.now()},true);
// The app's own calls to the server get the answer its screens already show as an error: { error: "…" }.
// The answer needs this build's id, which the export writes into each page; without it the call fails as if offline.
function refuse(){var b=window.__demoBuild;
if(!b)return Promise.reject(new TypeError("demo: nothing is saved or sent"));
return Promise.resolve(new Response("0:"+JSON.stringify({a:"$@1",q:location.search,i:false,b:b})+"\\n1:"+JSON.stringify({error:SAVED})+"\\n",{status:200,headers:{"content-type":"text/x-component"}}))}
function toast(text){var t=document.getElementById("demo-toast");if(!t)return;t.textContent=text;t.hidden=false;clearTimeout(timer);timer=setTimeout(function(){t.hidden=true},3500)}
fetch0("/demo-pages.json").then(function(r){return r.ok?r.json():null}).then(function(list){if(!Array.isArray(list))return;pages=new Set(list);
// Opened by its full address (a reload, a shared link): the host served the plain page, so open the saved "?…" version.
if(location.search&&!window.__demoQ){var to=staticPath(location.pathname,location.search);if(pages.has(to))location.replace(to+location.hash)}}).catch(function(){});
function go(url){
var plain=staticPath(url.pathname,""),full=staticPath(url.pathname,url.search);
var to=!pages||pages.has(full)?full:pages.has(plain)?plain:null;
if(to===null){toast("That isn't part of the demo.");return}
if(to===staticPath(location.pathname,location.search)&&url.hash){location.hash=url.hash;return}
location.assign(to+url.hash)}
addEventListener("click",function(e){
if(e.defaultPrevented||e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
var a=e.target&&e.target.closest?e.target.closest("a[href]"):null;
if(!a||a.target==="_blank"||a.hasAttribute("download"))return;
var url;try{url=new URL(a.href,location.href)}catch(x){return}
if(url.origin!==location.origin)return;
if(url.pathname===location.pathname&&url.search===location.search&&url.hash)return;
e.preventDefault();e.stopPropagation();go(url)},true);
addEventListener("submit",function(e){
e.preventDefault();e.stopImmediatePropagation();
var f=e.target,get=f&&f.method&&String(f.method).toLowerCase()==="get"&&!(e.submitter&&e.submitter.formAction&&/^javascript:/.test(e.submitter.formAction))&&f.getAttribute&&f.getAttribute("action")!==null&&!/^javascript:/.test(f.action);
toast(get?"Search and filters are switched off in this demo.":SAVED)},true);
window.fetch=function(input,init){
try{
var req=typeof Request!=="undefined"&&input instanceof Request?input:null;
var url=new URL(req?req.url:String(input),location.href);
if(url.origin===location.origin){
var headers=new Headers((init&&init.headers)||(req&&req.headers)||{});
var method=String((init&&init.method)||(req&&req.method)||"GET").toUpperCase();
if(headers.has("next-action")){if(Date.now()-touched<2000)toast(SAVED);return refuse()}
if(headers.has("rsc")||url.searchParams.has("_rsc")){
var prefetch=false;headers.forEach(function(v,k){if(/prefetch/i.test(k))prefetch=true});
if(prefetch)return Promise.resolve(new Response("",{status:404}));
url.searchParams.delete("_rsc");
if(url.pathname+url.search!==location.pathname+location.search)go(url);
return new Promise(function(){})}
if(method!=="GET"||url.pathname.indexOf("/api/")===0){toast(SAVED);return Promise.resolve(new Response("{}",{status:503,headers:{"content-type":"application/json"}}))}
}}catch(x){}
return fetch0.apply(this,arguments)};
})()`;

/**
 * A thin strip above every demo page saying it's a demo, and the place its
 * messages appear. It sits in the page's flow rather than floating, so it never
 * covers the app's own bars on a phone.
 */
export function DemoBar() {
  return (
    <>
      <p className="flex items-center justify-center gap-3 bg-[#0b1736] px-4 py-1.5 text-xs font-semibold text-white/90 print:hidden">
        <span className="truncate">
          Demo with sample data.<span className="max-sm:hidden"> Nothing is saved or sent.</span>
        </span>
        <Link href="/" className="shrink-0 rounded-full bg-white px-2.5 py-0.5 font-bold text-[#0c2563] hover:bg-[#eaf2ff]">
          Demo home
        </Link>
      </p>
      <p
        id="demo-toast"
        role="status"
        aria-live="polite"
        hidden
        suppressHydrationWarning
        className="fixed inset-x-3 bottom-24 z-[80] mx-auto w-fit max-w-[calc(100%-1.5rem)] rounded-2xl bg-[#0b1736] px-4 py-3 text-center text-sm font-semibold text-white shadow-[0_18px_40px_-12px_rgb(0_0_0/0.6)] lg:bottom-8 print:hidden"
      />
    </>
  );
}
