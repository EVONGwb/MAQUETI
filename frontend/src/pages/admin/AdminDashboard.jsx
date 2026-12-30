import React,{useState,useEffect} from "react";
import {Link} from "react-router-dom";
import {ArrowUpRight,RefreshCw,ClipboardList,History} from "lucide-react";
import AdminShell,{icons} from "./AdminShell";
import {adminModules} from "./adminModules";
import {adminCounts,adminFetchAudit} from "../../services/api";

export default function AdminDashboard({user,onLogout}){
  const [data,set]=useState(null);
  const [error,warn]=useState(false);
  const [refresh,reload]=useState(0);
  const [busy,working]=useState(true);
  useEffect(()=>{
    let live=true;
    working(true);warn(false);
    Promise.all([adminCounts(),adminFetchAudit(null,{limit:5})]).then(([counts,{events}])=>{
      if(live)set({counts,events,time:new Date().toLocaleTimeString("es",{hour:"2-digit",minute:"2-digit"})});
    }).catch(()=>live&&warn(true)).finally(()=>live&&working(false));
    return ()=>{live=false};
  },[refresh]);
  return <AdminShell active="home" {...{user,onLogout}} title="Resumen">
    <div className="studio-row"><h2>Actividad general</h2>
      <button disabled={busy} onClick={()=>reload(v=>v+1)} aria-label="Actualizar resumen" title="Actualizar resumen">
        {busy?"Actualizando…":data?.time}<RefreshCw size={17}/></button>
    </div>
    {error&&<p role="alert" className="admin-error">No se pudo actualizar el resumen. Vuelve a intentarlo.</p>}
    <Link className="review" to="/admin/manage/promotions?status=pending_review"><ClipboardList/>
      <span>Promociones por revisar</span><strong>{data?.counts.pending??"…"}</strong><ArrowUpRight size={19}/></Link>
    <section className="stats">{adminModules.map(({id,label})=>{
      const Icon=icons[id];
      return <Link key={id} to={"/admin/manage/"+id}>
        <span><Icon size={21}/></span><ArrowUpRight size={17}/>
        <strong>{data?.counts[id]?.toLocaleString("es")??"—"}</strong>{label}
      </Link>
    })}</section>
    <div className="studio-row"><h2>Actividad reciente</h2><Link to="/admin/settings-audit?tab=audit">Auditoría <ArrowUpRight size={17}/></Link></div>
    {data?.events.map(event=><div className="event" key={event.id}><History size={18}/><span>{event.action.replaceAll("_"," ")}<small>{event.entityType}</small></span>
      <time>{new Date(Number(event.createdAt)).toLocaleString("es",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})}</time></div>)}
    {data&&!data.events.length&&<p>Sin actividad registrada.</p>}
  </AdminShell>;
}
