import React,{useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {ArrowLeft,CheckCircle2,Clock,Send,X} from "lucide-react";
import {Sheet} from "./Editor";
import {fetchOffers,resolveImageSrc} from "../services/api";
import {euroToFcfa} from "../services/format";
import {isMonthlyRent,listingPrice} from "../services/catalog";
import "../../styles/offers.css";

const format=n=>Number(n).toLocaleString("de-DE");
const money=o=>format(o.amount)+" FCFA"+(o.monthly?" / mes":"");
const labels={pending:"Pendiente",accepted:"Aceptada",rejected:"Rechazada",withdrawn:"Retirada",
  reserved:"Reservada",expired:"Caducada",cancelled:"Cancelada",countered:"Respondida"};
const status=o=>o.status==="pending" && Date.parse(o.expires_at)<=Date.now()?"expired":o.status;
function useExpiry(){
  const [,tick]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>tick(Date.now()),30000);
    return ()=>clearInterval(timer);
  },[]);
}
function Listing({product}){
  return <div className="bid-item">
    <img src={product.preview||resolveImageSrc(product.imageUrl)} alt=""/>
    <div><b>{product.title}</b><small>Precio anunciado</small><strong>{listingPrice(product)}</strong></div>
  </div>;
}

export function OfferSheet({product,previous,close,submit}){
  const [amount,setAmount]=useState(0);
  const [note,setNote]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const price=euroToFcfa(product.price);
  const diff=price?Math.round((amount-price)*100/price):0;
  const title=previous?"Hacer una contraoferta":"Hacer una oferta";
  async function send(event){
    event.preventDefault();
    if(!amount||busy)return;
    setBusy(true);
    try{await submit(amount,note.trim());close();}
    catch(e){setError(e.message);setBusy(false);}
  }
  return <Sheet label={title} close={busy?null:close}>
    <form className="bid bid-form" onSubmit={send}>
      <header><h2>{title}</h2><button type="button" disabled={busy} onClick={close} aria-label="Cerrar"><X/></button></header>
      <Listing product={product}/>
      {previous && <b>Oferta recibida: {money(previous)}</b>}
      <label>{previous?"¿Qué importe propones?":"¿Cuánto quieres ofrecer?"}
        <span className="bid-value"><input inputMode="numeric" placeholder="0" value={amount?format(amount):""}
          onChange={e=>setAmount(Number(e.target.value.replace(/\D/g,"").slice(0,13)))}/>
          FCFA{isMonthlyRent(product)?" / mes":""}</span>
      </label>
      <small>{!amount||!price?"Puedes ofrecer más o menos que el precio anunciado.":amount===price?"Igual al precio anunciado":
        (Math.abs(diff)||"Menos del 1")+" % "+(amount>price?"por encima":"por debajo")+" del precio anunciado"}</small>
      {price>0 && <div className="bid-row">{[80,90,100].map(p=>{
        const value=Math.round(price*p/100);
        return <button key={p} type="button" aria-pressed={amount===value} onClick={()=>setAmount(value)}>{format(value)}</button>;
      })}</div>}
      <label>Mensaje <small>(opcional)</small>
        <textarea maxLength={300} rows={2} placeholder="Añade un detalle para la otra persona" value={note} onChange={e=>setNote(e.target.value)}/>
      </label>
      <small><Clock size={15}/> Válida durante 24 h. No se realizará ningún pago.</small>
      {error && <span role="alert">{error}</span>}
      <button className="primary" disabled={!amount||busy}><Send size={18}/>{busy?"Enviando…":previous?"Enviar contraoferta":"Enviar oferta"}</button>
    </form>
  </Sheet>;
}

