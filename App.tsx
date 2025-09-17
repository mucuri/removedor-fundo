import React, { useState, useCallback, useMemo } from 'react';
import type { Language, Translations } from './types';
import { translations } from './lib/translations';
// Commentiamo il servizio Gemini per mostrare dove inserire l'alternativa
import { removeBackground } from './services/geminiService';
// Esempio di come useresti il servizio alternativo (da decommentare se vuoi provarlo)
// import { removeBackgroundWithRemoveBg } from './services/removeBgService';

// --- Constants ---
const USAGE_LIMIT = 3;
const USAGE_WINDOW_HOURS = 12;
const USAGE_WINDOW_MS = USAGE_WINDOW_HOURS * 60 * 60 * 1000;


// --- Helper Functions ---
const fileToBase64 = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]); // remove data:mime/type;base64, prefix
    };
    reader.onerror = (error) => reject(error);
  });


// --- SVG Icon Components (defined outside main component) ---

const UploadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
  </svg>
);

const DownloadIcon: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
  </svg>
);

const Spinner: React.FC = () => (
    <div className="border-4 border-slate-300 border-t-yellow-400 rounded-full w-12 h-12 animate-spin"></div>
);

// --- UI Components (defined outside main component to prevent re-renders) ---

interface LanguageSelectorProps {
  currentLanguage: Language;
  onLanguageChange: (lang: Language) => void;
}
const LanguageSelector: React.FC<LanguageSelectorProps> = ({ currentLanguage, onLanguageChange }) => (
  <div className="absolute top-4 right-4 flex space-x-3 bg-slate-400/50 backdrop-blur-md p-2 rounded-full shadow-lg border border-slate-500/50">
    {(['pt', 'it', 'en'] as Language[]).map((lang) => {
      const flagUrls: Record<Language, string> = {
        pt: 'https://flagcdn.com/br.svg',
        it: 'https://flagcdn.com/it.svg',
        en: 'https://flagcdn.com/gb.svg',
      };
      return (
        <button
          key={lang}
          onClick={() => onLanguageChange(lang)}
          className={`w-10 h-10 rounded-full overflow-hidden transition-transform transform hover:scale-110 focus:outline-none focus:ring-4 focus:ring-yellow-300 ${currentLanguage === lang ? 'ring-4 ring-yellow-400' : 'opacity-60 hover:opacity-100'}`}
        >
          <img src={flagUrls[lang]} alt={`${lang} flag`} className="w-full h-full object-cover" />
        </button>
      );
    })}
  </div>
);

interface ImageUploaderProps {
  onImageSelect: (file: File) => void;
  t: Translations;
}
const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageSelect, t }) => {
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      onImageSelect(e.target.files[0]);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      onImageSelect(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      <label
        onDrop={handleDrop}
        onDragOver={handleDragOver}
        className="flex flex-col items-center justify-center w-full h-64 border-4 border-dashed border-white/50 rounded-2xl cursor-pointer bg-white/20 backdrop-blur-sm hover:bg-white/30 transition-colors duration-300 shadow-lg"
      >
        <div className="flex flex-col items-center justify-center pt-5 pb-6 text-center text-white">
          <UploadIcon className="w-12 h-12 mb-4 text-yellow-300" />
          <p className="mb-2 text-2xl font-display">{t.uploadTitle}</p>
          <p className="text-sm font-semibold">{t.uploadSubtitle}</p>
        </div>
        <input type="file" className="hidden" accept="image/png, image/jpeg, image/webp" onChange={handleFileChange} />
      </label>
    </div>
  );
};


