import type { CreatorWork } from '@/shared/webTypes';

export interface WorkCertificate {
  certId: string;
  registrationNumber: string;
  issuedLabel: string;
  title: string;
  authorName: string;
}

/** The certificate a published work was issued on approval, or null if it has none (yet). */
export function certificateOf(work: Pick<CreatorWork, 'certId' | 'registrationNumber' | 'issuedAt' | 'title'> & { authorName?: string }): WorkCertificate | null {
  if (!work.certId || !work.registrationNumber || !work.issuedAt) return null;
  const issued = new Date(work.issuedAt);
  return {
    certId: work.certId,
    registrationNumber: work.registrationNumber,
    issuedLabel: Number.isNaN(issued.getTime()) ? work.issuedAt : issued.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
    title: work.title,
    authorName: work.authorName?.trim() || 'the author',
  };
}

/** The website's public, printable copy. */
export const certificateLink = (certId: string) => `https://ileotaku.com/creator/certificate/${encodeURIComponent(certId)}`;
