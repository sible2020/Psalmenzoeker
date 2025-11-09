
import React, { useState, useEffect, useCallback } from 'react';
import { fetchPsalm } from './services/geminiService';
import { SearchBar } from './components/SearchBar';
import { PsalmDisplay } from './components/PsalmDisplay';
import { LoadingSpinner } from './components/LoadingSpinner';
import { ErrorMessage } from './components/ErrorMessage';
import type { Psalm } from './types';

const App: React.FC = () => {
  const [query, setQuery] = useState<string>('Psalm 1');
  const [psalm, setPsalm] = useState<Psalm | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const handleSearch = useCallback(async () => {
    if (!query.trim()) {
      setError('Voer een psalmnummer in om te zoeken.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setPsalm(null);

    try {
      const result = await fetchPsalm(query);
      setPsalm(result);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Een onbekende fout is opgetreden.');
      }
    } finally {
      setIsLoading(false);
    }
  }, [query]);

  useEffect(() => {
    handleSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex min-h-screen w-full flex-col items-center bg-gray-50 p-4 font-sans text-gray-900 sm:p-6 lg:p-8">
      <header className="w-full max-w-3xl text-center">
        <h1 className="font-serif text-4xl font-bold text-gray-800 sm:text-5xl">Psalm Zoeker</h1>
        <p className="mt-2 text-lg text-gray-600">Vind elke psalm uit de NBV21 vertaling.</p>
      </header>
      
      <main className="mt-8 flex w-full flex-col items-center">
        <SearchBar 
          query={query}
          setQuery={setQuery}
          onSearch={handleSearch}
          isLoading={isLoading}
        />
        
        {isLoading && <LoadingSpinner />}
        {error && <ErrorMessage message={error} />}
        {psalm && !isLoading && <PsalmDisplay psalm={psalm} />}
      </main>

      <footer className="mt-auto pt-8 text-center text-gray-500">
        <p>&copy; {new Date().getFullYear()} Psalm Zoeker. Aangedreven door Google Gemini.</p>
      </footer>
    </div>
  );
};

export default App;
