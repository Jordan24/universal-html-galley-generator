export interface DocxStyle {
  styleId: string;
  name: string;
  type?: string;
  basedOn?: string;
  isHeading?: boolean;
  headingLevel?: number;
  isTitle?: boolean;
  isSubtitle?: boolean;
  isAbstract?: boolean;
  isQuote?: boolean;
  isCaption?: boolean;
}

export interface DocxRelationship {
  id: string;
  type: string;
  target: string;
}

export interface DocxMedia {
  rId: string;
  fileName: string;
  dataUrl: string;
  contentType: string;
}

export interface DocxMetadata {
  title?: string;
  creator?: string;
  description?: string;
  keywords?: string;
  pageCount?: number;
  wordCount?: number;
}
