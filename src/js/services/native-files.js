// Arquivos dentro dos apps de Android e iPhone: o download do navegador não funciona ali.
import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const FOLDER = 'arquivos-para-salvar';

const toBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

// A cópia temporária pode ter dados de saúde e dinheiro. Ela não sai logo depois de compartilhar, porque o outro app
// ainda pode estar lendo: sai na próxima vez que o Aurora abrir ou gerar um arquivo.
export async function clearNativeFiles() {
  try {
    await Filesystem.rmdir({ path: FOLDER, directory: Directory.Cache, recursive: true });
  } catch {
    // A pasta ainda não existe.
  }
}

export async function shareNativeFile(name, blob) {
  await clearNativeFiles();
  const { uri } = await Filesystem.writeFile({
    path: `${FOLDER}/${name}`,
    data: await toBase64(blob),
    directory: Directory.Cache,
    recursive: true,
  });
  try {
    await Share.share({ files: [uri], dialogTitle: 'Salvar ou enviar' });
    return true;
  } catch (error) {
    if (/cancel/i.test(error?.message || '')) return false;
    throw error;
  }
}