interface ResultDisplayProps {
  originalImage: string | null;
  processedImage: string | null;
  isLoading: boolean;
  error: string | null;
  t: Translations;
  onReset: () => void;
}
const ResultDisplay: React.FC<ResultDisplayProps> = ({ originalImage, processedImage, isLoading, error, t, onReset }) => {
  const handleDownload = () => {
    if (!processedImage) return;
    const link = document.createElement('a');
    link.href = `data:image/png;base64,${processedImage}`;
    link.download = 'background-removed.png';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };
    
  if (isLoading) {
    return (
      <div className="text-center text-white p-8 bg-black/20 rounded-2xl shadow-xl">
        <div className="flex justify-center mb-4">
            <Spinner />
        </div>
        <p className="text-2xl font-display">{t.processing}</p>
      </div>
    );
  }

  if (error) {
    let errorTitle = t.errorTitle;
    let errorMessage = error;

    const errorParts = error.split(': ');
    if (errorParts.length > 1) {
        errorTitle = errorParts[0];
        errorMessage = errorParts.slice(1).join(': ');
    }
    
    const isRateLimitError = errorTitle === t.rateLimitTitle;

    return (
       <div className="text-center text-white p-8 bg-red-800/50 backdrop-blur-sm rounded-2xl shadow-xl max-w-lg mx-auto">
        <p className="text-3xl font-display mb-2">🙁</p>
        <p className="text-2xl font-display mb-4">{errorTitle}</p>
        <p className="mb-6">{errorMessage}</p>
        <button onClick={onReset} className="font-display bg-yellow-400 text-slate-800 px-6 py-2 rounded-full text-lg shadow-md hover:bg-yellow-300 transition-colors transform hover:scale-105">
          {t.tryAgainButton}
        </button>
        {isRateLimitError && (
            <div className="mt-8 pt-6 border-t-2 border-dashed border-white/30">
                <p className="text-white/90 font-semibold text-lg mb-4">{t.adBannerCta}</p>
                <a 
                    href="https://www.facebook.com/mucuri/" 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="font-display inline-flex items-center gap-3 bg-blue-500 text-white px-6 py-2.5 rounded-full text-lg shadow-lg hover:bg-blue-600 transition-all transform hover:scale-105 duration-300"
                >
                    {t.adBannerLinkText}
                </a>
            </div>
        )}
      </div>
    );
  }

  if (!originalImage) return null;

  return (
    <div className="w-full max-w-5xl mx-auto p-6 bg-white/20 backdrop-blur-sm rounded-2xl shadow-xl">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="text-center">
                <h3 className="text-2xl font-display text-white mb-2">{t.originalLabel}</h3>
                <img src={`data:image/jpeg;base64,${originalImage}`} alt="Original" className="rounded-lg shadow-lg w-full h-auto object-contain max-h-96" />
            </div>
            <div className="text-center">
                <h3 className="text-2xl font-display text-white mb-2">{t.resultLabel}</h3>
                {processedImage ? (
                    <img src={`data:image/png;base64,${processedImage}`} alt="Background removed" className="rounded-lg shadow-lg w-full h-auto object-contain max-h-96 bg-cover" style={{backgroundImage: `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32' width='32' height='32' fill='none' stroke='rgb(200 200 200 / 0.5)'%3e%3cpath d='M0 .5H32V32'/%3e%3c/svg%3e")`}} />
                ) : (
                    <div className="w-full h-96 bg-black/20 rounded-lg flex items-center justify-center">
                       <Spinner />
                    </div>
                )}
            </div>
        </div>
        {processedImage && (
             <div className="text-center mt-8">
                <button onClick={handleDownload} className="font-display inline-flex items-center gap-3 bg-green-500 text-white px-8 py-3 rounded-full text-xl shadow-lg hover:bg-green-600 transition-all transform hover:scale-105 duration-300">
                    <DownloadIcon className="w-6 h-6" />
                    {t.downloadButton}
                </button>
             </div>
        )}
    </div>
  );
}

