// O que a conta de exemplo responde no lugar do servidor.
const CALENDARS = [
  { id: 'principal', name: 'Pessoal', isOn: true },
  { id: 'trabalho', name: 'Trabalho', isOn: true },
  { id: 'feriados', name: 'Feriados', isOn: false },
];

/** @param {{ onLeave: () => void }} options @returns {import('../services/account.js').AccountService} */
export function sampleService({ onLeave }) {
  let calendars = CALENDARS;
  const accounts = () => (calendars.length ? [{ id: 'exemplo', email: 'marina@exemplo.com', calendars }] : []);
  return {
    email: 'marina@exemplo.com',
    provider: 'google',
    changeEmail: async () => {},
    deleteAccount: async () => onLeave(),
    clear: async () => onLeave(),
    suggest: async () => {},
    calendars: {
      list: async () => accounts(),
      prepare: async () => {},
      isReady: () => true,
      async connect() {
        calendars = CALENDARS;
      },
      async select(_id, chosen) {
        calendars = calendars.map((calendar) => ({ ...calendar, isOn: chosen.includes(calendar.id) }));
      },
      async disconnect() {
        calendars = [];
      },
    },
  };
}
