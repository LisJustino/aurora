// Entrega um arquivo montado no aparelho. Nada é enviado a servidor.
import { isNativeApp } from './platform.js';

function browserDownload(name, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * No navegador, baixa. Nos apps, abre a janela do celular para salvar ou enviar.
 * @returns {Promise<boolean>} false quando a pessoa fecha essa janela sem escolher nada.
 */
export async function downloadFile(name, contents, type) {
  const blob = new Blob([contents], { type });
  if (!isNativeApp()) {
    browserDownload(name, blob);
    return true;
  }
  const { shareNativeFile } = await import('../services/native-files.js');
  return shareNativeFile(name, blob);
}
