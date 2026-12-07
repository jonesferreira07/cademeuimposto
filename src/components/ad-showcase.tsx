"use client";
import { useEffect,useState } from "react";
import { ArrowRight,ChevronLeft,ChevronRight,Megaphone } from "lucide-react";

export type ShowcaseAd={id:string;brand:string;phrase:string;website:string};
type Slide={kind:"ad";id:string;ad:ShowcaseAd}|{kind:"promo";id:string;eyebrow:string;title:string;text:string;cta:string};

/** Mensagens que divulgam o espaço enquanto houver vagas livres. */
export const PROMO_SLIDES:Slide[]=[
 {kind:"promo",id:"promo-price",eyebrow:"ANUNCIE AQUI",title:"Seu anúncio aqui por R$9,90.",text:"3 dias no ar, depois da confirmação do Pix e da aprovação.",cta:"Anunciar"},
 {kind:"promo",id:"promo-audience",eyebrow:"VITRINE DO PAINEL",title:"Apareça para quem acompanha o dinheiro público.",text:"Sua marca ao lado dos dados de impostos de todo o Brasil.",cta:"Quero aparecer"},
 {kind:"promo",id:"promo-steps",eyebrow:"SIMPLES DE CONTRATAR",title:"Marca, frase e site. Pronto.",text:"Você paga por Pix e a equipe revisa antes de publicar.",cta:"Ver como funciona"},
 {kind:"promo",id:"promo-review",eyebrow:"ESPAÇO RESPONSÁVEL",title:"Independente e apartidário.",text:"Todo anúncio passa por análise. Contato e cupom ficam privados.",cta:"Anunciar"},
];
export const VISIBLE_SLOTS=3;
const INTERVAL=6000;

/** Monta a fila do carrossel: anúncios ativos primeiro, depois as mensagens do espaço. */
export function showcaseSlides(ads:ShowcaseAd[]):Slide[]{
 return [...ads.map(ad=>({kind:"ad" as const,id:ad.id,ad})),...PROMO_SLIDES];
}

export function AdShowcase({ads,onAdvertise}:{ads:ShowcaseAd[];onAdvertise:()=>void}){
 const slides=showcaseSlides(ads),total=slides.length;
 const [start,setStart]=useState(0),[paused,setPaused]=useState(false),[reduced,setReduced]=useState(false);
 useEffect(()=>{const query=matchMedia("(prefers-reduced-motion: reduce)");setReduced(query.matches);const change=()=>setReduced(query.matches);query.addEventListener("change",change);return()=>query.removeEventListener("change",change);},[]);
 useEffect(()=>{if(paused||reduced||total<=1)return;const timer=setInterval(()=>setStart(value=>(value+1)%total),INTERVAL);return()=>clearInterval(timer);},[paused,reduced,total]);
 const first=start%total,visible=Array.from({length:Math.min(VISIBLE_SLOTS,total)},(_,offset)=>slides[(first+offset)%total]);
 const move=(step:number)=>setStart(value=>(value+step+total)%total);
 return <section className="ad-showcase" aria-label="Espaço publicitário" aria-roledescription="carrossel" onMouseEnter={()=>setPaused(true)} onMouseLeave={()=>setPaused(false)} onFocus={()=>setPaused(true)} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setPaused(false);}}>
  <div className="ad-showcase-track">{visible.map((slide,offset)=><article key={slide.id} className={`ad-card ad-card-${slide.kind}`} aria-roledescription="slide" aria-label={`${(first+offset)%total+1} de ${total}`}>
   {slide.kind==="ad"?<><span className="ad-label"><Megaphone size={11}/> PUBLICIDADE</span><strong>{slide.ad.brand}</strong><p>{slide.ad.phrase}</p><a href={slide.ad.website} target="_blank" rel="sponsored noopener noreferrer">Visitar <ArrowRight size={13}/></a></>
   :<><span className="ad-label"><Megaphone size={11}/> {slide.eyebrow}</span><strong>{slide.title}</strong><p>{slide.text}</p><button type="button" onClick={onAdvertise}>{slide.cta} <ChevronRight size={14}/></button></>}
  </article>)}</div>
  {total>1&&<div className="ad-showcase-controls"><button type="button" onClick={()=>move(-1)} aria-label="Anúncio anterior"><ChevronLeft size={14}/></button><span className="ad-showcase-dots" aria-hidden="true">{slides.map((slide,index)=><i key={slide.id} className={index===first?"active":""}/>)}</span><button type="button" onClick={()=>move(1)} aria-label="Próximo anúncio"><ChevronRight size={14}/></button></div>}
 </section>;
}
