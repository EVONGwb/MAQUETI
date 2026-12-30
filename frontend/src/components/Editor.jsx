import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Pencil, X, Minus, Plus } from "lucide-react";
import { compressPhoto } from "../services/publishDraft";
import { resolveImageSrc, updateProduct, uploadStoreMedia } from "../services/api";
import { euroToFcfa, fcfaToEuro } from "../services/format";
import { validateListing, isMonthlyRent } from "../services/catalog";
import "../../styles/publish.css";
import "../../styles/editor.css";

export function Sheet({close, children, label}) {
  const ref = useRef();
  useEffect(()=>{
    const dialog = ref.current;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className="mq-sheet" aria-label={label} onCancel={e=>{e.preventDefault();close?.();}}>
    {children}
  </dialog>;
}

export function Steps({labels, step, go, busy}) {
  return <div className="pub-steps">{labels.map((name,i)=>
    <button type="button" key={name} disabled={i>=step || busy} aria-current={i===step?"step":undefined}
      className={i<=step?"active":""} onClick={()=>go(i)}>
      <span>{i<step?<Check size={15}/>:i+1}</span>{name}
    </button>)}</div>;
}

export function Editor({title, labels, children, close, save, action="Guardar cambios", validate, demo, initial=0}) {
  const [step,setStep]=useState(initial);
  const [error,warn]=useState("");
  const [busy,work]=useState(false);
  const top=useRef();
  const last=step===labels.length-1;
  function go(i){
    warn("");setStep(i);
    top.current.closest("dialog, .main-content")?.scrollTo(0,0);
  }
  async function next(){
    if(busy)return;
    warn("");
    try {
      validate?.(step);
      if(!last)return go(step+1);
      work(true);
      await save();
    } catch(e){warn(e.message || "No se pudo guardar.");}
    finally{work(false);}
  }
  return <section className="pub mq-editor" ref={top}>
    <div className="pub-top">
      <button aria-label="Volver" disabled={busy} onClick={()=>step?go(step-1):close()}><ArrowLeft size={20}/></button>
      <strong>{title}</strong>
      <button disabled={busy} onClick={close} aria-label="Cerrar"><X size={19}/></button>
    </div>
    {labels.length>1 && <Steps {...{labels,step,go,busy}}/>}
    <fieldset disabled={busy} className="pub-fields">{children(step,go)}</fieldset>
    <div className="pub-actions">
      {error && <div role="alert">{error}</div>}
      <button disabled={busy} className="pub-next" onClick={next}>
        {busy?"Guardando…":last?action:"Continuar"}{last?<Check size={19}/>:<ArrowRight size={19}/>}
      </button>
      {demo && <small>Simulación local · Sin cambios en tu cuenta</small>}
    </div>
  </section>;
}

export function Palette({value,change,label="Color principal"}) {
  return <div><p>{label}</p><div className="mq-colors">
    {["#005ce6","#008354","#d72d48","#6236ad","#101e34","#ffffff"].map(color=>
      <button key={color} aria-label={label+" "+color} aria-pressed={value===color} style={{background:color,color:color==="#ffffff"?"black":"white"}} onClick={()=>change(color)}>{value===color && <Check size={18}/>}</button>)}
    <label title="Otro color"><Pencil size={16}/><input aria-label={label+" personalizado"} type="color" value={value} onChange={e=>change(e.target.value)}/></label>
  </div></div>;
}

export function usePhoto(file,src) {
  const [url,set]=useState("");
  useEffect(()=>{
    if(!file){set("");return;}
    const object=URL.createObjectURL(file);
    set(object);
    return ()=>URL.revokeObjectURL(object);
  },[file]);
  return url || (src ? resolveImageSrc(src) : "");
}

export function PickPhoto({label,change,selected}) {
  const [status,set]=useState("");
  return <label className="mq-pick"><ImagePlus size={19}/>{selected?"Cambiar ":"Añadir "}{label}
    <input type="file" accept="image/*" onChange={async e=>{
      const file=e.target.files[0];e.target.value="";
      if(!file)return;
      set("Procesando…");
      try {change(await compressPhoto(file));set("");} catch(err){set(err.message);}
    }}/>
    {status && <small role="status">{status}</small>}
  </label>;
}

export function Identity({name,avatar,banner,color,children}) {
  return <div className="mq-identity" style={{"--identity":color}}>
    <div>{banner && <img src={banner} alt="Portada"/>}</div>
    <span>{avatar?<img src={avatar} alt="Imagen de perfil"/>:name?.slice(0,1).toUpperCase() || "M"}</span>
    <h2>{name || "Tu nombre"}</h2>{children}
  </div>;
}

export function ProfileEditor({profile,close,save,demo}) {
  const [name,setName]=useState(profile.name);
  const [color,setColor]=useState(profile.themeColor || "#005ce6");
  const [photo,setPhoto]=useState(null);
  const [cover,setCover]=useState(null);
  const avatar=usePhoto(photo,profile.avatarUrl);
  const banner=usePhoto(cover,profile.bannerUrl);
  async function submit(){
    const upload=async(file,url,folder)=>file&&!demo?uploadStoreMedia(file,{folder}):url;
    await save({name:name.trim(),themeColor:color,
      avatarUrl:await upload(photo,profile.avatarUrl,"profile/avatar"),
      bannerUrl:await upload(cover,profile.bannerUrl,"profile/banner")});
  }
  return <Editor title="Editar perfil" labels={["Imagen","Identidad","Vista previa"]} close={close} save={submit} demo={demo}
    validate={i=>{if(i && !name.trim())throw Error("Escribe tu nombre.");}}>
    {(step,go)=><>
      <Identity {...{name,avatar,banner,color}}/>
      {step===0 && <div className="pub-pair">
        <PickPhoto label="foto" selected={avatar} change={setPhoto}/>
        <PickPhoto label="portada" selected={banner} change={setCover}/>
      </div>}
      {step===1 && <><label>Nombre público<input maxLength={70} value={name} onChange={e=>setName(e.target.value)}/></label>
        <Palette value={color} change={setColor}/></>}
      {step===2 && <button onClick={()=>go(1)}><Pencil size={16}/>Editar identidad</button>}
    </>}
  </Editor>;
}

export function QuickEdit({product,close,refresh,demo}) {
  const [price,setPrice]=useState(String(euroToFcfa(product.price)));
  const [stock,setStock]=useState(String(product.stock??""));
  const inventory=!["Inmuebles","Servicios"].includes(product.category);
  async function save(){
    const amount=validateListing({title:"Precio",category:"Otros",price,stock:inventory?stock:""});
    if(!demo){
      await updateProduct(product.id,null,{price:fcfaToEuro(amount),...(inventory?{stock:stock===""?null:Number(stock)}:{})});
      await refresh();
    }
    close();
  }
  return <Editor title="Edición rápida" labels={["Precio"]} {...{close,save,demo}}>
    {()=> <><h2>{product.title}</h2>
      <label>{isMonthlyRent(product)?"Alquiler mensual":"Precio"} (FCFA)
        <input inputMode="numeric" value={price.replace(/\B(?=(\d{3})+(?!\d))/g,".")} onChange={e=>setPrice(e.target.value.replace(/\D/g,"").slice(0,13))}/>
      </label>
      {inventory && <div>Unidades disponibles<div className="mq-counter">
        <button aria-label="Restar unidad" disabled={!Number(stock)} onClick={()=>setStock(String(Number(stock)-1))}><Minus/></button>
        <input aria-label="Stock" inputMode="numeric" placeholder="Sin límite" value={stock} onChange={e=>setStock(e.target.value.replace(/\D/g,"").slice(0,10))}/>
        <button aria-label="Sumar unidad" onClick={()=>setStock(String(Number(stock)+1))}><Plus/></button>
      </div></div>}
    </>}
  </Editor>;
}
