import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Heart } from 'lucide-react';

// Apoie o projeto: sem loja, sem compra — apoio voluntário via Pix,
// qualquer valor, sem valor fixo e sem QR. A chave é o telefone.
export const PIX_KEY = '92984749921';

export default function Apoie({ notify }: { notify: (message: string) => void }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    let ok = false;
    try {
      await navigator.clipboard.writeText(PIX_KEY);
      ok = true;
    } catch {
      // Fallback pra navegador sem Clipboard API (ou sem permissão).
      const area = document.createElement('textarea');
      area.value = PIX_KEY;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      area.remove();
    }
    if (!ok) {
      notify('Não consegui copiar. A chave é ' + PIX_KEY + '.');
      return;
    }
    setCopied(true);
    notify('Chave Pix copiada!');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="perfil apoie">
      <section className="perfil-block apoie-card">
        <h3><Heart size={20} /> Apoie o projeto</h3>
        <p>
          A Arena é grátis pra jogar. Se quiser ajudar a manter o projeto
          no ar, qualquer valor via Pix já ajuda — só se quiser, sem
          compromisso.
        </p>
        <div className="apoie-chave">
          <span>Chave Pix (telefone)</span>
          <strong>(92) 98474-9921</strong>
        </div>
        <button type="button" className="primary apoie-copiar" onClick={() => void copy()}>
          {copied ? <><Check size={18} /> Chave copiada!</> : <><Copy size={18} /> Copiar chave Pix</>}
        </button>
        <p className="apoie-nota">
          Confira o nome de quem recebe antes de confirmar no seu banco.
          Obrigado por jogar na Arena!
        </p>
      </section>
    </div>
  );
}
