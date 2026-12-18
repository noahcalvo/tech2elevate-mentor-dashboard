export const accounts = {
  owner: { githubId: 900001, name: 'Ellis Owner', login: 'e2e-owner' },
  admin: { githubId: 900002, name: 'Morgan Admin', login: 'e2e-admin' },
  mentor: { githubId: 900003, name: 'Casey Mentor', login: 'e2e-mentor' },
  otherSchool: {
    githubId: 900004,
    name: 'Sasha Mentor',
    login: 'e2e-other-school',
  },
}

export const students = {
  maple: {
    id: 'avery-meadow',
    name: 'Avery Meadow',
    schoolId: 'maple-grove',
    mentorName: accounts.mentor.name,
  },
  review: {
    id: 'drew-summit',
    name: 'Drew Summit',
    schoolId: 'maple-grove',
    mentorName: accounts.mentor.name,
  },
  lakeside: {
    id: 'robin-brook',
    name: 'Robin Brook',
    schoolId: 'lakeside',
    mentorName: accounts.otherSchool.name,
  },
}

export const screenshotDeck = {
  id: 'e2e-kickoff',
  name: 'Kickoff demo',
  key: 'decks/e2e-kickoff.pdf',
}

// Test-only deterministic token for the screenshot route; only its hash is seeded.
export const screenshotInviteToken = 'a'.repeat(43)

// One synthetic widescreen slide with a dark background and light title.
function makeDemoPdf() {
  const drawing =
    '0.07 0.15 0.33 rg 0 0 640 360 re f\n1 1 1 rg BT /F1 36 Tf 64 182 Td (Hello, tech2elevate!) Tj ET\n'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 640 360] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(drawing)} >>\nstream\n${drawing}endstream`,
  ]
  let pdf = '%PDF-1.4\n'
  const offsets = objects.map((object, index) => {
    const offset = Buffer.byteLength(pdf)
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = Buffer.byteLength(pdf)
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets)
    pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(pdf)
}

export const demoPdf = makeDemoPdf()
