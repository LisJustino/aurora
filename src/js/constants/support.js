// "Apoiar o Aurora": doação opcional, de qualquer valor, feita por Pix no app do banco de quem doa.
// O Aurora só mostra a chave e o QR code; nenhum pagamento passa pelo app.
// Com a chave vazia, a área não aparece nos Ajustes.
export const PIX_KEY = '123910df-72a9-4aed-a07d-dc0fe2334af2';
// Nome e cidade que o padrão do Pix exige no QR code. O banco de quem doa mostra o nome
// do titular da chave antes de confirmar.
export const PIX_RECEIVER_NAME = 'AURORA';
export const PIX_RECEIVER_CITY = 'SAO PAULO';

// Só letras sem acento, números e espaço, como o padrão do QR code Pix pede.
function pixText(value, max) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .trim()
    .toUpperCase()
    .slice(0, max);
}

const field = (id, value) => `${id}${String(value.length).padStart(2, '0')}${value}`;

// CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como o Banco Central define para o Pix.
export function pixCrc16(text) {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i += 1) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

// Chave válida: sem espaços nas pontas, até 77 caracteres, só caracteres visíveis.
export function pixKey(key = PIX_KEY) {
  const value = String(key || '').trim();
  return value && value.length <= 77 && /^[\x21-\x7e]+$/.test(value) ? value : '';
}

// Código "Pix Copia e Cola" estático, sem valor fixo: quem doa escolhe o valor no banco.
export function pixPayload({ key = PIX_KEY, name = PIX_RECEIVER_NAME, city = PIX_RECEIVER_CITY } = {}) {
  const validKey = pixKey(key);
  if (!validKey) return '';
  const account = field('00', 'br.gov.bcb.pix') + field('01', validKey);
  const body =
    field('00', '01') +
    field('01', '11') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    field('58', 'BR') +
    field('59', pixText(name, 25) || 'AURORA') +
    field('60', pixText(city, 15) || 'BRASIL') +
    field('62', field('05', '***')) +
    '6304';
  return body + pixCrc16(body);
}
