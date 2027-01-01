import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowRight, Camera, Images, Check, ChevronLeft, ChevronRight, Star, Trash2, Pencil, MapPin, Plus, Smartphone, Shirt, Sofa, House, Car, Gamepad2, Dumbbell, Baby, Sparkles, Gem, PawPrint, Wrench, Shapes, Package, ImagePlus } from "lucide-react";
import { categoryNames, propertyTypes, validateListing, isMonthlyRent } from "../services/catalog";
import { Steps } from "../components/Editor";
import { euroToFcfa, fcfaToEuro } from "../services/format";
import { createProduct, uploadProductImage, updateProduct, resolveImageSrc } from "../services/api";
import { draft, compressPhoto, demoListing } from "../services/publishDraft";
import "../../styles/publish.css";

const subcategoryMap = {
  Tecnología: ["Móviles", "Ordenadores", "Consolas", "Audio", "TV y vídeo", "Accesorios", "Wearables", "Componentes", "Otros"],
  Moda: ["Hombre", "Mujer", "Niños", "Zapatos", "Bolsos", "Relojes", "Accesorios", "Otros"],
  Hogar: ["Muebles", "Decoración", "Cocina", "Electrodomésticos", "Jardín", "Limpieza", "Iluminación", "Otros"],
  Motor: ["Coches", "Motos", "Recambios", "Accesorios", "Neumáticos", "Herramientas", "Otros"],
  Gaming: ["Consolas", "Juegos", "PC Gaming", "Mandos", "Accesorios", "Coleccionables", "Otros"],
  Deporte: ["Fitness", "Fútbol", "Running", "Ciclismo", "Outdoor", "Natación", "Otros"],
  Belleza: ["Perfumes", "Maquillaje", "Cuidado facial", "Cuidado capilar", "Cuidado corporal", "Otros"],
  Coleccionismo: ["Trading Cards", "Figuras", "Vintage", "Comics", "Arte", "Monedas", "Otros"],
  Niños: ["Ropa", "Juguetes", "Carritos", "Sillas", "Higiene", "Otros"],
  Mascotas: ["Accesorios", "Alimentación", "Higiene", "Transportines", "Otros"],
  Servicios: ["Reparaciones", "Mudanzas", "Clases", "Eventos", "Otros"],
  Inmuebles: propertyTypes.map(type => type.label),
  Otros: ["General"],
};
const cities = ["Malabo", "Bata", "Ebebiyín", "Mongomo", "Evinayong", "Niefang", "Añisok", "Aconibe", "Micomiseng", "Mbini", "Kogo", "Luba", "Baney", "Riaba", "Otra"];

const icons = [Smartphone, Shirt, Sofa, House, Car, Gamepad2, Dumbbell, Baby, Sparkles, Gem, PawPrint, Wrench, Shapes];
const empty = { negotiable:true, minimum:"", files: [], title: "", price: "", condition: "Como nuevo", customCondition: "",
  category: "", subcategory: "", city: "", customCity: "", description: "", stock: "", sku: "" };
const format = digits => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

