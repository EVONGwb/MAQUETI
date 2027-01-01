import React,{useEffect,useRef,useState} from "react";
import {fetchCampaigns} from "../services/api";

function safeLink(value){
  if(typeof value!=="string" || !/^(https:\/\/|\/(?!\/))/.test(value))return false;
  try {
    const url=new URL(value,location.origin);
    return (url.protocol==="https:" || url.origin===location.origin) && !url.username && !url.password;
  } catch {return false;}
}
export function validCreative(c){
  return typeof c?.title==="string" && c.title.trim() && safeLink(c.href) && (!c.imageUrl || safeLink(c.imageUrl));
}
export function Sponsor({creative:c}){
  if(!validCreative(c))return null;
  return <a href={c.href} target="_blank" rel="noopener noreferrer sponsored"
    style={{display:"flex",gap:14,alignItems:"center",padding:16,background:"#edf5ff",color:"#102748",borderRadius:8,textDecoration:"none",marginBlock:24}}>
    {c.imageUrl && <img loading="lazy" referrerPolicy="no-referrer" alt="" width="76" height="76" style={{objectFit:"cover",borderRadius:6}} src={c.imageUrl}/>}
    <span style={{overflowWrap:"anywhere"}}><small>Publicidad</small>
      <strong style={{display:"block",marginBlock:4}}>{c.title}</strong>
      <span style={{color:"#0456c8"}}>Ver oferta →</span></span>
  </a>;
}

const client=import.meta.env.VITE_ADSENSE_CLIENT;
const slot=import.meta.env.VITE_ADSENSE_SLOT;
export const configured=import.meta.env.PROD && import.meta.env.VITE_ADSENSE_ENABLED==="true"
  && /^ca-pub-\d{16}$/.test(client) && /^\d+$/.test(slot);

function GoogleUnit(){
  const unit=useRef(null);
  useEffect(()=>{
    if(!unit.current || unit.current.dataset.requested)return;
    unit.current.dataset.requested="yes";
    if(!document.getElementById("mq-adsense")){
      const script=document.createElement("script");
      script.id="mq-adsense";
      script.async=true;
      script.crossOrigin="anonymous";
      script.src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client="+client;
      document.head.append(script);
    }
    (window.adsbygoogle=window.adsbygoogle||[]).push({});
  },[]);
  return <aside style={{marginBlock:36}}><small>Anuncios</small>
    <ins ref={unit} className="adsbygoogle" style={{display:"block"}} data-ad-client={client}
      data-ad-slot={slot} data-ad-format="horizontal" data-full-width-responsive="true"/>
  </aside>;
}

export default function Advertising({placement}){
  const [creative,setCreative]=useState();
  const [allowed,allow]=useState(false);
  useEffect(()=>{
    const sync=()=>allow(window.maquetiAdsConsent===true);
    sync();
    window.addEventListener("maqueti:ads-consent",sync);
    return ()=>window.removeEventListener("maqueti:ads-consent",sync);
  },[]);
  useEffect(()=>{
    let disposed=false;
    const refresh=async()=>{
      try{
        const ads=(await fetchCampaigns(placement)).filter(validCreative);
        if(!disposed)setCreative(ads[Math.floor(Math.random()*ads.length)] || null);
      }catch{if(!disposed)setCreative(undefined);}
    };
    refresh();
    const timer=setInterval(refresh,60000);
    return ()=>{disposed=true;clearInterval(timer);};
  },[placement]);
  if(creative)return <Sponsor creative={creative}/>;
  return creative===null && configured && allowed ? <GoogleUnit/> : null;
}
