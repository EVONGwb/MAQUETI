import React,{useState,useRef,useEffect} from "react";
import {ArrowLeft,ArrowRight,Check,Home,Compass,Trash2,Eye,Save,ImagePlus,Utensils,Building2,Store,Tags,X} from "lucide-react";
import {Sponsor,validCreative,palettes,actions} from "../../../components/Advertising";
import "./campaign.css";

import {compressPhoto} from "../../../services/publishDraft";
import {uploadStoreMedia} from "../../../services/api";

const templates=[
  ["Restaurante",Utensils,"Descubre nuestro menú del día","Coral","Ver oferta"],
  ["Inmobiliaria",Building2,"Encuentra tu próxima vivienda","Bosque","Más información"],
  ["Comercio",Store,"Novedades en nuestra tienda","Azul","Visitar tienda"],
  ["Oferta especial",Tags,"Ofertas de esta semana","Noche","Ver catálogo"]
];
const steps=["Diseño","Ubicación","Revisión"];
const placements={home:"Inicio",explore:"Explorar"};
const dateInput=ms=>ms?new Date(ms-new Date(ms).getTimezoneOffset()*60000).toISOString().slice(0,16):"";
const dateText=ms=>ms?new Date(ms).toLocaleString("es-ES",{dateStyle:"medium",timeStyle:"short"}):"";

