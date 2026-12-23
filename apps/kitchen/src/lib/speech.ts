'use client';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

/** Reads aloud with the voice built into the phone. Darija in Latin letters sounds most natural with a French voice. */
const plain = (text: string) => text.replaceAll('**', '').replace(/\n\d+\.\s*/g, '. ');
const never = () => () => {};
const useSupported = (name: string) => useSyncExternalStore(never, () => name in window, () => true);
export const CHARS_PER_SECOND = 13;

export function useSpeech() {
  const supported = useSupported('speechSynthesis');
  const [state, setState] = useState<'idle' | 'playing' | 'paused'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const current = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (state !== 'playing') return;
    const timer = setInterval(() => setElapsed((seconds) => seconds + 0.25), 250);
    return () => clearInterval(timer);
  }, [state]);
  useEffect(() => () => { if (current.current) speechSynthesis.cancel(); }, []);

  const stop = useCallback(() => {
    current.current = null;
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    setState('idle');
    setElapsed(0);
  }, []);
  const speak = useCallback((text: string, rate = 1) => {
    if (!('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(plain(text));
    utterance.lang = 'fr-FR';
    utterance.voice = speechSynthesis.getVoices().find((voice) => voice.lang.startsWith('fr')) ?? null;
    utterance.rate = rate;
    // Another part of the page may have taken over the voice in the meantime.
    const finish = () => { if (current.current === utterance) { current.current = null; setState('idle'); setElapsed(0); } };
    utterance.onend = finish;
    utterance.onerror = finish;
    current.current = utterance;
    speechSynthesis.resume();
    speechSynthesis.speak(utterance);
    setElapsed(0);
    setState('playing');
  }, []);
  const pause = () => { speechSynthesis.pause(); setState('paused'); };
  const resume = () => { speechSynthesis.resume(); setState('playing'); };
  return { supported, state, elapsed, speak, stop, pause, resume };
}

interface Recognition { lang: string; interimResults: boolean; onresult: (event: { results: { [i: number]: { [i: number]: { transcript: string } } } }) => void; onend: () => void; onerror: () => void; start(): void; stop(): void }
type RecognitionWindow = { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };

/** Speaking instead of typing, where the browser can do it (Chrome and Safari). */
export function useDictation(onText: (text: string) => void) {
  const supported = useSyncExternalStore(never, () => 'SpeechRecognition' in window || 'webkitSpeechRecognition' in window, () => false);
  const [listening, setListening] = useState(false);
  const active = useRef<Recognition | null>(null);
  useEffect(() => () => active.current?.stop(), []);
  const toggle = () => {
    if (active.current) return active.current.stop();
    const { SpeechRecognition, webkitSpeechRecognition } = window as RecognitionWindow;
    const Engine = SpeechRecognition ?? webkitSpeechRecognition;
    if (!Engine) return;
    const recognition = new Engine();
    recognition.lang = 'ar-DZ';
    recognition.interimResults = false;
    recognition.onresult = (event) => onText(event.results[0]![0]!.transcript);
    const done = () => { active.current = null; setListening(false); };
    recognition.onend = done;
    recognition.onerror = done;
    active.current = recognition;
    setListening(true);
    recognition.start();
  };
  return { supported, listening, toggle };
}
