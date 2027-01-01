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
export const palettes={Azul:"#0647bf",Bosque:"#00634e",Coral:"#a93426",Noche:"#142442"};
export const actions=["Ver oferta","Visitar tienda","Más información","Ver catálogo"];
export function Sponsor({creative:c,preview=false,localPhoto}){
  if(!preview && !validCreative(c))return null;
  const image=preview && localPhoto ? localPhoto : safeLink(c.imageUrl)?c.imageUrl:null;
  const [failed,setFailed]=useState(null);
  const visible=image && image!==failed;
  const Tag=preview?"div":"a";
  const color=Object.hasOwn(palettes,c.theme)?palettes[c.theme]:palettes.Azul;
  return <Tag {...(preview?{}:{href:c.href,target:"_blank",rel:"noopener noreferrer sponsored"})}
    style={{display:"grid",gridTemplateColumns:visible?"minmax(0,1fr) 38%":"1fr",background:color,color:"white",borderRadius:8,textDecoration:"none",overflow:"hidden",marginBlock:preview?0:24}}>
    <span style={{padding:16,overflowWrap:"anywhere",color:"white"}}>
      <small style={{color:"white"}}>Publicidad</small>
      <strong style={{display:"block",marginBlock:10,fontSize:19,lineHeight:1.2,color:"white"}}>{c.title || "Tu anuncio en MAQUETI"}</strong>
      <span style={{display:"inline-block",background:"white",color,padding:"8px 11px",borderRadius:6,fontSize:13,fontWeight:700}}>{actions.includes(c.cta)?c.cta:actions[0]} →</span>
    </span>
    {visible && <img loading="lazy" referrerPolicy="no-referrer" alt="" key={image}
      onError={()=>setFailed(image)}
      style={{width:"100%",height:"100%",minHeight:0,objectFit:"cover",maxHeight:260}} src={image}/>}
  </Tag>;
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
