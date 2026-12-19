"use client";

import { useState } from "react";
import { classifyWhatsAppText, type Direction, type Intent } from "@/lib/whatsapp/classify";

const examples: { label: string; text: string; direction: Direction }[] = [
  { label: "Compromisso", text: "Podemos marcar a reunião amanhã às 14h?", direction: "inbound" },
  { label: "Prazo prometido", text: "Te mando a proposta amanhã às 14h.", direction: "outbound" },
  { label: "Pedido de retorno", text: "Aguardo seu retorno.", direction: "inbound" },
  { label: "Conversa comum", text: "Bom dia! Obrigado pela ajuda.", direction: "inbound" },
];

const categories = {
  appointment: "Possível compromisso",
  deadline: "Possível prazo",
  follow_up: "Pedido de retorno",
};

export default function Simulator() {
  const [direction, setDirection] = useState<Direction>("inbound");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<Intent | null | undefined>(undefined);

  return (
    <main className="min-h-screen bg-slate-950 px-4 pb-14 pt-8 text-slate-100 sm:px-8 sm:pt-14">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8">
          <p className="text-sm font-semibold tracking-wide text-emerald-300">SUBA PRO VERDE</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-5xl">Simulador do WhatsApp</h1>
          <p className="mt-3 text-base text-slate-300">Teste quais mensagens virariam um aviso interno. Este piloto não está ligado ao seu WhatsApp.</p>
        </header>
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-7">
          <form onSubmit={(event) => { event.preventDefault(); setResult(classifyWhatsAppText(message.trim(), direction)); }} className="space-y-5">
            <div>
              <p className="mb-2 text-sm font-semibold">Testar um exemplo fictício</p>
              <div className="flex flex-wrap gap-2">
                {examples.map((example) => (
                  <button key={example.label} type="button" onClick={() => {
                    setDirection(example.direction); setMessage(example.text);
                    setResult(classifyWhatsAppText(example.text, example.direction));
                  }} className="min-h-11 rounded-lg border border-slate-700 px-3 text-sm font-medium hover:border-emerald-400 focus-visible:outline-2 focus-visible:outline-emerald-300">{example.label}</button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="direction" className="mb-2 block text-sm font-semibold">Quem escreveu?</label>
              <select id="direction" value={direction} onChange={(event) => { setDirection(event.target.value as Direction); setResult(undefined); }}
                className="min-h-11 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 text-base focus-visible:outline-2 focus-visible:outline-emerald-300">
                <option value="inbound">Cliente, mensagem recebida</option>
                <option value="outbound">Equipe da SPV, mensagem enviada</option>
              </select>
            </div>
            <div>
              <label htmlFor="sample" className="mb-2 block text-sm font-semibold">Mensagem fictícia</label>
              <textarea id="sample" value={message} onChange={(event) => { setMessage(event.target.value); setResult(undefined); }}
                placeholder="Ex.: Te mando a proposta amanhã às 14h."
                maxLength={4096} rows={4} required
                className="w-full rounded-lg border border-slate-600 bg-slate-950 p-3 text-base focus-visible:outline-2 focus-visible:outline-emerald-300" />
              <p className="mt-1 text-sm text-slate-300">Não cole dados de clientes. O texto é analisado no seu navegador e não é enviado nem salvo.</p>
            </div>
            <button type="submit" disabled={!message.trim()} className="min-h-11 rounded-lg bg-emerald-300 px-5 py-2 text-base font-bold text-slate-950 hover:bg-emerald-200 focus-visible:outline-2 focus-visible:outline-emerald-300 disabled:opacity-50">Analisar mensagem</button>
          </form>
        </div>
        <section className="mt-5 rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-7" aria-live="polite">
          <h2 className="text-sm font-semibold text-slate-300">Resultado da simulação</h2>
          {result === undefined ? <p className="mt-2">Escolha um exemplo ou escreva uma mensagem fictícia.</p> :
            result ? <>
              <p className="mt-2 text-xl font-bold text-emerald-300">{categories[result.category]}</p>
              <p className="mt-2 text-slate-300">{result.hasExplicitTime ? "O texto contém uma referência de data ou horário." : "Não há data ou horário explícito."} Nenhum alerta foi enviado.</p>
              {result.category === "follow_up" && <p className="mt-2 text-slate-300">Isso não confirma que o lead ficou sem resposta.</p>}
            </> : <p className="mt-2 text-lg font-semibold">Nenhum aviso sugerido.</p>}
        </section>
      </div>
    </main>
  );
}
