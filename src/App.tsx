import { useEffect, useRef, useState } from 'react';
import Damas from './games/Damas';
import Domino from './games/Domino';
import Xadrez from './games/Xadrez';
import Velha from './games/Velha';
import VinteUm from './games/VinteUm';
import Sinuca from './games/Sinuca';
import Snake from './games/Snake';
import Tetris from './games/Tetris';
import BatalhaNaval from './games/BatalhaNaval';
import Poker from './games/Poker';
import { GameCover } from './games/covers';
import AuthModal, { type ArenaUser } from './AuthModal';
import AdminPanel from './AdminPanel';
import { Gamepad2, House, LayoutGrid, Swords, Trophy, Users, ShoppingBag, Backpack, CircleUserRound, Search, Coins, Bell, Menu, X, Share2, Crown, Sparkles, Play, Heart, ArrowRight, Joystick, Monitor, Dice5, LockKeyhole, LogOut, LayoutDashboard } from 'lucide-react';

type Section = 'inicio' | 'damas' | 'domino' | 'xadrez' | 'velha' | 'vinteum' | 'sinuca' | 'snake' | 'tetris' | 'naval' | 'poker' | 'jogos' | 'classicos' | 'fliperama' | 'retro' | 'online' | 'ranking' | 'amigos' | 'loja' | 'inventario' | 'perfil' | 'painel';
type Category = 'Jogos Clássicos' | 'Fliperama' | 'Retrô';
type Game = { id: string; name: string; category: Category; subtitle: string; players: string; color: string };
const games: Game[] = [
  {id:'chess',name:'Xadrez Real',category:'Jogos Clássicos',subtitle:'Xeque-mate contra a CPU',players:'1 jogador · CPU',color:'#6d52b7'},
  {id:'checkers',name:'Damas Arena',category:'Jogos Clássicos',subtitle:'Captura obrigatória, dama voadora',players:'1 jogador · CPU',color:'#b75062'},
  {id:'domino',name:'Dominó',category:'Jogos Clássicos',subtitle:'Cobra em L, arraste a pedra',players:'1 jogador · CPU',color:'#327b81'},
  {id:'velha',name:'Jogo da Velha',category:'Jogos Clássicos',subtitle:'Três em linha: contra a CPU ou a dois',players:'1–2 jogadores · local',color:'#8a7648'},
  {id:'blackjack',name:'21',category:'Jogos Clássicos',subtitle:'Blackjack com fichas fictícias',players:'1 jogador',color:'#1d7a5f'},
  {id:'poker',name:'Poker',category:'Jogos Clássicos',subtitle:'Texas Hold’em contra 5 bots',players:'1 jogador · CPU',color:'#a62b45'},
  {id:'sinuca',name:'Sinuca',category:'Jogos Clássicos',subtitle:'Bola 8 na mesa verde clássica',players:'1 jogador · CPU',color:'#0e5c3c'},
  {id:'pinball',name:'Neon Pinball',category:'Fliperama',subtitle:'Luzes, reflexos e pontos',players:'1 jogador',color:'#a34fa8'},
  {id:'racing',name:'Turbo Run',category:'Fliperama',subtitle:'Velocidade sem limites',players:'1 jogador',color:'#b05d40'},
  {id:'basket',name:'Street Basket',category:'Fliperama',subtitle:'Acerte a cesta',players:'1 jogador',color:'#ac7036'},
  {id:'snake',name:'Snake',category:'Jogos Clássicos',subtitle:'Serpente dourada, maçãs e recorde',players:'1 jogador',color:'#308a72'},
  {id:'naval',name:'Batalha Naval',category:'Jogos Clássicos',subtitle:'Afunde a frota da CPU',players:'1 jogador · CPU',color:'#0e4d64'},
  {id:'tetris',name:'Tetris',category:'Jogos Clássicos',subtitle:'Encaixe e complete linhas',players:'1 jogador',color:'#5688b5'},
  {id:'space',name:'Space Attack',category:'Retrô',subtitle:'Defenda a galáxia',players:'1 jogador',color:'#7363b8'},
];
const nav: {id: Section; label: string; icon: typeof House}[] = [
  {id:'inicio',label:'Início',icon:House},{id:'jogos',label:'Todos os jogos',icon:LayoutGrid},
  {id:'classicos',label:'Jogos Clássicos',icon:Dice5},{id:'fliperama',label:'Fliperama',icon:Joystick},
  {id:'retro',label:'Jogos retrô',icon:Monitor},{id:'online',label:'Arena Online',icon:Swords},
  {id:'ranking',label:'Ranking',icon:Trophy},{id:'amigos',label:'Amigos',icon:Users},
  {id:'loja',label:'Markys Store',icon:ShoppingBag},{id:'inventario',label:'Inventário',icon:Backpack},
  {id:'perfil',label:'Meu perfil',icon:CircleUserRound},
];
// Loja ainda em construção: só as áreas futuras por jogo, sem produto,
// preço ou raridade inventados. Item só entra aqui quando existir de verdade.
const storeAreas = [
  {id:'chess',name:'Xadrez',slots:'Temas · Peças · Tabuleiros · Emblemas'},
  {id:'checkers',name:'Damas',slots:'Temas · Pedras · Tabuleiros · Emblemas'},
  {id:'domino',name:'Dominó',slots:'Temas · Mesas · Pedras · Versos'},
  {id:'velha',name:'Jogo da Velha',slots:'Temas · Marcas · Tabuleiros'},
  {id:'blackjack',name:'21',slots:'Temas · Baralhos · Fichas · Mesas'},
  {id:'poker',name:'Poker',slots:'Temas · Baralhos · Fichas · Mesas · Acessórios'},
  {id:'sinuca',name:'Sinuca',slots:'Temas · Mesas · Feltros · Tacos · Bolas'},
  {id:'snake',name:'Snake',slots:'Temas · Serpentes · Campos · Comidas'},
  {id:'naval',name:'Batalha Naval',slots:'Temas · Mares · Navios · Explosões'},
  {id:'tetris',name:'Tetris',slots:'Temas · Blocos · Poços · Efeitos'},
  {id:'geral',name:'Geral',slots:'Avatares · Molduras · Emblemas · Títulos · Fundos'},
];

