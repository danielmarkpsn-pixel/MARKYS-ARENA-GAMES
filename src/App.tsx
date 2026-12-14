import { useState } from 'react';
import { Gamepad2, House, LayoutGrid, Swords, Trophy, Users, ShoppingBag, Backpack, CircleUserRound, Search, Coins, Bell, Menu, X, Share2, Crown, Sparkles, Play, Heart, ArrowRight, Joystick, Monitor, Dice5, LockKeyhole } from 'lucide-react';

type Section = 'inicio' | 'jogos' | 'tabuleiro' | 'fliperama' | 'retro' | 'online' | 'ranking' | 'amigos' | 'loja' | 'inventario' | 'perfil';
type Category = 'Tabuleiro' | 'Fliperama' | 'Retrô';
type Game = { id: string; name: string; category: Category; emoji: string; subtitle: string; players: string; color: string };
const games: Game[] = [
  {id:'chess',name:'Xadrez Real',category:'Tabuleiro',emoji:'♟️',subtitle:'Estratégia e precisão',players:'1–2 jogadores',color:'#6d52b7'},
  {id:'checkers',name:'Damas Arena',category:'Tabuleiro',emoji:'🔴',subtitle:'Desafie seus amigos',players:'1–2 jogadores',color:'#b75062'},
  {id:'domino',name:'Dominó',category:'Tabuleiro',emoji:'🁢',subtitle:'O clássico das mesas',players:'2–4 jogadores',color:'#327b81'},
  {id:'reversi',name:'Reversi',category:'Tabuleiro',emoji:'⚪',subtitle:'Domine o tabuleiro',players:'1–2 jogadores',color:'#4e73a0'},
  {id:'pinball',name:'Neon Pinball',category:'Fliperama',emoji:'🎱',subtitle:'Luzes, reflexos e pontos',players:'1 jogador',color:'#a34fa8'},
  {id:'racing',name:'Turbo Run',category:'Fliperama',emoji:'🏎️',subtitle:'Velocidade sem limites',players:'1 jogador',color:'#b05d40'},
  {id:'basket',name:'Street Basket',category:'Fliperama',emoji:'🏀',subtitle:'Acerte a cesta',players:'1 jogador',color:'#ac7036'},
  {id:'snake',name:'Snake Neon',category:'Retrô',emoji:'🐍',subtitle:'A cobrinha voltou',players:'1 jogador',color:'#308a72'},
  {id:'blocks',name:'Pixel Blocks',category:'Retrô',emoji:'🧱',subtitle:'Encaixe e pontue',players:'1 jogador',color:'#5688b5'},
  {id:'space',name:'Space Attack',category:'Retrô',emoji:'🚀',subtitle:'Defenda a galáxia',players:'1 jogador',color:'#7363b8'},
];
const nav: {id: Section; label: string; icon: typeof House}[] = [
  {id:'inicio',label:'Início',icon:House},{id:'jogos',label:'Todos os jogos',icon:LayoutGrid},
  {id:'tabuleiro',label:'Jogos de tabuleiro',icon:Dice5},{id:'fliperama',label:'Fliperama',icon:Joystick},
  {id:'retro',label:'Jogos retrô',icon:Monitor},{id:'online',label:'Arena Online',icon:Swords},
  {id:'ranking',label:'Ranking',icon:Trophy},{id:'amigos',label:'Amigos',icon:Users},
  {id:'loja',label:'Markys Store',icon:ShoppingBag},{id:'inventario',label:'Inventário',icon:Backpack},
  {id:'perfil',label:'Meu perfil',icon:CircleUserRound},
];
const products = [
  {name:'Imperador Dragão',type:'Avatar lendário',emoji:'🐉',coins:1500,brl:'R$ 9,90'},
  {name:'Moldura Cósmica',type:'Moldura épica',emoji:'✨',coins:800,brl:'R$ 4,90'},
  {name:'Tabuleiro Imperial',type:'Tema lendário',emoji:'♛',coins:2500,brl:'R$ 14,90'},
  {name:'Cyber Ninja',type:'Avatar raro',emoji:'🥷',coins:500,brl:'R$ 2,90'},
];
const categorySections: Record<string, Category> = {tabuleiro:'Tabuleiro',fliperama:'Fliperama',retro:'Retrô'};
const sectionTitle: Record<Section,string> = {inicio:'Sua arena começa aqui',jogos:'Todos os jogos',tabuleiro:'Jogos de tabuleiro',fliperama:'Fliperama',retro:'Jogos retrô',online:'Arena Online',ranking:'Ranking',amigos:'Amigos',loja:'MARKYS STORE',inventario:'Meu inventário',perfil:'Meu perfil'};
function shareArena(){ const url=window.location.href; if(navigator.share){void navigator.share({title:'MARKYS ARENA GAMES',text:'Jogue comigo na arena!',url}).catch(()=>{});}else{void navigator.clipboard.writeText(url).then(()=>alert('Link copiado!')).catch(()=>alert(url));}}
export default function App(){
  const [section,setSection]=useState<Section>('inicio'); const [query,setQuery]=useState(''); const [mobileOpen,setMobileOpen]=useState(false);
  const [selected,setSelected]=useState<Game|null>(null); const [favorites,setFavorites]=useState<string[]>([]);
  const filtered=games.filter(g=>(!categorySections[section] || g.category===categorySections[section]) && (section!=='fliperama' || g.category==='Fliperama') && (section!=='retro' || g.category==='Retrô') && (g.name+' '+g.category).toLowerCase().includes(query.toLowerCase()));
  const change=(s:Section)=>{setSection(s);setSelected(null);setMobileOpen(false);setQuery('');};
  const coming=(feature:string)=>alert(feature+' será disponibilizado nas próximas etapas. Esta é a primeira versão visual; ainda não há login, pagamentos nem partidas online.');
  return <div className="shell">
    <aside className={mobileOpen?'sidebar open':'sidebar'}>
      <div className="brand"><button className="brand-home" onClick={()=>change("inicio")}><img src="/artes/logo.webp" alt="MARKYS ARENA GAMES"/></button><button className="mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"><X/></button></div>
      <div className="nav-heading">EXPLORE A ARENA</div><nav>{nav.map(n=><button className={section===n.id?'nav-item active':'nav-item'} key={n.id} onClick={()=>change(n.id)}><n.icon size={19}/><span>{n.label}</span>{n.id==='online'&&<i className="new">EM BREVE</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="side-tip"><Sparkles size={19}/><b>Jogar é gratuito!</b><p>Personalize quando quiser. Sem assinaturas.</p></div><small>© 2026 MARKYS ARENA GAMES</small></div>
    </aside>
    {mobileOpen&&<button className="overlay" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"/>}
    <div className="main"><header className="topbar"><button className="menu-toggle" onClick={()=>setMobileOpen(true)} aria-label="Abrir menu"><Menu/></button><div className="search"><Search size={19}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Buscar jogos na arena..." aria-label="Buscar jogos" /></div><div className="top-actions"><button className="coins" onClick={()=>change('loja')} title="MARKYS COINS"><Coins size={19}/> <span>0 MC</span></button><button className="icon-btn" onClick={()=>coming('Notificações')} aria-label="Notificações"><Bell size={20}/></button><button className="login" onClick={()=>coming('Login Google e cadastro')}><CircleUserRound size={20}/> Entrar</button></div></header>
    <main className="content">
    {section==='inicio'&&<section className="hero"><div className="glow glow-one"/><div className="glow glow-two"/><div className="hero-copy"><span className="eyebrow"><Sparkles size={15}/> BEM-VINDO À NOVA ERA DOS JOGOS</span><h1>SUA ARENA.<br/><em>INFINITOS DESAFIOS.</em></h1><p>Jogue de graça, desafie amigos, conquiste vitórias e personalize sua jornada. O próximo campeão pode ser você.</p><div className="hero-actions"><button className="primary" onClick={()=>change('jogos')}><Play size={18} fill="currentColor"/> Explorar jogos</button><button className="secondary" onClick={()=>change('online')}><Swords size={18}/> Arena Online</button></div><div className="hero-proof"><span><Gamepad2 size={17}/> Jogos gratuitos</span><span><Trophy size={17}/> Conquistas</span><span><Share2 size={17}/> Compartilhe</span></div></div></section>}
    {section==="inicio"&&<section className="platform-section"><h2>Escolha sua plataforma</h2><div className="platform-grid">{([{id:"tabuleiro",name:"Tabuleiro",desc:"Estratégia e clássicos"},{id:"fliperama",name:"Fliperama",desc:"Ação e desafios"},{id:"retro",name:"Retrô",desc:"Nostalgia e diversão"}] as const).map(p=><button key={p.id} className="platform-card" onClick={()=>change(p.id)}><img src={"/artes/"+p.id+".webp"} alt="" loading="lazy"/><div><h3>{p.name}</h3><p>{p.desc}</p></div></button>)}</div></section>}
    <div className="heading-row"><div><span className="eyebrow subdued">{section==='inicio'?'ESCOLHA SUA PRÓXIMA AVENTURA':'MARKYS ARENA GAMES'}</span><h2>{section==='inicio'?'Explore o catálogo':sectionTitle[section]}</h2></div>{section==='inicio'&&<button className="text-link" onClick={()=>change('jogos')}>Ver todos <ArrowRight size={17}/></button>}</div>
    {((section==='inicio'&&query.trim()!=='')||section==='jogos'||section in categorySections)&&<div className="games-grid">{filtered.map(g=><article className="game-card" key={g.id}><div className="game-art" style={{'--art':g.color} as React.CSSProperties}><span>{g.emoji}</span><div className="art-streak"/><button className="favorite" aria-label="Favoritar" onClick={()=>setFavorites(v=>v.includes(g.id)?v.filter(x=>x!==g.id):[...v,g.id])}><Heart size={18} fill={favorites.includes(g.id)?'#ff5c94':'none'}/></button></div><div className="game-info"><div className="category">{g.category}</div><h3>{g.name}</h3><p>{g.subtitle}</p><div className="game-footer"><small><Users size={14}/> {g.players}</small><button onClick={()=>setSelected(g)}>Detalhes <ArrowRight size={16}/></button></div></div></article>)}{filtered.length===0&&<p className="empty">Nenhum jogo encontrado para a busca.</p>}</div>}
    {section==='inicio'&&<section className="promo"><div><span className="eyebrow">SEU ESTILO, SUAS REGRAS</span><h2>Deixe sua marca na arena.</h2><p>Avatares, molduras, tabuleiros e efeitos especiais. Compre com reais ou conquiste MARKYS COINS jogando. Seus itens são permanentes.</p><button className="primary" onClick={()=>change('loja')}><ShoppingBag size={17}/> Conhecer a loja</button></div><div className="promo-art"><Crown size={100}/></div></section>}
    {section==='loja'&&<><div className="callout"><Coins size={24}/><div><b>Personalização é opcional.</b><p>Itens permanentes por dinheiro ou MARKYS COINS. As compras serão habilitadas após integrar pagamentos e inventário seguro.</p></div></div><div className="products">{products.map(p=><article className="product" key={p.name}><div className="product-icon">{p.emoji}</div><small>{p.type}</small><h3>{p.name}</h3><div className="price"><Coins size={17}/>{p.coins.toLocaleString('pt-BR')} MC <span>ou {p.brl}</span></div><button className="secondary" onClick={()=>coming('Compras de itens')}>Em breve <LockKeyhole size={16}/></button></article>)}</div></>}
    {section==='online'&&<div className="state-card"><Swords size={55}/><h3>Arena Online em preparação</h3><p>Partidas multiplayer, salas privadas e convites chegarão em uma próxima etapa. Nenhuma partida online está ativa nesta versão.</p><button className="primary" onClick={()=>change('jogos')}>Explorar catálogo</button></div>}
    {section==='ranking'&&<div className="state-card"><Trophy size={55}/><h3>Seja uma lenda da arena</h3><p>Rankings e conquistas serão ativados quando as primeiras partidas e contas de jogadores estiverem disponíveis.</p></div>}
    {section==='amigos'&&<div className="state-card"><Users size={55}/><h3>Desafie seus amigos</h3><p>Estamos preparando perfis, convites por link e listas de amigos.</p><button className="secondary" onClick={shareArena}><Share2 size={17}/> Compartilhar a Arena</button></div>}
    {section==='inventario'&&<div className="state-card"><Backpack size={55}/><h3>Sua coleção começa aqui</h3><p>Itens comprados ou desbloqueados ficarão vinculados permanentemente à sua conta quando o sistema de login e a loja forem ativados.</p></div>}
    {section==='perfil'&&<div className="state-card"><CircleUserRound size={55}/><h3>Seu perfil gamer</h3><p>Login Google, cadastro por e-mail, progresso salvo, conquistas e cartões compartilháveis serão integrados em breve.</p><button className="secondary" onClick={()=>coming('Login Google e cadastro')}>Entrar em breve</button></div>}
    {selected&&<div className="modal-backdrop" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" aria-labelledby="game-title" className="modal" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><div className="modal-emoji">{selected.emoji}</div><span className="eyebrow subdued">{selected.category}</span><h2 id="game-title">{selected.name}</h2><p>{selected.subtitle}. As mecânicas deste jogo ainda não foram implementadas nesta versão de apresentação da plataforma.</p><button className="primary" onClick={()=>coming('Jogo '+selected.name)}>Jogar em breve <ArrowRight size={18}/></button></div></div>}
    </main><footer className="footer">© 2026 MARKYS ARENA GAMES <span>Jogue. Conquiste. Personalize. Compartilhe.</span></footer></div>
  </div>;
}
