import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// The seed and the mock serve this file as the CV of A01-A03, so a PDF viewer must open it.
const pdf = readFileSync(new URL('../data/sample-cv.pdf', import.meta.url)).toString('latin1');

describe('sample CV', () => {
  it('is a PDF with at least one page', () => {
    expect(pdf.startsWith('%PDF-')).toBe(true);
    expect(pdf).toMatch(/\/Type\s*\/Page(?!s)/u);
  });

  it('has an intact cross-reference offset, which a line-ending conversion would break', () => {
    const offset = Number(/startxref\s+(\d+)\s+%%EOF\s*$/u.exec(pdf)?.[1]);
    expect(pdf.slice(offset, offset + 40)).toMatch(/^(xref|\d+ \d+ obj)/u);
  });

  it("fits every seeded applicant: marked fictional, with nobody's name on it", () => {
    // The seed gives this one file to A01-A03, who are two different people.
    expect(pdf).toContain('/Title (Sample CV - fictional applicant)');
    expect(pdf).toContain('Fictional sample for demonstration');
    expect(pdf).not.toMatch(/Minh Anh|Quoc Bao|Lan Chi|CF-026|@/u);
  });
});
