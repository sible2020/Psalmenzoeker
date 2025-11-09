
export interface Verse {
  verse: number;
  text: string;
}

export interface Topic {
  topic: string;
  description: string;
}

export interface Psalm {
  title: string;
  topics: Topic[];
  verses: Verse[];
}
