// O desenho de uma meta do ano: o que a pessoa escolheu ou, sem escolha, o que combina com o nome.
/** @type {ReadonlyArray<[string, string]>} */
export const GOAL_ICONS = Object.freeze([
  ['flag', 'Bandeira'],
  ['bullseye', 'Alvo'],
  ['star', 'Estrela'],
  ['heart', 'Coração'],
  ['book', 'Livro'],
  ['graduation-cap', 'Estudo'],
  ['languages', 'Idioma'],
  ['pencil', 'Lápis'],
  ['briefcase', 'Trabalho'],
  ['piggy-bank', 'Cofrinho'],
  ['pie-chart', 'Gastos'],
  ['file-earmark-text', 'Documento'],
  ['airplane', 'Viagem'],
  ['car-front', 'Carro'],
  ['house-door', 'Casa'],
  ['people', 'Pessoas'],
  ['gift', 'Presente'],
  ['balloon-heart', 'Festa'],
  ['heart-pulse', 'Saúde'],
  ['dumbbell', 'Treino'],
  ['person-walking', 'Caminhada'],
  ['bicycle', 'Bicicleta'],
  ['droplet', 'Água'],
  ['moon-stars', 'Sono'],
  ['utensils', 'Comida'],
  ['leaf', 'Planta'],
  ['palette', 'Arte'],
  ['music-player', 'Música'],
  ['lightbulb', 'Ideia'],
  ['check-circle', 'Feito'],
]);
export const isGoalIcon = (value) => GOAL_ICONS.some(([name]) => name === value);

/** Vale o primeiro que combinar. Os nomes são os de `ui/icons.js`. @type {[RegExp, string][]} */
const BY_WORD = [
  [/\b(imposto|declara|document|passaporte|contrato)/, 'file-earmark-text'],
  [/\bgastos?\b|\borcamento/, 'pie-chart'],
  [/\b(guardar|poupar|economi|reserva|dinheiro|invest|divida|juntar|quitar)/, 'piggy-bank'],
  [/\b(exame|check-?up|medic|dentista|consulta|saude|vacina)/, 'heart-pulse'],
  [/\b(ler|leitura|livro)/, 'book'],
  [/\b(idioma|ingles|espanhol|frances|italiano|alemao|libras)/, 'languages'],
  [/\b(curso|modulo|faculdade|estud|aprend|prova|concurso|aula|formar)/, 'graduation-cap'],
  [/\b(viaj|viagem|viagens|praia|conhecer)/, 'airplane'],
  [/\b(pedal|bicicleta|bike)/, 'bicycle'],
  [/\b(corrida|correr|caminha|andar|maratona|trilha)/, 'person-walking'],
  [/\b(academia|trein|exercicio|musculacao|peso|pilates|yoga)/, 'dumbbell'],
  [/\b(agua)\b/, 'droplet'],
  [/\b(dormir|sono)\b/, 'moon-stars'],
  [/\b(comer|cozinh|receita|aliment|jantar)/, 'utensils'],
  [/\b(presente|aniversario)/, 'gift'],
  [/\b(festa|casamento|casar|comemor)/, 'balloon-heart'],
  [/\b(casa|apartamento|reforma|mudanca|quarto)\b/, 'house-door'],
  [/\b(carro|dirigir|habilitacao|cnh)\b/, 'car-front'],
  [/\b(trabalho|emprego|empresa|cliente|promocao|negocio|mei)\b/, 'briefcase'],
  [/\b(escrever|diario)\b/, 'pencil'],
  [/\b(musica|violao|piano|cantar|show)/, 'music-player'],
  [/\b(pintar|desenh|arte|ceramica|croche)/, 'palette'],
  [/\b(planta|jardim|horta)/, 'leaf'],
  [/\b(amig|familia|filh)/, 'people'],
];

/** @param {{ title: string, icon?: string, link?: string }} goal `icon` é o escolhido, e `link` é o que faz a meta andar: um hábito ou um objetivo de dinheiro */
export function goalIcon({ title, icon, link }) {
  if (isGoalIcon(icon)) return icon;
  const words = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const found = BY_WORD.find(([pattern]) => pattern.test(words));
  if (found) return found[1];
  return link === 'finance-goal' ? 'piggy-bank' : link === 'habit' ? 'check-circle' : 'flag';
}
