// Funções que só mudam a APARÊNCIA de um dado. O dado guardado continua sem máscara.

export function formatarCpf(cpf: string): string {
  return cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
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