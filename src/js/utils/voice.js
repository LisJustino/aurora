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
  // Confirmações do dia a dia. Erros e avisos de cuidado ficam sempre no tom calmo.
  ['Hábito marcado como concluído.', 'Hábito feito! Mais um dia na conta.'],
  [
    'Hábito encerrado. Ele foi para Levados adiante; nada foi apagado.',
    'Hábito encerrado e guardado em Levados adiante. Valeu a jornada!',
  ],
  ['Tarefa adiada para amanhã.', 'Tudo bem, fica para amanhã!'],
  ['Tarefa adiada por uma semana.', 'Combinado, volta daqui a uma semana!'],
  ['Tarefa criada e vinculada à conquista.', 'Tarefa criada! Um passo a mais na conquista.'],
  ['Item enviado para Tarefas de hoje.', 'Pronto, já está nas tarefas de hoje!'],
  ['Fixa criada. Os próximos meses aparecem sozinhos.', 'Fixa criada! Os próximos meses aparecem sozinhos.'],
  ['Fixa criada. Você já pode cadastrar outra.', 'Fixa criada! Pode cadastrar a próxima.'],
  ['Categoria adicionada e selecionada no lançamento.', 'Categoria nova no ar e já escolhida!'],
  ['Regra automática adicionada.', 'Regra criada! Daqui pra frente ela trabalha por você.'],
  ['Alterações offline sincronizadas com sucesso.', 'Tudo sincronizado! Nada se perdeu.'],
  ['Backup baixado.', 'Backup baixado! Seus dados estão guardados.'],
  ['Backup restaurado na sua conta.', 'Backup restaurado! Tudo de volta no lugar.'],
  ['Importação gravada e conferida na conta.', 'Importação feita e conferida!'],
  ['Início registrado para hoje. Você pode encerrar quando terminar.', 'Início registrado! Encerre quando terminar.'],
  ['Lista copiada para compartilhar.', 'Lista copiada! É só colar e mandar.'],
  ['Peso registrado.', 'Peso anotado!'],
  ['Meta de peso salva.', 'Meta de peso salva. Um passo de cada vez!'],
  ['Hábito atualizado.', 'Hábito atualizado!'],
]);

// Troca uma mensagem fixa pela versão animada, quando houver uma.
export function voiced(message) {
  if (tone !== 'animado' || typeof message !== 'string') return message;
  return LIVELY.get(message) || message;
}
