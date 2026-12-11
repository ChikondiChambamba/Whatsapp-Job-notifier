/**
 * Finds the headline of a post, usually the job title, so word lists can be
 * limited to it. Job adverts mention many roles and skills in their
 * descriptions ("provide technical support to…", "reports to the site
 * engineer"), while the title says what the post is actually about.
 */

/** Lines that introduce the title: "POSITION: Driver", "_Job title_: *IT Officer*". */
const LABELLED = /^(?:position|job\s*title|title|role|post|vacancy|job|career\s+opportunity|job\s+opportunity|(?:we\s+are|we're|now)\s+hiring)\s*(?:\(s\))?\s*[:：]\s*(.+)$/i;

/** Headlines that only announce that something follows. */
const GENERIC = /^(?:vacancy\s+announcement|vacancies|job\s+(?:alert|opportunity|vacancy|vacancies)|career\s+opportunit(?:y|ies)|(?:we\s+are|we're|now)\s+hiring)\b/i;

/** "TITLE @ COMPANY", "TITLE - COMPANY", "TITLE AT COMPANY", "TITLE | COMPANY". */
const COMPANY_SEPARATOR = /\s+(?:@|at|-|–|—|\|)\s+/i;

const SCAN_LINES = 12;
const MAX_TITLE = 200;

export interface PostTitle {
  title: string;
  /** True when the post labelled it (e.g. "POSITION:"), so it is reliable. */
  labelled: boolean;
}

/** Remove WhatsApp formatting (*bold*, _italic_, ~strike~, `code`) and markdown markers. */
function clean(line: string): string {
  return line
    .replace(/[*_~`]/g, '')
    // Leading emoji, bullets and markdown markers ("📢 ", "# ", "• ").
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function withoutCompany(line: string): string {
  return line.split(COMPANY_SEPARATOR)[0]?.trim() ?? line;
}

export function extractTitle(text: string): PostTitle {
  const lines = text
    .split(/\r?\n/)
    .map(clean)
    .filter(Boolean)
    .slice(0, SCAN_LINES);

  for (const line of lines) {
    const match = LABELLED.exec(line);
    const value = match?.[1]?.trim();
    if (value && value.length >= 2) {
      return { title: value.slice(0, MAX_TITLE), labelled: true };
    }
  }

  // No label: the first line that is not just "VACANCY ANNOUNCEMENT@ …".
  const headline = lines.find((line) => !GENERIC.test(line));
  if (headline) {
    return { title: withoutCompany(headline).slice(0, MAX_TITLE), labelled: false };
  }
  return { title: lines.slice(0, 2).join(' ').slice(0, MAX_TITLE), labelled: false };
}
