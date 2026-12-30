import React, { useState } from "react";
import { Check, Star } from "lucide-react";
import { Editor, Identity, PickPhoto, Palette, usePhoto } from "./Editor";
import { resolveImageSrc, uploadMyStoreAsset } from "../services/api";
import { listingPrice } from "../services/catalog";

const defaults = {name:"",tagline:"",description:"",welcomeMessage:"",announcement:"",
  logoUrl:"",bannerUrl:"",themePrimary:"#005ce6",themeAccent:"#101e34",themeBackground:"#ffffff",
  layoutStyle:"boutique",instagramUrl:"",whatsappUrl:"",featuredIds:[]};

export function ItemChoice({product,selected,onClick,disabled}) {
  return <button className="mq-choice" disabled={disabled} aria-pressed={selected} onClick={onClick}>
    <img src={product.preview || (product.imageUrl ? resolveImageSrc(product.imageUrl) : "/pwa-192.png")} alt=""/>
    <span>{product.title}<small>{listingPrice(product)}</small></span>
    {selected?<Check size={19}/>:<Star size={18}/>}
  </button>;
}

export default function ShopEditor({store,products,token,close,save,demo}) {
  const available=products.filter(p=>p.status==="published");
  const [form,set]=useState(()=>({...defaults,...store,featuredIds:(store?.featuredIds || []).filter(id=>available.some(p=>p.id===id))}));
  const [logo,image]=useState(null);
  const [cover,banner]=useState(null);
  const avatar=usePhoto(logo,store?.logoUrl);
  const background=usePhoto(cover,store?.bannerUrl);
  const update=(key,value)=>set(prev=>({...prev,[key]:value}));
  const field=key=>({value:form[key],onChange:e=>update(key,e.target.value)});
  const ids=form.featuredIds;
  const featured=ids.length?ids.map(id=>available.find(p=>p.id===id)).filter(Boolean):available.slice(0,8);
  const toggle=id=>update("featuredIds",ids.includes(id)?ids.filter(i=>i!==id):[...ids,id]);
  function validate(step){
    if (!form.name.trim()) throw Error("Escribe el nombre de tu tienda.");
    if (!avatar || !background) throw Error("Elige un logo y una portada.");
    if(step && [form.instagramUrl,form.whatsappUrl].some(url=>url && !/^https?:\/\/[^\s]+$/i.test(url)))
      throw Error("Revisa los enlaces de contacto. Deben empezar por https://");
  }
  async function submit(){
    const payload={...form,name:form.name.trim()};
    if(!demo){
      if(logo) payload.logoUrl=(await uploadMyStoreAsset(token,logo,"logo")).url;
      if(cover) payload.bannerUrl=(await uploadMyStoreAsset(token,cover,"banner")).url;
      if(!ids.length && !store?.featuredIds?.length) delete payload.featuredIds;
    }
    await save(payload);
  }
  return <Editor title={store?"Diseñar tienda":"Crear tienda"} labels={["Marca","Estilo","Catálogo","Vista"]} {...{close,demo,validate}} save={submit}>
    {step=><>
      {step!==2 && <div className={"mq-shop "+form.layoutStyle} style={{background:form.themeBackground}}>
        <Identity name={form.name} avatar={avatar} banner={background} color={form.themePrimary}>
          <strong style={{color:form.themeAccent}}>{form.tagline}</strong>
          {step===3 && <><p>{form.welcomeMessage}</p><p>{form.description}</p><b>{form.announcement}</b></>}
        </Identity>
      </div>}
      {step===0 && <>
        <div className="pub-pair"><PickPhoto label="logo" selected={avatar} change={image}/><PickPhoto label="portada" selected={background} change={banner}/></div>
        <label>Nombre de la tienda<input {...field("name")} maxLength={70}/></label>
        <label>Eslogan<input {...field("tagline")} maxLength={100}/></label>
        <label>Descripción<textarea {...field("description")} rows={2}/></label>
      </>}
      {step===1 && <>
        <div className="pub-options">{Object.entries({boutique:"Boutique",street:"Urbano",minimal:"Minimal"}).map(([id,name])=>
          <button key={id} aria-pressed={form.layoutStyle===id} onClick={()=>update("layoutStyle",id)}>{name}</button>)}</div>
        {[["themePrimary","Marca"],["themeAccent","Acento"],["themeBackground","Fondo"]].map(([key,label])=>
          <Palette key={key} label={label} value={form[key]} change={value=>update(key,value)}/>)}
        <label>Bienvenida<input {...field("welcomeMessage")}/></label>
        <label>Anuncio de portada<input {...field("announcement")}/></label>
        <label>Instagram<input {...field("instagramUrl")} type="url" placeholder="https://instagram.com/…"/></label>
        <label>WhatsApp<input {...field("whatsappUrl")} type="url" placeholder="https://wa.me/…"/></label>
      </>}
      {step===2 && <>
        <h2>Destacados · {ids.length}/8</h2>
        <small>{!available.length?"Aún no hay anuncios publicados.":ids.length?"En el orden de selección":"Automático: últimos anuncios"}</small>
        {available.map(p=><ItemChoice key={p.id} product={p} selected={ids.includes(p.id)} disabled={ids.length>=8&&!ids.includes(p.id)} onClick={()=>toggle(p.id)}/>)}
      </>}
      {step===3 && <><h2>Destacados</h2><div className="mq-tiles">{featured.map(p=><div key={p.id}>
        <img src={p.preview || (p.imageUrl?resolveImageSrc(p.imageUrl):"/pwa-192.png")} alt=""/>{p.title}<small>{listingPrice(p)}</small></div>)}</div></>}
    </>}
  </Editor>;
}