const AdBanner: React.FC<{ t: Translations }> = ({ t }) => (
    <div className="w-full max-w-4xl mx-auto mt-12 text-center p-6 bg-gradient-to-b from-slate-500 to-slate-700 rounded-lg border border-slate-800 shadow-inner flex flex-col items-center gap-4">
        <p className="text-white font-semibold text-lg" style={{textShadow: '1px 1px 2px rgba(0,0,0,0.5)'}}>{t.adBannerCta}</p>
        <a 
            href="https://www.facebook.com/mucuri/" 
            target="_blank" 
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 bg-amber-500 text-white font-semibold px-6 py-2 rounded-full text-base shadow-lg hover:bg-amber-400 transition-all transform hover:scale-105 duration-300"
        >
            {t.adBannerLinkText}
        </a>
    </div>
);


// --- Main App Component ---

export default function App() {
  const [language, setLanguage] = useState<Language>('pt');
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [originalMimeType, setOriginalMimeType] = useState<string | null>(null);
  const [processedImage, setProcessedImage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const t = useMemo(() => translations[language], [language]);

  const resetState = useCallback(() => {
    setOriginalImage(null);
    setOriginalMimeType(null);
    setProcessedImage(null);
    setIsLoading(false);
    setError(null);
  }, []);

  const handleImageSelect = useCallback(async (file: File) => {
    resetState();

    // --- Rate Limiting Logic ---
    const now = Date.now();
    const usageDataString = localStorage.getItem('appUsage');
    let usageData: { count: number, firstUsage: number };

    try {
        usageData = usageDataString ? JSON.parse(usageDataString) : { count: 0, firstUsage: 0 };
    } catch {
        usageData = { count: 0, firstUsage: 0 }; // Handle corrupted JSON
    }
    
    const isWindowExpired = now - usageData.firstUsage > USAGE_WINDOW_MS;

    if (isWindowExpired || usageData.firstUsage === 0) {
      usageData = { count: 0, firstUsage: now };
    }

    if (usageData.count >= USAGE_LIMIT) {
      const timePassed = now - usageData.firstUsage;
      const timeLeftMs = USAGE_WINDOW_MS - timePassed;
      const hoursLeft = Math.max(1, Math.ceil(timeLeftMs / (1000 * 60 * 60)));

      const title = t.rateLimitTitle;
      const message = t.rateLimitMessage.replace('{hours}', hoursLeft.toString());

      setError(`${title}: ${message}`);
      return; // Stop execution
    }
    // --- End Rate Limiting Logic ---

    // Update usage count before processing
    const newUsageData = {
        count: usageData.count + 1,
        firstUsage: usageData.firstUsage,
    };
    localStorage.setItem('appUsage', JSON.stringify(newUsageData));

    setIsLoading(true);
    setOriginalMimeType(file.type);

    try {
      const base64String = await fileToBase64(file);
      setOriginalImage(base64String);
      
      const resultBase64 = await removeBackground(base64String, file.type);

      setProcessedImage(resultBase64);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("An unknown error occurred.");
      }
    } finally {
      setIsLoading(false);
    }
  }, [resetState, t]);

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-yellow-300 via-orange-500 to-pink-600 p-4 sm:p-8 text-slate-800">
      <LanguageSelector currentLanguage={language} onLanguageChange={setLanguage} />
      <main className="container mx-auto flex flex-col items-center justify-center min-h-full py-10">
        <header className="text-center mb-10">
          <h1 className="text-5xl sm:text-7xl font-display text-slate-800" style={{ textShadow: '-1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff, 4px 4px 6px rgba(0,0,0,0.4)' }}>{t.title}</h1>
          <p className="text-lg mt-2 text-yellow-300 font-semibold drop-shadow-sm">{t.byline}</p>
        </header>

        {!originalImage && !isLoading && !error && (
            <ImageUploader onImageSelect={handleImageSelect} t={t} />
        )}

        {(originalImage || isLoading || error) && (
            <ResultDisplay 
                originalImage={originalImage}
                processedImage={processedImage}
                isLoading={isLoading}
                error={error}
                t={t}
                onReset={resetState}
            />
        )}
        
        <AdBanner t={t}/>
      </main>
    </div>
  );
}