
import React from 'react';

export const LoadingSpinner: React.FC = () => {
  return (
    <div className="mt-8 flex flex-col items-center justify-center space-y-4">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-blue-500 border-t-transparent"></div>
      <p className="text-gray-600">Psalm wordt geladen...</p>
    </div>
  );
};