function Photo({file}) {
  const [url, setUrl] = useState();
  useEffect(() => {
    if(typeof file==="string"){setUrl(resolveImageSrc(file));return;}
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return <img src={url} alt="Foto del anuncio" draggable={false}/>;
}

function Gallery({files, change, busy, add, review, edit}) {
  const [selected, select] = useState(0);
  const index = Math.min(selected, Math.max(0, files.length - 1));
  const camera = useRef(null);
  const picker = useRef(null);
  const drag = useRef(null);
  function move(from, to) {
    const next = [...files];
    next.splice(to, 0, ...next.splice(from, 1));
    change(next);
    select(to);
  }
  function choose(event) {
    const incoming = Array.from(event.target.files);
    event.target.value = "";
    if (incoming.length) add(incoming);
  }
  const full = files.length >= 5;
  return <div className="pub-gallery">
    <div className="pub-photo">
      {files.length ? <>
        <Photo file={files[index]}/>
        <span className="pub-tag">{index === 0 ? "Portada" : (index+1)+" / "+files.length}</span>
        {review ? <button className="pub-overlay" onClick={edit}><Pencil size={15}/>Editar fotos</button> :
          <button className="pub-overlay" disabled={busy} aria-label="Eliminar foto" onClick={() => change(files.filter((_,i)=>i!==index))}><Trash2 size={18}/></button>}
        {files.length > 1 && [-1,1].map(dir=><button key={dir} className="pub-arrow" aria-label={dir<0?"Anterior":"Siguiente foto"} onClick={()=>select((index+dir+files.length)%files.length)}>
          {dir<0?<ChevronLeft/>:<ChevronRight/>}</button>)}
      </> : <button disabled={busy} onClick={()=>review ? edit() : picker.current.click()} className="pub-empty">
        <ImagePlus size={44}/><strong>{busy ? "Preparando…" : "Añadir fotos"}</strong><small>Hasta 5 fotos</small>
      </button>}
    </div>
    {!review && <>
      {!!files.length && <div className="pub-strip">
        {files.map((file,i)=><button key={i} data-thumb={i} disabled={busy} aria-label={"Foto "+(i+1)} aria-pressed={i===index}
          onClick={event=>{if (!event.detail || !drag.current?.moved) select(i);}}
          onPointerDown={e=>{ e.currentTarget.setPointerCapture(e.pointerId); drag.current={from:i,x:e.clientX}; }}
          onPointerCancel={()=>{drag.current=null;}}
          onPointerMove={e=>{
            const d=drag.current;
            if(!d || !e.currentTarget.hasPointerCapture(e.pointerId) || Math.abs(d.x-e.clientX)<6) return;
            d.moved=true;
            const target=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-thumb]");
            if(target && Number(target.dataset.thumb)!==d.from) {
              move(d.from,Number(target.dataset.thumb));
              d.from=Number(target.dataset.thumb);
            }
          }}>
          <Photo file={file}/>{!i && <Star size={15} fill="white"/>}
        </button>)}
        {!full && <button aria-label="Añadir otra foto" disabled={busy} onClick={()=>picker.current.click()}><Plus/></button>}
      </div>}
      {files.length>1 && <div className="pub-sort">
        <button disabled={busy || !index} aria-label="Mover a la izquierda" onClick={()=>move(index,index-1)}><ChevronLeft/></button>
        <button disabled={busy || !index} onClick={()=>move(index,0)}><Star size={16}/>{index?"Usar de portada":"Foto de portada"}</button>
        <button disabled={busy || index===files.length-1} aria-label="Mover a la derecha" onClick={()=>move(index,index+1)}><ChevronRight/></button>
      </div>}
      {!full && <div className="pub-pair">
        <button disabled={busy} onClick={()=>camera.current.click()}><Camera size={19}/>Cámara</button>
        <button disabled={busy} onClick={()=>picker.current.click()}><Images size={19}/>Galería</button>
      </div>}
      <input hidden ref={camera} type="file" accept="image/*" capture="environment" onChange={choose}/>
      <input hidden ref={picker} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={choose}/>
    </>}
  </div>;
}

function listingDraft(item) {
  const other = item.location && !cities.includes(item.location);
  const custom = item.condition && !["Nuevo","Como nuevo","Buen estado","Aceptable"].includes(item.condition);
  return {...empty, negotiable:item.negotiable!==false, minimum:String(item.offerMinimum||""), title:item.title, price:String(euroToFcfa(item.price)),
    files:[...new Set([item.imageUrl,...(item.imageUrls || [])].filter(Boolean))],
    category:item.category,subcategory:item.subcategory || "",description:item.description || "",
    stock:String(item.stock ?? ""),sku:item.sku || "",city:other?"Otra":item.location || "",
    customCity:other?item.location:"",condition:custom?"Otro":item.condition || "Como nuevo",
    customCondition:custom?item.condition:""};
}

export default function Publish({user,preset,onCreated,demo=false,item,close}) {
  const navigate = useNavigate();
  const key = (demo ? "demo" : user.id)+":"+(item ? "edit:"+item.id : preset?.id || "general");
  const initial = item ? listingDraft(item) : preset ? {...empty, category:"Inmuebles", subcategory:preset.label} : empty;
  const [data,set] = useState(initial);
  const [step,stage] = useState(0);
  const [ready,start] = useState(false);
  const [status,notice] = useState("");
  const [error,warn] = useState("");
  const [busy,working] = useState("");
  const [limit,limited] = useState(false);
  const [done,finish] = useState(false);
  const [choosing,choose] = useState(false);
  const CategoryIcon = icons[categoryNames.indexOf(data.category)] || Shapes;
  const heading = useRef();
  const saved = useRef(initial);
  const uploaded = useRef(new WeakMap());
  const canInventory = demo || item?.stock != null || !!item?.sku || user?.isAdmin || user?.storeSubscriptionStatus==="active";
  const property = data.category==="Inmuebles";
  const inventory = canInventory && !property && data.category!=="Servicios";
  const city = (data.city==="Otra"?data.customCity:data.city).trim();
  const condition = property ? "Inmueble" : (data.condition==="Otro"?data.customCondition:data.condition).trim();
  const change = patch => set(old=>({...old,...patch}));
  const field = name => ({value:data[name],onChange:e=>change({[name]:e.target.value})});

  useEffect(()=>{
    let live=true;
    async function restore(){
      try {
        const previous=await draft(key) || (demo && !item ? await demoListing() : null);
        if(live && previous) {
          saved.current=previous;
          set(previous);
          notice(demo?"Demo local":"Borrador recuperado");
        }
      } catch { if(live) notice("Sin guardado local"); }
      if(live) start(true);
    }
    restore();
    return ()=>{live=false;};
  },[key,demo]);

  useEffect(()=>{
    if(!ready || done || saved.current===data || (!saved.current && data===initial)) return;
    let live=true;
    saved.current=data;
    notice("Guardando…");
    draft(key,data).then(()=>{if(live) notice("Guardado en este dispositivo");})
      .catch(()=>{if(live) notice("No se pudo guardar");});
    return ()=>{live=false;};
  },[data,ready,done,key]);

  function go(n){
    warn("");
    choose(false);
    stage(n);
    heading.current?.closest("dialog, .main-content")?.scrollTo(0,0);
    heading.current?.focus({preventScroll:true});
  }
  async function add(incoming){
    warn("");
    working("Preparando fotos…");
    const files=[...data.files];
    for(const file of incoming){
      if(files.length===5){warn("Solo caben 5 fotos.");break;}
      try { files.push(await compressPhoto(file)); }
      catch(e){warn(e.message);}
    }
    change({files});
    working("");
  }
  async function next(){
    if(busy) return;
    if(!step) return go(1);
    try {
      if(!data.category) throw new Error("Elige una categoría.");
      const stock = inventory ? data.stock : "";
      const amount=validateListing({...data,location:city,stock});
      if(!condition) throw new Error("Indica el estado del producto.");
      if(step===1) return go(2);
      if(demo){if(item) {await draft(key,null);close();} else finish(true);return;}
      warn("");
      const imageUrls=[];
      for(const file of data.files){
        if(typeof file==="string"){imageUrls.push(file);continue;}
        working("Subiendo foto "+(imageUrls.length+1)+" de "+data.files.length+"…");
        if(!uploaded.current.has(file)) uploaded.current.set(file,await uploadProductImage(file));
        imageUrls.push(uploaded.current.get(file));
      }
      working(item?"Guardando…":"Publicando…");
      const payload = {offerInput:{enabled:data.negotiable!==false,minimum:Number(data.minimum)||null},title:data.title.trim(),price:fcfaToEuro(amount),category:data.category,
        subcategory:data.subcategory || null,condition,location:city || null,
        description:data.description.trim() || null, stock:stock===""?null:Number(stock),
        sku:inventory && data.sku.trim() || null,imageUrls,imageUrl:imageUrls[0] || null};
      const {product} = item ? await updateProduct(item.id,null,payload) : await createProduct(payload);
      const draftRemoved = await draft(key,null).then(()=>true,()=>false);
      if(item){await onCreated(product);close();return;}
      onCreated(product);
      navigate("/profile", {replace:true, state:{publishedId:product.id, draftRemoved}});
    } catch(e){
      limited(e.code==="PRODUCT_LIMIT_REACHED");
      warn(e.message || "No se pudo publicar. Inténtalo de nuevo.");
    } finally {working("");}
  }
  if(!ready) return <div className="market-empty">Cargando borrador…</div>;
  if(demo && done) return <main className="market-empty">
    <Check size={42}/><h2>Demo completada. No se ha publicado nada.</h2>
    <button className="market-primary" onClick={()=>{finish(false);stage(0);}}>Repetir</button>
  </main>;

  const monthly=isMonthlyRent(data);
  const land=property && data.subcategory===propertyTypes[0].label;
  const edit=()=>go(1);
  return <main className="pub">
    <div className="pub-top">
      <button disabled={!!busy} aria-label="Volver" onClick={()=>step?go(step-1):item?close():navigate("/")}><ArrowLeft size={22}/></button>
      {item?<strong>Editar anuncio</strong>:<Link to="/"><img src="/pwa-192.png" width="36" height="36" alt=""/>MAQUETI</Link>}
      <button aria-label="Descartar borrador" title="Descartar borrador" disabled={!!busy} onClick={async()=>{
        if(!window.confirm("¿Descartar el borrador y sus fotos de este dispositivo?"))return;
        working("Borrando…");
        try {await draft(key,null);saved.current=initial;set(initial);notice("");go(0);}
        catch {warn("No se pudo borrar el borrador.");}
        finally {working("");}
      }}><Trash2 size={19}/></button>
    </div>
    <Steps labels={["Fotos","Detalles","Vista previa"]} step={step} go={go} busy={!!busy}/>
    <div className="pub-heading">
      <h1 tabIndex={-1} ref={heading}>{["Añade tus fotos","Cuéntanos qué ofreces","Así se verá tu anuncio"][step]}</h1>
      {step===0 && <span>{data.files.length} / 5</span>}
    </div>
    <fieldset disabled={!!busy}>
      {step!==1 && <Gallery key={step} files={data.files} change={files=>change({files})} busy={!!busy} add={add} review={step===2} edit={()=>go(0)}/>}
      {step===1 && <div className="pub-fields">
        <label>Título<input {...field("title")} maxLength={70} placeholder={property?"Ej. Casa con patio en Bata":"Ej. Zapatillas blancas"}/></label>
        <label>{monthly?"Alquiler mensual":"Precio"}<span className="pub-money">
          <input inputMode="numeric" placeholder="0" value={format(data.price)} onChange={e=>{
            const input=e.target;
            const after=input.value.slice(input.selectionStart).replace(/\D/g,"").length;
            const price=input.value.replace(/\D/g,"").replace(/^0+(?=\d)/,"").slice(0,13);
            change({price});
            requestAnimationFrame(()=>{
              let pos=input.value.length, rest=after;
              while(pos && rest){if(/\d/.test(input.value[--pos]))rest--;}
              input.setSelectionRange(pos,pos);
            });
          }}/><b>FCFA{monthly?" / mes":""}</b></span></label>
        <div className="pub-categories">
          {[true,false].map(enabled=><button key={String(enabled)} type="button" aria-pressed={(data.negotiable!==false)===enabled}
            style={(data.negotiable!==false)===enabled?{background:"#045ae8",color:"white"}:{}}
            onClick={()=>change({negotiable:enabled})}>{enabled?"Acepto ofertas":"Precio fijo"}</button>)}
        </div>
        {data.negotiable!==false && <label>Mínimo privado en FCFA (opcional)
          <input inputMode="numeric" placeholder="Sin mínimo" value={format(data.minimum||"")}
            onChange={e=>change({minimum:e.target.value.replace(/\D/g,"").slice(0,13)})}/>
        </label>}
        <div>Categoría</div>
        {data.category && !choosing ? <button className="pub-selected" onClick={()=>choose(true)}>
          <CategoryIcon size={20}/>{data.category}<Pencil size={16}/>
        </button> : <div className="pub-categories">{categoryNames.map((name,i)=>{
          const Icon=icons[i] || Shapes;
          return <button key={name} aria-pressed={data.category===name} onClick={()=>{
            choose(false);
            if(data.category!==name)change({category:name,subcategory:""});
          }}><Icon size={20}/>{name}</button>;
        })}</div>}
        {property ? <><div>Tipo de inmueble</div><div className="pub-options">
          {propertyTypes.map(type=><button key={type.id} aria-pressed={type.label===data.subcategory}
            onClick={()=>change({subcategory:type.label})}>{type.label}</button>)}
        </div></> : <>
          {data.category && <label>Subcategoría (opcional)<select {...field("subcategory")}><option value="">Sin subcategoría</option>
            {subcategoryMap[data.category]?.map(s=><option key={s}>{s}</option>)}</select></label>}
          <div>Estado</div><div className="pub-options">{["Nuevo","Como nuevo","Buen estado","Aceptable","Otro"].map(s=>
            <button key={s} aria-pressed={data.condition===s} onClick={()=>change({condition:s})}>{s}</button>)}</div>
          {data.condition==="Otro" && <input aria-label="Otro estado" {...field("customCondition")} placeholder="Escribe el estado" maxLength={50}/>}
        </>}
        <label>Ciudad{!property && " (opcional)"}<select {...field("city")}><option value="">Elige una ciudad</option>
          {cities.map(c=><option key={c}>{c}</option>)}</select></label>
        {data.city==="Otra" && <input aria-label="Otra ciudad" {...field("customCity")} placeholder="Nombre de la ciudad" maxLength={70}/>}
        <label>Descripción (opcional)<textarea rows={3} {...field("description")} maxLength={650}
          placeholder={land?"Superficie, acceso y servicios":monthly?"Habitaciones, fianza y disponibilidad":property?"Superficie, habitaciones y servicios":"Talla, medidas, entrega…"}/></label>
        {inventory && <details><summary>Inventario de tienda (opcional)</summary>
          <div className="pub-pair"><label>Stock<input inputMode="numeric" {...field("stock")}/></label><label>Referencia (SKU)<input {...field("sku")} maxLength={70}/></label></div>
        </details>}
      </div>}
      {step===2 && <div className="pub-review">
        <button onClick={edit}><strong>{format(data.price)} FCFA{monthly?" / mes":""}</strong><Pencil size={17}/></button>
        <button onClick={edit}>{data.title.trim()}<Pencil size={16}/></button>
        <div>{[data.category,data.subcategory,!property && condition].filter(Boolean).map(s=><button key={s} onClick={edit}>{s}</button>)}</div>
        <button onClick={edit}><MapPin size={17}/>{city || "Añadir ubicación"}</button>
        {inventory && (data.stock || data.sku) && <button onClick={edit}><Package size={17}/>{[data.stock && data.stock+" en stock",data.sku].filter(Boolean).join(" · ")}</button>}
        <p>{data.description}</p>
      </div>}
    </fieldset>
    <div className="pub-actions">
      {error && <div role="alert">{error} {limit && <Link to="/store">Mi tienda</Link>}</div>}
      <button className="pub-next" disabled={!!busy} onClick={next}>
        {busy || (step===2?item?"Guardar cambios":demo?"Simular publicación":"Publicar anuncio":step===1?"Ver anuncio":data.files.length?"Continuar":"Continuar sin fotos")}
        {!busy && (step===2?<Check size={20}/>:<ArrowRight size={20}/>)}
      </button>
      <small role="status">{demo?"Demo local · No se publicará nada":status || (item?"Editar anuncio":"Nuevo anuncio")}</small>
    </div>
  </main>;
}
