import React,{useRef} from "react";
import {Link} from "react-router-dom";
import {LayoutDashboard, Users, Package, Store, MessagesSquare, Megaphone, Sparkles, Settings2, LogOut, ArrowUpRight, Menu, X} from "lucide-react";
import {adminModules} from "./adminModules";
import "../../../styles/admin.css";

export const icons={home:LayoutDashboard,users:Users,products:Package,stores:Store,chats:MessagesSquare,ads:Megaphone,promotions:Sparkles,settings:Settings2};

export default function AdminShell({active,user,onLogout,title,children}){
  const menu=useRef();
  const navigation=<>
    <Link className="admin-brand" to="/admin"><img src="/pwa-192.png" width="40" height="40" alt=""/>MAQUETI</Link>
    <nav aria-label="Administración">
      {[{id:"home",label:"Resumen"},...adminModules,{id:"settings",label:"Ajustes y auditoría"}].map(({id,label})=>{
        const Icon=icons[id];
        return <Link key={id} onClick={()=>menu.current?.close()} aria-current={active===id?"page":undefined}
          to={id==="home"?"/admin":id==="settings"?"/admin/settings-audit":"/admin/manage/"+id}><Icon size={20}/>{label}</Link>;
      })}
    </nav>
    <Link to="/"><ArrowUpRight size={20}/>Volver a MAQUETI</Link>
    <button onClick={onLogout}><LogOut size={20}/>Cerrar sesión</button>
  </>;
  return <div className="admin-shell studio">
    <aside className="deskNav">{navigation}</aside>
    <dialog ref={menu} aria-label="Menú de administración" className="mobileNav">
      <button aria-label="Cerrar menú" onClick={()=>menu.current.close()}><X/></button>{navigation}
    </dialog>
    <main className="admin-main">
      <header className="studio-head">
        <button className="menuOpen" aria-label="Abrir menú" onClick={()=>menu.current.showModal()}><Menu/></button>
        <div><small>Administración</small><h1>{title.replace("Gestión: ","")}</h1></div>
        <Link to="/" title="Volver a MAQUETI"><img src="/pwa-192.png" width="42" height="42" alt="MAQUETI"/></Link>
      </header>
      <div className="admin-content">{children}</div>
    </main>
  </div>;
}
