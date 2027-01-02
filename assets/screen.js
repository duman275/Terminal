"use strict";
(()=>{
const key="cybernetic-screen-v1",root=document.documentElement;
const supported=!!(isSecureContext&&window.PublicKeyCredential&&navigator.credentials&&crypto.subtle);
const random=()=>crypto.getRandomValues(new Uint8Array(32));
const encode=v=>btoa(String.fromCharCode(...new Uint8Array(v)));
const decode=v=>Uint8Array.from(atob(v),c=>c.charCodeAt(0));
const config=()=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
let active=!!config()?.id;
const enabled=()=>active;
const digest=async s=>encode(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(s)));
let maskOnly=false,panel,timer;
function hide(){
  root.removeAttribute("data-locked");panel?.remove();panel=null;maskOnly=false;arm();
}
function arm(){clearTimeout(timer);if(enabled()&&!panel)timer=setTimeout(lock,300000)}
async function verify(c){
  const challenge=random();
  const cred=await navigator.credentials.get({publicKey:{challenge,allowCredentials:[{type:"public-key",id:decode(c.id)}],timeout:60000,userVerification:"required"}});
  const r=cred.response,data=new Uint8Array(r.authenticatorData);
  const client=JSON.parse(new TextDecoder().decode(r.clientDataJSON));
  if(encode(cred.rawId)!==c.id||client.type!=="webauthn.get"||client.origin!==location.origin||
    client.challenge!==encode(challenge).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"")||
    (data[32]&5)!==5||encode(data.slice(0,32))!==await digest(location.hostname))throw Error("Doğrulanamadı");
  const hash=await crypto.subtle.digest("SHA-256",r.clientDataJSON);
  const signed=Uint8Array.from([...data,...new Uint8Array(hash)]);
  const pub=await crypto.subtle.importKey("spki",decode(c.pub),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
  const der=new Uint8Array(r.signature),sig=new Uint8Array(64);
  let p=2;
  for(const end of [32,64]){
    if(der[p++]!==2)throw Error("İmza");
    const len=der[p++];if(!len||len>33)throw Error("İmza");
    const value=der.slice(p,p+len).slice(-32);sig.set(value,end-value.length);p+=len;
  }
  if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},pub,sig,signed))throw Error("İmza doğrulanamadı");
}
function lock(mask=false){
  if(!mask&&!enabled())return;
  if(panel){if(!mask&&maskOnly){panel.remove();panel=null}else return}
  maskOnly=mask;root.setAttribute("data-locked","");
  window.PA?.cyraStop?.();
  if(!document.body)return;
  document.querySelectorAll("dialog[open]").forEach(x=>x.close());
  panel=document.createElement("div");panel.id="deviceCurtain";
  const title=document.createElement("h2"),open=document.createElement("button"),message=document.createElement("p");
  title.textContent=mask?"Ekran gizli":"Cybernetic kilitli";
  open.className="btn";open.textContent=mask?"Ekranı göster":"Cihazla doğrula";
  open.onclick=async()=>{
    if(maskOnly&&!enabled())return hide();
    open.disabled=true;
    try{await verify(config());hide()}catch{message.textContent="Doğrulama tamamlanamadı. Tekrar dene."}
    finally{open.disabled=false}
  };
  panel.append(title,open,message);
  if(enabled()){
    const recover=document.createElement("button");recover.className="btn";recover.textContent="Kurtarma kodunu kullan";
    recover.onclick=async()=>{
      const code=prompt("Kilit kurulumunda sakladığın kurtarma kodu");
      if(!code)return;
      if(await digest(code.trim())!==config()?.recovery){message.textContent="Kod geçersiz.";return}
      localStorage.removeItem(key);active=false;hide();
    };
    panel.append(recover);
  }
  document.body.append(panel);open.focus();
}
async function enable(){
  if(!supported||enabled())return;
  if(!await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable())throw Error("Cihaz doğrulaması yok");
  const credential=await navigator.credentials.create({publicKey:{challenge:random(),rp:{name:"Cybernetic"},
    user:{id:random(),name:"Cybernetic",displayName:"Cybernetic"},pubKeyCredParams:[{type:"public-key",alg:-7}],
    authenticatorSelection:{authenticatorAttachment:"platform",userVerification:"required"},timeout:60000}});
  const pub=credential.response.getPublicKey?.();
  if(!pub)throw Error("Desteklenmiyor");
  const c={id:encode(credential.rawId),pub:encode(pub)};
  await verify(c);
  const code=encode(random()).slice(0,24);
  if(prompt("Kurtarma kodunu güvenli bir yere kaydet ve Tamam’a dokun. İptal edersen kilit açılmaz.",code)!==code)return;
  c.recovery=await digest(code);localStorage.setItem(key,JSON.stringify(c));active=true;arm();
}
window.deviceScreen={enabled,supported,enable,lock:()=>lock(),mask:()=>lock(true),disable:async()=>{await verify(config());localStorage.removeItem(key);active=false;hide()}};
if(enabled()){root.setAttribute("data-locked","");document.addEventListener("DOMContentLoaded",()=>lock(),{once:true})}
document.addEventListener("visibilitychange",()=>{if(document.hidden&&enabled())lock()});
for(const type of ["pointerdown","keydown","wheel"])document.addEventListener(type,()=>{if(!panel)arm()},{passive:true});
window.addEventListener("storage",e=>{if(e.key===key){active=!!config()?.id;if(enabled())lock();else hide()}});
})();