export function OfferCard({offer,product,userId,act,closed}){
  useExpiry();
  const [counter,setCounter]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const state=status(offer);
  const mine=String(userId)===String(offer.sender_id);
  const seller=String(userId)===String(product.userId);
  const agreed=["accepted","reserved"].includes(state);
  async function run(action){
    setBusy(true);
    setError("");
    try{await act(action);}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  return <article id={"oferta-"+offer.id} className={"bid bid-card "+(mine?"out":"")}>
    <header><b>{offer.counter?"Contraoferta":"Oferta"} {mine?"enviada":"recibida"}</b>
      <span className={agreed?"agreed":""}>{agreed&&<CheckCircle2 size={15}/>}{labels[state]}</span></header>
    <Listing product={product}/>
    <strong className="bid-total">{money(offer)}</strong>
    {offer.note && <div>{offer.note}</div>}
    {state==="pending"&&!closed && <>
      <small><Clock size={16}/> Hasta el {new Date(offer.expires_at).toLocaleString("es",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</small>
      {mine?<button disabled={busy} onClick={()=>run("withdraw")}>Retirar oferta</button>:<>
        <button className="accept" disabled={busy} onClick={()=>run("accept")}>Aceptar {money(offer)}</button>
        <button disabled={busy} onClick={()=>setCounter(true)}>Hacer contraoferta</button>
        <button className="reject" disabled={busy} onClick={()=>run("reject")}>Rechazar</button>
      </>}
      {counter && <OfferSheet product={product} previous={offer} close={()=>setCounter(false)} submit={(a,n)=>act("counter",a,n)}/>}
    </>}
    {agreed && <small>Precio acordado. No se ha realizado ningún pago.</small>}
    {agreed && seller && !closed && <button className="primary" disabled={busy} onClick={()=>run(state==="reserved"?"release":"reserve")}>
      {state==="reserved"?"Quitar reserva":"Reservar producto"}</button>}
    {error&&<span role="alert">{error}</span>}
  </article>;
}

export function OfferList({rows,userId,onPreview}){
  useExpiry();
  const [sent,setSent]=useState(true);
  const [filter,setFilter]=useState("");
  const visible=rows.filter(o=>(String(o.sender_id)===String(userId))===sent && (!filter||status(o)===filter));
  return <section className="bid bid-list">
    <header><Link aria-label="Perfil" to="/profile"><ArrowLeft/></Link><h2>Mis ofertas</h2></header>
    <div className="bid-row">{["Enviadas","Recibidas"].map((name,i)=>
      <button key={name} aria-pressed={sent===!i} onClick={()=>setSent(!i)}>{name}</button>)}</div>
    <select aria-label="Estado" value={filter} onChange={e=>setFilter(e.target.value)}>
      <option value="">Todos los estados</option>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}
    </select>
    {!visible.length && <small>No hay ofertas en esta vista.</small>}
    {visible.map(o=><Link className="bid-item" key={o.id} onClick={onPreview?e=>{e.preventDefault();onPreview();}:undefined} to={"/chats/"+o.conversation_id} state={{from:"/offers",offer:o.id}}>
      {o.products?.image_url && <img alt="" src={o.products.image_url.startsWith("/")?o.products.image_url:resolveImageSrc(o.products.image_url)}/>}
      <div><b>{o.products?.title||"Anuncio no disponible"}</b><strong>{money(o)}</strong><small>{o.counter?"Contraoferta":"Oferta"} · {labels[status(o)]}</small></div>
    </Link>)}
  </section>;
}
export default function Offers({userId}){
  const [rows,setRows]=useState();
  const [error,setError]=useState("");
  useEffect(()=>{
    let live=true;
    const load=()=>fetchOffers().then(data=>{if(live){setRows(data);setError("");}}).catch(e=>{if(live)setError(e.message);});
    load();
    window.addEventListener("focus",load);
    return ()=>{live=false;window.removeEventListener("focus",load);};
  },[]);
  if(error)return <p role="alert">{error}</p>;
  return rows?<OfferList rows={rows} userId={userId}/>:<p>Cargando ofertas…</p>;
}
