import { useState } from 'react';
import { Menu, X, CircleUserRound, ArrowLeft, Share2 } from 'lucide-react';
function ArenaIcon({kind}:{kind:string}){
 const paths:Record<string,string>={inicio:'M4 11L12 4L20 11V20H14V14H10V20H4Z',tabuleiro:'M4 4H20V20H4ZM4 12H20M12 4V20M8 8H9M15 15H16',fliperama:'M7 3H17L19 12L16 15V21H8V15L5 12ZM8 6H16V11H8ZM9 16H15M12 12V15',retro:'M3 5H21V17H3ZM6 8H18V14H6ZM8 21H16M12 17V21',loja:'M5 8H19L21 21H3ZM8 8V6A4 4 0 0 1 16 6V8',apoio:'M12 20L4 12C-1 5 8 2 12 8C16 2 25 5 20 12Z'};
 return <svg aria-hidden="true" width="24" height="26" viewBox="0 0 24 26" fill="none"><path d="M12 1L23 5V15L12 25L1 15V5Z" stroke="#806336" fill="#17130e"/><path d={paths[kind]} stroke="#e8c880" strokeWidth="1.35" strokeLinejoin="round" transform="translate(3 3) scale(.75)"/></svg>;
}

const platforms = [
  {id:'tabuleiro',name:'Tabuleiro'},
  {id:'fliperama',name:'Fliperama'},
  {id:'retro',name:'Retrô'},
] as const;
type Section = 'inicio' | 'tabuleiro' | 'fliperama' | 'retro' | 'loja' | 'apoio' | 'entrar';
const groups = [
  {name:'Arena',items:[{id:'inicio',name:'Início'},...platforms]},
  {name:'Personalização',items:[{id:'loja',name:'Markys Store'}]},
  {name:'Projeto',items:[{id:'apoio',name:'Ajude a manter o projeto'}]}
] as const;
type Piece='X'|'O';
type Cell=Piece|null;
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
function result(b:Cell[]){return lines.find(l=>b[l[0]]&&l.every(i=>b[i]===b[l[0]]));}
function score(b:Cell[],turn:Piece,depth:number):number{
 const w=result(b);if(w)return b[w[0]]==='O'?10-depth:depth-10;
 if(b.every(Boolean))return 0;
 const values=b.flatMap((v,i)=>{if(v)return [];const n=b.slice();n[i]=turn;return [score(n,turn==='O'?'X':'O',depth+1)];});
 return turn==='O'?Math.max(...values):Math.min(...values);
}
function computer(b:Cell[]){let best=-Infinity,index=-1; b.forEach((v,i)=>{if(v)return;const n=b.slice();n[i]='O';const s=score(n,'X',0);if(s>best){best=s;index=i;}});return index;}
function BoardRoom({onLogin}:{onLogin:()=>void}){
 const [mode,setMode]=useState<'cpu'|'local'>('cpu');
 const [board,setBoard]=useState<Cell[]>(Array(9).fill(null));
 const [turn,setTurn]=useState<Piece>('X');
 const [totals,setTotals]=useState({X:0,O:0,draw:0});
 // Preview is not a public match. Actual play stays locked until real auth is integrated.
 const authenticated=false;
 const win=result(board),draw=!win&&board.every(Boolean);
 function finish(b:Cell[]){const w=result(b);if(w){const p=b[w[0]]!;setTotals(t=>({...t,[p]:t[p]+1}));}else if(b.every(Boolean))setTotals(t=>({...t,draw:t.draw+1}));}
 function play(i:number){if(!authenticated){onLogin();return;}if(board[i]||win||draw)return;const n=board.slice();n[i]=turn;if(mode==='cpu'&&!result(n)&&n.some(v=>!v)){const j=computer(n);if(j>=0)n[j]='O';}else if(mode==='local')setTurn(turn==='X'?'O':'X');setBoard(n);finish(n);}
 function reset(){setBoard(Array(9).fill(null));setTurn('X');}
 return <section className="board-room"><h1>MARKYS TABULEIRO</h1><div className="board-table"><div className="board-preview" aria-label="Tabuleiro de jogo da velha">{board.map((p,i)=><button type="button" key={i} className={'board-square '+(win?.includes(i)?'winning':'')} aria-label={'Casa '+(i+1)+': '+(p||'vazia')} disabled={authenticated&&(!!p||!!win||draw)} onClick={()=>play(i)}>{p&&<span className={p==='X'?'piece-cross':'piece-ring'}/>}</button>)}</div><div className="board-plaque"><h2>Jogo da Velha</h2><div className="board-modes"><button className="forge-button" aria-pressed={mode==='cpu'} onClick={()=>{setMode('cpu');reset();setTotals({X:0,O:0,draw:0});}}>Computador</button><button className="forge-button" aria-pressed={mode==='local'} onClick={()=>{setMode('local');reset();setTotals({X:0,O:0,draw:0});}}>Dois jogadores</button></div>{authenticated?<><p role="status">{win?'Vitória de '+board[win[0]]:draw?'Empate':'Vez de '+turn}</p><div className="board-score">X: {totals.X} · O: {totals.O} · Empates: {totals.draw}</div><button className="forge-button" onClick={reset}>Nova partida</button></>:<><p>Entre na Arena para jogar. Login em preparação.</p><button className="forge-button" onClick={onLogin}>Entrar na Arena</button></>}</div></div></section>;
}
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
      <nav aria-label="Menu principal">{groups.map(g=><section className="nav-group" key={g.name}><h2>{g.name}</h2>{g.items.map(n=><button key={n.id} className={'nav-item '+(section===n.id?'active':'')} aria-current={section===n.id?'page':undefined} onClick={()=>change(n.id)}><ArenaIcon kind={n.id}/><span>{n.name}</span></button>)}</section>)}</nav>
      <div className="sidebar-bottom"><button className="forge-button" onClick={share}><Share2 size={17}/> Compartilhar</button><small role="status">{shareStatus}</small></div>
    </aside>
    {mobileOpen&&<button className="overlay" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"/>}
    <div className="main"><header className="topbar"><button className="menu-toggle forge-button" onClick={()=>setMobileOpen(true)} aria-expanded={mobileOpen} aria-controls="arena-menu" aria-label="Abrir menu"><Menu/></button><span className="header-brand">MARKYS ARENA GAMES</span><button className="forge-button" onClick={()=>change('entrar')}><CircleUserRound size={19}/> Entrar</button></header>
    <main className="content">
      {section==='inicio'?<><h1 className="sr-only">MARKYS ARENA GAMES</h1><div className="hero"><img src="/artes/banner.webp" alt="MARKYS ARENA GAMES"/></div><section className="platform-section" aria-label="Plataformas de jogos"><div className="platform-grid">{platforms.map(p=><button className="platform-card" key={p.id} onClick={()=>change(p.id)}><img src={'/artes/'+p.id+'.webp'} alt=""/><span>{p.name}</span></button>)}</div></section></>:<>
      <button className="forge-button back" onClick={()=>change('inicio')}><ArrowLeft size={17}/> Voltar</button>
      {section==='tabuleiro'?<BoardRoom onLogin={()=>change('entrar')}/>:platform?<section className="platform-room"><img src={'/artes/'+platform.id+'.webp'} alt=""/><div><h1>{platform.name}</h1><p>Ambiente em desenvolvimento.</p></div></section>:<section className="official-panel">
      {section==='loja'?<><h1>MARKYS STORE</h1><p>Catálogo ainda não disponível.</p></>:section==='apoio'?<><h1>Ajude a manter o projeto</h1><p>Contribuição voluntária via Pix. Nenhum pagamento é necessário para jogar.</p><p>Pix ainda não disponível.</p></>:<><img className="auth-logo" src="/artes/logo.webp" alt=""/><h1>Entrar na Arena</h1><p>Autenticação ainda não disponível.</p></>}
      </section>}</>}
    </main><footer className="footer">© MARKYS ARENA GAMES</footer></div>
  </div>;
}
