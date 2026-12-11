// Tom das mensagens: "calmo" (padrão, frases curtas e neutras) ou "animado" (mais calor e comemoração).
// A frase calma é a fonte; a animada fica ao lado. Sem dependências, para qualquer módulo usar.
let tone = 'calmo';

export const VOICE_TONES = Object.freeze([
  ['calmo', 'Calmo'],
  ['animado', 'Animado'],
]);

export function setVoiceTone(value) {
  tone = value === 'animado' ? 'animado' : 'calmo';
}

export const voiceTone = () => tone;

// Escolhe a versão do tom atual.
export const say = (calm, lively) => (tone === 'animado' && lively ? lively : calm);

// Versões animadas das mensagens fixas mais vistas (avisos depois de uma ação).
const LIVELY = new Map([
  ['Tarefa concluída.', 'Feito! Uma a menos.'],
  ['Tarefa adicionada.', 'Anotado! Já está na sua lista.'],
  ['Tarefa adicionada em Algum dia.', 'Anotado para algum dia!'],
  ['Hábito adicionado.', 'Hábito novo no ar!'],
  ['Hábito restaurado.', 'Hábito de volta!'],
  ['Lançamento atualizado.', 'Lançamento atualizado!'],
  ['Pagamento registrado.', 'Pagamento registrado. Menos uma conta!'],
  ['Meta alcançada. Parabéns!', 'Meta alcançada! Que dia!'],
  ['Reflexão semanal salva.', 'Reflexão salva. Boa semana!'],
  ['Intenção salva para o ano.', 'Intenção do ano salva. Vamos nessa!'],
  ['Registro do dia atualizado.', 'Registro do dia atualizado!'],
  ['Medicação de hoje registrada.', 'Medicação de hoje registrada!'],
  ['Fixa atualizada.', 'Fixa atualizada!'],
  ['Exemplos removidos.', 'Exemplos fora. Agora é tudo seu!'],
  ['Tarefa movida para a lixeira.', 'Tarefa na lixeira.'],
  ['Hábito movido para a lixeira.', 'Hábito na lixeira.'],
  ['Dia completo. Bom descanso.', 'Dia completo! Você mandou bem.'],
  ['Meta do dia atingida', 'Meta do dia batida!'],
  ['Nada para pagar nos próximos dias.', 'Nada para pagar nos próximos dias. Respira!'],
  ['Nenhuma despesa neste mês ainda.', 'Nenhuma despesa neste mês ainda. Bom começo!'],
]);

// Troca uma mensagem fixa pela versão animada, quando houver uma.
export function voiced(message) {
  if (tone !== 'animado' || typeof message !== 'string') return message;
  return LIVELY.get(message) || message;
}
