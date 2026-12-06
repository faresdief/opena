(function(){
"use strict";
var D=document;
function q(s){return D.querySelector(s)}
var viewEl=q("#view"),pagesEl=q("#pages"),infoEl=q("#info"),toastEl=q("#toast"),errEl=q("#err"),dbgEl=q("#dbg"),homeEl=q("#home"),nameEl=q("#name"),loadEl=q("#load"),loadTxt=q("#loadtxt");
var pdfDoc=null,pages=[],scale=1,aspect=1.414,queue=[],busy=false,docKey="",lastErr="";

function toast(m){if(!toastEl){return}toastEl.textContent=m;toastEl.className="on";clearTimeout(toast.t);toast.t=setTimeout(function(){toastEl.className=""},2200)}
function showErr(m){lastErr=String(m||"Unknown error");if(errEl){errEl.textContent=lastErr;errEl.style.display="block"}}
function clearErr(){if(errEl){errEl.style.display="none";errEl.textContent=""}}
function loading(on,txt){if(loadTxt&&txt){loadTxt.textContent=txt}if(loadEl){loadEl.className=on?"on":""}}
function save(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}
function load(k){try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}}
function pw(){var w=viewEl.clientWidth;if(w>900){w=900}return w-12}
function layout(){var w=pw()*scale,i,p;for(i=0;i<pages.length;i++){p=pages[i];p.box.style.width=w+"px";p.box.style.height=Math.round(w*aspect)+"px";p.key=""}}
function current(){var mid=viewEl.scrollTop+viewEl.clientHeight/4,i,b;for(i=0;i<pages.length;i++){b=pages[i].box;if(b.offsetTop+b.offsetHeight>mid){return i+1}}return pages.length||1}
function goPage(n){n=Math.max(1,Math.min(pages.length,n));if(pages[n-1]){viewEl.scrollTop=pages[n-1].box.offsetTop-4}}
function inQueue(o){for(var i=0;i<queue.length;i++){if(queue[i]===o){return true}}return false}

function pump(){
  if(busy||!queue.length||!pdfDoc){return}
  var it=queue.shift();
  var want=scale+"|"+pw();
  if(it.key===want){pump();return}
  busy=true;it.key=want;
  pdfDoc.getPage(it.n).then(function(page){
    var w=pw()*scale;
    var dpr=Math.min(window.devicePixelRatio||1,1.5);
    var v1=page.getViewport({scale:1});
    var vp=page.getViewport({scale:w/v1.width*dpr});
    var cv=it.cv;
    cv.width=Math.floor(vp.width);cv.height=Math.floor(vp.height);cv.style.width="100%";
    it.box.style.height=Math.round(w*vp.height/vp.width)+"px";
    return page.render({canvasContext:cv.getContext("2d"),viewport:vp}).promise;
  }).then(function(){busy=false;pump()},function(){busy=false;it.key="";pump()});
}

function scan(){
  var top=viewEl.scrollTop,h=viewEl.clientHeight,i,it,b,t,bt;
  for(i=0;i<pages.length;i++){
    it=pages[i];b=it.box;t=b.offsetTop;bt=t+b.offsetHeight;
    if(bt>top-h&&t<top+h*2){if(it.key!==scale+"|"+pw()&&!inQueue(it)){queue.push(it)}}
    else if((bt<top-h*3||t>top+h*4)&&it.key){it.cv.width=1;it.cv.height=1;it.key=""}
  }
  pump();
}

function zoom(s){
  scale=Math.max(0.5,Math.min(3,s));
  var c=current();
  layout();queue=[];goPage(c);scan();
}

function openDoc(buf,name,key){
  if(!window.pdfjsLib){showErr("The PDF engine did not load on this device. Tap ? for details.");return}
  clearErr();docKey=key||"";
  if(nameEl){nameEl.textContent=name||""}
  if(name){D.title=name}
  loading(true,"Opening\u2026");
  setTimeout(function(){
    var task;
    try{task=window.pdfjsLib.getDocument({data:new Uint8Array(buf),verbosity:0})}
    catch(e){loading(false);showErr("Engine error: "+(e&&e.message?e.message:e));return}
    task.promise.then(function(doc){
      return doc.getPage(1).then(function(p1){return{pdf:doc,p1:p1}});
    }).then(function(r){
      var doc=r.pdf,i,n,box,cv,v1;
      if(pdfDoc){try{pdfDoc.destroy()}catch(e){}}
      pdfDoc=doc;pagesEl.innerHTML="";pages=[];queue=[];scale=1;
      if(homeEl){homeEl.style.display="none"}
      v1=r.p1.getViewport({scale:1});aspect=v1.height/v1.width;
      for(n=1;n<=doc.numPages;n++){
        box=D.createElement("div");box.className="page";
        cv=D.createElement("canvas");box.appendChild(cv);pagesEl.appendChild(box);
        pages.push({n:n,box:box,cv:cv,key:""});
      }
      layout();
      if(infoEl){infoEl.textContent="1 / "+doc.numPages}
      var saved=load("a6:"+docKey);
      if(saved&&saved>1){goPage(saved);toast("Back to page "+saved)}else{viewEl.scrollTop=0}
      loading(false);scan();
    })["catch"](function(e){
      loading(false);
      showErr("Can't open this PDF: "+(e&&e.message?e.message:String(e)));
    });
  },80);
}

function openFile(f){
  if(!f){return}
  if(f.size>100*1024*1024){showErr("This file is too big for this device ("+Math.round(f.size/1048576)+" MB).");return}
  var fr=new FileReader();
  fr.onload=function(){openDoc(fr.result,f.name,f.name+"|"+f.size+"|"+f.lastModified)};
  fr.onerror=function(){showErr("Can't read this file.")};
  fr.readAsArrayBuffer(f);
}

function openIntent(){
  var x=new XMLHttpRequest();
  x.open("GET","__open",true);
  x.responseType="arraybuffer";
  x.onload=function(){
    if(x.status!==200||!x.response||!x.response.byteLength){showErr("Can't read the file you picked. Open it from inside the app instead.");return}
    var nm="document.pdf",h=null;
    try{h=x.getResponseHeader("X-Name")}catch(e){}
    if(h){try{nm=decodeURIComponent(h)}catch(e){nm=h}}
    openDoc(x.response,nm,nm+"|"+x.response.byteLength+"|0");
  };
  x.onerror=function(){showErr("Can't read the file you picked. Open it from inside the app instead.")};
  try{x.send()}catch(e){showErr("Can't read the file you picked. Open it from inside the app instead.")}
}

var fileEl=q("#file");
if(fileEl){fileEl.onchange=function(e){var t=e.target||e;if(t.files&&t.files[0]){openFile(t.files[0])}t.value=""}}
var btnOpen=q("#open"),btnOpen2=q("#open2");
function pick(){if(fileEl){fileEl.click()}}
if(btnOpen){btnOpen.onclick=pick}
if(btnOpen2){btnOpen2.onclick=pick}
q("#zm").onclick=function(){zoom(scale/1.25)};
q("#zp").onclick=function(){zoom(scale*1.25)};
q("#fit").onclick=function(){zoom(1)};
q("#go").onclick=function(){if(!pdfDoc){return}var v=parseInt(prompt("Go to page (1-"+pages.length+")"),10);if(v){goPage(v)}};

var THEMES=["light","sepia","dark"],theme=load("a6:theme")||"light";
function applyTheme(){D.body.className="t-"+theme}
applyTheme();
q("#theme").onclick=function(){theme=THEMES[(THEMES.indexOf?THEMES.indexOf(theme):0)+1]||THEMES[0];save("a6:theme",theme);applyTheme()};
q("#dbgbtn").onclick=function(){
  if(!dbgEl){return}
  if(dbgEl.className==="on"){dbgEl.className="";return}
  var lib=window.pdfjsLib;
  dbgEl.textContent="Opena a6 v1.1"+
    "\nEngine: "+(lib?lib.version:"NOT LOADED")+
    "\nWorker: "+(window.pdfjsWorker?"main thread":"separate")+
    "\nPages: "+(pages.length||"-")+
    "\nLast error: "+(lastErr||"none")+
    "\nUA: "+navigator.userAgent;
  dbgEl.className="on";
};

var H;
viewEl.addEventListener("scroll",function(){
  clearTimeout(H);
  H=setTimeout(function(){
    if(!pdfDoc){return}
    scan();
    var c=current();
    if(infoEl){infoEl.textContent=c+" / "+pages.length}
    if(docKey){save("a6:"+docKey,c)}
  },120);
},false);

window.addEventListener("resize",function(){if(pdfDoc){zoom(scale)}},false);

if(location.search.indexOf("open")>=0){openIntent()}
})();