export default function CampaignEditor({initial,close,save,remove,saving,error,demo=false}){
  const [step,go]=useState(0);
  const [draft,set]=useState(()=>({
    name:initial?.name||"",placement:initial?.placement||"home",status:initial?.status||"draft",
    startsAt:initial?.startsAt??null,endsAt:initial?.endsAt??null,targeting:initial?.targeting??null,
    creative:{theme:"Azul",cta:actions[0],...initial?.creative}
  }));
  const [warning,warn]=useState("");
  const picker=useRef(null);
  const [photo,setPhoto]=useState(null);
  const [busy,setBusy]=useState("");
  useEffect(()=>()=>{if(photo)URL.revokeObjectURL(photo.url);},[photo]);
  async function pick(event){
    const file=event.target.files?.[0];
    event.target.value="";
    if(!file)return;
    warn("");setBusy("Preparando foto…");
    try{
      const compressed=await compressPhoto(file);
      setPhoto({file:compressed,url:URL.createObjectURL(compressed)});
      design({imageUrl:""});
    }catch(e){warn(e.message);}
    finally{setBusy("");}
  }
  const c=draft.creative;
  function change(patch){set({...draft,...patch});warn("");}
  function design(patch){change({creative:{...c,...patch}});}
  function move(i){warn("");go(i);}
  const scheduled=draft.startsAt>Date.now();
  async function proceed(status){
    const publish=status==="active";
    if(!draft.name.trim()){go(0);return warn("Escribe un nombre interno para identificar la campaña.");}
    if((!status || publish) && !validCreative(c)){
      go(0);return warn("Revisa el título y los enlaces. Usa https:// o una ruta de MAQUETI que empiece por /.");
    }
    if(draft.endsAt && (draft.endsAt<=draft.startsAt || (publish && draft.endsAt<=Date.now()))){
      go(1);return warn("El final debe ser posterior al inicio y, al publicar, estar en el futuro.");
    }
    if(!status)return move(step+1);
    if(publish && (!placements[draft.placement] || draft.targeting))return warn("Revisa la ubicación y la segmentación anterior.");
    try{
      let creative=c;
      if(photo && !demo){
        setBusy("Subiendo foto…");
        const imageUrl=await uploadStoreMedia(photo.file,{folder:"campaigns"});
        creative={...c,imageUrl};
        design({imageUrl});
        setPhoto(null);
      }
      await save({...draft,creative,status,name:draft.name.trim()});
    }catch(e){warn(e.message||"No se pudo guardar la campaña.");}
    finally{setBusy("");}
  }
  const editing=!!initial?.id;
  return <section className="campaign">
    <header>
      <button type="button" disabled={!!busy||saving} onClick={close} aria-label="Volver a campañas" title="Volver a campañas"><ArrowLeft size={20}/></button>
      <h2>{editing?"Editar campaña":"Crear campaña"}</h2>
      {editing && <button type="button" title="Eliminar campaña" aria-label="Eliminar campaña" disabled={!!busy||saving} onClick={remove}><Trash2 size={18}/></button>}
    </header>
    <nav aria-label="Pasos de la campaña">{steps.map((label,i)=>
      <button key={label} disabled={i>step||saving||!!busy} aria-current={i===step?"step":undefined} onClick={()=>move(i)}>
        <b>{i<step?<Check size={14}/>:i+1}</b>{label}
      </button>)}</nav>
    <div className="campaign-layout">
      <aside><div className="campaign-caption"><Eye size={16}/>Vista previa · {placements[draft.placement]||"Tienda"}</div>
        <Sponsor preview creative={c} localPhoto={photo?.url}/>
      </aside>
      <fieldset disabled={!!busy||saving}>
        {step===0 && <>
          <div className="campaign-templates">{templates.map(([name,Icon,title,theme,cta])=>
            <button key={name} aria-pressed={c.template===name} onClick={()=>{
              const useTitle=!c.title||templates.some(t=>t[2]===c.title);
              design({template:name,theme,cta,...(useTitle?{title}:{})});
            }}><Icon size={18} color={palettes[theme]}/>{name}</button>
          )}</div>
          <div className="campaign-places">
            <input ref={picker} type="file" accept="image/*" hidden onChange={pick}/>
            <button className="campaign-main" onClick={()=>picker.current.click()}><ImagePlus size={19}/>{photo||c.imageUrl?"Cambiar foto":"Elegir de la galería"}</button>
            {(photo||c.imageUrl)&&<button aria-label="Quitar imagen" title="Quitar imagen" onClick={()=>{setPhoto(null);design({imageUrl:""});}}><X size={18}/></button>}
          </div>
          <label>Nombre interno<input maxLength={100} placeholder="Ej. Rebajas de julio" value={draft.name} onChange={e=>change({name:e.target.value})}/></label>
          <label>Título del anuncio<input placeholder="Ej. Hasta un 30 % en calzado" maxLength={90} value={c.title||""} onChange={e=>design({title:e.target.value})}/></label>
          <label>Enlace de destino<input type="url" placeholder="https:// o /shop/mitienda" value={c.href||""} onChange={e=>design({href:e.target.value.trim()})}/></label>
          {!photo && <details open={!!c.imageUrl}><summary>Usar imagen por enlace</summary><label>URL de imagen<input type="url" placeholder="https://…/imagen.jpg" value={c.imageUrl||""} onChange={e=>design({imageUrl:e.target.value.trim()})}/></label></details>}
          <div className="campaign-custom">
            <div>Color<div className="campaign-colors">{Object.entries(palettes).map(([name,value])=>
              <button key={name} title={name} aria-label={name} style={{background:value}} aria-pressed={c.theme===name} onClick={()=>design({theme:name})}>{c.theme===name&&<Check size={17}/>}</button>)}</div></div>
            <label>Botón<select value={c.cta} onChange={e=>design({cta:e.target.value})}>{actions.map(a=><option key={a}>{a}</option>)}</select></label>
          </div>
        </>}
        {step===1 && <>
          <strong>¿Dónde se verá?</strong>
          <div className="campaign-places">{Object.entries(placements).map(([key,title])=>{
            const Icon=key==="home"?Home:Compass;
            return <button key={key} aria-pressed={draft.placement===key} onClick={()=>change({placement:key})}><Icon size={20}/>{title}</button>;
          })}</div>
          <small>Al final del catálogo, cuando haya al menos seis resultados. Si hay varias campañas, el espacio se comparte.</small>
          {draft.targeting && <button onClick={()=>change({targeting:null})}>Quitar segmentación anterior</button>}
          <strong>Calendario · hora local</strong>
          {[["startsAt","Inicio · inmediato si se deja vacío"],["endsAt","Fin · opcional"]].map(([key,title])=>
            <label key={key}>{title}<input type="datetime-local" value={dateInput(draft[key])} onChange={e=>change({[key]:e.target.value?new Date(e.target.value).getTime():null})}/></label>)}
          <div className="campaign-places">{[7,14,30].map(days=><button key={days} onClick={()=>change({endsAt:(draft.startsAt||Date.now())+days*86400000})}>{days} días</button>)}</div>
        </>}
        {step===2 && <>
          <strong>{draft.name}</strong>
          <p>Ubicación: {placements[draft.placement] || "Sin elegir"}</p>
          <p>Inicio: {dateText(draft.startsAt)||"Al publicar"}</p>
          <p>Fin: {dateText(draft.endsAt)||"Sin fecha de fin"}</p>
          {validCreative(c) && <a target="_blank" rel="noopener noreferrer" href={c.href}>Comprobar destino: {c.href}</a>}
          {editing && <label>Estado<select value={draft.status} onChange={e=>change({status:e.target.value})}>
            <option value="active">Activa</option><option value="draft">Borrador</option><option value="paused">En pausa</option><option value="ended">Finalizada</option>
          </select></label>}
        </>}
        {busy && <span role="status">{busy}</span>}
        {(warning||error)&&<p role="alert">{warning||error}</p>}
        <div className="campaign-places">
          {step>0 && <button onClick={()=>move(step-1)}>Atrás</button>}
          <button className="campaign-main" onClick={()=>proceed(step===2?(editing?draft.status:"active"):null)}>
            {saving?"Guardando…":step!==2?"Continuar":editing?"Guardar cambios":scheduled?"Programar campaña":"Publicar campaña"}<ArrowRight size={17}/>
          </button>
        </div>
        {(!editing || initial.status==="draft") && <button onClick={()=>proceed("draft")}><Save size={16}/>Guardar borrador</button>}
      </fieldset>
    </div>
  </section>;
}
