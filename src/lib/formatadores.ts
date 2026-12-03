// Funções que só mudam a APARÊNCIA de um dado. O dado guardado continua sem máscara.

export function formatarCpf(cpf: string): string {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
}

// Tira tudo que não for número: "294.028.383-41" vira "29402838341".
export function somenteDigitos(texto: string): string {
  return texto.replace(/\D/g, "");
}

// Coloca os pontos e o traço enquanto a pessoa digita (ou cola): "2940283" vira "294.028.3".
// Aceita o CPF com ou sem pontuação e corta o que passar de 11 números.
export function mascararCpf(texto: string): string {
  const d = somenteDigitos(texto).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

export function formatarTelefone(telefone: string): string {
  if (telefone.length === 11) return telefone.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
  return telefone.replace(/^(\d{2})(\d{4})(\d{4})$/, "($1) $2-$3");
}

// "2026-02-13" vira "13/02/2026"
export function formatarDataBR(data: string): string {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

// "2026-11-30T01:30:00.000Z" vira "2026-11-29": o dia no horário de Brasília (o back guarda as datas em UTC).
// Cortar o texto direto (slice) mostraria o dia seguinte para quem doa à noite.
export function diaEmBrasilia(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

// "ana.enfermagem@hemovida.com" vira "Ana" (primeira parte do e-mail, com a primeira letra maiúscula).
export function primeiroNomeDoEmail(email: string): string {
  const inicio = email.split("@")[0].split(/[._-]/)[0];
  return inicio ? inicio.charAt(0).toUpperCase() + inicio.slice(1).toLowerCase() : "";
}