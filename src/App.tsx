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
import Galaga from './games/Galaga';
import Pinball from './games/Pinball';
import TurboRun from './games/TurboRun';
import StreetBasket from './games/StreetBasket';
import Emulador from './games/Emulador';
import { EMULATOR_SYSTEMS, extensionsLabel, type EmulatorSystemId } from './games/emuladorConfig';
import { GameCover } from './games/covers';
import AuthModal, { type ArenaUser } from './AuthModal';
import AdminPanel from './AdminPanel';
import Perfil, { Avatar } from './Perfil';
import Amigos from './Amigos';
import OnlineRoom from './OnlineRoom';
import { ONLINE_GAME_NAMES, matchStatusLabel, onlineApi, type MatchSummary } from './online';
import { LayoutGrid, Swords, Trophy, Users, Backpack, CircleUserRound, Search, Coins, Bell, Menu, X, Crown, Sparkles, Play, Heart, ArrowRight, LockKeyhole, LogOut, LayoutDashboard } from 'lucide-react';

type Section = 'inicio' | 'sala-online' | 'damas' | 'domino' | 'xadrez' | 'velha' | 'vinteum' | 'sinuca' | 'snake' | 'tetris' | 'naval' | 'galaga' | 'pinball' | 'turborun' | 'basket' | 'emulador' | 'emu-psx' | 'emu-snes' | 'emu-megadrive' | 'emu-n64' | 'emu-mastersystem' | 'emu-gameboy' | 'emu-nes' | 'emu-dreamcast' | 'jogos' | 'classicos' | 'fliperama' | 'retro' | 'online' | 'ranking' | 'amigos' | 'loja' | 'inventario' | 'perfil' | 'painel';
type Category = 'Jogos Clássicos' | 'Fliperama' | 'Retrô';
type Game = { id: string; name: string; category: Category; subtitle: string; players: string; color: string };
const games: Game[] = [
  {id:'chess',name:'Xadrez Real',category:'Jogos Clássicos',subtitle:'Xeque-mate contra a CPU ou amigo online',players:'1–2 jogadores · CPU + online',color:'#6d52b7'},
  {id:'checkers',name:'Damas Arena',category:'Jogos Clássicos',subtitle:'Captura obrigatória, dama voadora',players:'1–2 jogadores · CPU + online',color:'#b75062'},
  {id:'domino',name:'Dominó',category:'Jogos Clássicos',subtitle:'Cobra em L, arraste a pedra',players:'1–2 jogadores · CPU + online',color:'#327b81'},
  {id:'velha',name:'Jogo da Velha',category:'Jogos Clássicos',subtitle:'Três em linha: CPU, a dois no aparelho ou online com amigo',players:'1–2 jogadores · local + online',color:'#8a7648'},
  {id:'blackjack',name:'21',category:'Jogos Clássicos',subtitle:'Blackjack com fichas fictícias, mesa com amigo',players:'1–2 jogadores · online',color:'#1d7a5f'},
  {id:'galaga',name:'Galaga',category:'Jogos Clássicos',subtitle:'Enxames mergulhando do espaço',players:'1–2 jogadores · duelo online',color:'#8a6d2f'},
  {id:'sinuca',name:'Sinuca',category:'Jogos Clássicos',subtitle:'Bola 8 na mesa verde clássica',players:'1–2 jogadores · CPU + online',color:'#0e5c3c'},
  {id:'emulador',name:'Emulador Arcade',category:'Fliperama',subtitle:'MAME/FBNeo: traga sua ROM e jogue no navegador',players:'1 jogador · sua ROM',color:'#8a6d2f'},
  {id:'pinball',name:'Neon Pinball',category:'Fliperama',subtitle:'Bumpers, rampa e letras NEON',players:'1 jogador · recorde local',color:'#a34fa8'},
  {id:'racing',name:'Turbo Run',category:'Fliperama',subtitle:'Corrida contra o relógio com nitro',players:'1 jogador · recorde local',color:'#b05d40'},
  {id:'basket',name:'Street Basket',category:'Fliperama',subtitle:'Duelo de arremessos contra a CPU',players:'1 jogador · CPU',color:'#ac7036'},
  {id:'snake',name:'Snake',category:'Jogos Clássicos',subtitle:'Serpente, maçãs e recorde',players:'1–2 jogadores · duelo online',color:'#308a72'},
  {id:'naval',name:'Batalha Naval',category:'Jogos Clássicos',subtitle:'Afunde a frota inimiga',players:'1–2 jogadores · CPU + online',color:'#0e4d64'},
  {id:'tetris',name:'Tetris',category:'Jogos Clássicos',subtitle:'Encaixe e complete linhas',players:'1–2 jogadores · duelo online',color:'#5688b5'},
  // Emuladores retrô: um card por sistema, gerado da mesma config da tela
  // (exigências de BIOS/formato/peso moram em emuladorConfig.ts).
  ...EMULATOR_SYSTEMS.filter(sys=>sys.id!=='arcade').map(sys=>({
    id:'emu-'+sys.id, name:sys.name, category:'Retrô' as Category, subtitle:sys.subtitle,
    players: sys.playable ? '1 jogador · sua ROM' : 'Em construção · sem core ainda',
    color:sys.color,
  })),
];
// Ícones dourados gerados da casa (public/icones), um por área do menu.
const nav: {id: Section; label: string; icon?: string}[] = [
  {id:'inicio',label:'Início',icon:'/icones/inicio.webp'},{id:'jogos',label:'Todos os jogos'},
  {id:'classicos',label:'Jogos Clássicos',icon:'/icones/classicos.webp'},{id:'fliperama',label:'Fliperama',icon:'/icones/fliperama.webp'},
  {id:'retro',label:'Jogos retrô',icon:'/icones/retro.webp'},{id:'online',label:'Arena Online',icon:'/icones/online.webp'},
  {id:'ranking',label:'Ranking',icon:'/icones/ranking.webp'},{id:'amigos',label:'Amigos',icon:'/icones/amigos.webp'},
  {id:'loja',label:'Markys Store',icon:'/icones/loja.webp'},{id:'inventario',label:'Inventário'},
  {id:'perfil',label:'Meu perfil'},
];
const ONLINE_TO_CATALOG: Record<string,string> = {xadrez:'chess',damas:'checkers',vinteum:'blackjack'};
// Loja ainda em construção: só as áreas futuras por jogo, sem produto,
// preço ou raridade inventados. Item só entra aqui quando existir de verdade.
const storeAreas = [
  {id:'chess',name:'Xadrez',slots:'Temas · Peças · Tabuleiros · Emblemas'},
  {id:'checkers',name:'Damas',slots:'Temas · Pedras · Tabuleiros · Emblemas'},
  {id:'domino',name:'Dominó',slots:'Temas · Mesas · Pedras · Versos'},
  {id:'velha',name:'Jogo da Velha',slots:'Temas · Marcas · Tabuleiros'},
  {id:'blackjack',name:'21',slots:'Temas · Baralhos · Fichas · Mesas'},
  {id:'galaga',name:'Galaga',slots:'Temas · Naves · Enxames · Céus'},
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
    how:['Contra a CPU, você joga com o X: toque numa casa vazia para marcar.','No modo 2 jogadores, duas pessoas jogam no mesmo aparelho, alternando X e O a cada toque.','Online com amigo: em Amigos, convide um amigo pro Jogo da Velha. Se ele aceitar, a sala abre entre vocês — quem convidou joga de X e abre, o convidado joga de O.'],
    rules:['Modo CPU em 3 níveis (Fácil, Médio e Difícil). No Difícil ela é imbatível: o melhor resultado é o empate.','Modo 2 jogadores local, sem CPU.','Online entre amigos com revanche trocando os lados; a partida fica em Amigos, em partidas ativas, pra reconectar. Os 10 clássicos são online entre amigos.'] },
  blackjack: { section:'vinteum',
    objective:'Chegar o mais perto de 21 sem estourar, com uma mão maior que a da banca.',
    how:['Escolha a aposta em fichas fictícias da Arena e distribua as cartas.','"Pedir carta" compra outra; "Parar" encerra sua mão e a banca revela a carta virada.','Total com ás valendo 11 aparece como 7/17: vale 7 ou 17, o que for melhor para a mão.'],
    rules:['Ás vale 1 ou 11; a banca compra até 17 e para. Blackjack (21 de primeira) paga 3:2 exato — aposta de 25 paga 37,5 fichas.','Baralho novo embaralhado a cada mão. Sem dobrar, dividir ou seguro nesta versão.','As fichas são fictícias, só da brincadeira — sem dinheiro real. Abaixo de 10 fichas, recarrega 1.000 grátis.'] },
  galaga: { section:'galaga',
    objective:'Destruir o enxame fase após fase: abelhas, borboletas e chefões que entram em curvas, formam fileiras no topo e mergulham atirando.',
    how:['Setas ou A/D movem a nave, espaço atira. No celular, arraste no campo para mover e atirar, ou use os botões.','Inimigo em mergulho vale o dobro — arrisque o tiro quando ele descer. O chefão aguenta dois tiros e muda de cor no primeiro.','Cuidado com o raio trator do chefão: se ele capturar sua nave, derrube esse chefão em mergulho para resgatar e voar com nave dupla.'],
    rules:['Abelha 50, borboleta 80, chefão 150 pontos na formação — o dobro em mergulho (chefão 400).','3 vidas, com vida extra aos 10.000 pontos. Cada fase o enxame entra e mergulha mais rápido.','Se o chefão com sua nave for destruído na formação, a nave capturada se perde. O recorde fica salvo neste aparelho.'] },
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

  pinball: { section:'pinball',
    objective:'Manter a bola viva com as palhetas e somar o máximo: bumpers, alvos, rampa e as letras N·E·O·N.',
    how:['Palhetas: setas, Z e / ou A/D; no celular, toque nos lados da mesa ou nos botões.','Lançador: segure espaço (ou o botão) pra carregar a força e solte pra disparar.','P pausa.'],
    rules:['3 bolas, com bola extra aos 25.000 pontos. Dreno só pelo vão central.','Bumper 100, alvo aceso 250, rollover 150, rampa 750. Acender N·E·O·N sobe o multiplicador até 5x.','Recorde salvo neste aparelho.'] },
  racing: { section:'turborun',
    objective:'Completar os 3.000 m antes do tempo acabar, ultrapassando o tráfego e usando o nitro na hora certa.',
    how:['Setas ou WASD aceleram, freiam e viram; espaço é o nitro; P pausa.','No celular, botões na tela ou arraste pra mirar a lateral acelerando junto.','Checkpoint a cada 750 m devolve tempo.'],
    rules:['Ultrapassagem vale pontos; raspão sem bater vale bônus; batida derruba a velocidade e custa nitro.','Nitro recarrega ultrapassando, no vácuo atrás de outro carro e pilotando limpo em alta.','Recorde salvo neste aparelho.'] },
  basket: { section:'basket',
    objective:'Vencer a CPU no duelo de arremessos: 10 pra cada um, da mesma posição em cada rodada.',
    how:['Arraste na quadra pra mirar (direção é o ângulo, comprimento é a força) e solte pra arremessar.','Teclado: setas ajustam ângulo e força, espaço arremessa, P pausa, R nova partida.','Nível da CPU no topo: Fácil, Médio ou Difícil.'],
    rules:['Posições perto valem 2 pontos; do arco pra trás valem 3.','Empate vai pra morte súbita. Recorde salvo neste aparelho.'] },
  emulador: { section:'emulador',
    objective:'Jogar seus clássicos de arcade (MAME/FBNeo) direto no navegador, com a ROM que você já tem no seu aparelho.',
    how:['Toque em Jogar, escolha o core (FBNeo é o padrão; MAME 2003 é a alternativa) e coloque o jogo do seu aparelho em ROMS (recomendado .zip, sem limitador).','Controles: teclado (setas + teclas de ação, remapeável no botão CONTROLES), controle USB/Bluetooth e botões de toque na tela no celular. Tela cheia no botão do topo.','Estado salvo e save do jogo ficam neste aparelho, separados por ROM.'],
    rules:['Traga sua ROM: a Arena não hospeda, não envia e não indica download de ROM nenhuma. O arquivo roda 100% no seu navegador e sai da memória ao fechar.','Formato recomendado: .zip de arcade (sem limitador), mantendo o nome do set (ex.: mslug.zip, kof98.zip). Jogos Neo Geo também pedem a BIOS neogeo.zip.','Nem toda ROM abre em todo core: se não abrir no FBNeo, tente o MAME 2003, e vice-versa. ROMs com CHD não rodam nesta versão.','O emulador é o EmulatorJS, carregado do CDN oficial só quando você abre esta tela.'] },
  // Detalhes dos emuladores retrô, gerados das exigências de cada sistema.
  ...Object.fromEntries(EMULATOR_SYSTEMS.filter(sys=>sys.id!=='arcade').map(sys=>['emu-'+sys.id, {
    section: ('emu-'+sys.id) as Section,
    objective: sys.playable
      ? 'Jogar seus clássicos de '+sys.shortName+' direto no navegador, com a ROM que você já tem no seu aparelho.'
      : 'Sistema ainda sem core no navegador: esta página mostra as exigências e o motivo, sem fingir que joga.',
    how: [
      'Toque em Jogar e coloque o jogo do seu aparelho em ROMS (recomendado: '+extensionsLabel(sys)+'; sem limitador de formato/tamanho, arquivo gigante pode travar o aparelho).',
      sys.controls,
      'Estado salvo e save do jogo ficam neste aparelho, separados por ROM.',
    ],
    rules: [
      'BIOS: '+sys.bios.label+'. '+sys.bios.note,
      'Formatos recomendados: '+extensionsLabel(sys)+', sem limitador; fora do recomendado pode não abrir no core.',
      'Peso/performance: '+sys.performance+' Aparelho recomendado: '+sys.device,
      ...(sys.unavailableNote ? [sys.unavailableNote] : []),
      ...sys.tips,
      'Traga sua ROM: a Arena não hospeda, não envia e não indica download de ROM nem de BIOS. O arquivo roda 100% no seu navegador e sai da memória ao fechar.',
      'O emulador é o EmulatorJS, carregado do CDN oficial só quando você abre esta tela.',
    ],
  } as GameDetails])),
};
const gameSections: Section[] = ['damas','domino','xadrez','velha','vinteum','sinuca','snake','tetris','naval','galaga','pinball','turborun','basket','emulador','emu-psx','emu-snes','emu-megadrive','emu-n64','emu-mastersystem','emu-gameboy','emu-nes','emu-dreamcast'];
const categorySections: Record<string, Category> = {classicos:'Jogos Clássicos',fliperama:'Fliperama',retro:'Retrô'};
const sectionTitle: Record<Section,string> = {'sala-online':'Sala online',damas:'Damas Arena',domino:'Dominó',xadrez:'Xadrez Real',velha:'Jogo da Velha',vinteum:'21',sinuca:'Sinuca',snake:'Snake',tetris:'Tetris',naval:'Batalha Naval',galaga:'Galaga',pinball:'Neon Pinball',turborun:'Turbo Run',basket:'Street Basket',emulador:'Emulador Arcade','emu-psx':'PlayStation','emu-snes':'Super Nintendo','emu-megadrive':'Mega Drive','emu-n64':'Nintendo 64','emu-mastersystem':'Master System','emu-gameboy':'Game Boy Advance / Color','emu-nes':'Nintendo (NES)','emu-dreamcast':'Dreamcast',inicio:'Sua arena começa aqui',jogos:'Todos os jogos',classicos:'Jogos Clássicos',fliperama:'Fliperama',retro:'Jogos retrô',online:'Arena Online',ranking:'Ranking',amigos:'Amigos',loja:'MARKYS STORE',inventario:'Meu inventário',perfil:'Meu perfil',painel:'Painel'};
const FAVORITES_KEY='markys-arena-favoritos';
function loadFavorites():string[]{ try{ const raw=window.localStorage.getItem(FAVORITES_KEY); const parsed:unknown=raw?JSON.parse(raw):[]; return Array.isArray(parsed)?parsed.filter((id):id is string=>typeof id==='string'&&games.some(g=>g.id===id)):[]; }catch{ return []; } }
export default function App(){
  const [section,setSection]=useState<Section>('inicio'); const [query,setQuery]=useState(''); const [mobileOpen,setMobileOpen]=useState(false);
  const [selected,setSelected]=useState<Game|null>(null); const [favorites,setFavorites]=useState<string[]>(loadFavorites);
  const [onlyFavorites,setOnlyFavorites]=useState(false); const [toast,setToast]=useState<{id:number;message:string}|null>(null);
  const [user,setUser]=useState<ArenaUser|null>(null); const [googleConfigured,setGoogleConfigured]=useState(false);
  const [authOpen,setAuthOpen]=useState(false); const [amigosBadge,setAmigosBadge]=useState(0); const [pendingSection,setPendingSection]=useState<Section|null>(null);
  const [onlineMatchId,setOnlineMatchId]=useState<string|null>(null); const [maisJogados,setMaisJogados]=useState<{game:string;matches:number}[]|null>(null); const [activeMatches,setActiveMatches]=useState<MatchSummary[]>([]);
  const toastTimer=useRef<number|undefined>(undefined);
  useEffect(()=>{ try{ window.localStorage.setItem(FAVORITES_KEY,JSON.stringify(favorites)); }catch{ /* armazenamento indisponível: favoritos valem só nesta sessão */ } },[favorites]);
  useEffect(()=>()=>window.clearTimeout(toastTimer.current),[]);
  useEffect(()=>{ if(!user){ setAmigosBadge(0); return; } let alive=true;
    const beat=()=>{ fetch('/api/amigos/presenca',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})
      .then(r=>r.ok?r.json():null).then(d=>{ if(alive&&d?.counts) setAmigosBadge(d.counts.total); }).catch(()=>{}); };
    beat(); const timer=window.setInterval(beat,60000);
    return ()=>{ alive=false; window.clearInterval(timer); };
  },[user]);
  useEffect(()=>{ let alive=true;
    fetch('/api/auth/me').then(r=>r.ok?r.json():null).then(data=>{ if(!alive||!data) return;
      setGoogleConfigured(Boolean(data.googleConfigured));
      if(data.user){ setUser(data.user as ArenaUser);
        // Reconectar: partida ativa esperando chama de volta pra sala.
        onlineApi('/api/online/partidas').then(d=>{ const ms=(d.matches??[]) as MatchSummary[];
          setActiveMatches(ms);
          const waiting=ms.find(m=>m.myTurn||m.rematchRequestedByOpponent||(m.status==='waiting'&&!m.enteredByMe));
          if(waiting) showToast('Você tem uma partida ativa contra '+waiting.opponent.nickname+'. Entre por Amigos, em partidas ativas.');
        }).catch(()=>{});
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
  const inGame=gameSections.includes(section)||section==='sala-online';
  const filtered=games.filter(g=>(!categorySections[section] || g.category===categorySections[section]) && (!onlyFavorites || favorites.includes(g.id)) && (g.name+' '+g.category).toLowerCase().includes(query.toLowerCase()));
  const change=(s:Section)=>{setSection(s);setSelected(null);setMobileOpen(false);setQuery('');setOnlyFavorites(false);};
  const play=(s:Section)=>{ if(user){ change(s); return; } setPendingSection(s); window.sessionStorage.setItem('arena-pending-game',s); setSelected(null); setAuthOpen(true); };
  const openMatch=(matchId:string)=>{ setOnlineMatchId(matchId); change('sala-online'); };
  const loadActiveMatches=()=>{ if(!user){ setActiveMatches([]); return; }
    onlineApi('/api/online/partidas').then(d=>setActiveMatches((d.matches??[]) as MatchSummary[])).catch(()=>{}); };
  useEffect(()=>{ if(section!=='inicio') return; let alive=true;
    fetch('/api/destaques').then(r=>r.ok?r.json():null).then(d=>{ if(alive) setMaisJogados(Array.isArray(d?.maisJogados)?d.maisJogados:[]); }).catch(()=>{ if(alive) setMaisJogados([]); });
    return ()=>{alive=false;};
  },[section]);
  useEffect(()=>{ if(section==='online') loadActiveMatches();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[section,user]);
  const authenticated=(logged:ArenaUser)=>{ setUser(logged); setAuthOpen(false); showToast('Bem-vindo à Arena, '+logged.nickname+'!');
    const pending=pendingSection; setPendingSection(null); window.sessionStorage.removeItem('arena-pending-game');
    if(pending) change(pending); };
  const logout=async()=>{ try{ await fetch('/api/auth/logout',{method:'POST'}); }catch{ /* sessão local limpa mesmo assim */ }
    setUser(null); setOnlineMatchId(null); setActiveMatches([]); if(gameSections.includes(section)||section==='sala-online'||section==='painel'||section==='perfil'||section==='inventario'||section==='amigos'||section==='online') change('inicio'); showToast('Você saiu da Arena. Até logo!'); };
  const search=(value:string)=>{ setQuery(value); if(value.trim()!==''&&!inCatalog){ setSection('jogos'); setSelected(null); setOnlyFavorites(false); } };
  const renderGame=(g:Game)=><article className="game-card" key={g.id}><div className="game-art" style={{'--art':g.color} as React.CSSProperties}><GameCover id={g.id} name={g.name}/><button className="favorite" aria-label={favorites.includes(g.id)?'Remover dos favoritos':'Favoritar'} aria-pressed={favorites.includes(g.id)} onClick={()=>setFavorites(v=>v.includes(g.id)?v.filter(x=>x!==g.id):[...v,g.id])}><Heart size={18} fill={favorites.includes(g.id)?'#d9b66d':'none'}/></button></div><div className="game-info"><div className="category">{g.category}</div><h3>{g.name}</h3><p>{g.subtitle}</p><div className="game-footer"><small><Users size={14}/> {g.players}</small><button onClick={()=>setSelected(g)}>Detalhes <ArrowRight size={16}/></button></div></div></article>;
  const coming=(feature:string)=>showToast(feature+' será disponibilizado nas próximas etapas da construção da Arena.');
  return <div className={inGame?'shell in-game':'shell'}>
    <aside className={mobileOpen?'sidebar open':'sidebar'}>
      <div className="brand"><button className="brand-home" onClick={()=>change("inicio")}><img src="/artes/logo.webp" alt="MARKYS ARENA GAMES"/></button><button className="mobile-close" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"><X/></button></div>
      <div className="nav-heading">EXPLORE A ARENA</div><nav>{nav.map(n=><button className={section===n.id?'nav-item active':'nav-item'} key={n.id} onClick={()=>change(n.id)}>{n.icon?<img className="nav-icon" src={n.icon} alt=""/>:<LayoutGrid size={19}/>}<span>{n.label}</span>{n.id==='ranking'&&<i className="new">EM BREVE</i>}{n.id==='amigos'&&amigosBadge>0&&<i className="nav-badge">{amigosBadge}</i>}</button>)}{user?.isAdmin&&<button className={section==='painel'?'nav-item active':'nav-item'} onClick={()=>change('painel')}><LayoutDashboard size={19}/><span>Painel</span></button>}</nav>
      <div className="sidebar-bottom"><small>© 2026 MARKYS ARENA GAMES</small></div>
    </aside>
    {mobileOpen&&<button className="overlay" onClick={()=>setMobileOpen(false)} aria-label="Fechar menu"/>}
    <div className="main"><header className="topbar"><button className="menu-toggle" onClick={()=>setMobileOpen(true)} aria-label="Abrir menu"><Menu/></button><div className="search"><Search size={19}/><input value={query} onChange={e=>search(e.target.value)} placeholder="Buscar jogos..." aria-label="Buscar jogos" /></div><div className="top-actions"><button className="coins" onClick={()=>change('loja')} title="MARKYS COINS"><Coins size={19}/> <span>{user?user.coins:0} MC</span></button><button className="icon-btn bell-btn" onClick={()=>change('amigos')} aria-label="Pedidos e convites"><Bell size={20}/>{amigosBadge>0&&<i className="nav-badge bell-badge">{amigosBadge}</i>}</button>{user?<><button className="login user-chip" onClick={()=>change('perfil')} title="Meu perfil"><Avatar nickname={user.nickname} avatarId={user.avatarId} frameId={user.frameId} size="sm"/> {user.nickname}</button><button className="icon-btn" onClick={logout} aria-label="Sair" title="Sair"><LogOut size={19}/></button></>:<button className="login" onClick={()=>setAuthOpen(true)}><CircleUserRound size={20}/> Entrar</button>}</div></header>
    <main className={inGame?'content game-content':section==='inicio'?'content home-content':'content'}>
    {section==='inicio'&&<div className="home-top"><section className="pergaminho"><div className="pergaminho-inner"><h1>ESSA É SUA ARENA DE DIVERSÃO, APROVEITE!</h1><p>- NÃO DEIXAMOS DE BRINCAR PORQUE ENVELHECEMOS, ENVELHECEMOS PORQUE DEIXAMOS DE BRINCAR - DanMarkys</p></div></section>
    <aside className="destaques"><h2><Trophy size={18}/> Destaques</h2><h3>3 mais jogados</h3>
    {maisJogados===null?<p className="destaques-empty">Carregando…</p>:maisJogados.length===0?<p className="destaques-empty">Ainda sem partidas online registradas. Jogue contra um amigo e o destaque aparece aqui.</p>:
    <ol className="destaques-list">{maisJogados.map((d,i)=>{const g=games.find(x=>x.id===(ONLINE_TO_CATALOG[d.game]??d.game));return <li key={d.game}><span className="destaques-pos">{i+1}º</span>{g&&<span className="destaques-cover"><GameCover id={g.id} name={g.name}/></span>}<span className="destaques-name">{ONLINE_GAME_NAMES[d.game]??d.game}<small>{d.matches} {d.matches===1?'partida online':'partidas online'}</small></span>{g&&<button className="text-link" onClick={()=>setSelected(g)}>Detalhes</button>}</li>;})}</ol>}
    </aside></div>}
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
    {section==='galaga'&&<Galaga onBack={()=>change('classicos')}/>}
    {section==='pinball'&&<Pinball onBack={()=>change('fliperama')}/>}
    {section==='turborun'&&<TurboRun onBack={()=>change('fliperama')}/>}
    {section==='basket'&&<StreetBasket onBack={()=>change('fliperama')}/>}
    {section==='emulador'&&<Emulador onBack={()=>change('fliperama')} isAdmin={!!user?.isAdmin}/>}
    {section.startsWith('emu-')&&<Emulador systemId={section.slice(4) as EmulatorSystemId} onBack={()=>change('retro')} isAdmin={!!user?.isAdmin}/>}
    {section==='sala-online'&&(user&&onlineMatchId?<OnlineRoom matchId={onlineMatchId} onBack={()=>change('amigos')} notify={showToast}/>:<div className="state-card"><Swords size={55}/><h3>Sala online</h3><p>Entre na sua conta e abra a partida por Amigos, em partidas ativas.</p><button className="primary" onClick={()=>change('amigos')}>Ir pra Amigos</button></div>)}
    {section!=='inicio'&&section!=='sala-online'&&section!=='damas'&&section!=='domino'&&section!=='xadrez'&&section!=='velha'&&section!=='vinteum'&&section!=='sinuca'&&section!=='snake'&&section!=='tetris'&&section!=='naval'&&section!=='galaga'&&section!=='pinball'&&section!=='turborun'&&section!=='basket'&&section!=='emulador'&&!section.startsWith('emu-')&&<div className="heading-row"><div><span className="eyebrow subdued">{'MARKYS ARENA GAMES'}</span><h2>{sectionTitle[section]}</h2></div>{inCatalog&&<button className={onlyFavorites?'fav-filter active':'fav-filter'} aria-pressed={onlyFavorites} onClick={()=>setOnlyFavorites(v=>!v)}><Heart size={16} fill={onlyFavorites?'#d9b66d':'none'}/> Só favoritos{favorites.length>0?' ('+favorites.length+')':''}</button>}</div>}
    {(section==='jogos'||section in categorySections)&&<div className="games-grid">{filtered.map(renderGame)}{filtered.length===0&&<p className="empty">{onlyFavorites&&favorites.length===0?'Você ainda não tem favoritos. Toque no coração de um jogo para ele aparecer aqui.':onlyFavorites?'Nenhum favorito encontrado nesta lista.':'Nenhum jogo encontrado para a busca.'}</p>}</div>}
            {section==='loja'&&<><div className="callout"><Coins size={24}/><div><b>A loja ainda está em construção.</b><p>Nenhum item está à venda por enquanto. Quando abrir, terá áreas dos Jogos Clássicos e área geral, com temas só visuais — sem vantagem para quem compra — e o clássico de cada jogo sempre grátis.</p></div></div><div className="products">{storeAreas.map(a=><article className="product store-area" key={a.id}><div className="product-icon">{a.id==='geral'?<Crown size={72}/>:<GameCover id={a.id} name={a.name}/>}</div><small>Área em construção</small><h3>{a.name}</h3><p className="store-area-slots">{a.slots}</p><span className="store-area-tag"><LockKeyhole size={14}/> Em construção</span></article>)}</div></>}
    {section==='online'&&<div className="perfil amigos">
      <section className="perfil-block"><h3><Swords size={20}/> Arena Online</h3>
      <p>Os <b>10 Jogos Clássicos</b> são online entre amigos: em Amigos, convide um amigo e, se ele aceitar, a sala abre entre vocês, com revanche trocando os lados.</p>
      <p>Damas, Xadrez, Dominó, Batalha Naval e Sinuca são por turnos com o servidor validando; o 21 é mesa compartilhada contra a banca; Snake, Tetris e Galaga são duelo de pontuação com largada sincronizada.</p>
      {user?<div className="amigo-actions"><button className="primary" onClick={()=>change('amigos')}><Users size={16}/> Convidar um amigo</button></div>
      :<div className="amigo-actions"><button className="primary" onClick={()=>setAuthOpen(true)}>Entrar pra jogar online</button></div>}
      </section>
      {user&&activeMatches.length>0&&<section className="perfil-block"><h3><Swords size={20}/> Partidas ativas</h3>
      {activeMatches.map(m=><div className="amigo-row" key={m.id}><div className="amigo-id"><b>{ONLINE_GAME_NAMES[m.game] ?? m.game} contra {m.opponent.nickname}</b><small>{matchStatusLabel(m)} </small></div><div className="amigo-actions"><button className="primary" onClick={()=>openMatch(m.id)}>Entrar na sala</button></div></div>)}
      </section>}
    </div>}
    {section==='ranking'&&<div className="state-card"><Trophy size={55}/><h3>Seja uma lenda da arena</h3><p>Rankings e conquistas serão ativados quando as primeiras partidas e contas de jogadores estiverem disponíveis.</p></div>}
    {section==='amigos'&&(user?<Amigos user={user} notify={showToast} onCounts={setAmigosBadge} onPlay={(gameId)=>change(gameId as Section)} onOpenMatch={openMatch}/>:<div className="state-card"><Users size={55}/><h3>Desafie seus amigos</h3><p>Entre na sua conta para adicionar amigos, ver quem está online e convidar pra jogar.</p><button className="primary" onClick={()=>setAuthOpen(true)}>Entrar</button></div>)}
    {section==='inventario'&&(user?<Perfil user={user} mode="inventario" onUserChange={setUser} onLogout={logout} notify={showToast}/>:<div className="state-card"><Backpack size={55}/><h3>Sua coleção começa aqui</h3><p>Entre na sua conta para ver seu inventário: avatares e molduras grátis já são seus, e itens comprados ficarão vinculados permanentemente a ela.</p><button className="primary" onClick={()=>setAuthOpen(true)}>Entrar</button></div>)}
    {section==='perfil'&&(user?<Perfil user={user} mode="perfil" onUserChange={setUser} onLogout={logout} notify={showToast}/>:<div className="state-card"><CircleUserRound size={55}/><h3>Seu perfil gamer</h3><p>Entre com e-mail e senha{googleConfigured?' ou com o Google':''} para jogar e guardar seu perfil. Navegar pelo catálogo continua livre, sem login.</p><button className="primary" onClick={()=>setAuthOpen(true)}>Entrar ou criar conta</button></div>)}
    {section==='painel'&&(user?.isAdmin?<AdminPanel/>:<div className="state-card"><LayoutDashboard size={55}/><h3>Painel restrito</h3><p>Esta área é só para a administração da Arena.</p><button className="primary" onClick={()=>change('inicio')}>Voltar ao início</button></div>)}
    {selected&&(()=>{const d=gameDetails[selected.id];return <div className="modal-backdrop" onClick={()=>setSelected(null)}><div role="dialog" aria-modal="true" aria-labelledby="game-title" className="modal modal-details" onClick={e=>e.stopPropagation()}><button className="modal-close" onClick={()=>setSelected(null)} aria-label="Fechar"><X/></button><div className="modal-cover"><GameCover id={selected.id} name={selected.name}/></div><span className="eyebrow subdued">{selected.category} · {selected.players}</span><h2 id="game-title">{selected.name}</h2><p className="modal-subtitle">{selected.subtitle}</p>{d?<><div className="details-block"><h3>Objetivo</h3><p>{d.objective}</p></div><div className="details-block"><h3>Como jogar</h3><ul>{d.how.map((t,i)=><li key={i}>{t}</li>)}</ul></div><div className="details-block"><h3>Modo e regras</h3><ul>{d.rules.map((t,i)=><li key={i}>{t}</li>)}</ul></div></>:<p>As mecânicas deste jogo ainda não foram implementadas nesta versão de apresentação da plataforma.</p>}{d?.section?<button className="primary modal-play" onClick={()=>play(d.section as Section)}><Play size={18} fill="currentColor"/> Jogar agora</button>:<button className="primary modal-play" onClick={()=>coming('Jogo '+selected.name)}>Jogar em breve <ArrowRight size={18}/></button>}</div></div>;})()}
    </main>{section!=='inicio'&&<footer className="footer">© 2026 MARKYS ARENA GAMES <span>Jogue grátis. Os 10 clássicos online entre amigos; temas em construção.</span></footer>}</div>
    {authOpen&&<AuthModal googleConfigured={googleConfigured} pendingGame={pendingSection!==null} onClose={()=>{setAuthOpen(false);setPendingSection(null);window.sessionStorage.removeItem('arena-pending-game');}} onAuthenticated={authenticated}/>}
    {toast&&<div key={toast.id} className="toast" role="status" aria-live="polite"><Sparkles size={18}/><p>{toast.message}</p><button onClick={()=>setToast(null)} aria-label="Fechar aviso"><X size={16}/></button></div>}
  </div>;
}
