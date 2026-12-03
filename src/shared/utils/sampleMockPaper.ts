import { ParsedPaper } from '../types/galleyTypes';

export const SAMPLE_MOCK_PAPER: ParsedPaper = {
  fileName: 'transnational-asia-sample.pdf',
  fileSizeBytes: 1024 * 650,
  pageCount: 5,
  title: 'Transnational Asia: A Chinese American Node of Healing and Resilient Communities',
  authors: ['Dr. Kin Cheung', 'Prof. Angela Zhang'],
  abstract: 'This study investigates cultural healing practices and community resilience among diaspora networks. By integrating qualitative oral histories with clinical documentation, we demonstrate how historical institutions continue to provide holistic care across urban enclaves.',
  sections: [
    {
      heading: '1. Introduction: Historical Framework',
      paragraphs: [
        {
          text: 'The historical migration of Asian communities across North America catalyzed new models of community healthcare and cultural preservation. These networks adapted traditional healing knowledge to contemporary urban clinical settings.'
        },
        {
          text: 'Scholarly analysis reveals that community institutions served as dual hubs: preserving cultural identity while providing critical, accessible healthcare.'
        }
      ]
    },
    {
      heading: '2. Fieldwork & Methodology',
      paragraphs: [
        {
          text: 'Over a three-year period, ethnographers recorded oral histories and observational data across urban community centers and medical clinics.'
        },
        {
          text: 'Data triangulation affirmed that culturally grounded therapeutic practices foster community resilience and patient trust.'
        }
      ]
    },
    {
      heading: '3. Digital Humanities & Open Scholarly Dissemination',
      paragraphs: [
        {
          text: 'Modern scholarly publishing requires web-native, responsive formats that dynamically adapt to all screen sizes without loss of editorial fidelity or accessibility.'
        },
        {
          text: 'Bidirectional footnote referencing provides seamless jumping between contextual citations and the primary narrative flow.'
        }
      ]
    }
  ],
  figures: [],
  footnotes: [
    {
      id: 1,
      label: '1',
      text: 'Journal of Transnational Asian Studies, Vol. 8, Issue 1, pp. 24-48 (2024). DOI: 10.1016/j.transasia.2024.01.002',
      refAnchorId: 'fnref-1',
      footnoteAnchorId: 'fn-1'
    },
    {
      id: 2,
      label: '2',
      text: 'Archival collections, Rice University Asian Studies Center, Oral History Archive #412.',
      refAnchorId: 'fnref-2',
      footnoteAnchorId: 'fn-2'
    }
  ],
  rawText: 'Transnational Asia: A Chinese American Node of Healing and Resilient Communities'
};
