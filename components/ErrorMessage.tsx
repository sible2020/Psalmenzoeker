
import React from 'react';

interface ErrorMessageProps {
  message: string;
}

export const ErrorMessage: React.FC<ErrorMessageProps> = ({ message }) => {
  return (
    <div className="mt-8 w-full max-w-lg rounded-lg border-l-4 border-red-500 bg-red-50 p-4 text-red-800" role="alert">
      <p className="font-bold">Er is iets misgegaan</p>
      <p>{message}</p>
    </div>
  );
};
