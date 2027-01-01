import React,{useEffect,useRef,useState} from "react";
import {ArrowLeft,ChevronLeft,ChevronRight} from "lucide-react";

export function useList(filters,load,selectedId){
  const [page,setPage]=useState(1);
  const [total,count]=useState(0);
  const seq=useRef(0);
  const panel=useRef();
  const key=JSON.stringify(filters);
  useEffect(()=>{
    const timer=setTimeout(()=>load(1),250);
    return ()=>{clearTimeout(timer);seq.current++};
  },[key]);
  useEffect(()=>{
    if(selectedId && matchMedia("(max-width: 1050px)").matches){
      panel.current?.focus({preventScroll:true});
      panel.current?.scrollIntoView({block:"start"});
    }
  },[selectedId]);
  function start(next){
    const id=++seq.current;
    return {options:{page:next,limit:20},current:()=>id===seq.current,
      receive(data){
        if(id!==seq.current)return false;
        count(data.total);setPage(next);
        return true;
      }};
  }
  return {page,total,start,panel,load};
}

export function Pager({list,busy}){
  const {page,total,load}=list;
  return <footer className="pager"><span>{total} resultados</span>
    <button aria-label="Página anterior" disabled={busy||page<=1} onClick={()=>load(page-1)}><ChevronLeft/></button>
    {page} / {Math.max(1,Math.ceil(total/20))}
    <button aria-label="Página siguiente" disabled={busy||page*20>=total} onClick={()=>load(page+1)}><ChevronRight/></button>
  </footer>
}

export function Back({close,error}){
  return <><button className="listBack" onClick={close}><ArrowLeft size={17}/>Volver a la lista</button>
    {error&&<div role="alert" className="admin-error">{error}</div>}</>
}

const labels={active:"Activo",disabled:"Desactivado",blocked:"Bloqueado",paused:"En pausa",draft:"Borrador",hidden:"Oculto",published:"Publicado",sold_out:"Agotado",archived:"Archivado",open:"Abierto",closed:"Cerrado",approved:"Aprobada",expired:"Finalizada",pending_review:"En revisión",canceled:"Cancelado",rejected:"Rechazado",home:"Inicio",search:"Búsqueda",category:"Categoría",boost:"Impulso"};
export function Status({value}){
  return <span className={"statusTag "+value}>{labels[value]||value}</span>;
}
