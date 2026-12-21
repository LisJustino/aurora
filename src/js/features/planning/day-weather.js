// Previsão do dia no Planejar: o app NÃO tem fonte de previsão do tempo. A seção mostra
// o texto de exemplo do protótipo para o dia da semana, até existir uma fonte real.
// Não inventar chamada de API. Os dados abaixo são os do protótipo (semana de 14 a 20
// de dezembro); só a segunda tem o detalhe, as temperaturas da manhã/tarde/noite e o
// botão — nos outros dias, só o que o protótipo diz aparece.
const DAY_WEATHER_EXAMPLE = {
  1: {
    max: 24,
    headline: 'Sol de manhã, chuva no fim da tarde',
    detail: 'A chuva chega umas 17h. O alongamento das 18h pode ser dentro de casa, sem perder o ritmo.',
    morning: 22,
    afternoon: 24,
    night: 20,
    action: 'Alongamento dentro de casa',
  },
  2: { max: 26, headline: 'Sol o dia todo' },
  3: { max: 23, headline: 'Nublado, sem chuva' },
  4: {
    max: 21,
    headline: 'Chuva forte à tarde',
    detail: 'A chuva chega umas 13h. O mercado das 17h pede guarda-chuva.',
  },
  5: { max: 25, headline: 'Sol e vento leve' },
  6: { max: 27, headline: 'Sol' },
  0: { max: 24, headline: 'Nublado, chuva leve no fim do dia' },
};

export function dayWeather(day) {
  const weekday = new Date(`${day}T12:00:00`).getDay();
  return DAY_WEATHER_EXAMPLE[weekday] || { max: null, headline: '' };
}
