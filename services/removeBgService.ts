// NOTA: Questa è un'alternativa. Avrai bisogno di una chiave API da remove.bg
// e di installare una libreria come 'axios' per fare la richiesta HTTP.
// Questo codice è a scopo illustrativo.

const REMOVE_BG_API_KEY = 'INSERISCI_LA_TUA_CHIAVE_API_DI_REMOVE.BG';

if (!REMOVE_BG_API_KEY) {
  console.warn("La chiave API di remove.bg non è impostata. Il servizio non funzionerà.");
}

export const removeBackgroundWithRemoveBg = async (
  base64Image: string
): Promise<string> => {
  if (!REMOVE_BG_API_KEY || REMOVE_BG_API_KEY === 'INSERISCI_LA_TUA_CHIAVE_API_DI_REMOVE.BG') {
      throw new Error("API Key for remove.bg is not configured.");
  }
  
  const formData = new FormData();
  formData.append('image_file_b64', base64Image);
  formData.append('size', 'auto');

  try {
    const response = await fetch('https://api.remove.bg/v1.0/removebg', {
      method: 'POST',
      headers: {
        'X-Api-Key': REMOVE_BG_API_KEY,
      },
      body: formData,
    });

    if (!response.ok) {
      // Prova a leggere l'errore per dare più contesto
      const errorData = await response.json();
      const errorMessage = errorData.errors?.[0]?.title || `HTTP error! status: ${response.status}`;
      throw new Error(`Failed to remove background: ${errorMessage}`);
    }

    // La risposta è un blob, che dobbiamo convertire in base64
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // Rimuove il prefisso 'data:image/png;base64,' per restituire solo i dati base64
        const base64data = (reader.result as string).split(',')[1];
        resolve(base64data);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });

  } catch (error) {
    console.error("Error calling remove.bg API:", error);
    if (error instanceof Error) {
        throw new Error(`Failed to remove background: ${error.message}`);
    }
    throw new Error("An unknown error occurred while removing the background.");
  }
};
