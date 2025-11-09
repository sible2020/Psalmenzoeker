import React, { useState, useRef, useEffect } from 'react';
import type { Psalm } from '../types';
import { generateSpeech, findPsalmRecording } from '../services/geminiService';

// Audio decoding utilities
function decode(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}


interface PsalmDisplayProps {
  psalm: Psalm;
}

const CopyIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
      <path d="M8 3a1 1 0 011-1h2a1 1 0 110 2H9a1 1 0 01-1-1z" />
      <path d="M6 3a2 2 0 00-2 2v11a2 2 0 002 2h8a2 2 0 002-2V5a2 2 0 00-2-2 3 3 0 01-3 3H9a3 3 0 01-3-3z" />
    </svg>
);

const CheckIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
    </svg>
);

const PlayIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" />
    </svg>
);

const StopIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 7a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1zm4 0a1 1 0 00-1 1v4a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
    </svg>
);

const MusicNoteIcon: React.FC = () => (
    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
        <path d="M18 3a1 1 0 00-1.196-.98l-10 2A1 1 0 006 5v9.114A4.369 4.369 0 005 14c-1.657 0-3 1.343-3 3s1.343 3 3 3 3-1.343 3-3V7.82l8-1.6v5.894A4.37 4.37 0 0015 12c-1.657 0-3 1.343-3 3s1.343 3 3 3 3-1.343 3-3V3z" />
    </svg>
);

const ChevronDownIcon: React.FC<{className?: string}> = ({className}) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={`h-5 w-5 ${className}`} viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clipRule="evenodd" />
    </svg>
);


const MiniSpinner: React.FC = () => (
    <div className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent"></div>
);


