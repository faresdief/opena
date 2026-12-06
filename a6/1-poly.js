(function(g){
var P=String.prototype,A=Array.prototype,O=Object;
function rep(s,n){var r='';while(r.length<n){r+=s}return r}
function owns(o,k){return O.prototype.hasOwnProperty.call(o,k)}
if(!O.assign){O.assign=function(t){if(t===null||t===undefined)throw new TypeError('Cannot convert undefined or null to object');var o=O(t);for(var i=1;i<arguments.length;i++){var s=arguments[i];if(s!==null&&s!==undefined){for(var k in s){if(owns(s,k)){o[k]=s[k]}}}}return o}}
if(!O.entries){O.entries=function(o){var r=[];for(var k in o){if(owns(o,k)){r.push([k,o[k]])}}return r}}
if(!O.values){O.values=function(o){var r=[];for(var k in o){if(owns(o,k)){r.push(o[k])}}return r}}
if(!O.fromEntries){O.fromEntries=function(it){var r={},i;if(it&&typeof it.length==='number'){for(i=0;i<it.length;i++){r[it[i][0]]=it[i][1]}return r}if(it&&typeof it.forEach==='function'){it.forEach(function(v,k){r[k]=v});return r}return r}}
if(!O.getOwnPropertyDescriptors){O.getOwnPropertyDescriptors=function(o){var r={},n=O.getOwnPropertyNames(o),i;for(i=0;i<n.length;i++){r[n[i]]=O.getOwnPropertyDescriptor(o,n[i])}return r}}
if(!A.from){A.from=function(src,fn,thisArg){var out=[],i,v,it,st;if(src===null||src===undefined)throw new TypeError('Array.from requires an array-like object');if(typeof src.length==='number'){for(i=0;i<src.length;i++){v=src[i];out.push(fn?fn.call(thisArg,v,i):v)}return out}if(typeof Symbol!=='undefined'&&src[Symbol.iterator]){it=src[Symbol.iterator]();while(true){st=it.next();if(st.done)break;out.push(st.value)}}if(fn){for(i=0;i<out.length;i++){out[i]=fn.call(thisArg,out[i],i)}}return out}}
if(!A.of){A.of=function(){return A.prototype.slice.call(arguments)}}
if(!A.includes){A.includes=function(x,i){var n=this.length>>>0,k=i||0,e;if(k<0){k=Math.max(n+k,0)}for(;k<n;k++){e=this[k];if(e===x||(e!==e&&x!==x)){return true}}return false}}
if(!A.fill){A.fill=function(v,s,e){var n=this.length>>>0,i;s=s===undefined?0:(s<0?Math.max(n+s,0):s);e=e===undefined?n:(e<0?Math.max(n+e,0):e);for(i=s;i<e;i++){this[i]=v}return this}}
if(!A.find){A.find=function(f,t){var n=this.length>>>0,i;for(i=0;i<n;i++){if(f.call(t,this[i],i,this)){return this[i]}}return undefined}}
if(!A.findIndex){A.findIndex=function(f,t){var n=this.length>>>0,i;for(i=0;i<n;i++){if(f.call(t,this[i],i,this)){return i}}return -1}}
if(!A.flat){A.flat=function d(n){n=n===undefined?1:n;return this.reduce(function(a,v){return a.concat(A.isArray(v)&&n>0?d.call(v,n-1):v)},[])}}
if(!A.flatMap){A.flatMap=function(f,t){return this.map(f,t).flat()}}
if(!A.at){A.at=function(i){var n=this.length>>>0;return this[i<0?n+i:i]}}
if(!P.includes){P.includes=function(s,i){return this.indexOf(s,i||0)!==-1}}
if(!P.padStart){P.padStart=function(n,s){var t=String(this);s=s===undefined?' ':String(s);if(t.length>=n||!s){return t}return rep(s,n-t.length).slice(0,n-t.length)+t}}
if(!P.padEnd){P.padEnd=function(n,s){var t=String(this);s=s===undefined?' ':String(s);if(t.length>=n||!s){return t}return t+rep(s,n-t.length).slice(0,n-t.length)}}
if(!P.trimStart){P.trimStart=function(){return this.replace(/^\s+/,'')}}
if(!P.trimEnd){P.trimEnd=function(){return this.replace(/\s+$/,'')}}
if(!P.replaceAll){P.replaceAll=function(a,b){return typeof a==='string'?this.split(a).join(b):this.replace(a,b)}}
if(!String.fromCodePoint){String.fromCodePoint=function(){var r='',i,c;for(i=0;i<arguments.length;i++){c=arguments[i];if(c>65535){c-=65536;r+=String.fromCharCode((c>>10)+55296,(c%1024)+10240)}else{r+=String.fromCharCode(c)}}return r}}
if(!Number.isInteger){Number.isInteger=function(v){return typeof v==='number'&&isFinite(v)&&Math.floor(v)===v}}
if(!Number.isFinite){Number.isFinite=function(v){return typeof v==='number'&&isFinite(v)}}
if(!Number.isNaN){Number.isNaN=function(v){return typeof v==='number'&&v!==v}}
if(g.Promise){
if(!Promise.prototype.finally){Promise.prototype.finally=function(f){var C=this.constructor;return this.then(function(v){return C.resolve(f()).then(function(){return v})},function(e){return C.resolve(f()).then(function(){throw e})})}}
if(!Promise.allSettled){Promise.allSettled=function(a){return Promise.all(A.from(a).map(function(p){return Promise.resolve(p).then(function(v){return{status:'fulfilled',value:v}},function(r){return{status:'rejected',reason:r}})}))}}}
if(g.Blob&&g.FileReader&&!g.Blob.prototype.arrayBuffer){g.Blob.prototype.arrayBuffer=function(){var b=this;return new Promise(function(res,rej){var f=new g.FileReader();f.onload=function(){res(f.result)};f.onerror=function(){rej(f.error)};f.readAsArrayBuffer(b)})}}
})(typeof self!=='undefined'?self:this);
