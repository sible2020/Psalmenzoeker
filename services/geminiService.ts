import { GoogleGenAI, Type, Modality } from "@google/genai";
import type { Psalm } from '../types';

if (!process.env.API_KEY) {
  throw new Error("API_KEY environment variable not set");
}

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

const psalmSchema = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: "De volledige titel van de psalm, bijvoorbeeld 'Psalm 1'."
    },
    topics: {
      type: Type.ARRAY,
      description: "Een lijst van 3 tot 4 hoofdthema's die in de psalm worden behandeld, elk met een korte beschrijving.",
      items: {
        type: Type.OBJECT,
        properties: {
          topic: {
            type: Type.STRING,
            description: "De naam van het thema."
          },
          description: {
            type: Type.STRING,
            description: "Een korte beschrijving van het thema in één zin."
          }
        },
        required: ["topic", "description"]
      }
    },
    verses: {
      type: Type.ARRAY,
      description: "Een lijst van alle verzen in de psalm.",
      items: {
        type: Type.OBJECT,
        properties: {
          verse: {
            type: Type.INTEGER,
            description: "Het versnummer."
          },
          text: {
            type: Type.STRING,
            description: "De tekst van het vers."
          }
        },
        required: ["verse", "text"]
      }
    }
  },
  required: ["title", "topics", "verses"]
};


export const fetchPsalm = async (psalmQuery: string): Promise<Psalm> => {
  try {
    const prompt = `Haal de volledige tekst op van ${psalmQuery} uit de NBV21 (Nieuwe Bijbelvertaling 2021). Genereer ook een lijst van 3 tot 4 hoofdthema's die in de psalm worden behandeld. Formatteer de volledige output als een JSON-object dat voldoet aan het opgegeven schema. De titel moet de volledige naam van de psalm zijn (bijv. 'Psalm 1').`;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: psalmSchema,
      },
    });

    const text = response.text.trim();
    const psalmData: Psalm = JSON.parse(text);

    // After parsing, do a sanity check on the data.
    if (!psalmData.title || !psalmData.verses || psalmData.verses.length === 0) {
        throw new Error(`De opgevraagde psalm '${psalmQuery}' kon niet worden gevonden of de ontvangen data is onvolledig.`);
    }

    return psalmData;

  } catch (error) {
    console.error(`Error fetching psalm with query "${psalmQuery}":`, error);
    // Create a more user-friendly error to display in the UI.
    const message = error instanceof Error ? error.message : "Een onbekende fout is opgetreden.";
    throw new Error(`Het ophalen van de psalm is mislukt. ${message}`);
  }
};

export const generateSpeech = async (text: string): Promise<string> => {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: `Zeg op een rustige en duidelijke toon: ${text}` }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
        },
      },
    });
    
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error("Geen audio data ontvangen van de API.");
    }
    
    return base64Audio;
  } catch(error) {
    console.error("Error generating speech:", error);
    if (error instanceof Error) {
        throw new Error(`Kon audio niet genereren: ${error.message}`);
    }
    throw new Error("Kon audio niet genereren vanwege een onbekende fout.");
  }
};

export const findPsalmRecording = async (psalmTitle: string, songbook: string): Promise<string | null> => {
  try {
    const prompt = `Zoek met Google Search naar een hoogwaardige YouTube-opname van ${psalmTitle}, specifiek in de uitvoering of stijl van '${songbook}'. Prioriteer officiële kanalen, live concertopnames of bekende uitvoeringen. Geef als antwoord ALLEEN de volledige, directe URL naar de YouTube-video. Als er absoluut geen geschikte video te vinden is, geef dan als antwoord de tekst 'NIET_GEVONDEN'.`;

    const response = await ai.models.generateContent({
       model: "gemini-2.5-flash",
       contents: prompt,
       config: {
         tools: [{googleSearch: {}}],
       },
    });

    const resultText = response.text.trim();

    if (resultText === 'NIET_GEVONDEN' || !resultText.startsWith('http')) {
      if (resultText !== 'NIET_GEVONDEN') {
         console.warn("Model returned unexpected text for song search:", resultText);
      }
      return null;
    }
    
    return resultText;

  } catch (error) {
    console.error("Error finding psalm recording:", error);
    if (error instanceof Error) {
        throw new Error(`Kon opname niet zoeken: ${error.message}`);
    }
    throw new Error("Kon opname niet zoeken vanwege een onbekende fout.");
  }
};