export const PsalmDisplay: React.FC<PsalmDisplayProps> = ({ psalm }) => {
  const [isCopied, setIsCopied] = useState(false);
  // Speaking state
  const [isGeneratingAudio, setIsGeneratingAudio] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  // Song search state
  const [isSearchingSong, setIsSearchingSong] = useState(false);
  const [songUrl, setSongUrl] = useState<string | null>(null);
  const [songSearchError, setSongSearchError] = useState<string | null>(null);
  const [searchedSongbook, setSearchedSongbook] = useState<string | null>(null);
  const [isSongMenuOpen, setIsSongMenuOpen] = useState(false);

  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const songMenuRef = useRef<HTMLDivElement>(null);

  // Close song menu on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
        if (songMenuRef.current && !songMenuRef.current.contains(event.target as Node)) {
            setIsSongMenuOpen(false);
        }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
        document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  // General cleanup on unmount
  useEffect(() => {
    return () => {
      audioSourceRef.current?.stop();
      audioContextRef.current?.close();
    };
  }, []);

  const stopSpeaking = () => {
    if (isPlaying) {
      audioSourceRef.current?.stop();
      setIsPlaying(false);
    }
  };

  const handleCopy = () => {
    if (!psalm) return;

    const psalmText = `${psalm.title}\n\n${psalm.verses
      .map(v => `${v.verse} ${v.text}`)
      .join('\n')}`;
      
    navigator.clipboard.writeText(psalmText).then(() => {
      setIsCopied(true);
      setTimeout(() => {
        setIsCopied(false);
      }, 2500);
    }).catch(err => {
        console.error('Kon tekst niet kopiëren: ', err);
    });
  };

  const handlePlayStop = async () => {
    if (isPlaying) {
      stopSpeaking();
      return;
    }
    
    // Reset song search state when playing audio
    setSongUrl(null);
    setSongSearchError(null);
    setIsSongMenuOpen(false);

    setIsGeneratingAudio(true);
    setAudioError(null);

    try {
      const fullText = `${psalm.title}. ${psalm.verses.map(v => v.text).join(' ')}`;
      const base64Audio = await generateSpeech(fullText);

      if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      }
      
      const audioContext = audioContextRef.current;
      const audioBytes = decode(base64Audio);
      const audioBuffer = await decodeAudioData(audioBytes, audioContext, 24000, 1);
      
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.onended = () => {
        setIsPlaying(false);
        audioSourceRef.current = null;
      };
      source.start();
      
      audioSourceRef.current = source;
      setIsPlaying(true);

    } catch (err) {
      const message = err instanceof Error ? err.message : 'Een onbekende fout is opgetreden.';
      setAudioError(message);
    } finally {
      setIsGeneratingAudio(false);
    }
  };

  const handleFindSong = async (songbook: string) => {
    setIsSongMenuOpen(false);
    setIsSearchingSong(true);
    setSongUrl(null);
    setSongSearchError(null);
    setAudioError(null);
    setSearchedSongbook(songbook);
    stopSpeaking();

    try {
      const url = await findPsalmRecording(psalm.title, songbook);
      if (url) {
        setSongUrl(url);
      } else {
        setSongSearchError(`Geen opname gevonden voor deze psalm.`);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Een onbekende fout is opgetreden.';
      setSongSearchError(message);
    } finally {
      setIsSearchingSong(false);
    }
  };

  const isAudioBusy = isGeneratingAudio || isSearchingSong;

  return (
    <div className="mt-8 w-full max-w-3xl rounded-xl bg-white p-6 shadow-lg sm:p-8">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
        <h2 className="pr-4 font-serif text-3xl font-bold text-gray-800 sm:text-4xl">{psalm.title}</h2>
        <div className="mt-4 flex flex-shrink-0 space-x-2 sm:mt-0">
          <div className="relative" ref={songMenuRef}>
            <button
                onClick={() => setIsSongMenuOpen(!isSongMenuOpen)}
                disabled={isAudioBusy}
                className="inline-flex w-28 flex-shrink-0 items-center justify-center rounded-lg bg-purple-100 px-3 py-2 text-sm font-semibold text-purple-700 shadow-sm transition-all duration-200 hover:bg-purple-200 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:ring-offset-2 disabled:cursor-wait disabled:bg-purple-50"
                aria-haspopup="true"
                aria-expanded={isSongMenuOpen}
                aria-label="Kies een liedvorm om te zingen"
            >
                {isSearchingSong ? <MiniSpinner/> : <MusicNoteIcon />}
                <span className="ml-2">{isSearchingSong ? 'Zoeken...' : 'Zing'}</span>
                <ChevronDownIcon className="-mr-1 ml-1" />
            </button>
            {isSongMenuOpen && (
              <div className="absolute right-0 z-10 mt-2 w-56 origin-top-right rounded-md bg-white shadow-lg ring-1 ring-black ring-opacity-5 focus:outline-none">
                <div className="py-1" role="menu" aria-orientation="vertical">
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); handleFindSong('Liedboek – zingen en bidden in huis en kerk'); }}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    role="menuitem"
                  >
                    Liedboek
                  </a>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); handleFindSong('Psalmen voor Nu'); }}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    role="menuitem"
                  >
                    Psalmen voor Nu
                  </a>
                  <a
                    href="#"
                    onClick={(e) => { e.preventDefault(); handleFindSong('Mannenzang Katwijk'); }}
                    className="block px-4 py-2 text-sm text-gray-700 hover:bg-gray-100"
                    role="menuitem"
                  >
                    Mannenzang Katwijk
                  </a>
                </div>
              </div>
            )}
          </div>

           <button
              onClick={handlePlayStop}
              disabled={isAudioBusy}
              className={`inline-flex w-28 flex-shrink-0 items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-wait ${
                  isPlaying
                    ? 'bg-red-100 text-red-700 ring-red-500 hover:bg-red-200'
                    : 'bg-blue-100 text-blue-700 ring-blue-500 hover:bg-blue-200 disabled:bg-blue-50'
              }`}
              aria-label={isPlaying ? 'Stop voordracht' : 'Luister naar psalm'}
          >
              {isGeneratingAudio ? <MiniSpinner/> : isPlaying ? <StopIcon /> : <PlayIcon />}
              <span className="ml-2">{isGeneratingAudio ? 'Genereren...' : isPlaying ? 'Stop' : 'Luister'}</span>
          </button>
          <button
              onClick={handleCopy}
              className={`inline-flex w-28 flex-shrink-0 items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold shadow-sm transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-offset-2 ${
                  isCopied
                  ? 'bg-green-100 text-green-700 ring-green-500'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200 ring-blue-500'
              }`}
              aria-label="Kopieer psalmtekst"
          >
              {isCopied ? <CheckIcon /> : <CopyIcon />}
              <span className="ml-2">{isCopied ? 'Gekopieerd!' : 'Kopieer'}</span>
          </button>
        </div>
      </div>
      
      {audioError && (
          <div className="mt-4 rounded-md bg-red-50 p-3 text-sm text-red-700" role="alert">
            <p><span className="font-semibold">Voordrachtfout:</span> {audioError}</p>
          </div>
      )}
       {songSearchError && (
          <div className="mt-4 rounded-md bg-yellow-50 p-3 text-sm text-yellow-800" role="status">
            <p><span className="font-semibold">Zoekresultaat ({searchedSongbook}):</span> {songSearchError}</p>
          </div>
        )}
      {songUrl && (
          <div className="mt-4 rounded-md bg-green-50 p-4">
            <p className="text-sm font-semibold text-green-800">Opname gevonden ({searchedSongbook}):</p>
            <a href={songUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block truncate text-sm text-green-700 underline hover:text-green-900">
              {songUrl}
            </a>
          </div>
       )}

      {psalm.topics && psalm.topics.length > 0 && (
        <div className="mt-6 border-t border-gray-200 pt-6">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-gray-500">Hoofdthema's</h3>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {psalm.topics.map((topic, index) => (
              <div key={index} className="rounded-lg bg-gray-50 p-4">
                <p className="font-semibold text-gray-800">{topic.topic}</p>
                <p className="mt-1 text-sm text-gray-600">{topic.description}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mt-8 space-y-4 font-serif text-gray-700">
        {psalm.verses.map((v, index) => (
          <p key={index} className="flex flex-row items-start text-lg leading-relaxed">
            <span className="mr-3 w-8 text-right font-semibold text-gray-500">{v.verse}</span>
            <span className="flex-1">{v.text}</span>
          </p>
        ))}
      </div>
    </div>
  );
};
