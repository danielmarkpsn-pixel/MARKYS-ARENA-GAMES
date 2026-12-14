import { useState } from 'react';
import { House, Dice5, Joystick, Monitor, ShoppingBag, HeartHandshake, Menu, X, CircleUserRound, ArrowLeft, Share2 } from 'lucide-react';

const platforms = [
  {id:'tabuleiro',name:'Tabuleiro',icon:Dice5},
  {id:'fliperama',name:'Fliperama',icon:Joystick},
  {id:'retro',name:'Retrô',icon:Monitor},
] as const;
type Section = 'inicio' | 'tabuleiro' | 'fliperama' | 'retro' | 'loja' | 'apoio' | 'entrar';
const groups = [
  {name:'Arena',items:[{id:'inicio',name:'Início',icon:House},...platforms]},
  {name:'Personalização',items:[{id:'loja',name:'Markys Store',icon:ShoppingBag}]},
  {name:'Projeto',items:[{id:'apoio',name:'Ajude a manter o projeto',icon:HeartHandshake}]}
] as const;
export default function App(){
  const [section,setSection]=useState<Section>('inicio');
  const [mobileOpen,setMobileOpen]=useState(false);
  const [shareStatus,setShareStatus]=useState('');
  const change=(s:Section)=>{setSection(s);setMobileOpen(false);setShareStatus('');window.scrollTo(0,0);};
  const platform=platforms.find(p=>p.id===section);
  async function share(){
    const url=window.location.origin;
    try {if(navigator.share){await navigator.share({title:'MARKYS ARENA GAMES',url});}else{await navigator.clipboard.writeText(url);setShareStatus('Link copiado.');}}catch{setShareStatus('Compartilhe o endereço: '+url);}
  }
  return <div className="shell">
    <aside id="arena-menu" className={mobileOpen?'sidebar open':'sidebar'}>
      <div className="brand"><button className="brand-home" onClick={()=>change('inicio')}><img src="/artes/logo.webp" alt="MARKYS ARENA GAMES"/></button><button className="mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"><X/></button></div>
      <nav aria-label="Menu principal">{groups.map(g=><section className="nav-group" key={g.name}><h2>{g.name}</h2>{g.items.map(n=><button key={n.id} className={'nav-item '+(section===n.id?'active':'')} aria-current={section===n.id?'page':undefined} onClick={()=>change(n.id)}><n.icon size={19}/><span>{n.name}</span></button>)}</section>)}</nav>
      <div className="sidebar-bottom"><button className="forge-button" onClick={share}><Share2 size={17}/> Compartilhar</button><small role="status">{shareStatus}</small></div>
    </aside>
    {mobileOpen&&<button className="overlay" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"/>}
    <div className="main"><header className="topbar"><button className="menu-toggle forge-button" onClick={()=>setMobileOpen(true)} aria-expanded={mobileOpen} aria-controls="arena-menu" aria-label="Abrir menu"><Menu/></button><span className="header-brand">MARKYS ARENA GAMES</span><button className="forge-button" onClick={()=>change('entrar')}><CircleUserRound size={19}/> Entrar</button></header>
    <main className="content">
      {section==='inicio'?<><h1 className="sr-only">MARKYS ARENA GAMES</h1><div className="hero"><img src="/artes/banner.webp" alt="MARKYS ARENA GAMES"/></div><section className="platform-section" aria-label="Plataformas de jogos"><div className="platform-grid">{platforms.map(p=><button className="platform-card" key={p.id} onClick={()=>change(p.id)}><img src={'/artes/'+p.id+'.webp'} alt=""/><span>{p.name}</span></button>)}</div></section></>:<>
      <button className="forge-button back" onClick={()=>change('inicio')}><ArrowLeft size={17}/> Voltar</button>
      {platform?<section className="platform-room"><img src={'/artes/'+platform.id+'.webp'} alt=""/><div><h1>{platform.name}</h1><p>Ambiente em desenvolvimento.</p></div></section>:<section className="official-panel">
      {section==='loja'?<><h1>MARKYS STORE</h1><p>Catálogo ainda não disponível.</p></>:section==='apoio'?<><h1>Ajude a manter o projeto</h1><p>Contribuição voluntária via Pix. Nenhum pagamento é necessário para jogar.</p><p>Pix ainda não disponível.</p></>:<><img className="auth-logo" src="/artes/logo.webp" alt=""/><h1>Entrar na Arena</h1><p>Autenticação ainda não disponível.</p></>}
      </section>}</>}
    </main><footer className="footer">© MARKYS ARENA GAMES</footer></div>
  </div>;
}
