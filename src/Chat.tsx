import { useCallback, useEffect, useRef, useState } from 'react';
import { MessageCircle, Send } from 'lucide-react';
import { Avatar } from './Perfil';

// Chat da sala / entre amigos. Polling declarado (~3s), sem socket
// fingido. Servidor decide quem pode ler e escrever.
export type ChatMessage = {
  id: string; body: string; mine: boolean; createdAt: string;
  sender: {
    id: string; nickname: string; avatarId: string;
    avatarCustom?: boolean; avatarVersion?: string | null;
  };
};

type Props = {
  endpoint: string; // /api/chat/sala/:id ou /api/chat/amigo/:id
  title: string;
  notify: (message: string) => void;
};

export default function Chat({ endpoint, title, notify }: Props) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const load = useCallback(async () => {
    try {
      const response = await fetch(endpoint);
      const data = await response.json().catch(() => ({}));
      if (response.ok && Array.isArray(data.messages)) {
        setMessages(data.messages as ChatMessage[]);
      }
    } catch { /* polling tenta de novo */ }
  }, [endpoint]);

  useEffect(() => {
    setMessages(null);
    void load();
    const timer = window.setInterval(() => { void load(); }, 3000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async () => {
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ body }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        notify(data.error || 'Não foi possível enviar.');
        return;
      }
      setText('');
      stick.current = true;
      if (Array.isArray(data.messages)) setMessages(data.messages as ChatMessage[]);
    } catch {
      notify('Sem conexão. Tente de novo.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="chat" aria-label={title}>
      <h3><MessageCircle size={18} /> {title}</h3>
      <div
        className="chat-list" ref={listRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {messages === null && <p className="chat-empty">Carregando…</p>}
        {messages !== null && messages.length === 0 && (
          <p className="chat-empty">Nenhuma mensagem ainda. Diga oi!</p>
        )}
        {messages?.map((m) => (
          <div key={m.id} className={m.mine ? 'chat-msg mine' : 'chat-msg'}>
            <Avatar
              nickname={m.sender.nickname} avatarId={m.sender.avatarId} size="sm"
              userId={m.sender.id} avatarCustom={m.sender.avatarCustom}
              avatarVersion={m.sender.avatarVersion}
            />
            <div className="chat-bubble">
              {!m.mine && <b>{m.sender.nickname}</b>}
              <p>{m.body}</p>
            </div>
          </div>
        ))}
      </div>
      <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <input
          value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Escreva uma mensagem…" aria-label="Mensagem"
          maxLength={500} autoComplete="off"
        />
        <button type="submit" className="primary" disabled={busy || !text.trim()}>
          <Send size={16} /> Enviar
        </button>
      </form>
    </section>
  );
}
