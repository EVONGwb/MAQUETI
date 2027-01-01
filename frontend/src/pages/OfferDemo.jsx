import React,{useState} from "react";
import {OfferCard,OfferSheet,OfferList} from "../components/Offers";
import {fcfaToEuro} from "../services/format";

const product={title:"Auriculares inalámbricos",price:fcfaToEuro(50000),userId:2,preview:"/mercado.jpg"};
export default function OfferDemo(){
  const [user,setUser]=useState(1);
  const [open,setOpen]=useState(false);
  const [rows,setRows]=useState([]);
  const [list,setList]=useState(false);
  function send(amount,note){
    const target=3-user;
    const bid={id:rows.length+1,amount,note,sender_id:user,recipient_id:target,products:{title:product.title,image_url:product.preview},
      status:"pending",expires_at:new Date(Date.now()+86400000).toISOString(),counter:!!rows.length};
    setRows([bid,...rows.map(o=>o.status==="pending"?{...o,status:"countered"}:o)]);
    setUser(target);
  }
  return <main style={{maxWidth:460,margin:"auto",padding:16,background:"#f1f6fc",minHeight:"100dvh"}}>
    <section className="bid" style={{padding:14,borderRadius:14,marginBottom:16}}>
      <header><b>MAQUETI · Demo local</b><button onClick={()=>{setRows([]);setUser(1);setList(false);}}>Reiniciar</button></header>
      <div className="bid-row">{["Pedro","María"].map((name,i)=><button key={i} aria-pressed={user===i+1} onClick={()=>setUser(i+1)}>{name}</button>)}
      <button aria-pressed={list} onClick={()=>setList(!list)}>{list?"Ver chat":"Mis ofertas"}</button></div>
    </section>
    {list?<OfferList onPreview={()=>setList(false)} rows={rows} userId={user}/>:!rows.length?<section className="bid" style={{padding:16,borderRadius:16}}>
      <img src={product.preview} alt="" style={{width:"100%",borderRadius:12}}/>
      <h2>{product.title}</h2><strong>50.000 FCFA · Malabo</strong>
      {user===1&&<button className="primary" onClick={()=>setOpen(true)}>Hacer oferta</button>}
      {open&&<OfferSheet product={product} close={()=>setOpen(false)} submit={send}/>}
    </section>:<>
      <b>Chat con {user===1?"María":"Pedro"}</b>
      {rows.map(o=><OfferCard key={o.id} offer={o} userId={user} product={product} act={(action,a,n)=>{
        if(action==="counter")return send(a,n);
        const status={accept:"accepted",reject:"rejected",withdraw:"withdrawn",reserve:"reserved",release:"accepted"}[action];
        setRows(rows.map(row=>row===o?{...row,status}:row));
        if(action==="accept")setUser(2);
      }}/>)}
    </>}
  </main>;
}
