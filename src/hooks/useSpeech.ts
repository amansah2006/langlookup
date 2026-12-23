import { useCallback, useEffect, useState } from 'react';
import { getBcp47ForLanguage } from '../utils/languageLogic';

export function useSpeech() {
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [voicesReady, setVoicesReady] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const handleVoicesChanged = () => setVoicesReady(window.speechSynthesis.getVoices().length > 0);
    handleVoicesChanged();
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoicesChanged);
    };
  }, []);

  const stop = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingId(null);
  }, []);

  const speak = useCallback(
    (id: string, text: string, language?: string): boolean => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        return false;
      }
      if (speakingId === id) {
        stop();
        return true;
      }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      const langCode = getBcp47ForLanguage(language || 'English');
      utterance.lang = langCode;
      utterance.rate = 0.94;

      const voices = window.speechSynthesis.getVoices();
      const exact = voices.find((v) => v.lang.toLowerCase() === langCode.toLowerCase());
      const partial = voices.find((v) =>
        v.lang.toLowerCase().startsWith(langCode.slice(0, 2).toLowerCase()),
      );
      if (exact || partial) {
        utterance.voice = exact ?? partial ?? null;
      }

      utterance.onstart = () => setSpeakingId(id);
      utterance.onend = () => setSpeakingId((cur) => (cur === id ? null : cur));
      utterance.onerror = () => setSpeakingId((cur) => (cur === id ? null : cur));

      setSpeakingId(id);
      try {
        window.speechSynthesis.speak(utterance);
        return true;
      } catch {
        setSpeakingId(null);
        return false;
      }
    },
    [speakingId, stop, voicesReady],
  );

  useEffect(() => () => stop(), [stop]);

  return { speakingId, speak, stop };
}
