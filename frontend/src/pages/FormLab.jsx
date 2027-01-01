import {MuniPayment} from "../components/Muni";
import CampaignEditor from "./admin/modules/CampaignEditor";
import React,{useState} from "react";
import {UserRound,Store,Package,Tags,Megaphone,ChevronRight} from "lucide-react";
import {Sheet,ProfileEditor,QuickEdit} from "../components/Editor";
import ShopEditor from "../components/ShopEditor";
import Publish from "./Publish";
import {PromotionEditor} from "./PromoteProduct";

const bannerUrl=location.origin+"/inmuebles.jpg";
const logoUrl=location.origin+"/maqueti-logo.png";
const products=["Apartamento en Malabo","Cesta de mercado","Selección de regalos"].map((title,i)=>({
  id:i+1,title,status:"published",category:i?"Otros":"Inmuebles",subcategory:i?"":"Viviendas en venta",
  imageUrl:[bannerUrl,location.origin+"/mercado.jpg",location.origin+"/categorias.jpg"][i],
  price:[35000,12,25][i],location:"Malabo",stock:i?5:null
}));
const pricing={home:{durationHours:48,priceCents:2500,currency:"xaf"},category:{durationHours:24,priceCents:500,currency:"xaf"},search:{durationHours:24,priceCents:750,currency:"xaf"},boost:{durationHours:24,priceCents:1000,currency:"xaf"}};
const options=[
  [UserRound,"Editar perfil","Foto, portada e identidad"],
  [Store,"Diseñar tienda","Marca, colores y productos destacados"],
  [Package,"Editar anuncio","Fotos, detalles y vista previa"],
  [Tags,"Inventario","Precio y unidades disponibles"],
  [Megaphone,"Promociones","Anuncio, ubicación y resumen"]
];
export default function FormLab(){
  const [mode,open]=useState(null);
  const close=()=>open(null);
  const props={demo:true,close,save:close};
  if(mode==="muni")return <main className="mq-lab">
    <strong>MAQUETI · Simulación sin pagos</strong>
    <h1>Apartamento en Malabo</h1>
    <p>Inicio · 48 horas</p>
    <MuniPayment demo p={{...pricing.home,status:"approved",muni:{reference:"MQ-DEMO12345678",receiver:"000000000",beneficiary:"Cuenta de prueba",state:"reserved",expires_at:new Date(Date.now()+1800000).toISOString()}}}/>
    <button onClick={close}>Volver</button>
  </main>;
  if(mode==="campaign")return <CampaignEditor demo close={close} save={close}/>;
  return <main className="mq-lab">
    <strong>MAQUETI · Vista local</strong>
    <h1>Tu espacio de venta</h1>
    {options.map(([Icon,name,hint],i)=><button key={name} onClick={()=>open(i)}>
      <Icon/><span>{name}<small>{hint}</small></span><ChevronRight/>
    </button>)}
    <button onClick={()=>open("muni")}>Muni Dinero</button>
    <button onClick={()=>open("campaign")}><Megaphone/>Crear campaña</button>
    {mode!=null && <Sheet label={options[mode][1]} close={close}>
      {mode===0 && <ProfileEditor {...props} profile={{name:"Alba Nguema",bannerUrl}}/>}
      {mode===1 && <ShopEditor {...props} products={products} store={{name:"Casa Malabo",tagline:"Diseño y hogar",logoUrl,bannerUrl}}/>}
      {mode===2 && <Publish {...props} item={products[1]}/>}
      {mode===3 && <QuickEdit {...props} product={products[1]}/>}
      {mode===4 && <PromotionEditor {...props} products={products} config={{pricing}}/>}
    </Sheet>}
  </main>;
}
