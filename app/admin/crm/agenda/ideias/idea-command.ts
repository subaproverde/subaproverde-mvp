export type Lane = "personal" | "suba";
export function parseIdea(speech: string) {
  const clean = speech.trim().replace(/^\s*(?:ei\s+)?dot[\s,:.!-]*/i,"").replace(/^\s*(?:anota|anote|anotar|registra|registre|salva|salve|adicione|adiciona)\b[\s,:-]*/i,"").replace(/^(?:uma ideia|a ideia|isso|no bal[aã]o de ideias)[\s,:-]*/i,"");
  const dest = clean.match(/^(?:(?:no|na|em|pro|pra|para\s+(?:o|a)|campo)\s+)*(pessoal|suba\s+pro\s+verde|suba)(?=$|[\s,:.!-])[\s,:.!-]*(.*)$/is);
  const lane: Lane | null = !dest ? null : dest[1].toLowerCase()==="pessoal" ? "personal" : "suba";
  return { lane, body: (dest ? dest[2] : clean).trim().slice(0,1600) };
}