type GameDetails = { section?: Section; objective: string; how: string[]; rules: string[] };
const gameDetails: Record<string, GameDetails> = {
  chess: { section:'xadrez',
    objective:'Dar xeque-mate no rei da CPU: deixá-lo sob ataque sem nenhum lance legal de fuga.',
    how:['Você joga com as peças claras e começa. Toque numa peça para ver os destinos legais e toque no destino para mover.','Na promoção, escolha a peça na janela que abre sobre o tabuleiro.','Use "Desfazer" para voltar o seu lance e a resposta da CPU.'],
    rules:['Regras completas: roque, en passant e promoção com escolha.','Empate por afogamento, material insuficiente, regra dos 50 lances e repetição tripla.','Contra a CPU em 3 níveis (Fácil, Médio e Difícil), grátis.'] },
  checkers: { section:'damas',
    objective:'Capturar todas as peças da CPU ou deixá-la sem nenhum lance legal.',
    how:['Você joga com as peças claras. Toque numa peça destacada e depois na casa de destino.','Quando houver captura, só as peças que capturam ficam jogáveis.'],
    rules:['Regras brasileiras: captura obrigatória pela maior quantidade de peças.','Captura para frente e para trás; a dama é voadora (anda e captura a qualquer distância na diagonal).','As peças capturadas só saem do tabuleiro no fim do lance: durante a sequência elas bloqueiam as diagonais e não podem ser capturadas duas vezes.','Contra a CPU em 3 níveis (Fácil, Médio e Difícil), grátis.'] },
  domino: { section:'domino',
    objective:'Bater: ficar sem pedras na mão. Quem bate marca os pontos que sobraram na mão do oponente. Se travar, vence quem tiver menos pontos na mão e marca a diferença.',
    how:['Arraste a pedra destacada até a ponta da cadeia onde quer encaixar, ou toque nela; se encaixar nas duas pontas, escolha o lado.','Sem jogada, compre do monte até conseguir jogar; com o monte vazio, passe a vez.'],
    rules:['Dominó duplo-seis contra a CPU, 7 pedras para cada um e monte para comprar.','Abre quem tem a maior carroça; sem carroça, abre a peça mais pesada.','Placar acumulado sem meta — nova partida zera. No fim da rodada a mão da CPU é revelada. Níveis Fácil, Médio e Difícil.'] },
  velha: { section:'velha',
    objective:'Fazer três em linha — horizontal, vertical ou diagonal — antes do adversário.',
    how:['Contra a CPU, você joga com o X: toque numa casa vazia para marcar.','No modo 2 jogadores, duas pessoas jogam no mesmo aparelho, alternando X e O a cada toque.','Quem abre alterna a cada rodada; quando a CPU abre, ela abre de O.'],
    rules:['Modo CPU em 3 níveis (Fácil, Médio e Difícil). No Difícil ela é imbatível: o melhor resultado é o empate.','Modo 2 jogadores local, sem CPU.'] },
  blackjack: { section:'vinteum',
    objective:'Chegar o mais perto de 21 sem estourar, com uma mão maior que a da banca.',
    how:['Escolha a aposta em fichas fictícias da Arena e distribua as cartas.','"Pedir carta" compra outra; "Parar" encerra sua mão e a banca revela a carta virada.','Total com ás valendo 11 aparece como 7/17: vale 7 ou 17, o que for melhor para a mão.'],
    rules:['Ás vale 1 ou 11; a banca compra até 17 e para. Blackjack (21 de primeira) paga 3:2 exato — aposta de 25 paga 37,5 fichas.','Baralho novo embaralhado a cada mão. Sem dobrar, dividir ou seguro nesta versão.','As fichas são fictícias, só da brincadeira — sem dinheiro real. Abaixo de 10 fichas, recarrega 1.000 grátis.'] },
  poker: { section:'poker',
    objective:'Vencer as fichas dos 5 bots na mesa de Texas Hold’em: monte a melhor mão de cinco cartas com as suas duas e as cinco comunitárias do centro, ou faça todos desistirem.',
    how:['Você recebe 2 cartas e a mesa abre flop (3), turn (1) e river (1), com rodada de apostas em cada etapa.','Fold desiste da mão, Check passa sem apostar, Call paga a aposta atual e Raise aumenta — pelo controle deslizante ou pelos atalhos mínimo, ½ pote, pote e all-in.','O botão D marca o dealer e gira a cada mão; os dois seguintes pagam small blind (10) e big blind (20).'],
    rules:['Mesa de 6 lugares (você + 5 bots), pilha inicial de 1.000 fichas fictícias, blinds 10/20 e sem limite de aposta (no-limit).','All-in gera potes laterais (side pots) corretos; empate divide o pote e a ficha ímpar vai para quem está à esquerda do dealer. Aumento incompleto de all-in não reabre a aposta.','Bots em 3 níveis (Fácil, Médio e Difícil), sem enxergar suas cartas. Quem quebra recarrega 1.000 fichas fictícias grátis — inclusive você.','Fichas são fictícias, só da brincadeira: sem dinheiro real, sem prêmios.'] },
  sinuca: { section:'sinuca',
    objective:'Encaçapar todas as bolas do seu grupo (lisas ou listradas) e só então a bola 8.',
    how:['Mire com o mouse ou o dedo sobre a mesa e clique para travar o taco; clique de novo para destravar. Com o taco travado, ajuste força e efeito sem perder a mira, e os botões de mira fina refinam o ângulo segurando.','Ajuste a força (o toque suave anda pouco, a saída abre o triângulo) e o efeito pelo ponto de contato na bola branca: alto avança, baixo puxa, lateral curva e chuta na tabela.','Aperte "Tacar". Força e efeito voltam ao padrão a cada tacada.'],
    rules:['Bola 8 clássica contra a CPU em 3 níveis. Na saída a mesa continua aberta; o grupo é definido pela primeira bola encaçapada depois da saída.','Encaçapar do seu grupo mantém você na mesa; falta dá bola na mão ao adversário, e o aviso na tela diz o motivo da falta.','Simplificações desta versão: sem chamada de caçapa, sem exigência de tabela após o contato, sem três faltas consecutivas, a 8 na saída volta ao ponto e a bola na mão vai para qualquer lugar da mesa.'] },
  snake: { section:'snake',
    objective:'Comer maçãs para crescer e pontuar, sem bater nas paredes nem no próprio corpo.',
    how:['Setas ou WASD no teclado, deslize o dedo no campo ou use os botões de direção.','Espaço ou o botão de pausa congela a partida; pausado, tecla de direção não retoma — só espaço ou o botão.'],
    rules:['Cada maçã vale pontos e aumenta a serpente. Começa a 6,7 casas por segundo e acelera a cada 50 pontos.','O recorde fica salvo neste aparelho.'] },
  tetris: { section:'tetris',
    objective:'Encaixar os tetrominós e completar linhas horizontais para pontuar, sem deixar a pilha chegar ao topo.',
    how:['Setas movem a peça; seta para cima ou X gira, Z gira ao contrário; seta para baixo acelera; espaço solta de uma vez; P pausa.','No celular, use os botões abaixo do poço. A sombra mostra onde a peça vai pousar e a caixa Próxima mostra a peça seguinte.'],
    rules:['A velocidade sobe a cada 10 linhas (nível). Completar mais linhas de uma vez vale mais pontos.','Peça pousada tem um instante para ajustar antes de travar (lock delay); pausado, tecla de movimento não retoma a partida.'] },
  naval: { section:'naval',
    objective:'Afunde os cinco navios da CPU antes que ela afunde a sua frota.',
    how:['Posicione a frota: arraste o navio até o tabuleiro ou selecione e toque na casa. O botão Girar (ou a tecla R) alterna horizontal/vertical; verde cabe, vermelho não. Toque num navio já posicionado para reposicionar, ou use Aleatório.','Na batalha, toque numa casa do tabuleiro inimigo para atirar. Água passa a vez; acerto joga de novo.'],
    rules:['Frota clássica em tabuleiro 10×10: Porta-aviões (5), Encouraçado (4), Cruzador (3), Submarino (3) e Destruidor (2).','Navios podem encostar um no outro, mas nunca se sobrepor.','Contra a CPU em 3 níveis: no Fácil ela atira mais ao acaso; no Médio persegue os acertos; no Difícil caça em padrão eficiente e segue a linha até afundar — sem enxergar sua frota.'] },
};
const gameSections: Section[] = ['damas','domino','xadrez','velha','vinteum','sinuca','snake','tetris','naval','poker'];
const categorySections: Record<string, Category> = {classicos:'Jogos Clássicos',fliperama:'Fliperama',retro:'Retrô'};
const sectionTitle: Record<Section,string> = {damas:'Damas Arena',domino:'Dominó',xadrez:'Xadrez Real',velha:'Jogo da Velha',vinteum:'21',sinuca:'Sinuca',snake:'Snake',tetris:'Tetris',naval:'Batalha Naval',poker:'Poker',inicio:'Sua arena começa aqui',jogos:'Todos os jogos',classicos:'Jogos Clássicos',fliperama:'Fliperama',retro:'Jogos retrô',online:'Arena Online',ranking:'Ranking',amigos:'Amigos',loja:'MARKYS STORE',inventario:'Meu inventário',perfil:'Meu perfil',painel:'Painel'};
const FAVORITES_KEY='markys-arena-favoritos';
function loadFavorites():string[]{ try{ const raw=window.localStorage.getItem(FAVORITES_KEY); const parsed:unknown=raw?JSON.parse(raw):[]; return Array.isArray(parsed)?parsed.filter((id):id is string=>typeof id==='string'&&games.some(g=>g.id===id)):[]; }catch{ return []; } }
function shareArena(notify:(message:string)=>void){ const url=window.location.href; if(navigator.share){void navigator.share({title:'MARKYS ARENA GAMES',text:'Jogue comigo na arena!',url}).catch(()=>{});}else{void navigator.clipboard.writeText(url).then(()=>notify('Link copiado! Compartilhe a arena com seus amigos.')).catch(()=>notify('Copie o link da arena: '+url));}}
export default function App(){
  const [section,setSection]=useState<Section>('inicio'); const [query,setQuery]=useState(''); const [mobileOpen,setMobileOpen]=useState(false);
  const [selected,setSelected]=useState<Game|null>(null); const [favorites,setFavorites]=useState<string[]>(loadFavorites);
  const [onlyFavorites,setOnlyFavorites]=useState(false); const [toast,setToast]=useState<{id:number;message:string}|null>(null);
  const [user,setUser]=useState<ArenaUser|null>(null); const [googleConfigured,setGoogleConfigured]=useState(false);
  const [authOpen,setAuthOpen]=useState(false); const [pendingSection,setPendingSection]=useState<Section|null>(null);
  const toastTimer=useRef<number|undefined>(undefined);
  useEffect(()=>{ try{ window.localStorage.setItem(FAVORITES_KEY,JSON.stringify(favorites)); }catch{ /* armazenamento indisponível: favoritos valem só nesta sessão */ } },[favorites]);
  useEffect(()=>()=>window.clearTimeout(toastTimer.current),[]);
  useEffect(()=>{ let alive=true;
    fetch('/api/auth/me').then(r=>r.ok?r.json():null).then(data=>{ if(!alive||!data) return;
      setGoogleConfigured(Boolean(data.googleConfigured));
      if(data.user){ setUser(data.user as ArenaUser);
        const pending=window.sessionStorage.getItem('arena-pending-game');
        if(pending&&gameSections.includes(pending as Section)){ window.sessionStorage.removeItem('arena-pending-game'); setSection(pending as Section); }
      }
    }).catch(()=>{});
    const params=new URLSearchParams(window.location.search);
    if(params.get('auth')==='erro'){ showToast('Não foi possível entrar com o Google. Tente de novo.'); window.history.replaceState(null,'',window.location.pathname); }
    return ()=>{alive=false;};
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[]);
  const showToast=(message:string)=>{ window.clearTimeout(toastTimer.current); setToast({id:Date.now(),message}); toastTimer.current=window.setTimeout(()=>setToast(null),6000); };
  const inCatalog=section==='jogos'||section in categorySections;
  const inGame=gameSections.includes(section);
  const filtered=games.filter(g=>(!categorySections[section] || g.category===categorySections[section]) && (!onlyFavorites || favorites.includes(g.id)) && (g.name+' '+g.category).toLowerCase().includes(query.toLowerCase()));
  const change=(s:Section)=>{setSection(s);setSelected(null);setMobileOpen(false);setQuery('');setOnlyFavorites(false);};
  const play=(s:Section)=>{ if(user){ change(s); return; } setPendingSection(s); window.sessionStorage.setItem('arena-pending-game',s); setSelected(null); setAuthOpen(true); };
  const authenticated=(logged:ArenaUser)=>{ setUser(logged); setAuthOpen(false); showToast('Bem-vindo à Arena, '+logged.nickname+'!');
    const pending=pendingSection; setPendingSection(null); window.sessionStorage.removeItem('arena-pending-game');
    if(pending) change(pending); };
  const logout=async()=>{ try{ await fetch('/api/auth/logout',{method:'POST'}); }catch{ /* sessão local limpa mesmo assim */ }
    setUser(null); if(gameSections.includes(section)||section==='painel') change('inicio'); showToast('Você saiu da Arena. Até logo!'); };
  const search=(value:string)=>{ setQuery(value); if(value.trim()!==''&&!inCatalog){ setSection('jogos'); setSelected(null); setOnlyFavorites(false); } };
  const renderGame=(g:Game)=><article className="game-card" key={g.id}><div className="game-art" style={{'--art':g.color} as React.CSSProperties}><GameCover id={g.id} name={g.name}/><button className="favorite" aria-label={favorites.includes(g.id)?'Remover dos favoritos':'Favoritar'} aria-pressed={favorites.includes(g.id)} onClick={()=>setFavorites(v=>v.includes(g.id)?v.filter(x=>x!==g.id):[...v,g.id])}><Heart size={18} fill={favorites.includes(g.id)?'#d9b66d':'none'}/></button></div><div className="game-info"><div className="category">{g.category}</div><h3>{g.name}</h3><p>{g.subtitle}</p><div className="game-footer"><small><Users size={14}/> {g.players}</small><button onClick={()=>setSelected(g)}>Detalhes <ArrowRight size={16}/></button></div></div></article>;
  const coming=(feature:string)=>showToast(feature+' será disponibilizado nas próximas etapas da construção da Arena.');
  return <div className={inGame?'shell in-game':'shell'}>
    <aside className={mobileOpen?'sidebar open':'sidebar'}>
      <div className="brand"><button className="brand-home" onClick={()=>change("inicio")}><img src="/artes/logo.webp" alt="MARKYS ARENA GAMES"/></button><button className="mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"><X/></button></div>
      <div className="nav-heading">EXPLORE A ARENA</div><nav>{nav.map(n=><button className={section===n.id?'nav-item active':'nav-item'} key={n.id} onClick={()=>change(n.id)}><n.icon size={19}/><span>{n.label}</span>{['online','ranking','amigos'].includes(n.id)&&<i className="new">EM BREVE</i>}</button>)}{user?.isAdmin&&<button className={section==='painel'?'nav-item active':'nav-item'} onClick={()=>change('painel')}><LayoutDashboard size={19}/><span>Painel</span></button>}</nav>
      <div className="sidebar-bottom"><div className="side-tip"><Sparkles size={19}/><b>Jogar é gratuito!</b><p>Sem assinaturas. Temas em construção.</p></div><small>© 2026 MARKYS ARENA GAMES</small></div>
    </aside>
    {mobileOpen&&<button className="overlay" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"/>}
    <div className="main"><header className="topbar"><button className="menu-toggle" onClick={()=>setMobileOpen(true)} aria-label="Abrir menu"><Menu/></button><div className="search"><Search size={19}/><input value={query} onChange={e=>search(e.target.value)} placeholder="Buscar jogos..." aria-label="Buscar jogos" /></div><div className="top-actions"><button className="coins" onClick={()=>change('loja')} title="MARKYS COINS"><Coins size={19}/> <span>{user?user.coins:0} MC</span></button><button className="icon-btn" onClick={()=>coming('Notificações')} aria-label="Notificações"><Bell size={20}/></button>{user?<><button className="login user-chip" onClick={()=>change('perfil')} title="Meu perfil"><span className="avatar-initial" aria-hidden="true">{user.nickname.trim().charAt(0).toUpperCase()}</span> {user.nickname}</button><button className="icon-btn" onClick={logout} aria-label="Sair" title="Sair"><LogOut size={19}/></button></>:<button className="login" onClick={()=>setAuthOpen(true)}><CircleUserRound size={20}/> Entrar</button>}</div></header>
    <main className={inGame?'content game-content':'content'}>
    {section==='inicio'&&<section className="hero"><div className="glow glow-one"/><div className="glow glow-two"/><div className="hero-copy"><span className="eyebrow"><Sparkles size={15}/> BEM-VINDO À NOVA ERA DOS JOGOS</span><h1>SUA ARENA.<br/><em>INFINITOS DESAFIOS.</em></h1><p>Os clássicos de sempre, grátis e completos contra a CPU: xadrez, damas, dominó, sinuca, batalha naval e mais. Online, amigos e temas estão em construção.</p><div className="hero-actions"><button className="primary" onClick={()=>change('jogos')}><Play size={18} fill="currentColor"/> Explorar jogos</button><button className="secondary" onClick={()=>change('online')}><Swords size={18}/> Arena Online <i className="new">EM BREVE</i></button></div><div className="hero-proof"><span><Gamepad2 size={17}/> Jogos gratuitos</span><span><Trophy size={17}/> Contra a CPU</span><span><Share2 size={17}/> Compartilhe</span></div></div></section>}
    {section==="inicio"&&<section className="platform-section"><h2>Escolha sua plataforma</h2><div className="platform-grid">{([{id:"classicos",name:"Jogos Clássicos",desc:"Xadrez, cartas, sinuca e os clássicos de sempre",art:"tabuleiro"},{id:"fliperama",name:"Fliperama",desc:"Ação e desafios",art:"fliperama"},{id:"retro",name:"Retrô",desc:"Nostalgia e diversão",art:"retro"}] as const).map(p=><button key={p.id} className="platform-card" onClick={()=>change(p.id)}><img src={"/artes/"+p.art+".webp"} alt="" loading="lazy"/><div><h3>{p.name}</h3><p>{p.desc}</p><span className="platform-count">{games.filter(g=>g.category===p.name).length} {games.filter(g=>g.category===p.name).length===1?'jogo':'jogos'}</span></div></button>)}</div></section>}
    {section==='damas'&&<Damas onBack={()=>change('classicos')}/>}
    {section==='domino'&&<Domino onBack={()=>change('classicos')}/>}
    {section==='xadrez'&&<Xadrez onBack={()=>change('classicos')}/>}
    {section==='velha'&&<Velha onBack={()=>change('classicos')}/>}
    {section==='vinteum'&&<VinteUm onBack={()=>change('classicos')}/>}
    {section==='sinuca'&&<Sinuca onBack={()=>change('classicos')}/>}
    {section==='snake'&&<Snake onBack={()=>change('classicos')}/>}
    {section==='tetris'&&<Tetris onBack={()=>change('classicos')}/>}
    {section==='naval'&&<BatalhaNaval onBack={()=>change('classicos')}/>}
    {section==='poker'&&<Poker onBack={()=>change('classicos')} nickname={user?.nickname}/>}
    {section!=='damas'&&section!=='domino'&&section!=='xadrez'&&section!=='velha'&&section!=='vinteum'&&section!=='sinuca'&&section!=='snake'&&section!=='tetris'&&section!=='naval'&&section!=='poker'&&<div className="heading-row"><div><span className="eyebrow subdued">{section==='inicio'?'ESCOLHA SUA PRÓXIMA AVENTURA':'MARKYS ARENA GAMES'}</span><h2>{section==='inicio'?'Jogos em destaque':sectionTitle[section]}</h2></div>{section==='inicio'&&<button className="text-link" onClick={()=>change('jogos')}>Ver todos <ArrowRight size={17}/></button>}{inCatalog&&<button className={onlyFavorites?'fav-filter active':'fav-filter'} aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(v=>!v)}><Heart size={16} fill={onlyFavorites?'#d9b66d':'none'}/> Só favoritos{favorites.length>0?' ('+favorites.length+')':''}</button>}</div>}
    {(section==='inicio'||section==='jogos'||section in categorySections)&&<div className="games-grid">{(section==='inicio'?filtered.slice(0,8):filtered).map(renderGame)}{filtered.length===0&&<p className="empty">{onlyFavorites&&favorites.length===0?'Você ainda não tem favoritos. Toque no coração de um jogo para ele aparecer aqui.':onlyFavorites?'Nenhum favorito encontrado nesta lista.':'Nenhum jogo encontrado para a busca.'}</p>}</div>}
    {section==='inicio'&&<><div className="heading-row"><div><span className="eyebrow subdued">NOVIDADES NA ARENA</span><h2>Recentemente adicionados</h2></div></div><div className="home-row">{[...games].reverse().slice(0,6).map(renderGame)}</div><div className="heading-row"><div><span className="eyebrow subdued">FEITO PRA VOCÊ</span><h2>Recomendado para você</h2></div></div><div className="home-row">{(favorites.length>0?games.filter(g=>!favorites.includes(g.id)&&games.some(f=>favorites.includes(f.id)&&f.category===g.category)):games.slice(4)).slice(0,6).map(renderGame)}</div></>}
    {section==='inicio'&&<section className="promo"><div><span className="eyebrow">SEU ESTILO, SUAS REGRAS</span><h2>Deixe sua marca na arena.</h2><p>A loja de temas está em construção, com áreas dos Jogos Clássicos e área geral. Tema é só visual, sem vantagem — o clássico de cada jogo continua grátis e completo.</p><button className="primary" onClick={()=>change('loja')}><ShoppingBag size={17}/> Conhecer a loja</button></div><div className="promo-art"><Crown size={100}/></div></section>}
    {section==='loja'&&<><div className="callout"><Coins size={24}/><div><b>A loja ainda está em construção.</b><p>Nenhum item está à venda por enquanto. Quando abrir, terá áreas dos Jogos Clássicos e área geral, com temas só visuais — sem vantagem para quem compra — e o clássico de cada jogo sempre grátis.</p></div></div><div className="products">{storeAreas.map(a=><article className="product store-area" key={a.id}><div className="product-icon">{a.id==='geral'?<Crown size={72}/>:<GameCover id={a.id} name={a.name}/>}</div><small>Área em construção</small><h3>{a.name}</h3><p className="store-area-slots">{a.slots}</p><span className="store-area-tag"><LockKeyhole size={14}/> Em construção</span></article>)}</div></>}
    {section==='online'&&<div className="state-card"><Swords size={55}/><h3>Arena Online em preparação</h3><p>Partidas multiplayer, salas privadas e convites chegarão em uma próxima etapa. Nenhuma partida online está ativa nesta versão.</p><button className="primary" onClick={()=>change('jogos')}>Explorar catálogo</button></div>}
    {section==='ranking'&&<div className="state-card"><Trophy size={55}/><h3>Seja uma lenda da arena</h3><p>Rankings e conquistas serão ativados quando as primeiras partidas e contas de jogadores estiverem disponíveis.</p></div>}
    {section==='amigos'&&<div className="state-card"><Users size={55}/><h3>Desafie seus amigos</h3><p>Estamos preparando perfis, convites por link e listas de amigos.</p><button className="secondary" onClick={()=>shareArena(showToast)}><Share2 size={17}/> Compartilhar a Arena</button></div>}
    {section==='inventario'&&<div className="state-card"><Backpack size={55}/><h3>{user?'Inventário de '+user.nickname:'Sua coleção começa aqui'}</h3><p>{user?'Avatar padrão equipado. Temas, molduras e emblemas comprados ficarão vinculados à sua conta quando a loja abrir — só visual, sem vantagem.':'Entre na sua conta para ver seu inventário. Itens comprados ou desbloqueados ficarão vinculados permanentemente a ela.'}</p>{!user&&<button className="primary" onClick={()=>setAuthOpen(true)}>Entrar</button>}</div>}
    {section==='perfil'&&(user?<div className="state-card profile-card"><span className="avatar-initial big" aria-hidden="true">{user.nickname.trim().charAt(0).toUpperCase()}</span><h3>{user.nickname}</h3><p>{user.email}</p><p><Coins size={15}/> {user.coins} MARKYS COINS · Avatar padrão{user.frameId?' · Moldura '+user.frameId:''}</p><p>Amigos, ranking, inventário completo e temas chegam nos próximos passos, sempre ligados à sua conta.</p><button className="secondary" onClick={logout}><LogOut size={16}/> Sair</button></div>:<div className="state-card"><CircleUserRound size={55}/><h3>Seu perfil gamer</h3><p>Entre com e-mail e senha{googleConfigured?' ou com o Google':''} para jogar e guardar seu perfil. Navegar pelo catálogo continua livre, sem login.</p><button className="primary" onClick={()=>setAuthOpen(true)}>Entrar ou criar conta</button></div>)}
    {section==='painel'&&(user?.isAdmin?<AdminPanel/>:<div className="state-card"><LayoutDashboard size={55}/><h3>Painel restrito</h3><p>Esta área é só para a administração da Arena.</p><button className="primary" onClick={()=>change('inicio')}>Voltar ao início</button></div>)}
    {selected&&(()=>{const d=gameDetails[selected.id];return <div className="modal-backdrop" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" aria-labelledby="game-title" className="modal modal-details" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><div className="modal-cover"><GameCover id={selected.id} name={selected.name}/></div><span className="eyebrow subdued">{selected.category} · {selected.players}</span><h2 id="game-title">{selected.name}</h2><p className="modal-subtitle">{selected.subtitle}</p>{d?<><div className="details-block"><h3>Objetivo</h3><p>{d.objective}</p></div><div className="details-block"><h3>Como jogar</h3><ul>{d.how.map((t,i)=><li key={i}>{t}</li>)}</ul></div><div className="details-block"><h3>Modo e regras</h3><ul>{d.rules.map((t,i)=><li key={i}>{t}</li>)}</ul></div></>:<p>As mecânicas deste jogo ainda não foram implementadas nesta versão de apresentação da plataforma.</p>}{d?.section?<button className="primary modal-play" onClick={()=>play(d.section as Section)}><Play size={18} fill="currentColor"/> Jogar agora</button>:<button className="primary modal-play" onClick={()=>coming('Jogo '+selected.name)}>{'Jogar em breve'} <ArrowRight size={18}/></button>}</div></div>;})()}
    </main><footer className="footer">© 2026 MARKYS ARENA GAMES <span>Jogue grátis. Online e temas em construção.</span></footer></div>
    {authOpen&&<AuthModal googleConfigured={googleConfigured} pendingGame={pendingSection!==null} onClose={()=>{setAuthOpen(false);setPendingSection(null);window.sessionStorage.removeItem('arena-pending-game');}} onAuthenticated={authenticated}/>}
    {toast&&<div key={toast.id} className="toast" role="status" aria-live="polite"><Sparkles size={18}/><p>{toast.message}</p><button onClick={()=>setToast(null)} aria-label="Fechar aviso"><X size={16}/></button></div>}
  </div>;
}
